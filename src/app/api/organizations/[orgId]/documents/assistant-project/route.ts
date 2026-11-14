import {NextResponse} from 'next/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {assistantProjectDirectoryFacts,assistantProjectFacts,assistantProjectId,assistantProjectReference,type AssistantProjectFacts} from '@/lib/business/assistantProjectFacts';
import {qualityProjectProjectionFailure} from '@/lib/business/qualityRecords';

import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {analyzePulseProject,localPulseModel,pulseBoundedJson,pulseProjectInput} from '@/lib/server/pulseProjectAnalysis';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const response=(status:number,message:string)=>NextResponse.json({message},{status,headers});
const configuredPulseModel=()=>localPulseModel(process.env.P6ONE_PULSE_LOCAL_ENABLED,process.env.P6ONE_PULSE_LOCAL_MODEL);
const projectResponse=(facts:AssistantProjectFacts)=>NextResponse.json({facts,engineConfigured:configuredPulseModel()!==null},{headers});

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}) {
 const values=new URL(request.url).searchParams.getAll('reference');
 const reference=values.length===1?assistantProjectReference(values[0]):null;
 if(!reference)return response(400,'Indiquez une référence projet valide.');
 try{
  const {orgId}=await params;
  const context=await getUiContext(orgId);
  if(!context)return response(401,'Connexion requise.');
  const tenant=context.tenants.find(row=>row.id===orgId||row.slug===orgId);
  if(!tenant||!context.allowedModules.includes('projects')||!context.allowedModules.includes('documents')){
   return response(403,'La lecture de ce projet n’est pas autorisée.');
  }
  const db=await createClient();
  const projectId=assistantProjectId(reference);
  const {data:project,error}=await db.from('project_projects').select('id,code,name,start_date,end_date').eq('organization_id',tenant.id)
   .eq(projectId?'id':'code',projectId??reference).is('archived_at',null).maybeSingle();
  if(error)throw error;
  if(!project)return response(404,'Cette référence ne figure pas parmi les projets accessibles de l’organisation.');
  const detail=await db.rpc('p6_project_record_detail' as never,{p_tenant:tenant.id,p_project:project.id} as never);
  const failure=qualityProjectProjectionFailure(detail.error,detail.data);
  if(failure==='QUALITY_PROJECT_DENIED')return response(403,'La lecture de ce projet n’est pas autorisée.');
  const qualityReadable=context.allowedModules.includes('quality');
  if(failure==='QUALITY_PROJECT_PROJECTION_MISSING'){
   return projectResponse(assistantProjectDirectoryFacts(project,qualityReadable));
  }
  if(failure)throw Error(failure);
  return projectResponse(assistantProjectFacts(detail.data,project,qualityReadable));
 }catch(error){
  if(error instanceof Error&&error.message==='TENANT_DENIED')return response(403,'Organisation inaccessible.');
  return response(503,'Les sources du dossier Projet sont indisponibles.');
 }
}

let analysisInProgress = false;

export async function POST(request: Request, context: { params: Promise<{ orgId: string }> }) {
 const failure = (status: number, error: string) => NextResponse.json({error},{status,headers});
 if (!sameOriginBusinessRequest(request)) return failure(403, 'ORIGIN_DENIED');
 const input = await pulseBoundedJson(request.body, 12_288).then(pulseProjectInput, () => null);
 if (!input) return failure(400, 'INVALID_REQUEST');

 const sourceUrl = new URL(request.url);
 sourceUrl.searchParams.set('reference', input.projectId);
 const source = await GET(new Request(sourceUrl), context);
 if (!source.ok) return failure(source.status, 'PROJECT_SOURCE_UNAVAILABLE');
 const { facts } = await source.json() as { facts: AssistantProjectFacts };
 if (facts.projectId !== input.projectId || facts.code !== input.expectedCode) return failure(409, 'PROJECT_SOURCE_MISMATCH');

 const model = configuredPulseModel();
 if (!model) return failure(503, 'PULSE_NOT_CONFIGURED');
 if (analysisInProgress) return failure(429, 'PULSE_BUSY');

 analysisInProgress = true;
 try {
  const result = await analyzePulseProject(model, input, facts, request.signal);
  return NextResponse.json({ result, source: { projectId: facts.projectId, code: facts.code, coverage: facts.coverage } },{headers});
 } catch {
  return failure(503, 'PULSE_ENGINE_UNAVAILABLE');
 } finally {
  analysisInProgress = false;
 }
}
