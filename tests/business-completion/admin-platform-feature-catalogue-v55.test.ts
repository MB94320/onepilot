import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import * as catalogue from "../../src/lib/admin/adminPlatformFeatureCatalogue.ts";
import { readAdminModel } from "../../src/lib/server/admin/readModelCore.ts";
import type { AdminContext } from "../../src/lib/admin/adminContext.ts";
import { p6CopyDataText } from "../../src/lib/p6-ui/copyData.ts";
import { domainLabel } from "../../src/lib/p6-ui/domainLabels.ts";
import { mergeWorkspaceQuery } from "../../src/lib/p6-ui/workspaceQuery.ts";

const {parseAdminPlatformFeatureCatalogue}=catalogue;

const platform:AdminContext={
 scope:"platform",activeTenantId:null,tenantReference:null,tenantName:null,actorId:"synthetic",
 actorPlatformRole:"platform_superadmin",actorTenantMembership:null,authoritySource:"platform_superadmin",
 permissions:["READ","ADMIN"],entitlements:[],entitlementPlanVersionId:null,
};

const actual={
 feature_key:"quality.capa",category:"Qualité",fr_label:"Audits",description:"Description publiée",
 entitlement_key:"feature.quality_advanced",availability:"AVAILABLE",display_order:10,
 scope_note:"Les contrôles métier restent applicables.",module_key:"quality",module_label:"Qualité",module_active:true,
};
const planned={...actual,feature_key:"ai.writing",availability:"PLANNED",display_order:40,
 module_key:null,module_label:null,module_active:null};
const source={scope:"platform",rows:[planned,actual]};

function fixture(metadata:unknown=source,missing=false){
 const calls:string[]=[];
 const db={
  rpc:async(name:string)=>{
   calls.push(name);
   if(name==="p6_admin_feature_catalog"&&!missing)return {data:metadata,error:null};
   return {data:null,error:{code:"PGRST202"}};
  },
  from:(name:string)=>{
   const builder={
    select:()=>builder,order:()=>builder,range:()=>builder,eq:()=>builder,
    then:(resolve:(value:unknown)=>unknown)=>Promise.resolve(resolve({
     data:name==="organizations"?[{id:"tenant-id",name:"Fixture tenant",slug:"fixture"}]:[],error:null,count:0,
    })),
   };
   return builder;
  },
 } as unknown as Parameters<typeof readAdminModel>[0];
 return {db,calls};
}

test("canonical feature projection retains exact availability and module state, with stable order and no incidental fields",()=>{
 const rows=parseAdminPlatformFeatureCatalogue({scope:"platform",rows:[planned,{...actual,private_data:"sentinel"}]});
 assert.deepEqual(rows?.map(row=>[row.id,row.availability,row.module_active]),[["quality.capa","AVAILABLE",true],["ai.writing","PLANNED",null]]);
 assert.doesNotMatch(JSON.stringify(rows),/sentinel/);
 assert.equal(parseAdminPlatformFeatureCatalogue({scope:"tenant",rows:[actual]}),null);
 assert.equal(parseAdminPlatformFeatureCatalogue({scope:"platform",rows:[actual,actual]}),null);
 assert.equal(parseAdminPlatformFeatureCatalogue({scope:"platform",rows:[{...actual,availability:"PAID"}]}),null);
 assert.equal(parseAdminPlatformFeatureCatalogue({scope:"platform",rows:[{...actual,module_key:null}]}),null);
 assert.deepEqual(parseAdminPlatformFeatureCatalogue({scope:"platform",rows:[]}),[]);
});

test("plan workspace shows available canonical feature metadata independently from proposed commercial plans",async()=>{
 const {db,calls}=fixture();
 const read=await readAdminModel(db,platform,"plans");
 assert.equal(read.commercialState,"PREPARED");
 assert.deepEqual(read.platformFeatures?.map(row=>row.id),["quality.capa","ai.writing"]);
 assert.deepEqual(calls,["p6_subscription_foundation","p6_admin_feature_catalog"]);
});

test("missing or malformed live metadata never falls back to the proposed feature catalogue",async()=>{
 for(const config of [fixture({},false),fixture(null,true)]){
  const read=await readAdminModel(config.db,platform,"plans");
  assert.equal(read.commercialState,"PREPARED");
  assert.equal(read.platformFeatures,null);
 }
 const {db,calls}=fixture();
 await assert.rejects(readAdminModel(db,{...platform,scope:"tenant",activeTenantId:"tenant-id",tenantName:"Fixture tenant",authoritySource:"tenant_admin"},"plans"),/ROLE_DENIED/);
 assert.deepEqual(calls,[]);
});

