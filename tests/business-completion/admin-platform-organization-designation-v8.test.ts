import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import ts from "typescript";
import * as designation from "../../src/lib/admin/adminPlatformOrganizationDesignation.ts";
import * as claim from "../../src/lib/admin/adminInvitationClaim.ts";
import * as requestSecurity from "../../src/lib/business/requestSecurity.ts";

const id="a1111111-1111-4111-8111-111111111111";
const endpoint="https://p6one.test/api/platform/admin/organizations/designation";
const rename={id,expectedName:"Existing company",name:"QA New name",reason:"Rename synthetic company"};

class AdminDenied extends Error {
 readonly code="FORBIDDEN";
 readonly status=403;
}

function route(result:{data:unknown;error?:{code:string;message:string}},simulated=false,platform=true){
 const calls:unknown[]=[];
 const {outputText}=ts.transpileModule(readFileSync("src/app/api/platform/admin/organizations/designation/route.ts","utf8"),
  {compilerOptions:{module:ts.ModuleKind.CommonJS}});
 const imports:Record<string,unknown>={
  "next/headers":{cookies:async()=>({has:()=>simulated})},
  "next/server":{NextResponse:Response},
  "@/lib/admin/adminContext":{AdminDenied,requireAdminSection:()=>{
   if(!platform)throw new AdminDenied();
  }},
  "@/lib/admin/adminPlatformOrganizationDesignation":designation,
  "@/lib/admin/adminInvitationClaim":claim,
  "@/lib/business/requestSecurity":requestSecurity,
  "@/lib/server/admin/context":{getAdminContext:async()=>({activeTenantId:null,authoritySource:"platform_superadmin"})},
  "@/lib/server/authorization/requireOrganizationAccess":{ROLE_SIMULATION_COOKIE:"fixture-simulation"},
  "@/lib/supabase/server":{createClient:async()=>({rpc:async(...args:unknown[])=>{calls.push(args);return result;}})},
 };
 const port=createRequire(import.meta.url);
 const handlers={} as {GET(request:Request):Promise<Response>;PATCH(request:Request):Promise<Response>};
 new Function("require","exports",outputText)((path:string)=>imports[path]??port(path),handlers);
 return {calls,
  get(site="same-origin"){return handlers.GET(new Request(endpoint+"?organization="+id,{headers:{"sec-fetch-site":site}}));},
  update(body:unknown=rename,origin="https://p6one.test"){
   return handlers.PATCH(new Request(endpoint,{method:"PATCH",headers:{origin,"sec-fetch-site":"same-origin"},body:JSON.stringify(body)}));
  },
 };
}

test("administrative designation projects only the selected company's identity and allows no alternate payload",async()=>{
 const get=route({data:{id,name:rename.expectedName,owner:"private"}});
 const read=await get.get();
 assert.equal(read.status,200);
 assert.equal(read.headers.get("Cache-Control"),"private, no-store");
 assert.deepEqual(await read.json(),{id,name:rename.expectedName});
 assert.deepEqual(get.calls,[["p6_admin_organization_designation",{p_organization:id}]]);

 const patch=route({data:{id,name:rename.name,reason:"private"}});
 const updated=await patch.update({...rename,name:" "+rename.name+" "});
 assert.equal(updated.status,200);
 assert.deepEqual(await updated.json(),{id,name:rename.name});
 assert.deepEqual(patch.calls,[["p6_admin_rename_organization",{
  p_organization:id,p_expected_name:rename.expectedName,p_name:rename.name,p_reason:rename.reason,
 }]]);
 const invalid=route({data:null});
 assert.equal((await invalid.update({...rename,slug:"new-slug"})).status,400);
 assert.equal((await invalid.update({...rename,name:"Embedded\nline"})).status,400);
 assert.equal(invalid.calls.length,0);
});

test("non-platform, cross-origin and simulated sessions stop before the command",async()=>{
 const restricted=route({data:null},true);
 assert.equal((await restricted.get()).status,403);
 assert.equal((await restricted.update()).status,403);
 assert.deepEqual(restricted.calls,[]);
 const tenant=route({data:null},false,false);
 assert.equal((await tenant.update()).status,403);
 assert.deepEqual(tenant.calls,[]);
 const origin=route({data:null});
 assert.equal((await origin.get("same-site")).status,403);
 assert.equal((await origin.update(rename,"https://other.example.test")).status,403);
 assert.deepEqual(origin.calls,[]);
});

