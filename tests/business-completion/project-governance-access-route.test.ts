import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import ts from 'typescript';
import * as governance from '../../src/lib/business/projectGovernance.ts';

const tenant='10000000-0000-4000-8000-000000000001';
const otherTenant='10000000-0000-4000-8000-000000000002';
const project='20000000-0000-4000-8000-000000000001';
const sibling='20000000-0000-4000-8000-000000000002';
const record='30000000-0000-4000-8000-000000000001';
const requestId='40000000-0000-4000-8000-000000000001';
const ctx={tenants:[{id:tenant,slug:'qa'}],allowedModules:['projects']};
const path='src/app/api/organizations/[orgId]/projects/[id]/governance/route.ts';
const source=readFileSync(path,'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const context=(orgId='qa',id=project)=>({params:Promise.resolve({orgId,id})});
const url='https://qa.example/api/governance';
const read=()=>new Request(url);
type Capabilities={canWrite:boolean;canApprove:boolean};
const projection=(capabilities:Capabilities)=>({
 projectRecordsV1:true,currentSnapshot:{project:{id:project}},versions:[{id:record,organization_id:tenant,project_id:project}],...capabilities,
});
const approval={operation:'VALIDATE_PROJECT_RECORD',targetId:record,requestId,reason:'Validation du compte rendu de recette',payload:{revision:1}};
const edit={...approval,operation:'SAVE_PROJECT_RECORD',reason:'Modification du compte rendu de recette',payload:{revision:1,content:{title:'KOM de recette'}}};
const write=(command:Record<string,unknown>)=>new Request(url,{method:'POST',headers:{Origin:new URL(url).origin},
 body:JSON.stringify(command)});

function route(detail:unknown, options:{simulate?:boolean;commandRefused?:boolean;readRefused?:boolean}={}){
 const calls:{name:string;args:Record<string,unknown>}[]=[];
 const deps:Record<string,unknown>={
  'next/server':{NextResponse:{json:Response.json}},
  'next/headers':{cookies:async()=>({has:()=>Boolean(options.simulate)})},
  '@/lib/server/auth/uiContext':{getUiContext:async()=>ctx},
  '@/lib/server/authorization/requireOrganizationAccess':{ROLE_SIMULATION_COOKIE:'onepilot_role_simulation'},
  '@/lib/supabase/server':{createClient:async()=>({rpc:async(name:string,args:Record<string,unknown>)=>{
   calls.push({name,args});
   if(name==='p6_project_record_detail')return options.readRefused?{error:{code:'42501',message:'GRANT_DENIED'}}:{data:detail};
   return options.commandRefused?{error:{code:'42501',message:'GRANT_DENIED'}}:{data:{id:record}};
  }})},
  '@/lib/business/requestSecurity':{sameOriginBusinessRequest:(request:Request)=>request.headers.get('origin')===new URL(request.url).origin},
  '@/lib/business/command':{businessErrors:{GRANT_DENIED:'Droit requis.',TENANT_DENIED:'Périmètre refusé.'}},
  '@/lib/business/projectGovernance':governance,
 };
 type Handler=(request:Request,scope:ReturnType<typeof context>)=>Promise<Response>;
 const exports={} as {GET:Handler;POST:Handler};
 const require=createRequire(import.meta.url);
 new Function('require','exports',compiled)((name:string)=>deps[name]??require(name),exports);
 return {...exports,calls};
}

test('a project approver can validate the scoped version without being able to edit it',async()=>{
 const approver=route(projection({canWrite:false,canApprove:true}));
 assert.equal((await approver.POST(write(edit),context())).status,403);
 assert.deepEqual(approver.calls.map(({name})=>name),['p6_project_record_detail']);
 const response=await approver.POST(write(approval),context());
 assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(approver.calls.at(-1),{name:'p6_project_record_command',args:{
  p_tenant:tenant,p_operation:approval.operation,p_request:requestId,p_target:record,p_payload:{revision:1},p_reason:approval.reason,
 }});
});

test('a project writer can edit the scoped version and approval still requires its own permission',async()=>{
 const writer=route(projection({canWrite:true,canApprove:false}));
 assert.equal((await writer.POST(write(approval),context())).status,403);
 assert.deepEqual(writer.calls.map(({name})=>name),['p6_project_record_detail']);
 assert.equal((await writer.POST(write(edit),context())).status,200);
 assert.equal(writer.calls.at(-1)?.args.p_operation,edit.operation);
});

test('unknown tenant and a sibling project do not receive any project governance data',async()=>{
 const reader=route(projection({canWrite:false,canApprove:false}));
 assert.equal((await reader.GET(read(),context(otherTenant))).status,403);
 assert.deepEqual(reader.calls,[]);
 assert.equal((await reader.GET(read(),context('qa',sibling))).status,503);
 assert.deepEqual(reader.calls,[{name:'p6_project_record_detail',args:{p_tenant:tenant,p_project:sibling}}]);
});

test('a projection with a foreign version is rejected before the route displays or acts on it',async()=>{
 const detail=projection({canWrite:true,canApprove:true});
 const foreign=route({...detail,versions:[{...detail.versions[0],organization_id:otherTenant}]});
 const response=await foreign.GET(read(),context());
 assert.equal(response.status,503);
 assert.deepEqual((await response.json()).error,'BACKEND_UNAVAILABLE');
 assert.equal((await foreign.POST(write(approval),context())).status,503);
 assert.ok(foreign.calls.every(({name})=>name==='p6_project_record_detail'));
});

test('role preview, missing read permission and a refusal after recheck produce no confirmation',async()=>{
 const approver=projection({canWrite:false,canApprove:true});
 const simulated=route(approver,{simulate:true});
 assert.equal((await simulated.POST(write(approval),context())).status,403);
 assert.deepEqual(simulated.calls,[]);
 const readDenied=route(approver,{readRefused:true});
 assert.equal((await readDenied.POST(write(approval),context())).status,403);
 assert.deepEqual(readDenied.calls.map(({name})=>name),['p6_project_record_detail']);
 const stale=route(approver,{commandRefused:true});
 const response=await stale.POST(write(approval),context());
 assert.equal(response.status,403);
 assert.deepEqual(await response.json(),{error:'GRANT_DENIED',message:'Droit requis.'});
});
