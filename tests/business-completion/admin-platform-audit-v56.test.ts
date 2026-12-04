import assert from "node:assert/strict";
import test from "node:test";
import { parseAdminPlatformAuditPage } from "../../src/lib/admin/adminPlatformAudit.ts";
import { adminAuditDisplay } from "../../src/lib/admin/adminAuditWorkspaceCopy.ts";
import { readAdminModel } from "../../src/lib/server/admin/readModelCore.ts";
import type { AdminContext } from "../../src/lib/admin/adminContext.ts";

const organizationId="10000000-0000-4000-8000-000000000001";
const actorId="20000000-0000-4000-8000-000000000003";
const platform:AdminContext={
 scope:"platform",activeTenantId:null,tenantReference:null,tenantName:null,actorId,
 actorPlatformRole:"platform_superadmin",actorTenantMembership:null,authoritySource:"platform_superadmin",
 permissions:["READ","ADMIN"],entitlements:[],entitlementPlanVersionId:null,
};
const event={
 id:"9007199254740993",actor_user_id:actorId,organization_id:organizationId,target_id:null,
 action_key:"admin.suspend_membership",target_type:"membership",result:"success",
 occurred_at:"2026-10-25T10:27:00Z",authority_source:"tenant_admin",
};

test("the ownership event exposes only exact identities, transitions and reason in the platform drawer",async()=>{
 const transfer={...event,id:"30000000-0000-4000-8000-000000000001",target_id:organizationId,
  action_key:"admin.transfer_company_owner",target_type:"organization",result:"allow",authority_source:"platform_superadmin",
  reason:"Transfer a synthetic company",before_owner:"20000000-0000-4000-8000-000000000001",
  after_owner:"20000000-0000-4000-8000-000000000002"};
 const page={scope:"platform",total:1,limit:50,offset:0,rows:[{...transfer,metadata:{session_id:"private"}}]};
 assert.deepEqual(parseAdminPlatformAuditPage(page,0,50),{rows:[transfer],total:1});
 const model=await readAdminModel(fixture(page).db,platform,"audit",0);
 assert.equal(model.rows[0]?.before_owner,transfer.before_owner);
 assert.equal(model.rows[0]?.after_owner,transfer.after_owner);
 assert.equal(model.rows[0]?.reason,transfer.reason);
 assert.equal(adminAuditDisplay("action_key",transfer.action_key,"FR"),"Transfert de propriété de l’entreprise");
 assert.equal(adminAuditDisplay("action_key",transfer.action_key,"EN"),"Organization ownership transferred");
 for(const change of [{reason:"short"},{before_owner:null},{after_owner:transfer.before_owner},{after_owner:actorId},
  {target_id:transfer.before_owner},{authority_source:"tenant_owner"},{result:"deny"}])
  assert.equal(parseAdminPlatformAuditPage({...page,rows:[{...transfer,...change}]},0,50),null);
});

