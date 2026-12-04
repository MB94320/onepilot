import {NextResponse} from 'next/server';
import {documentReadAuthority} from '@/lib/business/documentExportAuthority';
import {privateDocumentMasterMetadata,privateDocumentVersionReference} from '@/lib/business/documentMasterMetadata';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {requireOrganizationAccess,OrganizationAuthorizationError,ROLE_SIMULATION_COOKIE} from '@/lib/server/authorization/requireOrganizationAccess';
import {createClient} from '@/lib/supabase/server';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const methodHeaders={...headers,Allow:'GET, OPTIONS'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const externalHostSetting='P6ONE_DOCUMENT_DOWNLOAD_ALLOWED_HOSTS';
const privateBucketSetting='P6ONE_DOCUMENT_PRIVATE_BUCKET';

function configuredExternalHosts(value=process.env[externalHostSetting]??'') {
 return new Set(value.split(',').map(host=>host.trim().toLowerCase()).filter(Boolean));
}

function documentDownloadHref(reference:string,requestUrl:string,externalHosts=configuredExternalHosts()) {
 const request=new URL(requestUrl);
 const url=new URL(reference,request);
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('DOCUMENT_FILE_LINK_INVALID');
 if(url.origin===request.origin)return url.href;
 if(url.protocol!=='https:'||!externalHosts.has(url.host.toLowerCase()))throw Error('DOCUMENT_FILE_HOST_DENIED');
 return url.href;
}

function documentDownloadErrorStatus(error:unknown) {
 const code=error instanceof Error?error.message:'';
 const denied=error instanceof OrganizationAuthorizationError?error.status:null;
 return code==='AUTH_REQUIRED'||denied===401?401:code==='DOCUMENT_READ_DENIED'||denied===403||denied===404?403:503;
}

/** The catalogue supplies the reference. The client cannot choose a bucket or object. */
function privateMasterReference(reference:string,organizationId:string,documentId:string) {
 const bucket=process.env[privateBucketSetting]?.trim();
 const match=/^storage:\/\/([a-z0-9][a-z0-9-]{0,62})\/([^/]+)\/([^/]+)\/([A-Za-z0-9][A-Za-z0-9._-]{0,127})$/.exec(reference);
 if(!bucket||!match||match[1]!==bucket||match[2]!==organizationId||match[3]!==documentId)throw Error('DOCUMENT_PRIVATE_REFERENCE_INVALID');
 return {bucket,path:[organizationId,documentId,match[4]].join('/'),filename:match[4]};
}

function storageFailure(error:{status?:number;statusCode?:string}) {
 if(error.status===401||error.statusCode==='InvalidJWT')return 401;
 if(error.status===403||error.statusCode==='AccessDenied')return 403;
 if(error.statusCode==='NoSuchBucket')return 503;
 if(error.status===404||error.statusCode==='NoSuchKey')return 404;
 return 503;
}

function storageUnavailable(status:number) {
 return NextResponse.json({
  message:'Aucun fichier maître accessible pour cette référence.',
  ...(status===403?{code:'DOCUMENT_MASTER_STORAGE_DENIED'}:{}),
 },{status,headers});
}

// Next.js otherwise runs GET for HEAD, including its audit and private Storage read.
export function HEAD() {
 return new Response(null,{status:405,headers:methodHeaders});
}

export function OPTIONS() {
 return new Response(null,{status:204,headers:methodHeaders});
}

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}) {
 const query=new URL(request.url).searchParams;
 const documentIds=query.getAll('documentId');
 const [documentId]=documentIds;
 const versionIds=query.getAll('versionId');
 const [versionId]=versionIds;
 const modes=query.getAll('metadata');
 const inspecting=modes.length===1&&modes[0]==='1';
 if(documentIds.length!==1||!documentId||!uuid.test(documentId)||versionIds.length>1||(versionIds.length===1&&!uuid.test(versionId??''))||(modes.length>0&&!inspecting))return NextResponse.json({message:'Référence documentaire invalide.'},{status:400,headers});
 try{
  const {orgId}=await params;
  const {organizationId}=await documentReadAuthority(orgId,getUiContext);
  const db=await createClient();
  try {
   await requireOrganizationAccess({orgId:organizationId,module:'documents',submodule:'catalogue',action:'export',authorizeMembershipRoles:false});
  } catch (error) {
   const roleSimulation=request.headers.get('cookie')?.split(';').some(cookie=>cookie.trimStart().startsWith(ROLE_SIMULATION_COOKIE+'='));
   // The exact-version delegation only substitutes for a missing catalogue
   // export grant. Explicit refusals and invalid membership states still apply.
   if(!versionId || process.env[privateBucketSetting]?.trim()!=='p6one-demo360-private' || roleSimulation
      || !(error instanceof OrganizationAuthorizationError) || error.status!==403 || error.code!=='GRANT_DENIED')throw error;
   const scoped=await db.rpc('p6_ged_exact_version_export' as never,{
    p_tenant:organizationId,p_document:documentId,p_version:versionId,
   } as never);
   if(scoped.error || scoped.data!==true)throw error;
  }
  const {data,error}=await db.from('platform_document_catalog').select(versionId?'id':'download_url')
   .eq('organization_id',organizationId).eq('id',documentId).is('archived_at',null).maybeSingle();
  if(error)throw error;
  if(!data)return storageUnavailable(404);
  let binding:ReturnType<typeof privateDocumentVersionReference>;
  if(versionId){
   const version=await db.from('document_versions').select('private_file_reference:metadata->>privateFileReference')
    .eq('organization_id',organizationId).eq('document_id',documentId).eq('id',versionId).eq('status','ACTIVE').maybeSingle();
   if(version.error)throw version.error;
   binding=privateDocumentVersionReference(version.data?.private_file_reference,process.env[privateBucketSetting]?.trim(),organizationId,documentId.toLowerCase(),versionId.toLowerCase());
   if(!binding)return storageUnavailable(404);
  }else{
   const reference='download_url' in data&&typeof data.download_url==='string'?data.download_url.trim():null;
   if(!reference)return storageUnavailable(404);
   if(!reference.startsWith('storage://')){
    const href=documentDownloadHref(reference,request.url);
    return NextResponse.json(inspecting?{kind:'reference',documentId}:{href},{headers});
   }
   binding=privateMasterReference(reference,organizationId,documentId.toLowerCase());
  }
  const {bucket,path,filename}=binding;
  const storage=db.storage.from(bucket);
  if(inspecting){
   request.signal.throwIfAborted();
   const info=await storage.info(path);
   request.signal.throwIfAborted();
   if(info.error||!info.data)return storageUnavailable(info.error?storageFailure(info.error):503);
   return NextResponse.json({documentId,...(versionId?{versionId}:{}),...privateDocumentMasterMetadata(info.data.size,info.data.contentType)},{headers});
  }
  const stored=await storage.download(path,undefined,{cache:'no-store',signal:request.signal}).asStream();
  if(stored.error||!stored.data)return storageUnavailable(stored.error?storageFailure(stored.error):503);
  return new Response(stored.data,{headers:{
   ...headers,
   'Content-Type':'application/octet-stream',
   'Content-Disposition':'attachment; filename="'+filename+'"',
   'X-Content-Type-Options':'nosniff',
  }});
 }catch(error){
  const status=documentDownloadErrorStatus(error);
  return NextResponse.json({message:status===401?'Connexion requise.':status===403?'Téléchargement non autorisé dans ce périmètre.':'Le fichier est temporairement indisponible.'},{status,headers});
 }
}
