import test from 'node:test';import assert from 'node:assert/strict';
import {projectStaffingReferences,readProjectResourceScope,readProjectStaffingView} from '../../src/lib/projects/projectResourceScope.ts';
import {projectResourceExportAllowed} from '../../src/lib/projects/projectResourceExport.ts';
import {readFileSync} from 'node:fs';
test('exact missing capability keeps tenant/project scope on legacy guarded read',async()=>{
 const calls:unknown[]=[];
 const r=await readProjectResourceScope(async(name,args)=>{calls.push([name,args]);return name==='p6_project_resource_scope'?{data:null,error:{code:'PGRST202',message:'Could not find the function public.p6_project_resource_scope(p_project, p_tenant) in the schema cache'}}:{data:{guarded:true},error:null};},'tenant','project');
 assert.deepEqual(r.data,{guarded:true});assert.deepEqual(calls,[['p6_project_resource_scope',{p_tenant:'tenant',p_project:'project'}],['p6_project_record_detail',{p_tenant:'tenant',p_project:'project'}]]);
});
test('denial, timeout and internal missing dependency never select another read path',async()=>{
 for(const error of [{code:'42501',message:'DENIED'},{code:'42703',message:'missing internal column'},{code:'PGRST202',message:'Could not find the function public.other_dependency(x)'},{code:'42883',message:'missing internal dependency'},{code:'57014',message:'timeout'}]){let count=0;const r=await readProjectResourceScope(async()=>{count++;return {data:null,error};},'tenant','project');assert.equal(count,1);assert.equal(r.error,error);}
});

const task={id:'wbs-1',name:'Dossier de conception détaillée',startDate:'2026-10-01',dueDate:'2026-10-28',plannedHours:12,responsibleId:'employee-1'};
const governance={currentSnapshot:{project:{id:'atlas',code:'AST',sourceId:'hidden-source'},tasks:[{...task,financeCost:1200}],risks:[{id:'hidden-risk'}]},people:[{id:'employee-1',name:'Ressource projet',hourlyCost:100}]};

test('Staffing references project only fields of the canonical resource and legacy governance contracts',()=>{
 const result=projectStaffingReferences({data:governance,error:null},'atlas');
 assert.deepEqual(result,{kind:'available',references:{project:{id:'atlas',code:'AST'},tasks:[task],people:[{id:'employee-1',name:'Ressource projet'}]}});
});

test('denied, missing, mismatched and invalid project snapshots cannot produce Staffing references',()=>{
 assert.deepEqual(projectStaffingReferences({data:governance,error:{code:'42501',message:'denied'}},'atlas'),{kind:'denied'});
 assert.deepEqual(projectStaffingReferences({data:governance,error:{code:'42703',message:'missing dependency'}},'atlas'),{kind:'unavailable'});
 assert.deepEqual(projectStaffingReferences({data:governance,error:null},'other-project'),{kind:'not-found'});
 assert.deepEqual(projectStaffingReferences({data:{...governance,currentSnapshot:null},error:null},'atlas'),{kind:'not-found'});
 assert.deepEqual(projectStaffingReferences({data:{...governance,currentSnapshot:{...governance.currentSnapshot,tasks:[{...task,plannedHours:null}]}},error:null},'atlas'),{kind:'unavailable'});
});

test('the references read has no dependency on an unavailable Staffing register',async()=>{
 const result=projectStaffingReferences({data:governance,error:null},'atlas');
 assert.equal(result.kind,'available');
 if(result.kind!=='available')return;
 const failingRead=async()=>{throw Error('STAFFING_ASSIGNMENTS_SOURCE_UNAVAILABLE');};
 assert.deepEqual(await readProjectStaffingView(true,result.references,false,failingRead),{...result.references,canWrite:false});
 await assert.rejects(readProjectStaffingView(false,result.references,false,failingRead),/STAFFING_ASSIGNMENTS_SOURCE_UNAVAILABLE/);
 assert.deepEqual(await readProjectStaffingView(false,result.references,true,async()=>({assignments:[],needs:[]})),{...result.references,canWrite:true,assignments:[],needs:[]});
});

test('the Staffing handler scopes both GET views before reading and reports source failures without the backend message',()=>{
 const route=readFileSync(new URL('../../src/app/api/organizations/[orgId]/projects/[id]/staffing/route.ts',import.meta.url),'utf8');
 assert.match(route,/const s=await scoped\(context,[^;]+\);[\s\S]*?readProjectStaffingView\(referencesOnly,s.references,canWrite/);
 assert.match(route,/assignments:\{error:'STAFFING_ASSIGNMENTS_SOURCE_UNAVAILABLE'[^}]+status:503/);
 assert.match(route,/needs:\{error:'STAFFING_NEEDS_SOURCE_UNAVAILABLE'[^}]+status:503/);
 assert.match(route,/scope.kind==='denied'\)throw new OrganizationAuthorizationError\('GRANT_DENIED',403\)/);
 assert.match(route,/missing:\{error:'RESOURCE_NOT_FOUND'[^}]+status:404/);
 assert.match(route,/Cache-Control':'private, no-store'/);
});
test('export requires both independent permissions, not READ or either permission alone',async()=>{
 for(const project of [false,true])for(const resources of [false,true])assert.equal(await projectResourceExportAllowed(async()=>project,async()=>resources),project&&resources);
 assert.equal(await projectResourceExportAllowed(async()=>{throw Error('authority unavailable');},async()=>true),false);
 assert.equal(await projectResourceExportAllowed(async()=>true,async()=>{throw Error('authority unavailable');}),false);
});
