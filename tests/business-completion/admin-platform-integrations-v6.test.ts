import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { createElement, type ReactNode, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { platformSubscriptionCoverageLimit,projectPlatformSubscriptionCoverage,type AdminPlatformIntegrationCheck,type AdminPlatformIntegrationRuntime } from "../../src/lib/admin/adminPlatformIntegrationCoverage.ts";
import {parseAdminPlatformFeatureCatalogue} from "../../src/lib/admin/adminPlatformFeatureCatalogue.ts";
import * as deployment from "../../src/lib/auth/ovhDemoDeployment.ts";

test("contract provenance is counted from the canonical response without exposing raw metadata",()=>{
 const coverage=projectPlatformSubscriptionCoverage([
  {source:"manual_admin",id:"fixture-id",reason:"must-not-leak"},
  {source:"migration"},{source:"stripe_future"},{source:"unexpected-future-source"},
 ],4);
 assert.deepEqual(coverage,{
  state:"ready",counts:{manual:1,migrated:1,stripeReference:1,unknown:1},observed:4,total:4,
 });
 assert.doesNotMatch(JSON.stringify(coverage),/fixture-id|must-not-leak|unexpected-future-source/);
});

test("confirmed empty, partial coverage and failed source contracts remain distinct",()=>{
 assert.deepEqual(projectPlatformSubscriptionCoverage([],0),{
  state:"ready",counts:{manual:0,migrated:0,stripeReference:0,unknown:0},observed:0,total:0,
 });
 const partial=projectPlatformSubscriptionCoverage([{source:"manual_admin"}],300);
 assert.equal(partial.state,"ready");
 if(partial.state==="ready")assert.deepEqual([partial.observed,partial.total],[1,300]);
 for(const malformed of [
  projectPlatformSubscriptionCoverage(null,0),
  projectPlatformSubscriptionCoverage([],null),
  projectPlatformSubscriptionCoverage([],2),
  projectPlatformSubscriptionCoverage([{source:"manual_admin"}],0),
  projectPlatformSubscriptionCoverage([{source:null}],1),
  projectPlatformSubscriptionCoverage(Array.from({length:platformSubscriptionCoverageLimit+1},()=>({source:"manual_admin"})),251),
 ])assert.deepEqual(malformed,{state:"unavailable"});
});

test("the existing platform route verifies assurance before selecting only contract sources",()=>{
 const route=readFileSync("src/app/platform/admin/integrations/page.tsx","utf8");
 const server=readFileSync("src/lib/server/admin/platformIntegrationCoverage.ts","utf8");
 assert.match(route,/getAdminContext\("platform"\)/);
 assert.match(route,/requireAdminSection\(context,"integrations"\)/);
 assert.match(route,/readAdminPlatformIntegrationCoverage\(context,check==="1"\)/);
 assert.match(server,/context\.scope!=="platform"\|\|context\.activeTenantId!==null\|\|context\.authoritySource!=="platform_superadmin"/);
 assert.match(server,/cookies\(\)\)\.has\(ROLE_SIMULATION_COOKIE\)/);
 assert.ok(server.indexOf('currentLevel!=="aal2"')<server.indexOf('db.from("platform_subscriptions")'));
 assert.match(server,/platform_subscriptions"\)\.select\("source",\{count:"exact"\}\)\s*\.eq\("is_current",true\)\.order\("id"\)\.range/);
 assert.doesNotMatch(server,/fetch\(|assign_platform_subscription|service_role|STRIPE_/);
});

function render(language:"FR"|"EN",coverage:ReturnType<typeof projectPlatformSubscriptionCoverage>|null,
 runtime:AdminPlatformIntegrationRuntime|null=null,check:AdminPlatformIntegrationCheck|null=null){
 const mount=ts.transpileModule(readFileSync("src/components/admin/AdminPlatformIntegrations.tsx","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,},
 });
 const realRequire=createRequire(import.meta.url);
 const section=({title,children}:{title?:string;children?:ReactNode})=>createElement("section",null,title,children);
 const imports:Record<string,unknown>={
  "next/link":{default:({href,children}:{href:string;children:ReactNode})=>createElement("a",{href},children)},
  "@/components/admin/AdminPlatformNavigation":{
   AdminPlatformSectionSelector:()=>null,
   adminPlatformHelp:()=>({title:"Help",content:{}}),
  },
  "@/components/ui/PageHelp":{default:()=>null},
  "@/components/p6/p6SelectorLanguage":{useP6SelectorLanguage:()=>language},
  "@/components/golden/GoldenPage":{goldenSecondaryButtonClassName:"button"},
  "@/components/p6/P6Primitives":{
   P6PageShell:({children,composition}:{children:ReactNode;composition:{header:ReactNode}})=>createElement("main",null,composition.header,children),
   P6PageHeader:({title}:{title:string})=>createElement("h1",null,title),
   P6Button:({type,children}:{type:"submit";children:ReactNode})=>createElement("button",{type},children),
   P6CoverageNotice:section,P6SectionCard:section,P6SemanticBadge:()=>null,
   P6PropertyGrid:({items}:{items:Array<{label:string;value:number}>})=>createElement(
    "dl",null,...items.flatMap(item=>[
     createElement("dt",{key:item.label},item.label),
     createElement("dd",{key:item.label+"-value"},item.value),
    ]),
   ),
  },
 };
 const exports:Record<string,ComponentType<{coverage:typeof coverage;runtime:typeof runtime;check:typeof check}>>={};
 new Function("require","exports",mount.outputText)((path:string)=>imports[path]??realRequire(path),exports);
 return renderToStaticMarkup(createElement(exports.AdminPlatformIntegrations,{coverage,runtime,check}));
}

test("the mounted workspace shows the recorded sources and genuine coverage without claiming provider availability",()=>{
 const partial=projectPlatformSubscriptionCoverage([{source:"manual_admin"},{source:"stripe_future"}],300);
 const fr=render("FR",partial);
 assert.match(fr,/Administration manuelle<\/dt><dd>1/);
 assert.match(fr,/Référence Stripe prévue<\/dt><dd>1/);
 assert.match(fr,/Couverture partielle/);
 assert.match(fr,/2 abonnements analysés sur 300 visibles/);
 assert.match(fr,/href="\/platform\/admin\/subscriptions"/);
 assert.match(render("EN",projectPlatformSubscriptionCoverage([],0)),/No current subscriptions visible/);
 assert.match(render("FR",{state:"unavailable"}),/Lecture du registre indisponible/);
 assert.match(render("EN",null),/Founder AAL2 session/);
});

test("integration runtime obeys the verified platform guard and exposes only the approved public address",async()=>{
 const source=readFileSync("src/lib/server/admin/platformIntegrationCoverage.ts","utf8");
 const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const context={scope:"platform",activeTenantId:null,authoritySource:"platform_superadmin"};
 let simulated=false;
 let assurance:string|null="aal2";
 let reads=0;
 let catalogueReads=0;
 let subscriptions:unknown={error:true};
 let catalogue:unknown={error:null,data:{scope:"platform",rows:[]}};
 let catalogueTimeout=false;
 const signals:AbortSignal[]=[];
 const readSubscriptions=async()=>{reads++;return subscriptions;};
 const env={NODE_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://rstazhtzkfftspusooqc.supabase.co",
  NEXT_PUBLIC_P6ONE_DEMO_ORIGIN:deployment.ovhPublicDemoOrigin,SUPABASE_SERVICE_ROLE_KEY:"fixture-secret"};
 const imports:Record<string,unknown>={
  "server-only":{},"next/headers":{cookies:async()=>({has:()=>simulated})},
  "@/lib/admin/adminPlatformIntegrationCoverage":{platformSubscriptionCoverageLimit,projectPlatformSubscriptionCoverage},
  "@/lib/admin/adminPlatformFeatureCatalogue":{parseAdminPlatformFeatureCatalogue},
  "@/lib/auth/ovhDemoDeployment":deployment,
  "@/lib/server/authorization/requireOrganizationAccess":{ROLE_SIMULATION_COOKIE:"simulation"},
  "@/lib/supabase/server":{createClient:async()=>({
   auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:assurance}})}},
   from:()=>({select:()=>({eq:()=>({order:()=>({range:()=>({then:(resolve:(value:unknown)=>unknown)=>readSubscriptions().then(resolve),
    abortSignal:(signal:AbortSignal)=>{signals.push(signal);return readSubscriptions();}})})})})}),
   rpc:(name:string,args:unknown,options:{get:boolean})=>({abortSignal:async(signal:AbortSignal)=>{
    assert.equal(name,"p6_admin_feature_catalog");assert.equal(args,undefined);assert.deepEqual(options,{get:true});
    signals.push(signal);catalogueReads++;
    if(catalogueTimeout)throw new Error("private catalogue error");return catalogue;
   }}),
  })},
 };
 const exports={} as {readAdminPlatformIntegrationCoverage(context:{scope:string;activeTenantId:null;authoritySource:string},run?:boolean):Promise<{
  runtime:AdminPlatformIntegrationRuntime;coverage:ReturnType<typeof projectPlatformSubscriptionCoverage>;check:AdminPlatformIntegrationCheck|null}|null>};
 new Function("require","exports","process",outputText)((path:string)=>imports[path],exports,{env});
 const read=exports.readAdminPlatformIntegrationCoverage;
 assert.equal(await read({...context,scope:"tenant"},true),null);
 assert.equal(await read({...context,authoritySource:"tenant_admin"},true),null);
 simulated=true;
 assert.equal(await read(context,true),null);
 simulated=false;
 assurance="aal1";
 assert.equal(await read(context,true),null);
 assert.equal(reads,0);
 assert.equal(catalogueReads,0);
 assurance="aal2";
 const result=await read(context);
 assert.deepEqual(result,{runtime:{authAssurance:"aal2",deployment:"ovh_demo",publicDemoUrl:"https://demo.p6one.com"},coverage:{state:"unavailable"},check:null});
 assert.equal(reads,1);
 assert.equal(catalogueReads,0);
 assert.ok(result);
 const en=render("EN",result.coverage,result.runtime);
 assert.match(en,/Supabase Auth · Session verified at AAL2/);
 assert.match(en,/href="https:\/\/demo.p6one.com"/);
 assert.match(en,/Register unavailable/);
 assert.match(en,/action="\/platform\/admin\/integrations" method="get"/);
 assert.match(en,/name="check" value="1"/);
 assert.doesNotMatch(en,/Last check/);
 assert.doesNotMatch(JSON.stringify(result),/fixture-secret|rstazhtzkfftspusooqc/);
 env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN=deployment.ovhDemoOrigin;
 const privateDemo=await read(context);
 assert.equal(privateDemo?.runtime.deployment,"ovh_demo");
 assert.equal(privateDemo?.runtime.publicDemoUrl,null);
 assert.doesNotMatch(JSON.stringify(privateDemo),/p6one-qa\.test/);
 env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN="https://injected.example";
 const unknown=await read(context);
 assert.deepEqual(unknown?.runtime,{authAssurance:"aal2",deployment:"unclassified",publicDemoUrl:null});
 assert.doesNotMatch(JSON.stringify(unknown),/injected\.example/);

 const firstCheck=await read(context,true);
 assert.ok(firstCheck?.check);
 assert.deepEqual({...firstCheck.check,checkedAt:null},{checkedAt:null,auth:"available",subscriptions:"unavailable",catalogue:"empty"});
 assert.ok(Number.isFinite(Date.parse(firstCheck.check.checkedAt)));
 assert.equal(catalogueReads,1);
 assert.deepEqual(signals,[signals[0],signals[0]]);
 const enCheck=render("EN",firstCheck.coverage,firstCheck.runtime,firstCheck.check);
 assert.match(enCheck,/Accessible · no visible data/);
 assert.match(enCheck,/Unavailable or access denied/);
 assert.match(enCheck,/Last check \(UTC\)/);
 subscriptions={data:[],count:0,error:null};
 catalogueTimeout=true;
 const rerun=await read(context,true);
 assert.ok(rerun?.check);
 assert.equal(rerun.check.subscriptions,"empty");
 assert.equal(rerun.check.catalogue,"unavailable");
 assert.doesNotMatch(JSON.stringify(rerun),/private catalogue error/);
 subscriptions={data:[{source:"manual_admin",privateId:"omit"}],count:1,error:null};
 catalogueTimeout=false;
 catalogue={data:{scope:"platform",rows:[{feature_key:"projects",category:"Projects",fr_label:"Projets",description:"Scope",availability:"AVAILABLE",
  entitlement_key:"module.projects",display_order:1,scope_note:"Scope",module_key:null,module_label:null,module_active:null}]},error:null};
 const healthy=await read(context,true);
 assert.equal(healthy?.check?.subscriptions,"available");
 assert.equal(healthy?.check?.catalogue,"available");
 assert.doesNotMatch(JSON.stringify(healthy),/privateId|feature_key/);
});
