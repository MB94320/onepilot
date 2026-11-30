import {NextResponse} from 'next/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {assistantPortfolioEvidence,assistantProjectDirectoryFacts,assistantProjectFacts,assistantProjectId,assistantProjectReference,type AssistantProjectFacts} from '@/lib/business/assistantProjectFacts';
import {qualityProjectProjectionFailure} from '@/lib/business/qualityRecords';

import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {localPulseModel,pulseBoundedJson,pulseProjectInput} from '@/lib/server/pulseProjectAnalysis';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const response=(status:number,message:string)=>NextResponse.json({message},{status,headers});

const configuredPulseModel = () =>
  localPulseModel(
    process.env.P6ONE_PULSE_LOCAL_ENABLED,
    process.env.P6ONE_PULSE_LOCAL_MODEL,
  );

const inferenceBlocker = () =>
  ((process.env.NODE_ENV === 'development' && process.env.P6ONE_PULSE_OPENAI_ENABLED === '1') ||
   configuredPulseModel() !== null)
    ? 'PULSE_ADMISSION_UNAVAILABLE' as const
    : 'PULSE_NOT_CONFIGURED' as const;

const projectResponse = (facts: AssistantProjectFacts) =>
  NextResponse.json({facts, engineConfigured:false, engineBlocker:inferenceBlocker()},{headers});

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}) {
 const search=new URL(request.url).searchParams;
 const scopes=search.getAll('scope');
 if(scopes.length>1||scopes.length===1&&scopes[0]!=='portfolio')return response(400,'Périmètre de comparaison invalide.');
 const portfolio=scopes[0]==='portfolio';
 const references=search.getAll('reference').map(assistantProjectReference);
 if(references.length<(portfolio?2:1)||references.length>(portfolio?6:1)||references.some(reference=>!reference)
   ||new Set(references.map(reference=>reference?.toLowerCase())).size!==references.length)
  return response(400,'Indiquez des références projet valides et distinctes.');
 try{
  const {orgId}=await params;
  const context=await getUiContext(orgId);
  if(!context)return response(401,'Connexion requise.');
  const tenant=context.tenants.find(row=>row.id===orgId||row.slug===orgId);
  if(!tenant||!context.allowedModules.includes('projects')||!context.allowedModules.includes('documents')){
   return response(403,'La lecture de ce projet n’est pas autorisée.');
  }
  const db=await createClient();
  const qualityReadable=context.allowedModules.includes('quality');
  const projects=await Promise.all((references as string[]).map(async reference=>{
   const projectId=assistantProjectId(reference);
   const {data:project,error}=await db.from('project_projects').select('id,code,name,start_date,end_date').eq('organization_id',tenant.id)
    .eq(projectId?'id':'code',projectId??reference).is('archived_at',null).maybeSingle();
   if(error)throw error;
   if(!project)return 'missing' as const;
   const detail=await db.rpc('p6_project_record_detail' as never,{p_tenant:tenant.id,p_project:project.id} as never);
   const failure=qualityProjectProjectionFailure(detail.error,detail.data);
   if(failure==='QUALITY_PROJECT_DENIED')return 'denied' as const;
   if(failure==='QUALITY_PROJECT_PROJECTION_MISSING')return assistantProjectDirectoryFacts(project,qualityReadable);
   if(failure)throw Error(failure);
   return assistantProjectFacts(detail.data,project,qualityReadable);
  }));
  const available=projects.filter((project):project is AssistantProjectFacts=>typeof project!=='string');
  if(available.length!==projects.length){
   if(portfolio||projects.includes('denied'))return response(403,'La lecture de ce périmètre projet n’est pas autorisée.');
   return response(404,'Cette référence ne figure pas parmi les projets accessibles de l’organisation.');
  }
  if(!portfolio)return projectResponse(available[0]);
  const evidence=assistantPortfolioEvidence(available);
  if(!evidence)return response(400,'Plusieurs références désignent le même projet.');
  return NextResponse.json({portfolio:evidence,engineConfigured:false,engineBlocker:inferenceBlocker()},{headers});
 }catch(error){
  if(error instanceof Error&&error.message==='TENANT_DENIED')return response(403,'Organisation inaccessible.');
  return response(503,'Les sources du dossier Projet sont indisponibles.');
 }
}

export async function POST(request: Request, context: { params: Promise<{ orgId: string }> }) {
 const failure = (status: number, error: string) => NextResponse.json({error},{status,headers});
 if (!sameOriginBusinessRequest(request)) return failure(403, 'ORIGIN_DENIED');
 const body = await pulseBoundedJson(request.body, 12_288).catch(() => null);
 if (!body || typeof body !== 'object' || Array.isArray(body)) return failure(400, 'INVALID_REQUEST');
 const { provider, consent, ...fields } = body as Record<string, unknown>;
 const input = pulseProjectInput(fields);
 if (provider !== undefined && provider !== 'openai' && provider !== 'anthropic' && provider !== 'google')
  return failure(400, 'INVALID_REQUEST');
 if (provider !== undefined && consent !== true) return failure(409, 'PULSE_PROVIDER_CONSENT_REQUIRED');
 if (provider === undefined && consent !== undefined) return failure(400, 'INVALID_REQUEST');
 if (!input) return failure(400, 'INVALID_REQUEST');

 const sourceUrl = new URL(request.url);
 sourceUrl.search='';
 sourceUrl.searchParams.set('reference', input.projectId);
 const source = await GET(new Request(sourceUrl), context);
 if (!source.ok) return failure(source.status, 'PROJECT_SOURCE_UNAVAILABLE');
 const { facts } = await source.json() as { facts: AssistantProjectFacts };
 if (facts.projectId !== input.projectId || facts.code !== input.expectedCode) return failure(409, 'PROJECT_SOURCE_MISMATCH');

 if (provider !== undefined) {
  const { executePulseByok, pulseByokFailure } = await import('@/lib/server/pulseByokRuntime');
  try {
   const { orgId } = await context.params;
   const access = await getUiContext(orgId);
   const tenant = access?.tenants.find(row => row.id === orgId || row.slug === orgId);
   if (!tenant || !access?.allowedModules.includes('ai')) return failure(403, 'PULSE_BYOK_FORBIDDEN');
   const answer = await executePulseByok(tenant.id, { provider, question: input.question, language: input.language }, facts);
   return NextResponse.json({ ...answer, source: { projectId: facts.projectId, code: facts.code } }, { headers });
  } catch (error) {
   const outcome = pulseByokFailure(error);
   return failure(outcome.status, outcome.code);
  }
 }
 return failure(503, inferenceBlocker());
}
