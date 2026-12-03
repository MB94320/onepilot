import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { createElement, type ReactNode, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { platformSubscriptionCoverageLimit,projectPlatformSubscriptionCoverage } from "../../src/lib/admin/adminPlatformIntegrationCoverage.ts";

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
 assert.match(server,/context\.scope!=="platform"\|\|context\.activeTenantId!==null\|\|context\.authoritySource!=="platform_superadmin"/);
 assert.match(server,/cookies\(\)\)\.has\(ROLE_SIMULATION_COOKIE\)/);
 assert.ok(server.indexOf('currentLevel!=="aal2"')<server.indexOf('db.from("platform_subscriptions")'));
 assert.match(server,/platform_subscriptions"\)\.select\("source",\{count:"exact"\}\)\s*\.eq\("is_current",true\)\.order\("id"\)\.range/);
 assert.doesNotMatch(server,/fetch\(|assign_platform_subscription|service_role|STRIPE_/);
});

function render(language:"FR"|"EN",coverage:ReturnType<typeof projectPlatformSubscriptionCoverage>|null){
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
   P6CoverageNotice:section,P6SectionCard:section,P6SemanticBadge:()=>null,
   P6PropertyGrid:({items}:{items:Array<{label:string;value:number}>})=>createElement(
    "dl",null,...items.flatMap(item=>[
     createElement("dt",{key:item.label},item.label),
     createElement("dd",{key:item.label+"-value"},item.value),
    ]),
   ),
  },
 };
 const exports:Record<string,ComponentType<{coverage:typeof coverage}>>={};
 new Function("require","exports",mount.outputText)((path:string)=>imports[path]??realRequire(path),exports);
 return renderToStaticMarkup(createElement(exports.AdminPlatformIntegrations,{coverage}));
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