test("the Audit registry projects only governed plan-draft values and localizes the event and status",async()=>{
 const draft={...event,id:"30000000-0000-4000-8000-000000000001",organization_id:null,target_id:organizationId,
  action_key:"admin.update_plan_draft",target_type:"platform",result:"allow",authority_source:"platform_superadmin",
  reason:"Change catalogue copy",draft_code:"qa-draft-test",before_name:"Draft offer",after_name:"Draft offer revised",
  before_description:null,after_description:"New text",before_status:"draft",after_status:"draft"};
 const page={scope:"platform",total:1,limit:50,offset:0,rows:[{...draft,metadata:{price:10,session_id:"private"}}]};
 assert.deepEqual(parseAdminPlatformAuditPage(page,0,50),{rows:[draft],total:1});
 const model=await readAdminModel(fixture(page).db,platform,"audit",0);
 assert.equal(model.rows[0]?.draft_code,"qa-draft-test");
 assert.equal(model.rows[0]?.before_description,null);
 assert.equal(model.rows[0]?.after_description,"New text");
 assert.equal(adminAuditDisplay("action_key",draft.action_key,"FR"),"Modification d’un brouillon d’offre");
 assert.equal(adminAuditDisplay("action_key","admin.create_plan_draft","EN"),"Offer draft created");
 assert.equal(adminAuditDisplay("action_key","admin.archive_plan_draft","EN"),"Offer draft archived");
 assert.equal(adminAuditDisplay("after_status","archived","FR"),"Archivé");
 assert.equal(adminAuditDisplay("before_status","draft","EN"),"Draft");

 const created={...draft,action_key:"admin.create_plan_draft",before_name:null,before_description:null,before_status:null};
 const projection=parseAdminPlatformAuditPage({...page,rows:[created]},0,50);
 assert.ok(projection);
 assert.ok(!("before_name" in projection.rows[0]));
 for(const change of [{draft_code:"business-360"},{authority_source:"tenant_admin"},{organization_id:organizationId},
  {after_status:"active"},{result:"deny"},{before_name:null},{after_description:"x".repeat(501)}])
  assert.equal(parseAdminPlatformAuditPage({...page,rows:[{...draft,...change}]},0,50),null);
});
test("the Audit registry shows only the retention draft event and its exact rule revision",async()=>{
 const draft={...event,id:"40000000-0000-4000-8000-000000000001",organization_id:null,target_id:organizationId,
  action_key:"admin.update_retention_draft",target_type:"platform",result:"allow",authority_source:"platform_superadmin",
  reason:"Update retention test draft",retention_category:"qa-audit-retention",before_basis:"Test rationale",after_basis:"Revised rationale",
  before_months:12,after_months:18,before_status:"draft",after_status:"draft"};
 const page={scope:"platform",total:1,limit:50,offset:0,rows:[{...draft,metadata:{session_id:"private"}}]};
 assert.deepEqual(parseAdminPlatformAuditPage(page,0,50),{rows:[draft],total:1});
 const model=await readAdminModel(fixture(page).db,platform,"audit",0);
 assert.equal(model.rows[0]?.retention_category,"qa-audit-retention");
 assert.equal(model.rows[0]?.before_months,12);
 assert.equal(model.rows[0]?.after_basis,"Revised rationale");
 assert.equal(adminAuditDisplay("action_key",draft.action_key,"FR"),"Modification d’un brouillon de conservation");
 assert.equal(adminAuditDisplay("action_key","admin.create_retention_draft","EN"),"Retention draft created");
 assert.equal(adminAuditDisplay("action_key","admin.archive_retention_draft","EN"),"Retention draft archived");
 assert.equal(adminAuditDisplay("before_months",12,"FR"),"12");
 const creation={...draft,action_key:"admin.create_retention_draft",before_basis:null,before_months:null,before_status:null};
 const projected=parseAdminPlatformAuditPage({...page,rows:[creation]},0,50);
 assert.ok(projected);
 assert.ok(!("before_months" in projected.rows[0]));
 for(const change of [{retention_category:"live"},{organization_id:organizationId},{authority_source:"tenant_admin"},
  {after_status:"active"},{after_months:1201},{before_months:1.5},{after_basis:"x".repeat(241)},{result:"deny"}])
  assert.equal(parseAdminPlatformAuditPage({...page,rows:[{...draft,...change}]},0,50),null);
});

function fixture(data:unknown,error:unknown=null,registry?:unknown){
 const calls:string[]=[];
 const db={
  rpc:async(name:string,args:{p_offset:number;p_field?:string;p_query?:string})=>{
   calls.push(name+":"+args.p_offset);
   if(name==="p6_admin_platform_organization_registry"){
    assert.deepEqual(args,{p_offset:0,p_field:"registry_reference",p_query:organizationId});
    return {data:registry,error:null};
   }
   return {data,error};
  },
  from:(name:string)=>{
   calls.push(name);
   const builder={
    select:()=>builder,order:()=>builder,
    in:(key:string,ids:string[])=>{
     assert.equal(key,"id");
     assert.deepEqual(ids,[actorId]);
     return builder;
    },
    then:(resolve:(value:unknown)=>unknown)=>Promise.resolve(resolve({
     data:name==="organizations"?(registry===undefined?[{id:organizationId,name:"Synthetic organization"}]:[]):[{id:actorId,full_name:"Synthetic administrator"}],
     error:null,
    })),
   };
   return builder;
  },
 } as unknown as Parameters<typeof readAdminModel>[0];
 return {db,calls};
}

