import * as staffingTotals from '../../src/lib/projects/staffingCapacityTotals.ts';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import * as projectScope from '../../src/lib/projects/projectResourceScope.ts';
import * as staffingContract from '../../src/lib/projects/staffingContract.ts';
import * as requestSecurity from '../../src/lib/business/requestSecurity.ts';
import {resourcePagedCollection} from '../../src/lib/hr/resourcePagedCollection.ts';
import {projectStaffingCoverage} from '../../src/lib/projects/projectStaffingCoverage.ts';
import {ProjectStaffingReadError,projectStaffingReadCopy,readProjectStaffingResponse} from '../../src/lib/projects/projectStaffingRead.ts';

const projectId='c2900000-0000-4000-8000-000000000001';
const projection={project:{id:projectId,code:'ATLAS'},canWrite:false,tasks:[],people:[],assignments:[],needs:[],workload:null,workloadWarning:null};


const wbsId=(suffix:number)=>'c2900000-0000-4000-8000-'+String(suffix).padStart(12,'0');
const phase={id:wbsId(20),project_id:projectId,assignee_employee_id:null,start_date:'2026-11-10',due_date:'2026-11-20',status:'open',planned_hours:100};
const planned={...phase,id:wbsId(21),parent_task_id:phase.id,planned_hours:40,task_kind:'task'};
const pending={...planned,id:wbsId(22),planned_hours:60};
const otherRows=[
 {...planned,id:wbsId(23),status:'closed',planned_hours:1000},
 {...planned,id:wbsId(24),task_kind:'milestone',planned_hours:1000},
 {...planned,id:wbsId(25),archived_at:'2026-11-18',planned_hours:1000},
];
const staffing=[{task_id:planned.id,planned_hours:60,assignment_status:'active',start_date:'2026-11-10',end_date:'2026-11-20'},
 {task_id:pending.id,planned_hours:25,assignment_status:'confirmed',start_date:'2026-11-10',end_date:'2026-11-20'},
 {task_id:pending.id,planned_hours:50,assignment_status:'proposed',start_date:'2026-11-10',end_date:'2026-11-20'},
 {task_id:null,planned_hours:90,assignment_status:'active',start_date:'2026-11-10',end_date:'2026-11-20'},
 {task_id:phase.id,planned_hours:100,assignment_status:'planned',start_date:'2026-11-10',end_date:'2026-11-20'}];
const staffingPlan={available:true,reason:null,rows:[phase,planned,pending,...otherRows]};
const taskReferences=staffingPlan.rows.filter(row=>!('archived_at' in row)).map(({id})=>({id}));

test('staffing coverage matches hours to open WBS activities and caps excess on each task separately',()=>{
 const coverage=projectStaffingCoverage(staffingPlan,projectId,taskReferences,staffing);
 assert.deepEqual(coverage,{tasks:2,unknownTasks:0,plannedHours:100,coveredHours:65,remainingHours:35,understaffedTasks:1,coveragePercent:65});
 assert.deepEqual(projectStaffingCoverage(staffingPlan,projectId,taskReferences,[]),
  {tasks:2,unknownTasks:0,plannedHours:100,coveredHours:0,remainingHours:100,understaffedTasks:2,coveragePercent:0});
 assert.deepEqual(projectStaffingCoverage({...staffingPlan,rows:[]},projectId,[],staffing),
  {tasks:0,unknownTasks:0,plannedHours:0,coveredHours:0,remainingHours:0,understaffedTasks:0,coveragePercent:null});
});

test('staffing coverage distinguishes invalid periods, absent effort and unverified Project scope from zero',()=>{
 const unmeasured={...staffingPlan,rows:[phase,planned,{...pending,planned_hours:null},...otherRows]};
 for(const [source,assigned,plan] of [
  [unmeasured,staffing,null],
  [staffingPlan,[{...staffing[0],end_date:'2026-11-21'},...staffing.slice(1)],100],
  [staffingPlan,[{...staffing[0],planned_hours:-1},...staffing.slice(1)],100],
 ] as const){
  assert.deepEqual(projectStaffingCoverage(source,projectId,taskReferences,assigned),
   {tasks:2,unknownTasks:1,plannedHours:plan,coveredHours:null,remainingHours:null,understaffedTasks:null,coveragePercent:null});
 }
 assert.equal(projectStaffingCoverage({...staffingPlan,available:false},projectId,taskReferences,staffing),null);
 assert.equal(projectStaffingCoverage(staffingPlan,projectId,taskReferences.slice(0,2),staffing),null);
 assert.equal(projectStaffingCoverage({...staffingPlan,rows:[...staffingPlan.rows,planned]},projectId,taskReferences,staffing),null);
 assert.equal(projectStaffingCoverage({...staffingPlan,rows:[{...phase,project_id:wbsId(30)},...staffingPlan.rows.slice(1)]},projectId,taskReferences,staffing),null);
});

