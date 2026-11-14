import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { analyzePulseProject, localPulseModel, pulseBoundedJson, pulseProjectInput } from '../../src/lib/server/pulseProjectAnalysis.ts';
import {ambiguousPulseParameters,pulseDraftContextKey,pulseProjectReadFailure} from '../../src/lib/business/assistantPreparationContext.ts';
import * as projectFacts from '../../src/lib/business/assistantProjectFacts.ts';

const input = { reference: 'TEST-1', question: 'Explain my project', language: 'EN' as const };
const facts = { projectId: 'fixture', code: 'TEST-1', name: 'Fixture',
 startDate: null, endDate: null, tasks: 0, risks: null, actions: null, qualityReadable: false, coverage: 'dossier' as const };

test('Pulse configuration is explicitly opt-in and refuses cloud or remote model references', () => {
 assert.equal(localPulseModel(undefined, 'llama3.2:3b'), null);
 assert.equal(localPulseModel('1', 'model:cloud'), null);
 assert.equal(localPulseModel('1', 'https://example.org/model'), null);
 assert.equal(localPulseModel('1', 'llama3.2:3b'), 'llama3.2:3b');
});

test('Pulse accepts only a bounded question, project reference and supported locale', async () => {
 assert.deepEqual(pulseProjectInput(input), input);
 assert.equal(pulseProjectInput({ ...input, facts }), null);
 assert.equal(pulseProjectInput({ ...input, reference: '../another-project' }), null);
 assert.equal(pulseProjectInput({ ...input, question: 'x'.repeat(2001) }), null);
 await assert.rejects(pulseBoundedJson(new Response('x'.repeat(20)).body, 10), /BODY_TOO_LARGE/);
});

test('Pulse sends only factual data to loopback, with no tools, and validates the structured response', async () => {
 const output = { analysis: 'Fixture answer', recommendations: [], proposedActions: ['Review the source'] };
 const fixture = async (url: unknown, options?: RequestInit) => {
  assert.equal(url, 'http://127.0.0.1:11434/api/chat');
  assert.equal(options?.redirect, 'error');
  const body = JSON.parse(String(options?.body));
  assert.equal(body.tools, undefined);
  assert.equal(body.stream, false);
  const payload = JSON.parse(body.messages[1].content);
  assert.equal(payload.facts.tasks, 0);
  assert.equal(payload.facts.risks, null);
  assert.equal(payload.facts.projectId, undefined);
  return Response.json({ done: true, message: { content: JSON.stringify(output) } });
 };
 assert.deepEqual(await analyzePulseProject('model:1', input, facts, new AbortController().signal, fixture), output);
 await assert.rejects(analyzePulseProject('model:1', input, facts, new AbortController().signal,
  async () => Response.json({ done: true, message: { content: '{"analysis":"x","recommendations":[],"proposedActions":[123]}' } })),
  /PULSE_ENGINE_RESPONSE/);
});

test('route resolves tenant, entitlements and the canonical project projection before inference', () => {
 const route = readFileSync('src/app/api/organizations/[orgId]/documents/assistant-project/route.ts', 'utf8');
 assert.match(route, /getUiContext\(orgId\)/);
 assert.match(route, /allowedModules.includes\('projects'\).*allowedModules.includes\('documents'\)/);
 assert.match(route, /eq\('organization_id',tenant.id\)/);
 const post = route.slice(route.indexOf('export async function POST'));
 assert.ok(post.indexOf('sameOriginBusinessRequest(request)') < post.indexOf('await GET('));
 assert.ok(post.indexOf('if (!source.ok)') < post.indexOf('await analyzePulseProject('));
 assert.doesNotMatch(route, /service_role|p6_business_command/);
});

