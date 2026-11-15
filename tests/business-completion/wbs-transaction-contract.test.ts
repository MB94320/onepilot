import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {taskDependencyBaseline,taskDependencyCycleCandidates,taskDependencyPatch,validTaskDependencies,introducesTaskDependencyCycle} from '../../src/lib/projects/taskDependencies.ts';
import * as taskDependencies from '../../src/lib/projects/taskDependencies.ts';
import * as mutationContract from '../../src/lib/projects/projectMutationContract.ts';
import {readProjectPlanningCollection} from '../../src/lib/projects/projectCriticalPath.ts';
import {sameOriginBusinessRequest} from '../../src/lib/business/requestSecurity.ts';
const one='11111111-1111-4111-8111-111111111111',two='22222222-2222-4222-8222-222222222222',task='33333333-3333-4333-8333-333333333333';
const link={id:'44444444-4444-4444-8444-444444444444',predecessor_task_id:one,dependency_type:'SS',lag_days:3,is_critical:true};
test('unchanged predecessors do not produce a relation mutation; edits preserve unedited metadata',()=>{
 assert.deepEqual(taskDependencyPatch([link],[one]),{});
 assert.deepEqual(taskDependencyPatch([link],[one],{[one]:{lag_days:3}}),{});
 assert.deepEqual(taskDependencyPatch([link],[one],{[one]:{lag_days:-2}}),{dependencies:[{predecessor_task_id:one,lag_days:-2}],expectedDependencies:[link]});
 assert.deepEqual(taskDependencyPatch([link],[one,two]).dependencies,[one,two]);
 assert.deepEqual(taskDependencyPatch([link],[]).dependencies,[]);
});
test('relation contract rejects self/duplicates and tenant or identity injection',()=>{
 assert.ok(validTaskDependencies([one,{predecessor_task_id:two,dependency_type:'FS',lag_days:-2,is_critical:false}],task));
 for(const value of [[task],[one,one],[{predecessor_task_id:one,id:'replace'}],[{predecessor_task_id:one,organization_id:'injected'}],[{predecessor_task_id:one,dependency_type:'invalid'}],[{predecessor_task_id:one,lag_days:1.5}]])assert.equal(validTaskDependencies(value,task),false);
});
test('task modify uses one RPC; no delete-all/reinsert REST chain or new database authority',()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts','utf8');
 assert.match(route,/p_operation:'wbs_task_save'/);assert.doesNotMatch(route,/\.delete\(\)|predecessorIds/);
 const sql=readFileSync('supabase/migrations/20261019163540_p6one_wbs_task_dependency_transaction.sql','utf8');
 assert.match(sql,/CREATE OR REPLACE FUNCTION public.p6_project_record_command/);
 assert.match(sql,/SECURITY INVOKER/);assert.match(sql,/public.p6one_authorize\(p_tenant,'projects','WRITE','project',v_project\)/);
 assert.match(sql,/RETURN p6one_delivery.governance_command/);
 assert.doesNotMatch(sql,/\b(?:GRANT|REVOKE|POLICY|SECURITY DEFINER)\b\s+(?:EXECUTE|ALL|ON|TO)/);
 assert.match(sql,/WBS_VERSION_CONFLICT/);assert.match(sql,/WBS_DEPENDENCY_CONFLICT/);
});
test('downstream direct and transitive activities cannot become predecessors, while historical links remain removable',()=>{
 const older='55555555-5555-4555-8555-555555555555';
 const edges=[{predecessor_task_id:task,successor_task_id:one},{predecessor_task_id:one,successor_task_id:two}];
 assert.deepEqual([...taskDependencyCycleCandidates(task,edges)],[task,one,two]);
 assert.equal(introducesTaskDependencyCycle(task,[one],edges),true);
 assert.equal(introducesTaskDependencyCycle(task,[{predecessor_task_id:two,dependency_type:'SS'}],edges),true);
 assert.equal(introducesTaskDependencyCycle(task,[older],edges),false);
 const legacy=[...edges,{predecessor_task_id:two,successor_task_id:task}];
 assert.equal(introducesTaskDependencyCycle(task,[two],legacy),false);
 assert.equal(introducesTaskDependencyCycle(task,[],legacy),false);
 assert.equal(introducesTaskDependencyCycle(task,[two,one],legacy),true);
});