test('the active Project panel consumes only the scoped effort measure and keeps capacity independent',()=>{
 const file=readFileSync('src/components/projects/ProjectStaffingPanel.tsx','utf8');
 const route=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/staffing/route.ts','utf8');
 const source=readFileSync('src/lib/server/projects/resourceProjection.ts','utf8');
 assert.match(file,/coverage=assignmentsReady\?data\?\.workload\?\.staffingCoverage/);
 assert.match(file,/coverage\.unknownTasks>0/);
 assert.match(file,/capacity|Capacité sur l’horizon/);
 assert.doesNotMatch(file,/workload\.planned\s*\/|plannedWbs/);
 assert.match(route,/readProjectResourceProjection\(s\.db,s\.tenant\.id,s\.references\.project\.id,tasks,people,assignmentRows\)/);
 assert.ok(source.indexOf("p_module_key:'resources',p_permission_key:'READ'")<source.indexOf("db.from('project_tasks')"));
 assert.match(source,/staffingCoverage:projectStaffingCoverage\(taskPlans,projectId,tasks,staffingAssignments\)/);
});

test('Staffing differentiates unavailable Project references, needs, assignments, permission and not found',async()=>{
 for(const [error,status,state] of [
  ['GRANT_DENIED',403,'denied'],['AUTHORIZATION_BACKEND_ERROR',503,'authorization'],
  ['STAFFING_PROJECT_SOURCE_UNAVAILABLE',503,'project'],['STAFFING_ASSIGNMENTS_SOURCE_UNAVAILABLE',503,'assignments'],
  ['STAFFING_NEEDS_SOURCE_UNAVAILABLE',503,'needs'],['RESOURCE_NOT_FOUND',404,'missing'],
 ] as const){
  await assert.rejects(readProjectStaffingResponse(Response.json({error,message:'details 42703'}, {status}),projectId),failure=>{
   assert.ok(failure instanceof ProjectStaffingReadError);
   assert.equal(failure.state,state);
   const fr=projectStaffingReadCopy(failure,false),en=projectStaffingReadCopy(failure,true);
   assert.notEqual(fr.title,en.title);
   assert.notEqual(fr.description,en.description);
   assert.equal(fr.retry,'Relancer la lecture protégée');
   assert.equal(en.retry,'Retry protected read');
   assert.doesNotMatch(JSON.stringify({en,fr}),/42703|details/);
   return true;
  });
 }
});

test('a protected empty Staffing register is distinct from incomplete data or a different project',async()=>{
 assert.deepEqual(await readProjectStaffingResponse(Response.json(projection),projectId),projection);
 for(const [data,state] of [
  [{...projection,tasks:[null]},'project'],
  [{...projection,project:{id:'unrelated',code:'ATLAS'}},'project'],
  [{...projection,canWrite:null},'project'],
  [{...projection,assignments:undefined},'assignments'],
  [{...projection,assignments:[{id:'row'}]},'assignments'],
  [{...projection,needs:null},'needs'],
 ] as const){
  await assert.rejects(readProjectStaffingResponse(Response.json(data),projectId),error=>error instanceof ProjectStaffingReadError&&error.state===state);
 }
});