test("platform audit labels an exact company from the authorized registry when the organization table omits it",async()=>{
 const page={scope:"platform",total:1,limit:50,offset:0,rows:[event]};
 const entry={id:organizationId,name:"Registered synthetic company",type:"company",slug:"qa-company",created_at:"2026-10-25T10:27:00Z"};
 for(const row of [entry,{...entry,id:actorId}]){
  const {db,calls}=fixture(page,null,{scope:"platform",total:1,limit:50,offset:0,rows:[row]});
  const model=await readAdminModel(db,platform,"audit");
  assert.equal(model.rows[0]?.organization,row.id===organizationId?entry.name:organizationId);
  assert.deepEqual(calls,["organizations","p6_admin_platform_audit:0","p6_admin_platform_organization_registry:0","profiles"]);
 }
});

test("platform audit validates server page scope and preserves exact bigint detail identifiers",()=>{
 const page={scope:"platform",total:51,limit:50,offset:50,rows:[{...event,metadata:{secret:"private"},reason:"private"}]};
 assert.deepEqual(parseAdminPlatformAuditPage(page,50,50),{rows:[event],total:51});
 assert.equal(parseAdminPlatformAuditPage({...page,scope:"tenant"},50,50),null);
 assert.equal(parseAdminPlatformAuditPage(page,0,50),null);
 assert.equal(parseAdminPlatformAuditPage({...page,total:52,rows:[event,event]},50,50),null);
 assert.equal(parseAdminPlatformAuditPage({...page,rows:[{...event,id:9007199254740992}]},50,50),null);
 assert.equal(parseAdminPlatformAuditPage({...page,rows:[{...event,action_key:"finance.invoice.read"}]},50,50),null);
});

test("authorized platform audit returns the second page and joins only the viewed event actor",async()=>{
 const {db,calls}=fixture({scope:"platform",total:51,limit:50,offset:50,rows:[event]});
 const result=await readAdminModel(db,platform,"audit",1);
 assert.equal(result.total,51);
 assert.equal(result.limited,true);
 assert.equal(result.page,1);
 assert.deepEqual(result.rows,[{...event,organization:"Synthetic organization",actor_name:"Synthetic administrator"}]);
 assert.deepEqual(calls,["organizations","p6_admin_platform_audit:50","profiles"]);
});

test("platform audit distinguishes denied or missing RPC from a genuinely empty authorized page",async()=>{
 for(const error of [{code:"PGRST202"},{code:"42501"}]){
  const {db,calls}=fixture(null,error);
  const result=await readAdminModel(db,platform,"audit");
  assert.ok(result.unavailable);
  assert.deepEqual(result.rows,[]);
  assert.deepEqual(calls,["organizations","p6_admin_platform_audit:0"]);
 }
 const {db}=fixture({scope:"platform",total:0,limit:50,offset:0,rows:[]});
 const result=await readAdminModel(db,platform,"audit");
 assert.equal(result.unavailable,null);
 assert.deepEqual(result.rows,[]);
});

test("platform settings read the administrative organization identifiers from the authorized source",async()=>{
 const {db,calls}=fixture(null);
 const result=await readAdminModel(db,platform,"settings");
 assert.equal(result.unavailable,null);
 assert.equal(result.total,1);
 const row=result.rows[0];
 assert.ok(row&&"name" in row);
 assert.equal(row.name,"Synthetic organization");
 assert.equal(result.rows[0]?.organization_id,organizationId);
 assert.deepEqual(calls,["organizations"]);
});

test("integrations do not represent providers as configured or permit tenant read-through",async()=>{
 const {db,calls}=fixture(null);
 const result=await readAdminModel(db,platform,"integrations");
 assert.deepEqual(result.rows,[]);
 assert.match(result.unavailable??"",/Aucune intégration plateforme configurée dans ce périmètre/);
 assert.deepEqual(calls,["organizations"]);
 calls.length=0;
 const tenant:AdminContext={...platform,scope:"tenant",activeTenantId:organizationId,
  tenantName:"Synthetic organization",tenantReference:"synthetic",authoritySource:"tenant_admin"};
 await assert.rejects(readAdminModel(db,tenant,"integrations"),/ROLE_DENIED/);
 assert.deepEqual(calls,[]);
});

