import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import ts from "typescript";
import * as contract from "../../src/lib/admin/adminSupportMandate.ts";

const organization="10000000-0000-4000-8000-000000000001",request="30000000-0000-4000-8000-000000000001";
const receipt={organization_id:organization,party:"platform",mandate:{id:request,state:"pending",requested_at:"2026-12-04T10:00:00Z",
 expires_at:"2026-12-04T12:00:00Z",reason:"Check synthetic access record",decision_reason:null}};
const input={organization,party:"platform",action:"request",id:request,reason:receipt.mandate.reason};
const source=readFileSync("src/lib/server/admin/supportMandateActions.ts","utf8");
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;

function mount(options:{demo?:boolean;simulation?:boolean;authority?:string;otherCompany?:boolean;data?:unknown;code?:string;
 persisted?:unknown;readCode?:string;lostResponse?:boolean}={}){
 const calls:Array<[string,unknown,unknown]>=[];
 const modules:Record<string,unknown>={
  "next/headers":{cookies:async()=>({has:()=>Boolean(options.simulation)})},
  "@/lib/admin/adminContext":{requireAdminSection:()=>null,activeAdminMembership:(value:unknown)=>Boolean(value)},
  "@/lib/admin/adminSupportMandate":contract,
  "@/lib/auth/ovhDemoDeployment":{isOvhDemoDeployment:()=>options.demo??true},
  "@/lib/server/admin/context":{getAdminContext:async(scope:string,tenant?:string)=>({scope,
    authoritySource:options.authority??(scope==="platform"?"platform_superadmin":"tenant_owner"),
    activeTenantId:scope==="platform"?null:options.otherCompany?request:tenant,actorPlatformRole:scope==="platform"?"platform_superadmin":null,
    actorTenantMembership:scope==="tenant"?{status:"active",organization_id:tenant}:null})},
  "@/lib/server/authorization/requireOrganizationAccess":{ROLE_SIMULATION_COOKIE:"simulation"},
  "@/lib/supabase/server":{createClient:async()=>({rpc:async(name:string,args:unknown,readOnly:unknown)=>{
   calls.push([name,args,readOnly]);
   if(name==="p6_admin_support_mandate")return {data:options.persisted??options.data??receipt,error:options.readCode?{code:options.readCode}:null};
   if(options.lostResponse)throw Error("Connection lost after request");
   return {data:options.data??receipt,error:options.code?{code:options.code}:null};
  }})},
 };
 const actions={} as {readSupportMandate(organization:string,party:contract.SupportParty):Promise<unknown>;saveSupportMandate(input:unknown):Promise<unknown>};
 new Function("require","exports",compiled)((name:string)=>modules[name],actions);
 return {actions,calls};
}

test("the request and its exact two-hour window are projected without credential, grant or object data",()=>{
 assert.deepEqual(contract.projectSupportMandate({...receipt,mandate:{...receipt.mandate,grant:"must-not-leak",session_id:"private"}},organization,"platform"),receipt);
 assert.equal(contract.projectSupportMandate({...receipt,mandate:{...receipt.mandate,expires_at:"2026-12-04T13:00:00Z"}},organization,"platform"),null);
 assert.equal(contract.projectSupportMandate({...receipt,organization_id:request},organization,"platform"),null);
 assert.equal(contract.projectSupportMandate(receipt,organization,"owner"),null);
 assert.equal(contract.supportMandateCommand({...input,action:"approve"}),null);
 assert.equal(contract.supportMandateCommand({...input,party:"owner"}),null);
});

test("the platform can only request via the canonical RPC and the named tenant owner decides",async()=>{
 const platform=mount();
 assert.deepEqual(await platform.actions.readSupportMandate(organization,"platform"),receipt);
 assert.deepEqual(await platform.actions.saveSupportMandate(input),{state:"saved",page:receipt});
 assert.deepEqual(platform.calls,[["p6_admin_support_mandate",{p_tenant:organization,p_party:"platform"},{get:true}],
  ["p6_admin_support_mandate_command",{p_tenant:organization,p_party:"platform",p_action:"request",p_request:request,p_reason:input.reason},undefined],
  ["p6_admin_support_mandate",{p_tenant:organization,p_party:"platform"},{get:true}]]);
 const approved={...receipt,party:"owner",mandate:{...receipt.mandate,state:"approved",decision_reason:"Approve synthetic support"}};
 const owner=mount({data:approved});
 assert.deepEqual(await owner.actions.saveSupportMandate({...input,party:"owner",action:"approve",reason:"Approve synthetic support"}),{state:"saved",page:approved});
 const denied=mount({authority:"tenant_admin"});
 assert.deepEqual(await denied.actions.saveSupportMandate({...input,party:"owner",action:"approve"}),{state:"unavailable"});
 assert.deepEqual(denied.calls,[]);
});

test("other environments, simulation, wrong tenant and malformed or denied receipts cannot enable the product flow",async()=>{
 for(const options of [{demo:false},{simulation:true},{otherCompany:true}]){
  const run=mount(options);
  assert.equal(await run.actions.readSupportMandate(organization,"owner"),null);
  assert.deepEqual(run.calls,[]);
 }
 assert.deepEqual(await mount({code:"40001"}).actions.saveSupportMandate(input),{state:"conflict"});
 assert.deepEqual(await mount({data:{...receipt,mandate:{...receipt.mandate,id:organization}}}).actions.saveSupportMandate(input),{state:"verification_pending"});
 const root=readFileSync("src/components/admin/AdminRoute.tsx","utf8");
 const company=readFileSync("src/components/admin/AdminOrganizationAdministration.tsx","utf8");
 assert.match(root,/authoritySource==="tenant_owner"[\s\S]*<AdminSupportMandate .*party="owner"/);
 assert.match(company,/<AdminSupportMandate organization=\{organization\} party="platform"/);
});