test("database denials, optimistic lock conflicts and invalid receipts are never reported as success",async()=>{
 for(const item of [
  {result:{data:null,error:{code:"42501",message:"MFA_REQUIRED"}},status:403},
  {result:{data:null,error:{code:"P0002",message:"NOT_FOUND"}},status:404},
  {result:{data:null,error:{code:"40001",message:"ORGANIZATION_CONFLICT"}},status:409},
  {result:{data:null,error:{code:"PGRST202",message:"Missing RPC"}},status:503},
  {result:{data:{id,name:"Wrong name"}},status:503},
 ])assert.equal((await route(item.result).update()).status,item.status);
});

test("the Golden platform company drawer lets the exact read decide eligibility independently of the visible URL",()=>{
 const workspace=readFileSync("src/components/admin/AdminWorkspace.tsx","utf8");
 const component=readFileSync("src/components/admin/AdminOrganizationDesignation.tsx","utf8");
 assert.match(workspace,/platform&&selectedOrganization\.type==="company"&&\s*<AdminOrganizationDesignation key=\{selectedOrganization.id\}/);
 assert.doesNotMatch(workspace,/selectedOrganization\.slug\.startsWith\("qa-"\)/);
 assert.match(component,/method:"PATCH",cache:"no-store"/);
 assert.match(component,/expectedName:loaded.name/);
 assert.match(component,/response.status===409\?"conflict"/);
 assert.match(component,/router\.refresh\(\)/);
});

function mountDesignationPanel({readStatus=200,patchStatus=200,readId=id}={}){
 const source=readFileSync("src/components/admin/AdminOrganizationDesignation.tsx","utf8");
 const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
 const port=createRequire(import.meta.url);
 const state:unknown[]=[];
 let hook=0;
 let refreshes=0;
 let current=rename.expectedName;
 let effectKeys:readonly unknown[]=[];
 let cleanup:(()=>void)|undefined;
 const patches:unknown[]=[];
 const imports:Record<string,unknown>={
  react:{
   useState:(initial:unknown)=>{
    const slot=hook++;
    if(!(slot in state))state[slot]=initial;
    return [state[slot],(next:unknown)=>{state[slot]=typeof next==="function"?next(state[slot]):next;}];
   },
   useRef:(initial:unknown)=>{const slot=hook++;return state[slot]??(state[slot]={current:initial});},
   useEffect:(effect:()=>()=>void,keys:readonly unknown[])=>{
    if(keys.some((key,index)=>key!==effectKeys[index])){
     cleanup?.();effectKeys=keys;cleanup=effect();
    }
   },
  },
  "next/navigation":{useRouter:()=>({refresh:()=>{refreshes++;}})},
  "@/components/golden/GoldenPage":{goldenInputClassName:"golden"},
  "@/components/p6/P6Primitives":{P6Button:"button",P6SectionCard:"section"},
  "@/components/p6/P6ReasonField":{P6ReasonField:"textarea"},
  "@/components/admin/AdminOrganizationClassification":{AdminOrganizationClassification:"classification"},
  "@/components/admin/AdminOrganizationOwner":{AdminOrganizationOwner:"ownership"},
  "@/lib/admin/adminPlatformOrganizationDesignation":designation,
 };
 const requests:string[]=[];
 const fetchFixture=async(url:string,request?:RequestInit)=>{
  requests.push(url);
  if(request?.method!=="PATCH")return readStatus===200?Response.json({id:readId,name:current}):Response.json({}, {status:readStatus});
  const body=JSON.parse(String(request.body));
  patches.push(body);
  if(patchStatus!==200)return Response.json({}, {status:patchStatus});
  if(body.expectedName!==current)return Response.json({error:"ORGANIZATION_CONFLICT"},{status:409});
  current=body.name;
  return Response.json({id,name:current});
 };
 type Element={type:string;props:{children?:unknown;disabled?:boolean;value?:string;
  onClick?:()=>void;onChange?:(value:unknown)=>void;onSubmit?:(event:{preventDefault():void})=>Promise<void>}};
 const mounted={} as {AdminOrganizationDesignation(props:{organization:string;language:"EN"}):Element};
 new Function("require","exports","fetch",outputText)((path:string)=>imports[path]??port(path),mounted,fetchFixture);
 function all(value:unknown):Element[]{
  if(Array.isArray(value))return value.flatMap(all);
  if(!value||typeof value!=="object"||!("props" in value))return [];
  const element=value as Element;
  return [element,...all(element.props.children)];
 }
 function render(){hook=0;return all(mounted.AdminOrganizationDesignation({organization:id,language:"EN"}));}
 const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));
 const control=(type:string,label?:string)=>{
  const found=render().find(item=>item.type===type&&(label===undefined||item.props.children===label));
  assert.ok(found,"Missing "+type+" "+(label??""));
  return found.props;
 };
 return {render,control,flush,patches,requests,setCurrent:(value:string)=>{current=value;},current:()=>current,refreshes:()=>refreshes};
}