test("the mounted platform workspace exposes the canonical table and keeps commercial comparison independent",()=>{
 const workspace=readFileSync("src/components/admin/AdminWorkspace.tsx","utf8");
 const table=readFileSync("src/components/admin/AdminPlatformFeatureCatalogue.tsx","utf8");
 assert.match(workspace,/platform&&section==="plans"&&<AdminPlatformFeatureCatalogue features=\{model.platformFeatures\}/);
 assert.match(table,/features===null\?<P6CoverageNotice/);
 assert.match(table,/onSelect=\{setDetail\}/);
 assert.match(table,/\{label:labels.entitlement,value:detail.entitlement_key\}/);
 assert.doesNotMatch(table,/mutate|adminCommand|set_licensed_seats|change_plan/);
});

test("the exact feature opens on reload and copy/export includes canonical references",()=>{
 const encoded=ts.transpileModule(readFileSync("src/components/admin/AdminPlatformFeatureCatalogue.tsx","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
 }).outputText;
 type Feature=catalogue.AdminPlatformFeature;
 type TableConfig={selectedId?:string;onSelect:(row:Feature)=>void;exportConfig:{columns:{key:string;label:string;value:(row:Feature)=>string}[]}};
 let search=new URLSearchParams('admin_plan=pro&admin_feature=quality.capa');
 let captured:TableConfig|undefined;
 let closeDrawer:(()=>void)|undefined;
 const modules:Record<string,unknown>={
  "next/navigation":{useSearchParams:()=>search},
  "@/components/p6/useWorkspaceQuery":{useWorkspaceQuery:(defaults:Record<string,string>)=>[{},(updates:Record<string,string>)=>{
   search=new URLSearchParams(mergeWorkspaceQuery(search,defaults,updates));
  }]},
  "@/components/p6/P6DataTable":{P6DataTable:(props:TableConfig)=>{captured=props;return null;}},
  "@/components/p6/P6Primitives":{
   P6Button:()=>null,P6SemanticBadge:()=>null,P6PropertyGrid:()=>null,
   P6CoverageNotice:({title}:{title:string})=>React.createElement("p",null,title),
   P6Drawer:({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode})=>{
    closeDrawer=onClose;
    return React.createElement("article",null,title,children);
   },
  },
  "@/lib/admin/adminPlatformFeatureCatalogue":catalogue,
  "@/lib/p6-ui/domainLabels":{domainLabel},
 };
 const component={} as {AdminPlatformFeatureCatalogue:React.ComponentType<{features:Feature[]|null;language:"FR"|"EN"}>};
 const fallback=createRequire(import.meta.url);
 new Function("require","exports",encoded)((name:string)=>modules[name]??fallback(name),component);
 const features=parseAdminPlatformFeatureCatalogue(source)!;
 const render=(rows:Feature[]|null=features)=>renderToStaticMarkup(React.createElement(component.AdminPlatformFeatureCatalogue,{features:rows,language:"FR"}));
 assert.match(render(),/Description publiée/);
 assert.equal(captured?.selectedId,"quality.capa");
 assert.deepEqual(captured?.exportConfig.columns.map(column=>column.key),["feature_key","feature","module","category","availability","entitlement_key"]);
 const clipboard=p6CopyDataText([features[0]],captured!.exportConfig.columns);
 assert.equal(clipboard.split("\n")[1],"quality.capa\tAudits\tQualité\tQualité\tDisponible\tfeature.quality_advanced");
 closeDrawer?.();
 assert.equal(search.toString(),"admin_plan=pro");
 captured?.onSelect(features[1]);
 assert.equal(search.get("admin_feature"),"ai.writing");
 assert.equal(search.get("admin_plan"),"pro");
 search=new URLSearchParams("admin_feature=unknown&admin_feature=quality.capa");
 assert.match(render(),/Fonctionnalité indisponible/);
 assert.doesNotMatch(render(),/Description publiée/);
 search=new URLSearchParams("admin_feature=quality.capa");
 assert.match(render(null),/Source du catalogue fonctionnel indisponible/);
 assert.doesNotMatch(render(null),/Description publiée/);
});
