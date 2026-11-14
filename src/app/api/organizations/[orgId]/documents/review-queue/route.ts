import {NextResponse} from 'next/server';
import {documentReadAuthority} from '@/lib/business/documentExportAuthority';
import {documentReviewProjection,documentReviewStatuses} from '@/lib/business/documentReferences';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';

const headers = {'Cache-Control':'private, no-store','Vary':'Cookie'};

export async function GET(_request:Request,{params}:{params:Promise<{orgId:string}>}) {
 try{
  const {orgId}=await params;
  const {organizationId}=await documentReadAuthority(orgId,getUiContext);
  const db=await createClient();
  const rows=await resourcePagedCollection<Record<string,unknown>>((from,to)=>db.from('platform_document_catalog')
   .select('id,organization_id,code,title,status,archived_at,owner_name',{count:'exact'}).eq('organization_id',organizationId)
   .is('archived_at',null).in('status',documentReviewStatuses).order('code').order('id').range(from,to), row=>String(row.id??''),100,1000);
  return NextResponse.json({documents:documentReviewProjection(rows,organizationId)},{headers});
 }catch(error){
  const code=error instanceof Error?error.message:'';
  if(code==='AUTH_REQUIRED')return NextResponse.json({message:'Connexion requise.'},{status:401,headers});
  if(code==='DOCUMENT_READ_DENIED')return NextResponse.json({message:'Lecture documentaire non autorisée.'},{status:403,headers});
  return NextResponse.json({message:'La file de revue est indisponible.'},{status:503,headers});
 }
}