test("the server's exact designation controls whether any commercial command mounts",async()=>{
 const good=mountDesignationPanel();
 assert.deepEqual(good.render(),[]);
 await good.flush();
 assert.deepEqual(good.requests,["/api/platform/admin/organizations/designation?organization="+id]);
 assert.ok(good.render().some(item=>item.type==="classification"));
 assert.ok(good.render().some(item=>item.type==="ownership"));
 good.control("button","Edit organization name");
 for(const options of [{readStatus:404},{readStatus:403},{readStatus:503},{readId:"22222222-2222-4222-8222-222222222222"}]){
  const restricted=mountDesignationPanel(options);
  assert.deepEqual(restricted.render(),[]);
  await restricted.flush();
  const rendered=restricted.render();
  if(options.readStatus===404)assert.deepEqual(rendered,[]);
  assert.equal(rendered.some(item=>item.type==="classification"||item.type==="ownership"||item.props.children==="Edit organization name"),false);
  assert.deepEqual(restricted.patches,[]);
 }
});

test("an authority lost at save clears the draft and removes all company commands",async()=>{
 for(const patchStatus of [401,403,404]){
  const panel=mountDesignationPanel({patchStatus});
  panel.render();
  await panel.flush();
  panel.control("button","Edit organization name").onClick?.();
  panel.control("input").onChange?.({target:{value:rename.name}});
  panel.control("textarea").onChange?.(rename.reason);
  await panel.control("form").onSubmit?.({preventDefault(){}});
  assert.deepEqual(panel.patches,[rename]);
  assert.equal(panel.refreshes(),0);
  assert.equal(panel.render().some(item=>["classification","ownership","form"].includes(item.type)),false);
  assert.ok(panel.render().some(item=>item.props.children==="This action requires an AAL2 Super Admin session and an authorized test organization."));
 }
});

test("reloading a conflicting designation preserves the proposed name and reason until an explicit retry",async()=>{
 const panel=mountDesignationPanel();
 const {render,flush,control,patches}=panel;
 render();
 await flush();
 control("button","Edit organization name").onClick?.();
 control("input").onChange?.({target:{value:rename.name}});
 control("textarea").onChange?.(rename.reason);

 panel.setCurrent("Name from another session");
 await control("form").onSubmit?.({preventDefault(){}});
 assert.equal(control("button","Save name").disabled,true);
 assert.equal(patches.length,1);
 control("button","Reload name").onClick?.();
 render();
 await flush();

 assert.equal(control("input").value,rename.name);
 assert.equal(control("textarea").value,rename.reason);
 assert.ok(render().some(item=>item.type==="p"&&JSON.stringify(item.props.children).includes(panel.current())));
 assert.equal(patches.length,1,"Reload must not retry the mutation");
 await control("form").onSubmit?.({preventDefault(){}});
 assert.deepEqual(patches,[rename,{...rename,expectedName:"Name from another session"}]);
 assert.equal(panel.current(),rename.name);
 assert.equal(panel.refreshes(),1);
 assert.ok(render().some(item=>item.props.children==="The organization name was saved."));
});