test('Staffing GET recalculates comparison only from a complete project and tenant register',async()=>{
 const source=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/staffing/route.ts','utf8');
 const compilerOptions={module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022};
 const {outputText}=ts.transpileModule(source,{compilerOptions});
 const tenant='tenant-a',orgId='asteria';
 const otherProject='c2900000-0000-4000-8000-000000000009';
 const needs=Array.from({length:501},(_,i)=>({id:'need-'+i,project_id:projectId,code:'NEED-'+i,title:'Open staffing need',staffing_status:'open'}));
 const reads:{table:string;from:number;to:number}[]=[];
 const capacityCalls:Record<string,unknown>[]=[];
 const workload={scope:'project_staffing',periodStart:'2027-03-01',periodEnd:'2027-03-05',status:'complete',assignedHours:7,undercoverageHours:5};
 const fullCapacity={periodStart:workload.periodStart,periodEnd:workload.periodEnd,status:workload.status,
  contractualHours:28,absenceHours:4,netHours:24,assignedHours:7,availableHours:17,undercoverageHours:5};
 let allowedModules=['projects'],simulated=false,capacity:unknown=workload;
 let scenario:'full'|'empty'|'partial'|'duplicate'|'foreign'|'scope-other'|'denied'|'skills-limit'='full';
 let compared=0;
 class AuthorizationError extends Error{
  readonly code:string;
  readonly status:number;
  constructor(code:string,status:number){super(code);this.code=code;this.status=status;}
 }
 const deps:Record<string,unknown>={
  'next/server':{NextResponse:Response},
  'next/headers':{cookies:async()=>({has:(name:string)=>name==='role-simulation'&&simulated})},
  '@/lib/server/auth/uiContext':{getUiContext:async()=>({tenants:[{id:tenant,slug:orgId}],allowedModules})},
  '@/lib/server/authorization/projectEditAccess':{requireProjectEditAccess:async()=>{throw new AuthorizationError('GRANT_DENIED',403);}},
  '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:AuthorizationError,ROLE_SIMULATION_COOKIE:'role-simulation'},
  '@/lib/projects/projectResourceScope':projectScope,
  '@/lib/projects/staffingCapacityTotals':staffingTotals,
  '@/lib/projects/staffingContract':{staffingSafeColumns:'id'},
  '@/lib/hr/resourcePagedCollection':{resourcePagedCollection},
  '@/lib/server/projects/resourceProjection':{readProjectResourceProjection:async()=>null},
  '@/lib/server/projects/resourceSkillsProjection':{readProjectResourceSkills:async(_db:unknown,scope:string,project:string,staff:unknown[],people:unknown[],rows:unknown[])=>{
   compared++;
   assert.equal(scope,tenant);
   assert.equal(project,projectId);
   assert.deepEqual(staff,[]);
   assert.deepEqual(people,[]);
   assert.deepEqual(rows,scenario==='full'||scenario==='skills-limit'?needs:[]);
   if(scenario==='skills-limit')throw Error('RESOURCE_SKILLS_COVERAGE_UNAVAILABLE');
   return {needs:rows};
  }},
  '@/lib/supabase/server':{createClient:async()=>({
   async rpc(name:string,args:Record<string,unknown>){
    if(name==='p6one_project_staffing_capacity'){
     capacityCalls.push(args);
     return args.p_project_id===projectId&&scenario!=='denied'?{data:capacity,error:null}
      :{data:null,error:{code:'42501',message:'permission denied'}};
    }
    assert.equal(name,'p6_project_resource_scope');
    assert.deepEqual(args,{p_tenant:tenant,p_project:projectId,p_for_assignment:true});
    const id=scenario==='scope-other'?otherProject:projectId;
    return scenario==='denied'?{data:null,error:{code:'42501',message:'permission denied'}}:{data:{currentSnapshot:{project:{id,code:'ATLAS'},tasks:[]},people:[]},error:null};
   },
   from(table:string){
    const filter:Record<string,string>={};
    const order:string[]=[];
    const query={
     select(_columns:string,options:{count:string}){assert.equal(options.count,'exact');return query;},
     eq(field:string,value:string){filter[field]=value;return query;},
     order(field:string){order.push(field);return query;},
     async range(from:number,to:number){
      reads.push({table,from,to});
      assert.deepEqual(filter,{organization_id:tenant,project_id:projectId});
      if(table==='project_staffing_assignments'){
       assert.deepEqual(order,['start_date','id']);
       return {data:[],count:0,error:null};
      }
      assert.equal(table,'project_staffing_needs');
      assert.deepEqual(order,['id']);
      if(scenario==='empty')return {data:[],count:0,error:null};
      if(from===0||scenario==='full'||scenario==='skills-limit')return {data:needs.slice(from,to+1),count:needs.length,error:null};
      return {data:scenario==='partial'?[]:[{...needs[500],...(scenario==='duplicate'?{id:needs[0].id}:{project_id:otherProject})}],count:needs.length,error:null};
     },
    };
    return query;
   },
  })},
 };
 const output:Record<string,unknown>={};
 new Function('require','exports',outputText)((id:string)=>deps[id]??{},output);
 const GET=output.GET as (request:Request,context:{params:Promise<{orgId:string;id:string}>})=>Promise<Response>;
 const request=(organization=orgId)=>GET(new Request('http://local.test/api/organizations/'+organization+'/projects/'+projectId+'/staffing'),{params:Promise.resolve({orgId:organization,id:projectId})});
 const success=await request();
 assert.equal(success.status,200);
 const body=await success.json();
 assert.equal(body.canWrite,false);
 assert.equal(body.skills.needs.length,501);
 assert.deepEqual(reads.filter(read=>read.table==='project_staffing_needs').map(({from,to})=>[from,to]),[[0,499],[500,500]]);
 scenario='skills-limit';
 const limited=await request();
 assert.equal(limited.status,200);
 const limitedBody=await limited.json();
 assert.equal(limitedBody.skills,null);
 assert.equal(limitedBody.skillsWarning,'RESOURCE_SKILLS_COVERAGE_UNAVAILABLE');
 assert.equal(limitedBody.needs.length,501);
 assert.deepEqual(limitedBody.assignments,[]);
 scenario='empty';
 const empty=await request();
 assert.equal(empty.status,200);
 assert.deepEqual((await empty.json()).skills.needs,[]);
 for(const failure of ['partial','duplicate','foreign'] as const){
  scenario=failure;
  const unavailable=await request();
  assert.equal(unavailable.status,503);
  const result=await unavailable.json();
  assert.equal(result.error,'STAFFING_NEEDS_SOURCE_UNAVAILABLE');
  assert.equal(result.skills,undefined);
  assert.equal(result.needs,undefined);
 }
 const earlier=reads.length;
 scenario='scope-other';
 assert.equal((await request()).status,404);
 scenario='denied';
 assert.equal((await request()).status,403);
 assert.equal((await request('nexa')).status,403);
 assert.equal(reads.length,earlier);
 assert.equal(compared,3);
 const readTotals=(organization=orgId,id=projectId)=>GET(new Request('http://local.test/api/organizations/'+organization+'/projects/'+id+
  '/staffing?view=capacity-totals&from=2027-03-01&to=2027-03-05'),{params:Promise.resolve({orgId:organization,id})});
 scenario='full';
 const totals=await readTotals();
 assert.equal(totals.status,200);
 assert.deepEqual(await totals.json(),workload);
 assert.deepEqual(capacityCalls[0],{p_organization_id:tenant,p_project_id:projectId,p_from:'2027-03-01',p_to:'2027-03-05'});
 assert.equal((await readTotals('nexa')).status,403);
 assert.equal((await readTotals(orgId,otherProject)).status,403);
 assert.equal(capacityCalls.length,2);
 allowedModules=[];
 const exact=await readTotals();
 assert.equal(exact.status,200);
 assert.deepEqual(await exact.json(),workload);
 assert.equal((await request()).status,403);
 assert.equal((await readTotals('nexa')).status,403);
 assert.equal((await readTotals(orgId,otherProject)).status,403);
 capacity=fullCapacity;
 assert.equal((await readTotals()).status,503);
 simulated=true;
 assert.equal((await readTotals()).status,403);
 assert.equal(capacityCalls.length,5);
 allowedModules=['projects'];
 simulated=false;
 assert.deepEqual(await (await readTotals()).json(),fullCapacity);
 assert.equal(reads.length,earlier);
 assert.equal(compared,3);
});


