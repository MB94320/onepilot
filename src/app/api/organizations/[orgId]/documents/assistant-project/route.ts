import {NextResponse} from 'next/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {assistantProjectDirectoryFacts,assistantProjectFacts,assistantProjectReference} from '@/lib/business/assistantProjectFacts';
import {qualityProjectProjectionFailure} from '@/lib/business/qualityRecords';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const response=(status:number,message:string)=>NextResponse.json({message},{status,headers});

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}) {
 const code=assistantProjectReference(new URL(request.url).searchParams.get('reference'));
 if(!code)return response(400,'Indiquez une référence projet valide.');
 try{
  const {orgId}=await params;
  const context=await getUiContext(orgId);
  if(!context)return response(401,'Connexion requise.');
  const tenant=context.tenants.find(row=>row.id===orgId||row.slug===orgId);
  if(!tenant||!context.allowedModules.includes('projects')||!context.allowedModules.includes('documents')){
   return response(403,'La lecture de ce projet n’est pas autorisée.');
  }
  const db=await createClient();
  const {data:project,error}=await db.from('project_projects').select('id,code,name,start_date,end_date').eq('organization_id',tenant.id)
   .eq('code',code).is('archived_at',null).maybeSingle();
  if(error)throw error;
  if(!project)return response(404,'Cette référence ne figure pas parmi les projets accessibles de l’organisation.');
  const detail=await db.rpc('p6_project_record_detail' as never,{p_tenant:tenant.id,p_project:project.id} as never);
  const failure=qualityProjectProjectionFailure(detail.error,detail.data);
  if(failure==='QUALITY_PROJECT_DENIED')return response(403,'La lecture de ce projet n’est pas autorisée.');
  const qualityReadable=context.allowedModules.includes('quality');
  if(failure==='QUALITY_PROJECT_PROJECTION_MISSING'){
   return NextResponse.json({facts:assistantProjectDirectoryFacts(project,qualityReadable)},{headers});
  }
  if(failure)throw Error(failure);
  return NextResponse.json({facts:assistantProjectFacts(detail.data,project,qualityReadable)},{headers});
 }catch(error){
  if(error instanceof Error&&error.message==='TENANT_DENIED')return response(403,'Organisation inaccessible.');
  return response(503,'Les sources du dossier Projet sont indisponibles.');
 }
}
