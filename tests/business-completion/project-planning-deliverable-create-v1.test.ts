import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import {createPlanningRecord,parsePlanningRecord,planningDateOutsideProject,planningDeliverableChangeSource,planningDeliverableCreation,planningDeliverableDraft,planningDeliverableDraftIssue,planningDeliverableReceipt,isPlanningDeliverableCode,PlanningRecordError} from '../../src/lib/projects/planningRecord.ts';
import {projectDeliverableQualityHref,projectDeliverableReturnHref,projectDetailQuery,readProjectDeliverableSelection,resolveProjectDeliverable} from '../../src/lib/projects/projectDetailNavigation.ts';
import {qualityDeliveryControlHref,qualityDeliveryControlReturnHref} from '../../src/lib/projects/qualityDeliverableNavigation.ts';

const tenant='10000000-0000-4000-8000-000000000001';
const project='20000000-0000-4000-8000-000000000001';
const other='20000000-0000-4000-8000-000000000002';
const task='30000000-0000-4000-8000-000000000001';
const milestone='40000000-0000-4000-8000-000000000001';
const recordId='50000000-0000-4000-8000-000000000001';
const owner='60000000-0000-4000-8000-000000000001';
const origin={orgId:'qa',id:project};
const endpoint='/api/organizations/qa/projects/'+project+'/mutations';
const choice={id:task,name:'Éprouver le processus',due_date:'2026-11-21',assignee_employee_id:owner};
const gate={id:milestone,name:'Démonstration',planned_date:'2026-11-23',forecast_date:'2026-11-25'};
const person={id:owner,name:'Ressource de recette'};
const refs={tasks:[choice],milestones:[gate],people:[person],canSave:true};
const draft={...planningDeliverableDraft(refs.tasks,refs.milestones,refs.people,task,milestone),name:'Procès-verbal',acceptance_criteria:'Contrôle et décision tracés'};
const body=parsePlanningRecord({table:'project_deliverables',recordId,patch:{...draft,code:'DEL-2026-007'}});
const autoBody=planningDeliverableCreation(recordId,draft);

test('a planning creation defaults the selected source, but refuses missing rights or forged references',()=>{
 const linkedTask=planningDeliverableDraft(refs.tasks,refs.milestones,refs.people,task);
 assert.equal(linkedTask.task_id,task);
 assert.equal(linkedTask.owner_employee_id,owner);
 assert.equal(linkedTask.planned_date,'2026-11-21');
 const linkedGate=planningDeliverableDraft(refs.tasks,refs.milestones,refs.people,undefined,milestone);
 assert.equal(linkedGate.milestone_id,milestone);
 assert.equal(linkedGate.planned_date,'2026-11-25');
 assert.equal(planningDeliverableDraftIssue(draft,{...refs,initialTaskId:task,initialMilestoneId:milestone}),undefined);
 assert.equal(planningDeliverableDraftIssue(draft,{...refs,canSave:false}),'PLANNING_CREATE_DENIED');
 assert.equal(planningDeliverableDraftIssue({...draft,task_id:other},refs),'PLANNING_REFERENCE_SCOPE_MISMATCH');
 assert.equal(planningDeliverableDraftIssue({...draft,milestone_id:''},{...refs,initialMilestoneId:milestone}),'PLANNING_REFERENCE_SCOPE_MISMATCH');
 assert.equal(planningDeliverableDraftIssue(draft,{...refs,people:[]}),'PLANNING_OWNER_SCOPE_MISMATCH');
 assert.equal(planningDeliverableDraftIssue({...draft,acceptance_criteria:''},refs),'ACCEPTANCE_CRITERIA_REQUIRED');
});

