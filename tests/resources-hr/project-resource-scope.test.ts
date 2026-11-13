import test from 'node:test';import assert from 'node:assert/strict';
import {readProjectResourceScope} from '../../src/lib/projects/projectResourceScope.ts';
import {projectResourceExportAllowed} from '../../src/lib/projects/projectResourceExport.ts';
test('exact missing capability keeps tenant/project scope on legacy guarded read',async()=>{
 const calls:unknown[]=[];
 const r=await readProjectResourceScope(async(name,args)=>{calls.push([name,args]);return name==='p6_project_resource_scope'?{data:null,error:{code:'PGRST202',message:'Could not find the function public.p6_project_resource_scope(p_project, p_tenant) in the schema cache'}}:{data:{guarded:true},error:null};},'tenant','project');
 assert.deepEqual(r.data,{guarded:true});assert.deepEqual(calls,[['p6_project_resource_scope',{p_tenant:'tenant',p_project:'project'}],['p6_project_record_detail',{p_tenant:'tenant',p_project:'project'}]]);
});
test('denial, timeout and internal missing dependency never select another read path',async()=>{
 for(const error of [{code:'42501',message:'DENIED'},{code:'PGRST202',message:'Could not find the function public.other_dependency(x)'},{code:'42883',message:'missing internal dependency'},{code:'57014',message:'timeout'}]){let count=0;const r=await readProjectResourceScope(async()=>{count++;return {data:null,error};},'tenant','project');assert.equal(count,1);assert.equal(r.error,error);}
});
test('export requires both independent permissions, not READ or either permission alone',async()=>{
 for(const project of [false,true])for(const resources of [false,true])assert.equal(await projectResourceExportAllowed(async()=>project,async()=>resources),project&&resources);
 assert.equal(await projectResourceExportAllowed(async()=>{throw Error('authority unavailable');},async()=>true),false);
 assert.equal(await projectResourceExportAllowed(async()=>true,async()=>{throw Error('authority unavailable');}),false);
});
