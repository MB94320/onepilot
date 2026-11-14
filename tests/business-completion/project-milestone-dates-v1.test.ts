import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';
import * as contract from '../../src/lib/projects/projectMutationContract.ts';
import {planningDateOutsideProject,parsePlanningRecord,planningMilestoneDraftIssue,planningMilestoneCreation,planningMilestoneReceipt,createPlanningRecord,PlanningRecordError,type PlanningMilestoneDraft} from '../../src/lib/projects/planningRecord.ts';
import {isNewerPlanningVersion,planningMutationMatches,mutateProjectRecord,UnconfirmedPlanningMutation} from '../../src/lib/projects/projectMutations.ts';
import {sameOriginBusinessRequest} from '../../src/lib/business/requestSecurity.ts';

const tenant='10000000-0000-4000-8000-000000000001';
const project='20000000-0000-4000-8000-000000000001';
const record='30000000-0000-4000-8000-000000000001';
const version='2026-11-10T12:00:00.123456+00:00';
const nextVersion='2026-11-10T12:00:00.123457+00:00';
const window={start_date:'2026-11-09',end_date:'2026-11-20'};
const route=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts','utf8');
const compiled=ts.transpileModule(route,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;

test('planning fields reject impossible dates and preserve explicitly empty forecast and actual',()=>{
 const sanitize=(patch:Record<string,unknown>)=>contract.sanitizeProjectMutationPatch('project_milestones',patch);
 for(const invalid of [null,'',true,20261109,'2026-02-29','2026-11-31','2026-04-31','2026-11-10T12:30:00Z']){
  assert.deepEqual(sanitize({planned_date:invalid}),{ok:false,code:'INVALID_MILESTONE_DATE'});
 }
 assert.equal(sanitize({forecast_date:'2026-02-30'}).ok,false);
 assert.equal(sanitize({actual_date:'2026-02-30'}).ok,false);
 assert.deepEqual(sanitize({forecast_date:null,actual_date:null}),{ok:true,patch:{forecast_date:null,actual_date:null}});
 assert.equal(sanitize({planned_date:'2028-02-29'}).ok,true);
 assert.equal(planningDateOutsideProject('2026-11-09',window),false);
 assert.equal(planningDateOutsideProject('2026-11-20',window),false);
 assert.equal(planningDateOutsideProject('2026-11-21',{start_date:window.start_date}),false);
 assert.equal(planningDateOutsideProject('2026-11-08',{end_date:window.end_date}),false);
});

type Scenario={name:string;patch:Record<string,unknown>;status:number;code?:string;denied?:boolean;hidden?:boolean;projectUnavailable?:boolean;projectMissing?:boolean;version?:string|null;concurrency?:'changed'|'trigger'};
const scenarios:Scenario[]=[
 {name:'start inclusive',patch:{planned_date:'2026-11-09'},status:200},
 {name:'end inclusive',patch:{planned_date:'2026-11-20'},status:200},
 {name:'late forecast and actual',patch:{forecast_date:'2026-11-21',actual_date:'2026-11-23'},status:200},
 {name:'clear forecast',patch:{forecast_date:null},status:200},
 {name:'unrelated edit',patch:{description:'Updated milestone description'},status:200},
 {name:'planned out of bounds early',patch:{planned_date:'2026-11-08'},status:400,code:'PLANNING_DATE_OUTSIDE_PROJECT'},
 {name:'planned out of bounds late',patch:{planned_date:'2026-11-21'},status:400,code:'PLANNING_DATE_OUTSIDE_PROJECT'},
 {name:'invalid planned date',patch:{planned_date:'2026-11-31'},status:400,code:'INVALID_MILESTONE_DATE'},
 {name:'write denied',patch:{planned_date:'2026-11-13'},status:403,code:'GRANT_DENIED',denied:true},
 {name:'no version',patch:{forecast_date:null},status:400,code:'MILESTONE_VERSION_REQUIRED',version:null},
 {name:'invalid version',patch:{forecast_date:null},status:400,code:'MILESTONE_VERSION_REQUIRED',version:'today'},
 {name:'CAS conflict',patch:{actual_date:null},status:409,code:'MILESTONE_VERSION_CONFLICT',concurrency:'changed'},
 {name:'nonmonotonic trigger reply',patch:{actual_date:null},status:503,code:'MILESTONE_UPDATE_UNCONFIRMED',concurrency:'trigger'},
 {name:'milestone hidden',patch:{planned_date:'2026-11-13'},status:404,code:'PROJECT_MUTATION_RESOURCE_NOT_FOUND',hidden:true},
 {name:'project missing',patch:{planned_date:'2026-11-13'},status:404,code:'PROJECT_NOT_FOUND',projectMissing:true},
 {name:'project reference read unavailable',patch:{planned_date:'2026-11-13'},status:503,code:'PROJECT_MUTATION_LOOKUP_FAILED',projectUnavailable:true},
];

test('PATCH verifies project bounds under the exact tenant/project after permission and leaves other facts writable',async()=>{
 class AuthorizationError extends Error{code='GRANT_DENIED';status=403;}
 for(const scenario of scenarios){
  const reads:{table:string;where:Record<string,unknown>}[]=[];
  const writes:{patch:Record<string,unknown>;where:Record<string,unknown>}[]=[];
  const deps:Record<string,unknown>={
   'next/server':{NextResponse:Response},
   '@/lib/projects/projectMutationContract':contract,
   '@/lib/projects/planningRecord':{planningDateOutsideProject},
   '@/lib/projects/projectMutations':{isNewerPlanningVersion},
   '@/lib/business/requestSecurity':{sameOriginBusinessRequest},
   '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:AuthorizationError},
   '@/lib/server/authorization/projectEditAccess':{requireProjectEditAccess:async(orgId:string,id:string)=>{
    if(scenario.denied||orgId!=='asteria'||id!==project)throw new AuthorizationError();
    return {organizationId:tenant};
   }},
   '@/lib/supabase/server':{createClient:async()=>({from(table:string){
    const where:Record<string,unknown>={};
    let patch:Record<string,unknown>|undefined;
    const query={
     select(){return query;},
     eq(key:string,value:unknown){where[key]=value;return query;},
     is(key:string,value:unknown){where[key]=value;return query;},
     update(body:Record<string,unknown>){patch=body;return query;},
     async maybeSingle(){
      if(patch){writes.push({patch,where:{...where}});return {data:scenario.concurrency==='changed'?null:{id:record,updated_at:scenario.concurrency==='trigger'?version:nextVersion},error:null};}
      reads.push({table,where:{...where}});
      if(table==='project_projects'){
       if(scenario.projectUnavailable)return {data:null,error:{code:'PGRST'}};
       return {data:scenario.projectMissing?null:{id:project,...window},error:null};
      }
      return {data:scenario.hidden?null:{id:record},error:null};
     },
    };
    return query;
   }})},
  };
  const output:Record<string,unknown>={};
  new Function('require','exports',compiled)((name:string)=>deps[name]??{},output);
  const handler=output.PATCH as typeof import('../../src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts').PATCH;
  const request=new Request('http://localhost/api/organizations/asteria/projects/'+project+'/mutations',{
   method:'PATCH',headers:{Origin:'http://localhost','Content-Type':'application/json'},body:JSON.stringify({
    table:'project_milestones',operation:'modify',recordId:record,patch:scenario.patch,expectedUpdatedAt:scenario.version===undefined?version:scenario.version,
   }),
  });
  const response=await handler(request,{params:Promise.resolve({orgId:'asteria',id:project})});
  assert.equal(response.status,scenario.status,scenario.name);
  if(scenario.code)assert.equal((await response.json()).error,scenario.code,scenario.name);
  const milestoneRead=reads.find(read=>read.table==='project_milestones');
  const projectRead=reads.find(read=>read.table==='project_projects');
  if(!scenario.denied&&!['INVALID_MILESTONE_DATE','MILESTONE_VERSION_REQUIRED'].includes(scenario.code??''))
   assert.deepEqual(milestoneRead?.where,{id:record,organization_id:tenant,project_id:project,archived_at:null});
  else assert.equal(milestoneRead,undefined);
  if(scenario.patch.planned_date&&!scenario.denied&&!scenario.hidden&&scenario.code!=='INVALID_MILESTONE_DATE')
   assert.deepEqual(projectRead?.where,{id:project,organization_id:tenant});
  else assert.equal(projectRead,undefined);
  assert.equal(writes.length,scenario.status===200||scenario.concurrency?1:0);
  if(writes.length){
   assert.deepEqual(writes[0].where,{id:record,organization_id:tenant,project_id:project,archived_at:null,updated_at:version});
   assert.equal(isNewerPlanningVersion(writes[0].patch.updated_at,version),true);
   for(const [key,value] of Object.entries(scenario.patch))assert.equal(writes[0].patch[key],value);
  }
 }
});

test('a milestone edit requires its exact fresh Project row after a valid or uncertain acknowledgement',async()=>{
 const attempt={organizationId:tenant,projectId:project,recordId:record,previousUpdatedAt:version,patch:{forecast_date:null,actual_date:'2026-11-23'}};
 const fresh={...attempt.patch,id:record,organization_id:tenant,project_id:project,archived_at:null,updated_at:nextVersion};
 assert.equal(planningMutationMatches(attempt,fresh),true);
 for(const row of [null,{...fresh,id:tenant},{...fresh,project_id:tenant},{...fresh,organization_id:project},{...fresh,archived_at:'2026-11-20'},
  {...fresh,updated_at:version},{...fresh,forecast_date:'2026-11-20'},{...fresh,actual_date:'2026-11-24'}]){
  assert.equal(planningMutationMatches(attempt,row),false);
 }
 const input={orgId:tenant,projectId:project,recordId:record,table:'project_milestones',operation:'modify',patch:attempt.patch,expectedUpdatedAt:version} as const;
 const originalFetch=globalThis.fetch;
 try{
  globalThis.fetch=async()=>Response.json({ok:true,recordId:record,operation:'modify'});
  await mutateProjectRecord(input);
  for(const response of [Response.json({ok:true,recordId:project,operation:'modify'}),Response.json({error:'MILESTONE_UPDATE_UNCONFIRMED'},{status:503})]){
   globalThis.fetch=async()=>response;
   await assert.rejects(mutateProjectRecord(input),UnconfirmedPlanningMutation);
  }
  globalThis.fetch=async()=>{throw Error('network');};
  await assert.rejects(mutateProjectRecord(input),/MILESTONE_UPDATE_UNCONFIRMED/);
  globalThis.fetch=async()=>Response.json({error:'MILESTONE_VERSION_CONFLICT'},{status:409});
  await assert.rejects(mutateProjectRecord(input),/MILESTONE_VERSION_CONFLICT/);
 }finally{globalThis.fetch=originalFetch;}
});

test('Project 360 milestone creation bounds the draft and confirms only the exact stored row',async()=>{
 const draft:PlanningMilestoneDraft={name:' Release gate ',description:'Launch readiness',owner_employee_id:'',planned_date:'2026-11-14',forecast_date:'2026-11-26',critical:true};
 assert.equal(planningMilestoneDraftIssue(draft,window,[],true),undefined);
 assert.equal(planningMilestoneDraftIssue(draft,window,[],false),'PLANNING_CREATE_DENIED');
 assert.equal(planningMilestoneDraftIssue({...draft,planned_date:'2026-11-21'},window,[],true),'PLANNING_DATE_OUTSIDE_PROJECT');
 assert.equal(planningMilestoneDraftIssue({...draft,forecast_date:'2026-11-31'},window,[],true),'INVALID_PLANNING_DATE');
 assert.equal(planningMilestoneDraftIssue({...draft,owner_employee_id:tenant},window,[{id:tenant},{id:tenant}],true),'PLANNING_OWNER_SCOPE_MISMATCH');
 const command=planningMilestoneCreation(record,'J-2026-0012',draft);
 assert.deepEqual(command.patch,{...draft,name:'Release gate',owner_employee_id:null,milestone_type:'delivery',code:'J-2026-0012'});
 const stored={...command.patch,id:record,organization_id:tenant,project_id:project,status:'planned',archived_at:null};
 assert.equal(planningMilestoneReceipt(tenant,project,command,stored),stored);
 for(const row of [null,{...stored,id:tenant},{...stored,organization_id:project},{...stored,project_id:tenant},
  {...stored,archived_at:'2026-11-14'},{...stored,planned_date:'2026-11-17'},{...stored,critical:false}]){
  assert.equal(planningMilestoneReceipt(tenant,project,command,row),null);
 }
 const calls:{url:string;body:unknown}[]=[];
 let shouldTimeout=true;
 const request:typeof fetch=async(url,options)=>{
  calls.push({url:String(url),body:JSON.parse(String(options?.body))});
  if(shouldTimeout){shouldTimeout=false;throw Error('response lost');}
  return Response.json({ok:true,recordId:record});
 };
 await assert.rejects(createPlanningRecord(tenant,project,command,request),error=>error instanceof PlanningRecordError&&error.uncertain);
 assert.deepEqual(await createPlanningRecord(tenant,project,command,request),{recordId:record});
 assert.deepEqual(calls[1],calls[0]);
 await assert.rejects(createPlanningRecord(tenant,project,command,async()=>new Response(null,{status:408})),error=>error instanceof PlanningRecordError&&error.uncertain);
});

test('the active planning POST reserves one stored identity and rejects Project violations before writing',async()=>{
 const draft:PlanningMilestoneDraft={name:'Release gate',description:'',owner_employee_id:'',planned_date:'2026-11-14',forecast_date:'',critical:false};
 const command=planningMilestoneCreation(record,'J-2026-0012',draft);
 const stored={...command.patch,id:record,organization_id:tenant,project_id:project,status:'planned',archived_at:null};
 const writes:unknown[]=[];
 let live:Record<string,unknown>|null=null;
 class AuthorizationError extends Error{code='GRANT_DENIED';status=403;}
 const deps:Record<string,unknown>={
  'next/server':{NextResponse:Response},
  '@/lib/projects/planningRecord':{parsePlanningRecord,planningDateOutsideProject},
  '@/lib/business/requestSecurity':{sameOriginBusinessRequest},
  '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:AuthorizationError},
  '@/lib/server/authorization/projectEditAccess':{requireProjectEditAccess:async(org:string,id:string)=>{
   if(org!=='asteria'||id!==project)throw new AuthorizationError();return {organizationId:tenant};
  }},
  '@/lib/supabase/server':{createClient:async()=>({from(table:string){
   const scope:Record<string,unknown>={};
   const query={
    select(){return query;},eq(field:string,value:unknown){scope[field]=value;return query;},
    async maybeSingle(){
     assert.equal(scope.organization_id,tenant);
     if(table==='project_projects'){assert.equal(scope.id,project);return {data:{...window,id:project},error:null};}
     assert.equal(table,'project_milestones');assert.equal(scope.project_id,project);assert.equal(scope.id,record);
     return {data:live,error:null};
    },
    insert(payload:Record<string,unknown>){writes.push(payload);live=stored;return query;},
    async single(){return {data:{id:record},error:null};},
   };
   return query;
  }})},
 };
 const output:Record<string,unknown>={};
 new Function('require','exports',compiled)((key:string)=>deps[key]??{},output);
 const handler=output.POST as typeof import('../../src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts').POST;
 const run=(body:unknown,orgId='asteria')=>handler(new Request('http://localhost/api/organizations/'+orgId+'/projects/'+project+'/mutations',{
  method:'POST',headers:{Origin:'http://localhost','Content-Type':'application/json'},body:JSON.stringify(body),
 }),{params:Promise.resolve({orgId,id:project})});
 assert.equal((await run(command,'outside')).status,403);
 assert.equal((await run({...command,patch:{...command.patch,planned_date:'2026-11-21'}})).status,400);
 assert.equal(writes.length,0);
 assert.equal((await run(command)).status,200);
 assert.deepEqual(writes,[{...command.patch,id:record,organization_id:tenant,project_id:project,status:'planned'}]);
 assert.equal((await run(command)).status,200);
 assert.equal((await run({...command,patch:{...command.patch,name:'Changed'}})).status,409);
 assert.equal(writes.length,1);
});

test('the active Planning route mounts scoped milestone creation, opens its readback and preserves the current filters by default',()=>{
 const detail=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 const form=readFileSync('src/components/projects/ProjectMilestoneCreateForm.tsx','utf8');
 assert.match(detail,/canCreateMilestone=canReadMilestoneCreation&&canManage&&!project.archived_at/);
 assert.match(detail,/canReadMilestoneCreation=active\?\.id===data.organization.id/);
 assert.match(detail,/tab==='planning'&&milestoneCreating&&<ProjectMilestoneCreateForm/);
 assert.match(detail,/contextKey="project-360-milestones"/);
 assert.match(detail,/acceptVerifiedMilestone\(stored,true\)/);
 assert.match(detail,/if\(matchesScope\(stored\)\)[^\n]+planningMilestone:String\(stored.id\)/);
 assert.match(detail,/Clear filters and open this milestone/);
 assert.match(form,/inFlight.current=true;setSaving\(true\)/);
 assert.match(form,/rpc\('next_project_code'/);
 assert.match(form,/attempt\?\.record\?\?planningMilestoneCreation\(id,reference.current,draft\)/);
 assert.match(form,/disabled=\{saving\|\|Boolean\(attempt\)\}/);
 assert.match(form,/\.eq\('id',record\.recordId\)\.eq\('organization_id',organizationId\)\.eq\('project_id',projectId\)\.is\('archived_at',null\)/);
 assert.match(form,/if\(!row\|\|!readAuthority\.current\)return false/);
 assert.match(form,/Verify the saved milestone/);
 assert.match(form,/Vérifier le jalon enregistré/);
});

test('Project 360 mounts the same governed date contract in the milestone edit form',()=>{
 const detail=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 const form=readFileSync('src/components/projects/ProjectEntityForm.tsx','utf8');
 assert.match(detail,/projectWindow=\{entityEditing\.table==='project_milestones'\?\{start_date:project\.start_date,end_date:project\.end_date\}:undefined\}/);
 assert.match(form,/if\(table==='project_milestones'\)\{\s*const invalid=milestoneDateIssue\(patch\)/);
 assert.match(form,/planningDateOutsideProject\(patch\.planned_date,projectWindow\)/);
 assert.match(form,/required=\{table==='project_milestones'&&item\.key==='planned_date'&&Object\.hasOwn\(changes,item\.key\)\}/);
 assert.match(form,/The planned date must fall within the project dates/);
 assert.match(form,/Les dates prévisionnelle et réelle peuvent la dépasser/);
 assert.match(form,/versioned=table==='project_deliverables'\|\|table==='project_milestones'/);
 assert.match(form,/from\(table\).select\('\*'\)/);
 assert.match(form,/await verifyPlanningRecord\(unconfirmed\)/);
 assert.match(form,/Verify the stored milestone/);
 assert.match(form,/if\(inFlight.current\|\|unconfirmed\|\|versionConflict\)return/);
 assert.match(form,/if\(milestoneVersionError\)setVersionConflict\(true\)/);
 assert.match(form,/if\(table==='project_milestones'\)onVerifiedMilestone\?\.\(stored\)/);
 assert.match(detail,/onVerifiedMilestone=\{entityEditing\.table==='project_milestones'\?acceptVerifiedMilestone:undefined\}/);
 assert.match(detail,/stored.organization_id!==data.organization.id\|\|stored.project_id!==id\|\|stored.archived_at!==null/);
 assert.match(detail,/current\.milestones\.map\(\(item:AnyRow\)=>item\.id===recordId\?milestone:item\)/);
});