test('choosing task and milestone in either order derives the same date and owner until edited',()=>{
 const blank=planningDeliverableDraft(refs.tasks,refs.milestones,refs.people);
 const viaTask=planningDeliverableChangeSource(blank,{task_id:task},refs,{});
 const viaGate=planningDeliverableChangeSource(blank,{milestone_id:milestone},refs,{});
 assert.deepEqual(
  planningDeliverableChangeSource(viaTask,{milestone_id:milestone},refs,{}),
  planningDeliverableChangeSource(viaGate,{task_id:task},refs,{}),
 );
 const linked=planningDeliverableChangeSource(viaTask,{milestone_id:milestone},refs,{});
 const backToTask=planningDeliverableChangeSource(linked,{milestone_id:''},refs,{});
 assert.equal(linked.planned_date,'2026-11-25');
 assert.equal(backToTask.planned_date,'2026-11-21');
 assert.equal(linked.owner_employee_id,owner);
 const manual={...viaGate,name:'Dossier',planned_date:'2026-11-20',owner_employee_id:''};
 const own=planningDeliverableChangeSource(manual,{task_id:task},refs,{planned_date:true,owner_employee_id:true});
 assert.equal(own.planned_date,'2026-11-20');
 assert.equal(own.owner_employee_id,'');
 assert.equal(own.name,'Dossier');
 const cleared={...draft,planned_date:''};
 const removed=planningDeliverableChangeSource(cleared,{milestone_id:''},refs,{planned_date:true});
 assert.equal(removed.planned_date,'');
 assert.equal(removed.milestone_id,'');
 assert.equal(planningDeliverableDraftIssue(removed,refs),'INVALID_PLANNING_DATE');
 const invalidForecast=planningDeliverableDraft(refs.tasks,[{...gate,forecast_date:'2026-02-30'}],refs.people,task,milestone);
 assert.equal(invalidForecast.planned_date,'2026-11-23');
});

test('disappeared or ambiguous references cannot submit a draft or supply defaults',()=>{
 assert.equal(planningDeliverableDraftIssue(draft,{...refs,tasks:[]}),'PLANNING_REFERENCE_SCOPE_MISMATCH');
 assert.equal(planningDeliverableDraftIssue(draft,{...refs,tasks:[choice,choice]}),'PLANNING_REFERENCE_SCOPE_MISMATCH');
 assert.equal(planningDeliverableDraftIssue(draft,{...refs,milestones:[gate,gate]}),'PLANNING_REFERENCE_SCOPE_MISMATCH');
 assert.equal(planningDeliverableDraftIssue(draft,{...refs,people:[person,person]}),'PLANNING_OWNER_SCOPE_MISMATCH');
 const ambiguousSelection=planningDeliverableChangeSource(draft,{milestone_id:milestone},{...refs,milestones:[gate,gate]},{});
 assert.equal(planningDeliverableDraftIssue(ambiguousSelection,{...refs,milestones:[gate,gate]}),'PLANNING_REFERENCE_SCOPE_MISMATCH');
 const ambiguous=planningDeliverableDraft(refs.tasks,[gate,gate],refs.people,task,milestone);
 assert.equal(ambiguous.milestone_id,'');
 assert.equal(ambiguous.planned_date,'2026-11-21');
});

type Row=Record<string,unknown>;
type Read={table:string;scope:Row};

