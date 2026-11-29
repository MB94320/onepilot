import {NextResponse} from 'next/server';
import {documentReadAuthority} from '@/lib/business/documentExportAuthority';
import {documentVersionReadProjection,documentVersionView} from '@/lib/business/documentReferences';
import {privateDocumentVersionReference} from '@/lib/business/documentMasterMetadata';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}) {
 const search=new URL(request.url).searchParams;
 const [documentId]=search.getAll('documentId');
 const views=search.getAll('view');
 const view=views.length<2?documentVersionView(views[0]??null):null;
 if(!view)return NextResponse.json({message:'Vue documentaire invalide.'},{status:400,headers});
 if(search.getAll('documentId').length!==1||!documentId||!uuid.test(documentId))return NextResponse.json({message:'Référence documentaire invalide.'},{status:400,headers});
 try{
  const {orgId}=await params;
  const {organizationId}=await documentReadAuthority(orgId,getUiContext,view==='quality'?['quality','documents']:'documents');
  const db=await createClient();
  let documentQuery=db.from('platform_document_catalog').select('id').eq('id',documentId)
   .eq('organization_id',organizationId).is('archived_at',null);
  if(view==='quality')documentQuery=documentQuery.eq('module_key','quality');
  const document=await documentQuery.maybeSingle();
  if(document.error)throw Error('DOCUMENT_VERSION_SOURCE_UNAVAILABLE');
  if(!document.data)throw Error('DOCUMENT_READ_DENIED');
  const rows=await resourcePagedCollection<Record<string,unknown>>((from,to)=>db.from('document_versions')
   .select('id,version_number,status,created_at,private_file_reference:metadata->>privateFileReference',{count:'exact'}).eq('organization_id',organizationId)
   .eq('document_id',documentId).order('version_number',{ascending:false}).order('id').range(from,to),row=>String(row.id??''),100,1000);
  const bucket=process.env.P6ONE_DOCUMENT_PRIVATE_BUCKET?.trim();
  return NextResponse.json({versions:documentVersionReadProjection(rows,(versionId,row)=>row.status==='ACTIVE'&&
   Boolean(privateDocumentVersionReference(row.private_file_reference,bucket,organizationId,documentId.toLowerCase(),versionId)))},{headers});
 }catch(error){
  const code=error instanceof Error?error.message:'';
  const status=code==='AUTH_REQUIRED'?401:code==='DOCUMENT_READ_DENIED'?403:503;
  return NextResponse.json({message:status===401?'Connexion requise.':status===403?'Lecture documentaire non autorisée.':'Le registre des versions est indisponible.'},{status,headers});
 }
}