test("designation audit exposes only bounded reason and before and after names from an exact platform event",async()=>{
 const target={...event,action_key:"admin.rename_organization",target_type:"organization",target_id:organizationId,
  result:"allow",authority_source:"platform_superadmin",before_name:"QA Company",after_name:"QA Renamed"};
 const reason="Restore the synthetic name";
 const page={scope:"platform",total:1,limit:50,offset:0,rows:[{...target,reason,metadata:{session:"private"}}]};
 assert.deepEqual(parseAdminPlatformAuditPage(page,0,50),{rows:[{...target,reason}],total:1});
 const {db}=fixture(page);
 const model=await readAdminModel(db,platform,"audit");
 assert.equal(model.unavailable,null);
 assert.ok(model.rows[0]&&"reason" in model.rows[0]);
 assert.equal(model.rows[0].reason,reason);
 assert.equal("metadata" in model.rows[0],false);
 for(const unexpected of [undefined,42,"private","x".repeat(501)])
  assert.deepEqual(parseAdminPlatformAuditPage({...page,rows:[{...target,reason:unexpected}]},0,50),{rows:[target],total:1});
 const creation={...event,action_key:"admin.create_organization",target_type:"organization",target_id:organizationId,
  result:"allow",authority_source:"platform_superadmin"};
 assert.deepEqual(parseAdminPlatformAuditPage({...page,rows:[{...creation,reason,before_name:"private"}]},0,50),
  {rows:[{...creation,reason}],total:1});
 assert.deepEqual(parseAdminPlatformAuditPage({...page,rows:[{...creation,result:"deny",reason}]},0,50),
  {rows:[{...creation,result:"deny"}],total:1});
 assert.deepEqual(parseAdminPlatformAuditPage({...page,rows:[{...event,before_name:"unrelated",after_name:"unrelated"}]},0,50),
  {rows:[event],total:1});
 for(const restricted of [
  {...target,before_name:null},{...target,after_name:target.before_name},{...target,authority_source:"tenant_admin"},
  {...target,result:"deny"},{...target,target_id:null},
 ])assert.equal(parseAdminPlatformAuditPage({...page,rows:[restricted]},0,50),null);
});
test("the platform audit projects both administrator role transitions without accepting ungoverned details",()=>{
 const actor="10000000-0000-4000-8000-000000000001",tenant="10000000-0000-4000-8000-000000000002",target="10000000-0000-4000-8000-000000000003";
 const row={id:"120",organization_id:tenant,actor_user_id:actor,target_id:target,action_key:"admin.set_membership_role",target_type:"membership",
  result:"success",occurred_at:"2026-12-04T00:00:00.000Z",authority_source:"platform_superadmin",before_role:"member",after_role:"admin",
  reason:"Appoint test company administrator"};
 const parse=(change:Record<string,unknown>)=>parseAdminPlatformAuditPage({scope:"platform",offset:0,limit:50,total:1,rows:[{...row,...change}]},0,50)?.rows[0];
 assert.deepEqual(parse({private:"ignored"}),row);
 const restored=parse({before_role:"admin",after_role:"member"});
 assert.equal(restored?.before_role,"admin");
 assert.equal(restored?.after_role,"member");
 assert.equal(adminAuditDisplay("before_role",row.before_role,"FR"),"Membre");
 assert.equal(adminAuditDisplay("after_role",row.after_role,"EN"),"Administrator");
 for(const change of [{authority_source:"tenant_owner"},{result:"failure"},{target_type:"account"},{target_id:actor},
  {after_role:"owner"},{before_role:undefined,after_role:undefined}, {reason:"invalid\ncontrol characters"}]){
  const legacy=parse(change);
  assert.ok(legacy);
  assert.equal(legacy.reason,undefined);
  assert.equal(legacy.before_role,undefined);
  assert.equal(legacy.after_role,undefined);
 }
});
