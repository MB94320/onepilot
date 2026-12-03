import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseAdminPlatformFeatureCatalogue } from "../../src/lib/admin/adminPlatformFeatureCatalogue.ts";
import { readAdminModel } from "../../src/lib/server/admin/readModelCore.ts";
import type { AdminContext } from "../../src/lib/admin/adminContext.ts";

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