test('WBS PATCH blocks a cycle or an incomplete graph and preserves the existing canonical RPC for valid changes',async()=>{
 const tenant='66000000-0000-4000-8000-000000000001',project='66000000-0000-4000-8000-000000000002';
 const allowed='66000000-0000-4000-8000-000000000003';
 const edges=[
  {...link,predecessor_task_id:task,successor_task_id:one,organization_id:tenant,project_id:project},
  {...link,id:'76000000-0000-4000-8000-000000000002',predecessor_task_id:one,successor_task_id:two,organization_id:tenant,project_id:project},
 ];
 const version='2026-11-14T12:00:00.123456Z';
 const path='src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts';
 const route=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 class AuthorizationError extends Error {status=403;code='GRANT_DENIED';}
 for(const scenario of ['insert','cycle','concurrent_cycle','incomplete','delete','denied','title'] as const){
  const commands:Record<string,unknown>[]=[];
  const graphs:Record<string,unknown>[]=[];
  const lookup:Record<string,unknown>[]=[];
  const graph=scenario==='delete'?[...edges,{...link,id:'76000000-0000-4000-8000-000000000003',predecessor_task_id:two,successor_task_id:task}]:edges;
  const db={
   from(table:string){
    const scope:Record<string,unknown>={};
    const query={
     select(){return query;},
     eq(key:string,value:unknown){scope[key]=value;return query;},
     order(key:string){assert.equal(key,'id');return query;},
     range(from:number,to:number){graphs.push({...scope,from,to});return Promise.resolve({data:graph,count:scenario==='incomplete'?graph.length+1:graph.length,error:null});},
     maybeSingle(){assert.equal(table,'project_tasks');lookup.push({...scope});return Promise.resolve({data:{id:task,updated_at:version},error:null});},
    };
    return query;
   },
   async rpc(name:string,body:Record<string,unknown>){assert.equal(name,'p6_project_record_command');commands.push(body);return scenario==='concurrent_cycle'?{data:null,error:{message:'WBS_DEPENDENCY_CYCLE',code:'23514'}}:{data:{ok:true,recordId:task},error:null};},
  };
  const deps:Record<string,unknown>={
   'next/server':{NextResponse:Response},
   '@/lib/projects/projectMutationContract':mutationContract,
   '@/lib/projects/taskDependencies':taskDependencies,
   '@/lib/projects/projectCriticalPath':{readProjectPlanningCollection},
   '@/lib/business/requestSecurity':{sameOriginBusinessRequest},
   '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:AuthorizationError},
   '@/lib/server/authorization/projectEditAccess':{requireProjectEditAccess:async(orgId:string,id:string)=>{
    assert.equal(orgId,'asteria');assert.equal(id,project);
    if(scenario==='denied')throw new AuthorizationError();
    return {organizationId:tenant};
   }},
   '@/lib/supabase/server':{createClient:async()=>db},
  };
  const output:Record<string,unknown>={};
  new Function('require','exports',route)((name:string)=>deps[name]??{},output);
  const PATCH=output.PATCH as typeof import('../../src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts').PATCH;
  const expectedBaselines=scenario==='delete'?taskDependencyBaseline(graph.filter(edge=>edge.successor_task_id===task)):[];
  const archived={id:two,organization_id:tenant,project_id:project,archived_at:'2026-11-15'};
  const repair=taskDependencies.taskDependencyAvailability(tenant,project,task,[archived],[two]);
  const dependencies=scenario==='cycle'?[two]:scenario==='delete'
   ?taskDependencyPatch(expectedBaselines,repair.availablePredecessors).dependencies:[allowed];
  if(scenario==='delete')assert.deepEqual(repair.unavailable,[{id:two,archived}]);
  const response=await PATCH(new Request('http://localhost/api/organizations/asteria/projects/'+project+'/mutations',{
   method:'PATCH',headers:{Origin:'http://localhost','Content-Type':'application/json'},
   body:JSON.stringify({table:'project_tasks',operation:'modify',recordId:task,patch:{name:'Updated'},expectedUpdatedAt:version,
    ...(scenario==='title'?{}:{dependencies,expectedDependencies:expectedBaselines})}),
  }),{params:Promise.resolve({orgId:'asteria',id:project})});
  const status={insert:200,cycle:409,concurrent_cycle:409,incomplete:503,delete:200,denied:403,title:200}[scenario];
  assert.equal(response.status,status,scenario);
  assert.equal(commands.length,status===200||scenario==='concurrent_cycle'?1:0,scenario);
  assert.deepEqual(lookup,scenario==='denied'?[]:[{id:task,organization_id:tenant,project_id:project}]);
  assert.deepEqual(graphs,['denied','title'].includes(scenario)?[]:[{organization_id:tenant,project_id:project,from:0,to:499}]);
  if(scenario==='cycle'||scenario==='concurrent_cycle')assert.equal((await response.json()).error,'WBS_DEPENDENCY_CYCLE');
  if(scenario==='incomplete')assert.equal((await response.json()).error,'WBS_DEPENDENCY_SOURCE_UNAVAILABLE');
  if(status===200){
   assert.equal(commands[0].p_tenant,tenant);
   assert.equal(commands[0].p_target,task);
   assert.deepEqual(commands[0].p_payload,{projectId:project,patch:{name:'Updated'},expectedUpdatedAt:version,
    ...(scenario==='title'?{}:{dependencies,expectedDependencies:expectedBaselines})});
  }
 }
 const drawer=readFileSync('src/components/projects/ProjectTaskEditDrawer.tsx','utf8');
 assert.match(drawer,/taskDependencyCycleCandidates\(String\(task\.id\),scopeEdges\)/);
 assert.match(drawer,/taskDependencyAvailability\(organizationId,String\(task\.project_id\),String\(task\.id\),tasks,predecessors\)/);
 const chooser=taskDependencies.taskDependencyAvailability('onepilot','project','other',
  [{id:one,organization_id:'outside',project_id:'project',archived_at:null}],[]);
 assert.deepEqual(chooser.candidates,[]);
 assert.match(drawer,/disabled=\{blocked&&!predecessors\.includes\(String\(row\.id\)\)\}/);
 assert.match(drawer,/create a dependency cycle/);
 assert.match(drawer,/créerait un cycle de dépendances/);
});
