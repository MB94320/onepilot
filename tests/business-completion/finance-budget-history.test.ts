import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';

const route=ts.transpileModule(readFileSync('src/app/api/organizations/[orgId]/finance/budget-history/route.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;
const tenant='10000000-0000-0000-0000-000000000001';
const project='10000000-0000-0000-0000-000000000071';
const approved={organizationId:tenant,projectId:project,currency:'EUR',truncated:false,latestVersion:2,canPrepare:true,draft:null,versions:[
 {id:'row-0',version:2,effectiveOn:'2026-03-01',approvedAt:'2026-03-03T08:00:00Z',budget:0},
 {id:'row-1',version:1,effectiveOn:'2026-02-01',approvedAt:'2026-02-03T08:00:00Z',budget:1500},
]};
function fixture({denied=false,code,history=approved}:{denied?:boolean;code?:string;history?:unknown}={}){
 class Denied extends Error {status=404;}
 const guardArgs:unknown[]=[];
 const reads:unknown[]=[];
 const deps:Record<string,unknown>={
  'next/headers':{cookies:async()=>({has:()=>false})},
  '@/lib/business/requestSecurity':{sameOriginBusinessRequest:(request:Request)=>request.headers.get('origin')==='https://example.test'},
  '@/lib/finance/closureJournalCommands':{closureAmountMinorUnits:(amount:string)=>Math.round(Number(amount)*100)},
  '@/lib/server/pulseProjectAnalysis':{pulseBoundedJson:async(body:ReadableStream)=>new Response(body).json()},
  'next/server':{NextResponse:{json:(data:unknown,init:ResponseInit)=>Response.json(data,init)}},
  '@/lib/business/documentReferences':{normalizeDocumentIdentifier:(value:string)=>value===project?value:null},
  '@/lib/finance/authorization':{financeAuthoritySubmodules:{margins:'finance.margins'},financeReadAuthority:async(reference:string)=>{
   assert.equal(reference,tenant);
   return {organizationId:tenant};
  }},
  '@/lib/finance/collectionCurrencyCoverage':{financeCollectionCurrencyCode:(value:unknown)=>value},
  '@/lib/server/auth/uiContext':{getUiContext:()=>null},
  '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:Denied,requireOrganizationAccess:async(args:unknown)=>{
   guardArgs.push(args);
   if(denied)throw new Denied();
  }},
  '@/lib/supabase/server':{createClient:async()=>({rpc:async(name:string,args:unknown)=>{
   reads.push([name,args]);
   const action=(args as {p_action?:string}).p_action;
   const data=action?{projectId:project,version:2,status:action==='approve'?'approved':'draft',auditId:'7'}:history;
   return {data,error:code?{code}:null};
  }})},
 };
 type RequestHandler=(request:Request,context:{params:Promise<{orgId:string}>})=>Promise<Response>;
 const exported:{GET?:RequestHandler;POST?:RequestHandler}={};
 new Function('require','exports',route)((id:string)=>{assert.ok(id in deps);return deps[id];},exported);
 assert.ok(exported.GET);
 const execute=(query='project='+project)=>exported.GET!(new Request('https://example.test/finance?'+query),{params:Promise.resolve({orgId:tenant})});
 assert.ok(exported.POST);
 const write=(input:unknown,origin='https://example.test')=>exported.POST!(new Request('https://example.test/finance',{
  method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(input),
 }),{params:Promise.resolve({orgId:tenant})});
 return {execute,write,reads,guardArgs};
}

test('reads the bound approved budget history through the canonical Finance route guard',async()=>{
 const {execute,reads,guardArgs}=fixture();
 const response=await execute();
 assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(guardArgs,[{orgId:tenant,module:'finance',submodule:'finance.margins',action:'view',
  requireMembership:true,allowPlatformSuperadmin:false,authorizeMembershipRoles:false}]);
 assert.deepEqual(reads,[['p6one_finance_budget_history',{p_org:tenant,p_project:project}]]);
 assert.deepEqual(await response.json(),approved);
});

test('refuses disabled authority, malformed scope and an unavailable RPC rather than returning an empty history',async()=>{
 const denied=fixture({denied:true});
 assert.equal((await denied.execute()).status,403);
 assert.deepEqual(denied.reads,[]);
 assert.equal((await fixture({code:'42501'}).execute()).status,403);
 assert.equal((await fixture({code:'PGRST202'}).execute()).status,503);
 assert.equal((await fixture({history:{...approved,projectId:tenant}}).execute()).status,503);
 assert.equal((await fixture().execute('project='+project+'&project='+project)).status,400);
});

test('routes budget commands with an exact decimal amount and rejects foreign origins or dates',async()=>{
 const {write,reads}=fixture();
 const prepare={project,action:'prepare',version:1,revision:0,effectiveOn:'2026-03-01',budget:'24.75'};
 assert.equal((await write(prepare,'https://foreign.test')).status,403);
 assert.equal((await write({...prepare,effectiveOn:'2026-02-31'})).status,400);
 assert.deepEqual(reads,[]);
 assert.equal((await write(prepare)).status,200);
 assert.deepEqual(reads,[['p6one_finance_budget_version_command',{p_org:tenant,p_project:project,p_action:'prepare',
  p_version:1,p_revision:0,p_effective_on:'2026-03-01',p_budget_minor_units:2475}]]);
 assert.equal((await write({project,action:'approve',version:2,revision:1})).status,200);
});