test("each mandate transition must match the submitted reason and the fresh state on the same tenant",async()=>{
 const reason="Decide synthetic support request";
 for(const [party,action,state] of [
  ["platform","withdraw","withdrawn"],["owner","approve","approved"],
  ["owner","decline","declined"],["owner","revoke","revoked"],
 ]){
  const command={...input,party,action,reason};
  const decision={...receipt,party,mandate:{...receipt.mandate,state,decision_reason:reason}};
  const accepted=mount({data:decision});
  assert.deepEqual(await accepted.actions.saveSupportMandate(command),{state:"saved",page:decision});
  assert.deepEqual(accepted.calls.map(([name])=>name),["p6_admin_support_mandate_command","p6_admin_support_mandate"]);
  for(const options of [
   {data:{...decision,mandate:{...decision.mandate,state:"pending"}}},
   {data:{...decision,mandate:{...decision.mandate,decision_reason:"Another action reason"}}},
   {data:decision,persisted:{...decision,organization_id:request}},
   {data:decision,persisted:{...decision,mandate:{...decision.mandate,state:"expired"}}},
   {data:decision,readCode:"42501"},
   {lostResponse:true},
  ]){
   const run=mount(options);
   assert.deepEqual(await run.actions.saveSupportMandate(command),{state:"verification_pending"});
   assert.equal(run.calls.filter(([name])=>name==="p6_admin_support_mandate_command").length,1);
  }
 }
 assert.deepEqual(await mount({data:{...receipt,mandate:{...receipt.mandate,reason:"A different request"}}}).actions.saveSupportMandate(input),{state:"verification_pending"});
 assert.deepEqual(await mount({data:{...receipt,mandate:{...receipt.mandate,decision_reason:"Unexpected decision reason"}}}).actions.saveSupportMandate(input),{state:"verification_pending"});
});

test("the support card recovers an ambiguous approval using reads only",async()=>{
 const code=ts.transpileModule(readFileSync("src/components/admin/AdminSupportMandate.tsx","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
 }).outputText;
 const state:unknown[]=[],writes:unknown[]=[],reads:unknown[]=[];
 let hook=0,mounted=false;
 const reason="Approve synthetic support";
 const pending={...receipt,party:"owner"},approved={...pending,mandate:{...pending.mandate,state:"approved",decision_reason:reason}};
 const modules:Record<string,unknown>={
  react:{useState:(initial:unknown)=>{
   const slot=hook++;
   if(!(slot in state))state[slot]=initial;
   return [state[slot],(next:unknown)=>{state[slot]=next;}];
  },useRef:(current:unknown)=>{const slot=hook++;return state[slot]??(state[slot]={current});},
  useEffect:(effect:()=>void)=>{if(!mounted){mounted=true;effect();}}},
  "@/components/golden/GoldenPage":{goldenInputClassName:"golden"},
  "@/components/p6/P6Primitives":{P6Button:"button",P6SectionCard:"section"},
  "@/components/p6/p6SelectorLanguage":{useP6SelectorLanguage:()=>"EN"},
  "@/lib/server/admin/supportMandateActions":{
   readSupportMandate:async(...args:unknown[])=>{reads.push(args);return [pending,null,approved][reads.length-1];},
   saveSupportMandate:async(input:unknown)=>{writes.push(input);return {state:"verification_pending"};},
  },
 };
 type Element={type:string;props:{children?:unknown;onClick?:()=>void;
  onSubmit?:(event:{preventDefault():void;currentTarget:unknown})=>Promise<void>}};
 const view={} as {AdminSupportMandate(props:{organization:string;party:"owner"}):Element};
 const port=createRequire(import.meta.url);
 new Function("require","exports","FormData",code)((path:string)=>modules[path]??port(path),view,class {get(){return reason;}});
 const nodes=(value:unknown):Element[]=>{
  if(Array.isArray(value))return value.flatMap(nodes);
  if(!value||typeof value!=="object"||!("props" in value))return [];
  const element=value as Element;
  return [element,...nodes(element.props.children)];
 };
 const render=()=>{hook=0;return nodes(view.AdminSupportMandate({organization,party:"owner"}));};
 const button=(label:string)=>render().find(node=>node.type==="button"&&node.props.children===label);
 const click=(label:string)=>{const handler=button(label)?.props.onClick;assert.ok(handler);handler();};
 const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));
 render();await flush();
 click("Approve the mandate");
 const submit=render().find(node=>node.type==="form")?.props.onSubmit;
 assert.ok(submit);
 await submit({preventDefault(){},currentTarget:{}});
 assert.deepEqual(writes,[{organization,party:"owner",action:"approve",reason,id:request}]);
 assert.equal(button("Approve the mandate"),undefined);
 assert.equal(button("Confirm"),undefined);
 click("Refresh");await flush();
 assert.equal(button("Confirm"),undefined);
 click("Refresh");await flush();
 assert.ok(button("Revoke the mandate"));
 assert.equal(writes.length,1);
 assert.deepEqual(reads,[[organization,"owner"],[organization,"owner"],[organization,"owner"]]);
});