test('the skills projection bounds every IN filter and keeps the active canonical scope',async()=>{
 const path='src/lib/server/projects/resourceSkillsProjection.ts';
 const outputText=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const output={} as typeof import('../../src/lib/server/projects/resourceSkillsProjection');
 new Function('require','exports',outputText)((key:string)=>{
  if(key==='@/lib/hr/resourcePagedCollection')return {resourcePagedCollection};
  // This scenario exercises the regular tenant projection.
  if(key==='@/lib/hr/nexaFounderRecords')return {nexaFounderScope:()=>false};
  return {};
 },output);
 const scopes:{table:string;filters:Record<string,string[]>}[]=[];
 const tenant='tenant-a',foreign='c2900000-0000-4000-8000-000000000009';
 let canRead=false;
 let assessmentError:'missing-column'|'denied'|null=null;
 const db={
  rpc(name:string,args:Record<string,unknown>){
   assert.equal(name,'p6one_authorize');
   assert.deepEqual(args,{p_organization_id:tenant,p_module_key:'resources',p_permission_key:'READ'});
   return {data:canRead,error:null};
  },
  from(table:string){
   const scopesByKey:Record<string,string[]>={},values:Record<string,unknown>={};
   const query={
    select(_columns:string,{count}:{count:string}){assert.equal(count,'exact');return query;},
    eq(field:string,value:unknown){values[field]=value;return query;},
    is(field:string,value:unknown){values[field]=value;return query;},
    in(field:string,ids:string[]){assert.ok(ids.length<=80);scopesByKey[field]=ids;return query;},
    order(field:string){assert.equal(field,'id');return query;},
    async range(from:number,to:number){
     assert.equal(values.organization_id,tenant);
     scopes.push({table,filters:scopesByKey});
     let rows:({id:string}&Record<string,unknown>)[]=[];
     if(table==='project_staffing_need_skills')rows=scopesByKey.staffing_need_id.map(id=>({id:'link-'+id,staffing_need_id:id,canonical_skill_id:id==='need-100'?'retired-skill':'skill-'+id,required_level:2}));
     if(table==='hr_skill_catalog'){
      assert.equal(values.is_active,true);
      assert.equal(values.archived_at,null);
      rows=scopesByKey.id.filter(id=>id!=='retired-skill').map(id=>({id,name:id}));
     }
     if(table==='hr_employees')rows=scopesByKey.id.map(id=>({id,employee_number:null,job_id:null,job:null}));
     if(table==='hr_employee_skills'){
      assert.equal(values.archived_at,null);
      if(scopesByKey.canonical_skill_id){
       assert.ok(!scopesByKey.canonical_skill_id.includes('retired-skill'));
       if(assessmentError==='missing-column')return {data:null,count:null,error:{code:'42703',message:'column hr_employee_skills.canonical_skill_id does not exist'}};
       if(assessmentError==='denied')return {data:null,count:null,error:{code:'42501',message:'permission denied'}};
      }else{
       assert.equal(values.validation_status,'declared');
       rows=[{id:'legacy-declaration',employee_id:'person-0',skill_id:'skill-need-0',current_level:1,validation_status:'declared'}];
      }
     }
     return {data:rows.slice(from,to+1),count:rows.length,error:null};
    },
   };
   return query;
  },
 } as unknown as Parameters<typeof output.readProjectResourceSkills>[0];
 function fixture(size:number){
  const needs=Array.from({length:size},(_,i)=>({id:'need-'+i,project_id:projectId,title:'Need '+i,staffing_status:'open'}));
  const employees=Array.from({length:size},(_,i)=>({id:'person-'+i,name:'Person '+i}));
  const assignments=employees.map(person=>({employee_id:person.id,assignment_status:'active'}));
  return {needs:[...needs,{id:'foreign-need',project_id:foreign,title:'Foreign',staffing_status:'open'},{id:'archived-need',project_id:projectId,title:'Archived',staffing_status:'archived'}],employees,assignments};
 }
 const atScope=fixture(101);
 const read=(data:ReturnType<typeof fixture>)=>output.readProjectResourceSkills(db,tenant,projectId,data.assignments,data.employees,data.needs);
 await assert.rejects(read(atScope),/RESOURCE_READ_DENIED/);
 assert.equal(scopes.length,0);
 canRead=true;
 const result=await read(atScope);
 assert.equal(result.needs.length,101);
 assert.equal(result.catalog.length,100);
 assert.equal(result.people.length,101);
 const needPages=scopes.filter(scope=>scope.table==='project_staffing_need_skills').flatMap(scope=>[scope.filters.staffing_need_id]);
 assert.deepEqual(needPages.map(page=>page.length),[80,21]);
 assert.ok(needPages.flat().every(id=>id.startsWith('need-')));
 const readsBefore=scopes.length;
 await assert.rejects(read(fixture(1100)),/RESOURCE_SKILLS_COVERAGE_UNAVAILABLE/);
 assert.ok(!scopes.slice(readsBefore).some(scope=>scope.table==='hr_employee_skills'));
 const smallScope=fixture(1);
 assessmentError='missing-column';
 const legacy=await read(smallScope);
 assert.deepEqual(legacy.assessments,[{id:'legacy-declaration',employee_id:'person-0',canonical_skill_id:'skill-need-0',current_level:1,validation_status:'declared'}]);
 assessmentError='denied';
 const beforeDenial=scopes.length;
 await assert.rejects(read(smallScope),/Le périmètre complet/);
 assert.ok(!scopes.slice(beforeDenial).some(scope=>scope.filters.skill_id));
});

