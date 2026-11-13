import {NextResponse} from 'next/server';
import {documentReadAuthority} from '@/lib/business/documentExportAuthority';
import {documentCatalogueProjection,documentCatalogueColumns,qualityDocumentProjection} from '@/lib/business/documentReferences';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}) {
 const view=new URL(request.url).searchParams.get('view');
 if(view&&view!=='quality')return NextResponse.json({message:'Vue documentaire invalide.'},{status:400,headers});
 try{
  const {orgId}=await params;
  const quality=view==='quality';
  const {organizationId}=await documentReadAuthority(orgId,getUiContext,quality?'quality':'documents');
  const db=await createClient();
  const rows=await resourcePagedCollection<Record<string,unknown>>((from,to)=>{
   const query=db.from('platform_document_catalog').select(documentCatalogueColumns,{count:'exact'})
    .eq('organization_id',organizationId).is('archived_at',null).order('id').range(from,to);
   return quality?query.eq('module_key','quality'):query;
  },row=>String(row.id??''));
  return NextResponse.json({rows:quality?qualityDocumentProjection(rows,organizationId):documentCatalogueProjection(rows,organizationId)},{headers});
 }catch(error){
  const code=error instanceof Error?error.message:'';
  const status=code==='AUTH_REQUIRED'?401:code==='DOCUMENT_READ_DENIED'?403:503;
  return NextResponse.json({message:status===401?'Connexion requise.':status===403?'Lecture du catalogue non autorisée.':'Le catalogue documentaire est indisponible.'},{status,headers});
 }
}