test('Pulse keys drafts by the canonical tenant and business context and rejects ambiguous workspace links', () => {
 const context = {tenant:'tenant-a',domain:'hr',intent:'hr-absence',project:'',document:'',resource:'resource-a',
  absenceFrom:'2026-01-01',absenceTo:'2026-01-31',invalid:false};
 const key = pulseDraftContextKey(context);
 assert.equal(pulseDraftContextKey({...context}),key);
 for(const update of [
  {tenant:'tenant-b'},{resource:'resource-b'},{absenceFrom:'2026-01-02'},{absenceTo:'2026-02-01'},
  {intent:'hr-capacity'},{project:'PRJ-1'},{document:'DOC-1'},{invalid:true},
 ])assert.notEqual(pulseDraftContextKey({...context,...update}),key);
 assert.deepEqual(ambiguousPulseParameters(new URLSearchParams('assistant_domain=hr&assistant_domain=ged&other=1&other=2')),['assistant_domain']);
 assert.deepEqual(ambiguousPulseParameters(new URLSearchParams('assistant_project=A&assistant_project=B&assistant_review=open&assistant_review=open')),['assistant_project','assistant_review']);
 assert.deepEqual(ambiguousPulseParameters(new URLSearchParams('assistant_domain=hr&assistant_absence_from=2026-01-01')),[]);
 const page = readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(page,/ambiguousPulseParameters\(useSearchParams\(\)\)/);
 assert.match(page,/pulseDocumentSourceState\(\{ambiguous:ambiguousContext,tenantMatches:Boolean\(tenant\),loading:tenantLoading,/);
 assert.match(page,/updateWorkspace\(pulseWorkspaceDefaults\)/);
 assert.match(page,/tenant:tenant\?\.id[\s\S]*?document:documentQuery,resource,absenceFrom,absenceTo/);
});

test('Pulse distinguishes authentication, permission, missing reference and unavailable sources', () => {
 assert.deepEqual([401,403,404,503].map(pulseProjectReadFailure),['PROJECT_AUTH','PROJECT_DENIED','PROJECT_NOT_FOUND','PROJECT_SOURCES_UNAVAILABLE']);
 const page = readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(page,/if\(!response\.ok\)throw Error\(pulseProjectReadFailure\(response\.status\)\)/);
 assert.match(page,/projectErrorLabel\(projectFacts\.error\.message,copy\)/);
 assert.match(page,/projectFacts\.isSuccess&&!projectFacts\.isFetching/);
});

test('authorized Project GET reports only whether the local engine is configured and never calls it',async()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/documents/assistant-project/route.ts','utf8');
 const javascript=ts.transpileModule(route,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const project={id:'a1111111-1111-4111-8111-111111111111',code:'TEST-1',name:'Fixture',start_date:null,end_date:null};
 const filters:[string,unknown][]=[];
 const query={select:()=>query,eq:(key:string,value:unknown)=>{filters.push([key,value]);return query;},is:()=>query,maybeSingle:async()=>({data:project,error:null})};
 let userContext:{tenants:{id:string;slug:string}[];allowedModules:string[]}|null=null;
 let failure='QUALITY_PROJECT_PROJECTION_MISSING';
 let dbReads=0;
 const dependencies:Record<string,unknown>={
  'next/server':{NextResponse:Response},
  '@/lib/server/auth/uiContext':{getUiContext:async()=>userContext},
  '@/lib/supabase/server':{createClient:async()=>{dbReads++;return {from:()=>query,rpc:async()=>({data:null,error:null})};}},
  '@/lib/business/assistantProjectFacts':projectFacts,
  '@/lib/business/qualityRecords':{qualityProjectProjectionFailure:()=>failure},
  '@/lib/business/requestSecurity':{},
  '@/lib/server/pulseProjectAnalysis':{localPulseModel,analyzePulseProject:()=>assert.fail('GET must not call inference')},
 };
 const env={P6ONE_PULSE_LOCAL_ENABLED:'0',P6ONE_PULSE_LOCAL_MODEL:'fixture:local'};
 const exports={} as {GET:(request:Request,context:{params:Promise<{orgId:string}>})=>Promise<Response>};
 new Function('require','exports','process',javascript)((id:string)=>dependencies[id],exports,{env});
 const run=(orgId='tenant-a',reference='TEST-1')=>exports.GET(new Request('http://localhost/documents/assistant-project?reference='+reference),{params:Promise.resolve({orgId})});
 assert.equal((await run()).status,401);
 userContext={tenants:[{id:'id-a',slug:'tenant-a'}],allowedModules:['documents','projects']};
 assert.equal((await run('foreign')).status,403);
 assert.equal(dbReads,0);
 failure='QUALITY_PROJECT_DENIED';
 const denied=await run();
 assert.equal(denied.status,403);
 assert.equal('engineConfigured' in await denied.json(),false);
 failure='QUALITY_PROJECT_PROJECTION_MISSING';
 const disabled=await run();
 assert.equal(disabled.headers.get('cache-control'),'private, no-store');
 assert.equal(disabled.headers.get('vary'),'Cookie');
 assert.deepEqual(filters.slice(-2),[['organization_id','id-a'],['code','TEST-1']]);
 assert.equal((await run('tenant-a',project.id.toUpperCase())).status,200);
 assert.deepEqual(filters.slice(-2),[['organization_id','id-a'],['id',project.id]]);
 assert.deepEqual(await disabled.json(),{facts:projectFacts.assistantProjectDirectoryFacts(project,false),engineConfigured:false});
 env.P6ONE_PULSE_LOCAL_ENABLED='1';
 assert.deepEqual(await (await run()).json(),{facts:projectFacts.assistantProjectDirectoryFacts(project,false),engineConfigured:true});
 env.P6ONE_PULSE_LOCAL_MODEL='fixture:cloud';
 assert.equal((await (await run()).json()).engineConfigured,false);
});

test('Pulse keeps authorized sources available while a missing or unknown engine prevents sending the question',()=>{
 const page=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(page,/typeof result\.engineConfigured==='boolean'\?result\.engineConfigured:null/);
 assert.match(page,/engineConfigured===true\?<ProjectPulseAnalysis/);
 assert.match(page,/engineConfigured===false\?copy\.engineSetup:copy\.engineStatusUnknown/);
 assert.match(page,/const checkEngine=\(\)=>\{void projectFacts\.refetch\(\);\}/);
 assert.match(page,/error==='PULSE_NOT_CONFIGURED'\?<P6CoverageNotice/);
 assert.match(page,/analysisUnavailable:'Analyse Pulse indisponible'/);
 assert.match(page,/analysisUnavailable:'Pulse analysis unavailable'/);
 assert.match(page,/const projectContextLinks=projectSource\?pulseProjectContextLinks/);
});