function mockRoute(options:{archivedTask?:boolean;archivedMilestone?:boolean;archivedProject?:boolean;wrongTenant?:boolean;wrongProject?:boolean;denied?:boolean;concurrent?:boolean;badNumber?:boolean}={}){
 const path='src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts';
 const source=readFileSync(path,'utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 class AuthorizationError extends Error{code='DENIED';status=403;}
 const state={
  project_projects:[{id:project,organization_id:tenant,start_date:'2026-11-01',end_date:'2026-11-30',archived_at:options.archivedProject?'2026-11-02':null}],
  project_tasks:[{id:task,organization_id:options.wrongTenant?other:tenant,project_id:options.wrongProject?other:project,archived_at:options.archivedTask?'2026-11-02':null}],
  project_milestones:[{id:milestone,organization_id:tenant,project_id:project,archived_at:options.archivedMilestone?'2026-11-02':null}],
  hr_employees:[{id:owner,organization_id:tenant,is_active:true}],
  project_deliverables:[] as Row[],
 };
 const reads:Read[]=[], inserts:Row[]=[], allocations:Row[]=[];
 const code=`ATLAS-LIV-${new Date().getFullYear()}-000008`;
 function from(table:keyof typeof state){
  const scope:Row={};
  const query={eq(key:string,value:unknown){scope[key]=value;return query;},
   is(key:string,value:unknown){scope[key]=value;return query;},
   select(){return query;},
   async maybeSingle(){reads.push({table,scope:{...scope}});return {data:(state[table] as Row[]).find(row=>Object.entries(scope).every(([key,value])=>row[key]===value))??null,error:null};},
   insert(row:Row){inserts.push(row);return {select:()=>({single:async()=>{
    (state[table] as Row[]).push({...row,archived_at:null});
    return options.concurrent?{data:null,error:{code:'23505'}}:{data:{id:row.id,code:row.code},error:null};
   }})};},
  };
  return query;
 }
 const mocks:Record<string,unknown>={
  'next/server':{NextResponse:Response}, '@/lib/supabase/server':{createClient:async()=>({from,rpc:async(name:string,args:Row)=>{
   assert.equal(name,'next_project_code');allocations.push(args);
   return {data:options.badNumber?'ATLAS-LIV-2020-1':code,error:null};
  }})},
  '@/lib/server/authorization/projectEditAccess':{requireProjectEditAccess:async(orgId:string,id:string)=>{
   if(options.denied||orgId!==origin.orgId||id!==project)throw new AuthorizationError();
   return {organizationId:tenant};
  }},
  '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:AuthorizationError},
  '@/lib/projects/planningRecord':{parsePlanningRecord,planningDateOutsideProject,planningDeliverableReceipt,isPlanningDeliverableCode},
  '@/lib/business/requestSecurity':{sameOriginBusinessRequest:()=>true},
 };
 const output:Record<string,unknown>={};
 new Function('require','exports',compiled)((name:string)=>mocks[name]??{},output);
 const POST=output.POST as (request:Request,context:{params:Promise<typeof origin>})=>Promise<Response>;
 const send=(payload=body)=>POST(new Request('http://localhost'+endpoint,{method:'POST',body:JSON.stringify(payload)}),{params:Promise.resolve(origin)});
 return {send,state,reads,inserts,allocations,code};
}

test('POST guards tenant, project and archive state before creating a deliverable',async()=>{
 for(const options of [{archivedTask:true},{archivedMilestone:true},{wrongProject:true},{wrongTenant:true},{denied:true}]){
  const route=mockRoute(options);
  const response=await route.send();
  assert.equal(response.status,options.denied?403:400);
  assert.deepEqual(route.inserts,[]);
  if(!options.denied)assert.deepEqual(route.reads.find(r=>r.table==='project_tasks')?.scope,{id:task,organization_id:tenant,project_id:project,archived_at:null});
 }
 const route=mockRoute();
 const outside=parsePlanningRecord({...body,patch:{...body.patch,planned_date:'2026-12-01'}});
 assert.equal((await route.send(outside)).status,400);
 assert.deepEqual(route.inserts,[]);
});

test('a new delivery reference is allocated only after the server confirms Project WRITE and every planning reference',async()=>{
 for(const [options,status] of [[{denied:true},403],[{archivedProject:true},404],[{archivedTask:true},400],
  [{archivedMilestone:true},400],[{wrongProject:true},400],[{wrongTenant:true},400]] as const){
  const route=mockRoute(options);
  assert.equal((await route.send(autoBody)).status,status);
  assert.deepEqual(route.allocations,[]);
  assert.deepEqual(route.inserts,[]);
 }
 const route=mockRoute();
 assert.throws(()=>parsePlanningRecord({...autoBody,patch:{...autoBody.patch,task_id:null}}),/INVALID_PLANNING_REFERENCE/);
 assert.equal((await route.send({...autoBody,patch:{...autoBody.patch,planned_date:'2026-12-01'}})).status,400);
 assert.deepEqual(route.allocations,[]);
 assert.equal((await route.send(body)).status,200);
 assert.deepEqual(route.allocations,[]);
 const bad=mockRoute({badNumber:true});
 assert.equal((await bad.send(autoBody)).status,503);
 assert.deepEqual(bad.inserts,[]);
});

test('lost delivery acknowledgement recovers the same server reference without a second insert or allocation',async()=>{
 const route=mockRoute();
 let sends=0;
 async function request(_input:RequestInfo|URL,init?:RequestInit){
  const response=await route.send(JSON.parse(String(init?.body)));
  if(++sends===1)throw Error('transport disconnected after insert');
  return response;
 }
 await assert.rejects(createPlanningRecord('qa',project,autoBody,request),{code:'PLANNING_CREATE_UNCONFIRMED',uncertain:true});
 assert.deepEqual(route.allocations,[{target_organization_id:tenant,target_year:new Date().getFullYear(),code_prefix:'DEL'}]);
 assert.equal(route.inserts.length,1);
 const stored=route.state.project_deliverables[0];
 assert.equal(planningDeliverableReceipt(tenant,project,autoBody,stored),stored);
 assert.deepEqual(await createPlanningRecord('qa',project,autoBody,request),{recordId,code:route.code});
 assert.equal(route.inserts.length,1);assert.equal(route.allocations.length,1);
 assert.equal(planningDeliverableReceipt(tenant,project,autoBody,stored,route.code),stored);
 for(const invalid of [{...stored,code:'unknown'}, {...stored,project_id:other},{...stored,organization_id:other},
  {...stored,milestone_id:other},{...stored,task_id:other},{...stored,archived_at:'2026-11-15'},{...stored,id:other},null]){
  assert.equal(planningDeliverableReceipt(tenant,project,autoBody,invalid,route.code),null);
 }
 assert.equal((await route.send({...autoBody,patch:{...autoBody.patch,name:'Changed'}})).status,409);
 await assert.rejects(createPlanningRecord('qa',project,autoBody,async()=>Response.json({ok:true,recordId})),
  {code:'PLANNING_CREATE_UNCONFIRMED',uncertain:true});
});

test('an uncertain response can be retried with the same identity, and scope and planning links survive the read',async()=>{
 const route=mockRoute();
 let attempts=0;
 async function request(input:RequestInfo|URL,init?:RequestInit){
  assert.equal(input,endpoint);
  const response=await route.send(JSON.parse(String(init?.body)));
  attempts++;
  return attempts===1?Response.json({ok:true,recordId:other}):response;
 }
 await assert.rejects(createPlanningRecord('qa',project,body,request),{code:'PLANNING_CREATE_UNCONFIRMED'});
 assert.equal(route.inserts.length,1);
 assert.deepEqual(await createPlanningRecord('qa',project,body,request),{recordId});
 assert.equal(route.inserts.length,1);
 const persisted=route.state.project_deliverables[0];
 assert.equal(persisted.status,'planned');
 assert.equal(persisted.planned_date,'2026-11-25');
 assert.equal(persisted.task_id,task);
 assert.equal(persisted.milestone_id,milestone);
 const conflicting=parsePlanningRecord({...body,patch:{...body.patch,name:'Altered'}});
 const conflict=await route.send(conflicting);
 assert.equal(conflict.status,409);
 assert.deepEqual(await conflict.json(),{error:'PLANNING_IDEMPOTENCY_CONFLICT'});
 const corrupted=mockRoute({concurrent:true});
 assert.equal((await corrupted.send()).status,200);

 const scoped=new URLSearchParams({view:'architecture',planningTask:task,wbsView:'table',q:'Éprouver'});
 const opened=new URLSearchParams(projectDetailQuery(scoped,{projectDeliverable:recordId}));
 assert.equal(resolveProjectDeliverable(tenant,project,readProjectDeliverableSelection(opened).id,[persisted]),persisted);
 assert.equal(resolveProjectDeliverable(tenant,other,recordId,[persisted]),null);
 const qualityHref=projectDeliverableQualityHref('qa',persisted,opened,'architecture');
 assert.ok(qualityHref);
 const quality=new URL(qualityHref,'http://localhost').searchParams;
 const control=qualityDeliveryControlHref('qa',persisted,[persisted],quality);
 assert.ok(control);
 const controlReturn=qualityDeliveryControlReturnHref('qa',new URL(control,'http://localhost').searchParams);
 assert.ok(controlReturn);
 const back=projectDeliverableReturnHref('qa',tenant,persisted,{id:project},new URL(controlReturn,'http://localhost').searchParams);
 assert.ok(back);
 const final=new URL(back,'http://localhost').searchParams;
 assert.deepEqual(Object.fromEntries(final),Object.fromEntries(opened));
 assert.deepEqual(Object.fromEntries(new URLSearchParams(projectDetailQuery(final,{projectDeliverable:''}))),Object.fromEntries(scoped));
 const unrelated={...persisted,task_id:other};
 const refused=projectDeliverableReturnHref('qa',tenant,unrelated,{id:project},quality);
 assert.equal(new URL(refused!,'http://localhost').searchParams.get('view'),'quality');
 const fromGate=new URLSearchParams({view:'planning',planningMilestone:milestone,ganttScale:'month'});
 const gateHref=projectDeliverableQualityHref('qa',persisted,fromGate,'planning');
 const gateReturn=projectDeliverableReturnHref('qa',tenant,persisted,{id:project},new URL(gateHref!,'http://localhost').searchParams);
 assert.equal(new URL(gateReturn!,'http://localhost').searchParams.get('planningMilestone'),milestone);
});

test('an HTTP error preserves the established user message and a machine-readable reason',async()=>{
 await assert.rejects(createPlanningRecord('qa',project,body,async()=>Response.json({error:'PLANNING_DATE_OUTSIDE_PROJECT'},{status:400})),error=>
  error instanceof PlanningRecordError&&error.code==='PLANNING_DATE_OUTSIDE_PROJECT'&&error.message.includes('période du projet'));
});

test('network interruption and ambiguous receipts mark a retryable request without converting denials into success',async()=>{
 for(const request of [
  async()=>{throw Error('connection reset');},
  async()=>new Response(null,{status:503}),
  async()=>Response.json({ok:true,recordId:other}),
 ]){
  await assert.rejects(createPlanningRecord('qa',project,body,request),{code:'PLANNING_CREATE_UNCONFIRMED',uncertain:true});
 }
 await assert.rejects(createPlanningRecord('qa',project,body,async()=>Response.json({error:'PLANNING_CREATE_DENIED'},{status:403})),{
  code:'PLANNING_CREATE_DENIED',uncertain:false,
 });
});

test('both active planning sources mount the guarded creation, and an authoritative refetch opens its exact detail',()=>{
 const page=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 const form=readFileSync('src/components/projects/ProjectDeliverableCreateForm.tsx','utf8');
 assert.match(page,/canCreatePlanningDeliverable=canManage&&/);
 assert.match(page,/setDeliverableCreating\(\{taskId:String\(planningTask.id\)\}\)/);
 assert.match(page,/setDeliverableCreating\(\{milestoneId:String\(planningMilestone.id\)\}\)/);
 assert.match(page,/onSaved=\{createdDeliverable\}/);
 assert.match(page,/const createdDeliverable=\(recordId:string\)=>\{\s*if\(!projectPlanningTaskId\(recordId\)\)return;\s*replaceContext\(\{view:tab,\.\.\.clearProjectQualitySelection,projectDeliverable:recordId\}\);\s*void query.refetch\(\);/);
 assert.match(page,/resolveProjectDeliverable<AnyRow>\(data.organization.id,id,deliverableSelection.id,deliveryRegister\)/);
 assert.match(form,/planningDeliverableReceipt\(orgId,projectId,command,result\.data,attempt\.code\)/);
 assert.match(form,/if\(!stored\|\|!readAuthority\.current\)return false;\s*onSaved\(id\)/);
 assert.match(form,/onChange=\{task_id=>updateSource\(\{task_id\}\)\}/);
 assert.match(form,/onChange=\{milestone_id=>updateSource\(\{milestone_id\}\)\}/);
 assert.match(form,/overrides\.current\.planned_date=true/);
 assert.match(form,/overrides\.current\.owner_employee_id=true/);
 assert.match(form,/attemptChanged=!!unconfirmed/);
 assert.match(form,/attemptChanged\?'PLANNING_RESTORE_ATTEMPT'/);
 assert.match(form,/error instanceof PlanningRecordError&&error\.uncertain/);
 assert.match(form,/setDraft\(unconfirmed\.draft\)/);
 assert.doesNotMatch(form,/rpc\('next_project_code'/);
 const read= form.slice(form.indexOf('async function verifyAttempt('),form.indexOf('async function save('));
 assert.doesNotMatch(read,/createPlanningRecord\(/);
 assert.match(read,/\.eq\('organization_id',orgId\)\.eq\('project_id',projectId\)\.eq\('id',id\)\.is\('archived_at',null\)/);
 assert.match(form,/if\(awaitingRead\|\|!readAuthority\.current\)return/);
 assert.match(form,/if\(issue\|\|submissionInFlight.current\)return;\s*submissionInFlight.current=true;\s*setSaving\(true\);/);
 assert.match(form,/finally\{submissionInFlight.current=false;setSaving\(false\);\}/);
});
