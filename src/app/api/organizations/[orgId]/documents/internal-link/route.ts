import {NextResponse} from 'next/server';
import {documentReadAuthority} from '@/lib/business/documentExportAuthority';
import {normalizeDocumentIdentifier} from '@/lib/business/documentReferences';
import {documentInternalShareHref} from '@/lib/business/documentSharing';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {requireOrganizationAccess,OrganizationAuthorizationError} from '@/lib/server/authorization/requireOrganizationAccess';
import {createClient} from '@/lib/supabase/server';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const methodHeaders={...headers,Allow:'GET, OPTIONS'};

export function HEAD(){return new Response(null,{status:405,headers:methodHeaders});}
export function OPTIONS(){return new Response(null,{status:204,headers:methodHeaders});}

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}) {
 const query=new URL(request.url).searchParams;
 const documentIds=query.getAll('documentId');
 const documentId=documentIds.length===1?normalizeDocumentIdentifier(documentIds[0]):null;
 const versionIds=query.getAll('versionId');
 const versionId=versionIds.length===1?normalizeDocumentIdentifier(versionIds[0]):null;
 if(!documentId||query.size!==documentIds.length+versionIds.length||(versionIds.length&&!versionId)){
  return NextResponse.json({code:'INVALID_DOCUMENT'},{status:400,headers});
 }

 try{
  const {orgId}=await params;
  const {organizationId}=await documentReadAuthority(orgId,getUiContext);
  await requireOrganizationAccess({orgId:organizationId,module:'documents',submodule:'catalogue',action:'share',authorizeMembershipRoles:false});
  const db=await createClient();
  const {data,error}=await db.from('platform_document_catalog').select('id')
   .eq('organization_id',organizationId).eq('id',documentId).is('archived_at',null).maybeSingle();
  if(error)throw error;
  if(data?.id!==documentId)return NextResponse.json({code:'DOCUMENT_UNAVAILABLE'},{status:404,headers});
  if(versionId){
   const version=await db.from('document_versions').select('id,organization_id,document_id')
    .eq('id',versionId).eq('organization_id',organizationId).eq('document_id',documentId).abortSignal(request.signal).maybeSingle();
   if(version.error)throw version.error;
   if(version.data?.id!==versionId||version.data.organization_id!==organizationId||version.data.document_id!==documentId){
    return NextResponse.json({code:'DOCUMENT_UNAVAILABLE'},{status:404,headers});
   }
  }
  return NextResponse.json({href:documentInternalShareHref(orgId,documentId,versionId??undefined)},{headers});
 }catch(error){
  const authority=error instanceof OrganizationAuthorizationError?error.status:null;
  const code=error instanceof Error?error.message:'';
  const status=authority===401||code==='AUTH_REQUIRED'?401:authority===403||authority===404||code==='DOCUMENT_READ_DENIED'?403:503;
  return NextResponse.json({code:status===401?'AUTH_REQUIRED':status===403?'DOCUMENT_SHARE_DENIED':'SHARE_LINK_UNAVAILABLE'},{status,headers});
 }
}