test('the mounted panel retries the same protected read without exposing stale records or writes',()=>{
 const panel=readFileSync('src/components/projects/ProjectStaffingPanel.tsx','utf8');
 assert.match(panel,/readProjectStaffingResponse\(await fetch\(url,\{signal,cache:'no-store'\}\),projectId\)/);
 assert.match(panel,/query\.error\?<P6EmptyState title=\{readCopy\.title\} description=\{readCopy\.description\}/);
 assert.match(panel,/onClick=\{\(\)=>void query\.refetch\(\)\}>\{readCopy\.retry\}/);
 assert.match(panel,/requestedAssignment&&<P6Button onClick=\{\(\)=>selectAssignment\(''\)\}>\{readCopy\.close\}/);
 assert.match(panel,/if\(!assignmentsReady\|\|!data\?\.canWrite\)throw Error/);
 assert.match(panel,/editor&&\(\(data\?\.canWrite&&assignmentsReady\)\|\|\(taskStaffing\.requested&&taskStaffingAuthorized\)\)&&\s*<P6Drawer/);
 assert.match(panel,/if\(!pendingTask&&\(!assignmentsReady\|\|!data\?\.canWrite\|\|!taskScope/);
 assert.match(panel,/if\(pendingTask\)\{await verifyTaskAssignment\(pendingTask\);return;\}/);
 assert.doesNotMatch(panel,/description=\{query\.error\.message\}/);
});

test('the protected task assignment command enforces project READ and WRITE, the WBS dates, and a stable replay identifier',async()=>{
 const source=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/staffing/route.ts','utf8');
 const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const tenant='tenant-a',orgId='asteria',taskId='c2900000-0000-4000-8000-000000000002';
 const employeeId='c2900000-0000-4000-8000-000000000003',assignmentId='c2900000-0000-4000-8000-000000000004';
 const input={id:assignmentId,taskId,employeeId,needId:'',startDate:'2026-11-16',endDate:'2026-11-19',plannedHours:12,allocationPercent:0.25,reason:'Assembly test'};
 let access:'read-only'|'denied'|'write'='denied';
 let saved:Record<string,unknown>|null=null;
 let inserts=0;
 class AuthorizationError extends Error{
  readonly code:string;
  readonly status:number;
  constructor(code:string,status:number){super(code);this.code=code;this.status=status;}
 }
 const deps:Record<string,unknown>={
  'next/server':{NextResponse:Response},
  '@/lib/server/auth/uiContext':{getUiContext:async()=>({tenants:[{id:tenant,slug:orgId}],allowedModules:['projects','resources']})},
  '@/lib/server/authorization/projectEditAccess':{requireProjectEditAccess:async(org:string,project:string)=>{
   assert.deepEqual([org,project],[orgId,projectId]);
   if(access!=='write')throw new AuthorizationError('GRANT_DENIED',403);
  }},
  '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:AuthorizationError},
  '@/lib/business/requestSecurity':requestSecurity,
  '@/lib/projects/projectResourceScope':projectScope,
  '@/lib/projects/staffingCapacityTotals':staffingTotals,
  '@/lib/projects/staffingContract':staffingContract,
  '@/lib/supabase/server':{createClient:async()=>({
   async rpc(name:string,args:unknown){
    assert.equal(name,'p6_project_resource_scope');
    assert.deepEqual(args,{p_tenant:tenant,p_project:projectId,p_for_assignment:true});
    if(access==='denied')return {error:{code:'42501',message:'denied'},data:null};
    return {error:null,data:{currentSnapshot:{project:{id:projectId,code:'ATLAS'},tasks:[
     {id:taskId,name:'Assembly',startDate:'2026-11-16',dueDate:'2026-11-20',plannedHours:24},
    ]},people:[{id:employeeId,name:'QA Rider'}]}};
   },
   from(table:string){
    assert.equal(table,'project_staffing_assignments');
    const filters:Record<string,string>={};
    const query={
     select(){return query;},
     eq(key:string,value:string){filters[key]=value;return query;},
     async maybeSingle(){assert.deepEqual(filters,{id:assignmentId,organization_id:tenant,project_id:projectId});return {data:saved,error:null};},
     insert(payload:Record<string,unknown>){
      inserts++;
      assert.equal(payload.id,assignmentId);
      assert.equal(payload.organization_id,tenant);
      assert.equal(payload.project_id,projectId);
      assert.equal(payload.task_id,taskId);
      assert.equal(payload.assignment_status,'planned');
      saved=payload;
      return query;
     },
     async single(){return {data:{id:assignmentId},error:null};},
    };
    return query;
   },
  })},
 };
 const output={} as typeof import('../../src/app/api/organizations/[orgId]/projects/[id]/staffing/route');
 new Function('require','exports',outputText)((key:string)=>deps[key]??{},output);
 const url=`http://local.test/api/organizations/${orgId}/projects/${projectId}/staffing`;
 const request=(body:typeof input,org=orgId)=>output.POST(new Request(url,{
  method:'POST',headers:{'Content-Type':'application/json','Origin':'http://local.test'},body:JSON.stringify(body),
 }),{params:Promise.resolve({orgId:org,id:projectId})});
 assert.equal((await request(input)).status,403);
 access='read-only';
 assert.equal((await request(input)).status,403);
 access='write';
 assert.equal((await request(input,'nexa')).status,403);
 assert.equal((await request({...input,endDate:'2026-11-21'})).status,400);
 assert.equal((await request({...input,taskId:'c2900000-0000-4000-8000-000000000005'})).status,400);
 assert.equal(inserts,0);
 const first=await request(input);
 assert.equal(first.status,200);
 assert.deepEqual(await first.json(),{ok:true,id:assignmentId});
 assert.equal((await request(input)).status,200);
 assert.equal((await request({...input,plannedHours:13})).status,400);
 assert.equal(inserts,1);
});

test('the authorized Staffing totals allow only the measure envelope and a valid exact period',()=>{
 const from='2027-03-01',to='2027-03-05';
 const totals={periodStart:from,periodEnd:to,status:'complete',contractualHours:28,absenceHours:4,netHours:24,assignedHours:8,availableHours:16,undercoverageHours:8};
 assert.deepEqual(staffingTotals.readStaffingCapacityTotals(totals,from,to),totals);
 for(const field of ['activity_rate','work_schedule_id','contracts','employee_id','reason']){
  assert.equal(staffingTotals.readStaffingCapacityTotals({...totals,[field]:'redacted'},from,to),null);
 }
 assert.equal(staffingTotals.readStaffingCapacityTotals({...totals,netHours:null},from,to),null);
 assert.equal(staffingTotals.readStaffingCapacityTotals(totals,'2027-03-02',to),null);
 assert.equal(staffingTotals.staffingCapacityPeriod(from,to),true);
 assert.equal(staffingTotals.staffingCapacityPeriod('2027-02-30',to),false);
 assert.equal(staffingTotals.staffingCapacityPeriod(from,'2027-06-06'),false);
 const scoped={periodStart:from,periodEnd:to,scope:'project_staffing',status:'complete',assignedHours:7,undercoverageHours:5};
 assert.deepEqual(staffingTotals.readProjectStaffingWorkload(scoped,from,to),scoped);
 assert.equal(staffingTotals.readStaffingCapacityTotals(scoped,from,to),null);
 assert.equal(staffingTotals.readProjectStaffingWorkload({...scoped,absenceHours:4},from,to),null);
 assert.equal(staffingTotals.readProjectStaffingWorkload({...scoped,assignedHours:null},from,to),null);
 assert.equal(staffingTotals.readProjectStaffingWorkload(scoped,'2027-03-02',to),null);
});
