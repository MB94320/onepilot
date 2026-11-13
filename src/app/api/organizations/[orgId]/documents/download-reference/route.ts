import {NextResponse} from 'next/server';
import {documentReadAuthority} from '@/lib/business/documentExportAuthority';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {requireOrganizationAccess,OrganizationAuthorizationError} from '@/lib/server/authorization/requireOrganizationAccess';
import {createClient} from '@/lib/supabase/server';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const externalHostSetting='P6ONE_DOCUMENT_DOWNLOAD_ALLOWED_HOSTS';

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

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}) {
 const query=new URL(request.url).searchParams;
 const documentIds=query.getAll('documentId');
 const [documentId]=documentIds;
 if(documentIds.length!==1||!documentId||!uuid.test(documentId)||query.has('versionId'))return NextResponse.json({message:'Référence documentaire invalide.'},{status:400,headers});
 try{
  const {orgId}=await params;
  const {organizationId}=await documentReadAuthority(orgId,getUiContext);
  await requireOrganizationAccess({orgId:organizationId,module:'documents',submodule:'catalogue',action:'export',authorizeMembershipRoles:false});
  const db=await createClient();
  const {data,error}=await db.from('platform_document_catalog').select('download_url')
   .eq('organization_id',organizationId).eq('id',documentId).is('archived_at',null).maybeSingle();
  if(error)throw error;
  if(!data?.download_url?.trim())return NextResponse.json({message:'Aucun fichier accessible pour cette référence.'},{status:404,headers});
  return NextResponse.json({href:documentDownloadHref(data.download_url,request.url)},{headers});
 }catch(error){
  const status=documentDownloadErrorStatus(error);
  return NextResponse.json({message:status===401?'Connexion requise.':status===403?'Téléchargement non autorisé dans ce périmètre.':'Le fichier est temporairement indisponible.'},{status,headers});
 }
}
