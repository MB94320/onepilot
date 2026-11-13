import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import {projectDeliverySource} from '../../src/lib/projects/deliveryBaseline.ts';

const tenant='10000000-0000-4000-8000-000000000001',project='20000000-0000-4000-8000-000000000001';
function route(ctx:unknown,result:{error:unknown;data:unknown}){
 const source=readFileSync('src/app/api/organizations/[orgId]/projects/delivery-baselines/route.ts','utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const require=createRequire(import.meta.url),exports:Record<string,unknown>={},calls:unknown[]=[];
 const dependencies:Record<string,unknown>={
  '@/lib/server/auth/uiContext':{getUiContext:async()=>ctx},
  '@/lib/supabase/server':{createClient:async()=>({rpc:async(name:string,args:unknown)=>{calls.push({name,args});return result;}})},
  '@/lib/projects/deliveryBaseline':{projectDeliverySource},
 };
 new Function('require','exports',compiled)((name:string)=>Object.hasOwn(dependencies,name)?dependencies[name]:require(name),exports);
 return {GET:exports.GET as (request:Request,context:{params:Promise<{orgId:string}>})=>Promise<Response>,calls};
}
const allowed={tenants:[{id:tenant,slug:'qa'}],allowedModules:['projects']};
const context={params:Promise.resolve({orgId:'qa'})};

test('baseline read route rejects missing membership/module and invalid IDs before any project RPC',async()=>{
 for(const identity of [null,{...allowed,allowedModules:['quality']},{...allowed,tenants:[]}]){
  const handler=route(identity,{data:null,error:null});const response=await handler.GET(new Request(`http://localhost/api?project=${project}`),context);
  assert.equal(response.status,403);assert.deepEqual(handler.calls,[]);
 }
 const invalid=route(allowed,{data:null,error:null});assert.equal((await invalid.GET(new Request('http://localhost/api?project=invalid'),context)).status,400);assert.deepEqual(invalid.calls,[]);
});
test('baseline projection calls the existing scoped READ RPC, errors yield no historical data or raw server error',async()=>{
 const denied=route(allowed,{data:{versions:[{private:'not returned'}]},error:{message:'GRANT_DENIED confidential details'}});
 const response=await denied.GET(new Request(`http://localhost/api?project=${project}&project=${project}`),context);
 assert.equal(response.status,200);assert.deepEqual(denied.calls,[{name:'p6_project_record_detail',args:{p_tenant:tenant,p_project:project}}]);
 const body=await response.json();assert.equal(body.sources[0].availability,'UNAVAILABLE');assert.deepEqual(body.sources[0].baselines,[]);assert.equal(body.sources[0].calendar,null);
 assert.doesNotMatch(JSON.stringify(body),/private|confidential|GRANT_DENIED/);assert.equal(response.headers.get('cache-control'),'private, no-store');
});
test('baseline read response whitelists approved historical dates only, never full project snapshot',async()=>{
 const handler=route(allowed,{error:null,data:{versions:[{id:'baseline',kind:'BASELINE',status:'VALIDATED',organization_id:tenant,project_id:project,version:1,validated_at:'2026-03-01T10:00:00Z',snapshot:{schemaVersion:2,project:{id:project,name:'not projected'},deliverables:[{id:'delivery',plannedDate:'2026-03-15',acceptanceCriteria:'not projected'}],staffing:[{private:'not projected'}]}}]}});
 const response=await handler.GET(new Request(`http://localhost/api?project=${project}`),context),body=await response.json();
 assert.equal(body.sources[0].baselines[0].deliverables[0].due,'2026-03-15');assert.doesNotMatch(JSON.stringify(body),/not projected|acceptanceCriteria|staffing/);
});
