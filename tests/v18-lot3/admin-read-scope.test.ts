import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {readAdminModel,assertTenantProjection} from "../../src/lib/server/admin/readModelCore.ts";
import {resolveAdminContext,type AdminContext,type AdminSection} from "../../src/lib/admin/adminContext.ts";

// Deliberately unrestricted fixture port: Founder can see everything unless SQL predicates constrain it.
const tenants=[{id:"A",name:"ASTERIA INDUSTRIES",slug:"asteria-industries",plan:"business-360",used:5,members:3},{id:"B",name:"NEXA CONSEIL",slug:"nexa-conseil",plan:"pro",used:4,members:2},{id:"C",name:"ORION FREELANCE",slug:"orion-freelance",plan:"solo",used:1,members:1}];
const sections:AdminSection[]=["overview","analytics","security","alerts","seats","subscriptions","identities","invitations","audit","privacy","settings","users","sessions"];
type Row=Record<string,unknown>;
function port(rpcLeak=false,auditActors=false,seatValues?:unknown[],inviteShare?:Record<string,boolean|null>, hideCatalogue=false, invitationSubscription?:Row){
 const calls:Array<{table:string;filters:Array<[string,unknown]>;head:boolean;select:string}>=[];
 const rpcCalls:Array<{name:string;args:Record<string,unknown>}>=[];
 const data:Record<string,Row[]>={organizations:tenants.map(t=>({id:t.id,name:t.name,slug:t.slug}))};
 if(inviteShare&&!hideCatalogue)data.canonical_module_registry=Object.keys(inviteShare).map(module_key=>({module_key,fr_label:module_key,active:true}));
 for(const table of ["canonical_tenant_seats","platform_subscriptions","hr_employees","admin_user_invitations","canonical_audit_events","account_privacy_requests","canonical_access_grants"]){
  data[table]=tenants.map(t=>({id:table+t.id,organization_id:t.id,status:table === "admin_user_invitations" ? "pending" : "active",plan_code:t.plan,seats_used:t.used,seats_reserved:0,seats_limit:50,seats_available:50-t.used,is_current:true,metadata:{unscoped_old_note:"NEXA CONSEIL"}}));
 }
 if(seatValues)data.canonical_tenant_seats=[...data.canonical_tenant_seats.filter(row=>row.organization_id!=="A"),
  ...seatValues.map(seats_used=>({organization_id:"A",plan_code:"business-360",seats_used}))];
 data.organization_members=tenants.flatMap(t=>Array.from({length:t.members},(_,i)=>({organization_id:t.id,id:t.id+i,status:"active"})));
 if(auditActors){data.canonical_audit_events=data.canonical_audit_events.map(row=>({...row,actor_user_id:`actor-${row.organization_id}`}));data.profiles=tenants.map(t=>({id:`actor-${t.id}`,full_name:`Acteur ${t.id}`}));}
 class Query{
  filters:Array<[string,unknown]>=[];head=false;projection="";low=0;high=999;
  readonly table:string;
  constructor(table:string){this.table=table;}
  select(fields:string,options?:{head?:boolean}){this.projection=fields;this.head=Boolean(options?.head);return this;}
  eq(key:string,value:unknown){this.filters.push([key,value]);return this;}
  in(key:string,value:unknown[]){this.filters.push([key,value]);return this;}
  order(){return this;}
  range(low:number,high:number){this.low=low;this.high=high;return this;}
  then(resolve:(value:unknown)=>unknown,reject?:(error:unknown)=>unknown){
   calls.push({table:this.table,filters:this.filters,head:this.head,select:this.projection});
   const filtered=(data[this.table] ?? []).filter(r=>this.filters.every(([k,v])=>Array.isArray(v) ? v.includes(r[k]) : r[k] === v));
   const rows=filtered.slice(this.low,this.high+1).map(r=>Object.fromEntries(this.projection.split(",").filter(k=>k in r).map(k=>[k,r[k]])));
   return Promise.resolve({data:this.head ? null : rows,error:null,count:filtered.length}).then(resolve,reject);
  }
 }
 const db={from:(table:string)=>new Query(table),rpc:async(name:string,args:Record<string,unknown>)=>{
  rpcCalls.push({name,args});
  if(name==="get_account_subscription_summary"&&invitationSubscription)return {data:invitationSubscription,error:null};
  if(name==="p6one_authorize"&&inviteShare)return {data:Object.hasOwn(inviteShare,String(args.p_module_key))?inviteShare[String(args.p_module_key)]:false,error:null};
  const visible=args.p_scope === "platform" ? tenants : tenants.filter(t=>t.id === args.p_tenant);
  const rows=(rpcLeak ? tenants : visible).map(t=>({id:`person-${t.id}`,organization_id:t.id,organization:t.name,memberships:[{organization_id:t.id,organization:t.name}]}));
  if(name==='p6_admin_access_sources')return {data:{organization_id:args.p_tenant,rules:[],role_permissions:[]},error:null};
  if(name==='p6_subscription_foundation')return {data:{scope:args.p_scope,activeTenantId:args.p_tenant,commercial:{plans:[],features:[],delivery_note:'Local scoped fixture'},subscriptions:rows,guarantees:rows,eligibilities:[],discounts:[],changes:[]},error:null};
  return {data:{rows,total:rows.length},error:null};
 }};
 return {db:db as unknown as Parameters<typeof readAdminModel>[0],calls,rpcCalls};
}
function context(id:string|null,founder=true,role="admin"):AdminContext{
 const t=tenants.find(t=>t.id === id);
 return resolveAdminContext({scope:t ? "tenant" : "platform",actorId:"actor",founder,tenant:t ? {id:t.id,name:t.name,reference:t.slug} : null,membership:t && !founder ? {organization_id:t.id,role,status:"active"} : null,entitled:true,entitlements:["module.admin"]});
}
test("Founder platform read-model contains three authorized tenants and global seats",async()=>{
 const {db,calls}=port();const model=await readAdminModel(db,context(null),"overview");
 assert.equal(model.rows.length,3);assert.deepEqual(model.rows.map(r=>r.organization).sort(),tenants.map(t=>t.name).sort());
 assert.ok("metrics" in model);assert.equal(model.metrics!.organizations,3);assert.equal(calls.find(c=>c.table === "organizations")!.filters.length,0);
});

test("the platform subscriptions page resolves only missing exact company IDs through the authorized registry",async()=>{
 const first="5fc9d58d-9fd6-4328-be54-1f500ff72184",pilot="7c6d9571-76da-45e1-a5e4-0ec651404afd";
 const denied="40000000-0000-4000-8000-000000000001",mismatch="40000000-0000-4000-8000-000000000002";
 const omitted="40000000-0000-4000-8000-000000000003";
 const seed=["A",first,first,pilot,denied,mismatch,...Array<string>(44).fill("A"),omitted];
 const queryCalls:Array<[string,string,unknown]>=[];
 const registryCalls:Array<{p_offset:number;p_field:string;p_query:string}>=[];
 const records:Record<string,Row[]>={organizations:[{id:"A",name:"ASTERIA INDUSTRIES",slug:"asteria"}],
  platform_subscriptions:seed.map((organization_id,index)=>({id:String(index),organization_id,is_current:true}))};
 class Query{
  private rows:Row[];
  private readonly table:string;
  constructor(table:string){this.table=table;this.rows=records[table]??[];}
  select(){return this;}
  order(){return this;}
  is(){return this;}
  lte(){return this;}
  eq(key:string,value:unknown){queryCalls.push([this.table,key,value]);this.rows=this.rows.filter(row=>row[key]===value);return this;}
  range(low:number,high:number){const count=this.rows.length;return Promise.resolve({data:this.rows.slice(low,high+1),count,error:null});}
  then(resolve:(value:unknown)=>unknown){return Promise.resolve({data:this.rows,error:null}).then(resolve);}
 }
 const exact=(id:string,name:string)=>({scope:"platform",offset:0,limit:50,total:1,rows:[{id,name,slug:"qa-fixture",type:"company",created_at:"2026-12-01T10:00:00Z"}]});
 const db={from:(table:string)=>new Query(table),rpc:async(name:string,args:{p_offset:number;p_field:string;p_query:string})=>{
  if(name!=="p6_admin_platform_organization_registry")return {error:{code:"PGRST202"},data:null};
  registryCalls.push(args);
  if(args.p_query===denied)return {error:{code:"42501",message:"ROLE_DENIED"},data:null};
  if(args.p_query===mismatch)return {error:null,data:exact(omitted,"NAME FROM A DIFFERENT COMPANY")};
  if(args.p_query===pilot&&args.p_field==="registry_reference")return {error:{code:"22023",message:"VALIDATION_ERROR"},data:null};
  return {error:null,data:exact(args.p_query,args.p_query===first?"Recette licences V10.2":"Entreprise pilote")};
 }} as unknown as Parameters<typeof readAdminModel>[0];
 const result=await readAdminModel(db,context(null),"subscriptions");
 assert.deepEqual(result.rows.slice(0,6).map(row=>[row.organization_id,row.organization]),[
  ["A","ASTERIA INDUSTRIES"],[first,"Recette licences V10.2"],[first,"Recette licences V10.2"],
  [pilot,"Entreprise pilote"],[denied,"Non disponible"],[mismatch,"Non disponible"],
 ]);
 assert.equal(result.total,51);
 assert.equal(result.rows.length,50);
 assert.ok(!JSON.stringify(result).includes("NAME FROM A DIFFERENT COMPANY"));
 assert.deepEqual(registryCalls.filter(call=>call.p_query!==pilot).map(call=>call.p_query),[first,denied,mismatch]);
 assert.deepEqual(registryCalls.filter(call=>call.p_query===pilot).map(call=>call.p_field),["registry_reference","reference"]);
 assert.ok(registryCalls.every(call=>call.p_offset===0&&["registry_reference","reference"].includes(call.p_field)));
 registryCalls.length=0;
 const tenant=await readAdminModel(db,context("A"),"subscriptions");
 assert.equal(registryCalls.length,0);
 assert.ok(tenant.rows.length>0&&tenant.rows.every(row=>row.organization_id==="A"&&row.organization==="ASTERIA INDUSTRIES"));
 assert.ok(queryCalls.some(call=>call[0]==="platform_subscriptions"&&call[1]==="organization_id"&&call[2]==="A"));
});
for(const [id,founder,role] of [["A",true,"admin"],["B",true,"admin"],["C",true,"owner"],["A",false,"admin"],["B",false,"admin"],["C",false,"owner"]] as const){
 test(`${founder ? "Founder" : role} ${id}: every read-model is scoped BEFORE query and contains zero foreign metadata`,async()=>{
  const ctx=context(id,founder,role);const {db,calls,rpcCalls}=port();
  for(const section of sections){
   const model=await readAdminModel(db,ctx,section);const serialized=JSON.stringify(model);
   for(const other of tenants.filter(t=>t.id !== id)){assert.ok(!serialized.includes(other.name),section);assert.ok(!model.rows.some(r=>r.organization_id === other.id),section);}
   assert.equal(model.activeTenantId,id);assert.equal(model.scope,"tenant");
   if("metrics" in model){assert.ok(!("organizations" in model.metrics!));assert.ok(!("subscriptions" in model.metrics!));assert.equal(model.metrics!.activeMembers,tenants.find(t=>t.id === id)!.members);}
   if(section === "overview"){assert.equal(model.rows.length,1);assert.equal(model.rows[0].plan_code,tenants.find(t=>t.id === id)!.plan);}
  }
  for(const call of calls){
   if(call.table === "canonical_module_registry"){assert.ok(call.filters.some(([k,v])=>k === "active" && v === true),JSON.stringify(call));continue;}
   assert.ok(call.filters.some(([k,v])=>k === (call.table === "organizations" ? "id" : "organization_id") && v === id),JSON.stringify(call));
  }
  for(const call of rpcCalls){
   assert.equal(call.args.p_tenant,id);
   if(call.name==="p6_admin_access_sources")assert.deepEqual(call.args.p_recipients,[`person-${id}`]);
   else assert.equal(call.args.p_scope,"tenant");
   assert.ok(!call.name.includes("platform"));
  }
  assert.ok(calls.filter(c=>c.table === "canonical_access_grants").every(c=>c.filters.some(([k,v])=>k === "organization_id" && v === id)));
  assert.ok(calls.filter(c=>c.table === "platform_subscriptions").every(c=>c.filters.some(([k,v])=>k === "is_current" && v === true)));
 });
}
test("missing tenant id denies before any database call, even with Founder authority",async()=>{const {db,calls}=port();await assert.rejects(()=>readAdminModel(db,{...context("A"),activeTenantId:null},"overview"),/TENANT_DENIED/);assert.equal(calls.length,0);});
test("global sections deny in tenant mode before queries, even for Founder",async()=>{const {db,calls}=port();for(const section of ["organizations","plans","integrations"] as const)await assert.rejects(()=>readAdminModel(db,context("A"),section),/ROLE_DENIED/);assert.equal(calls.length,0);});
test("mis-scoped RPC response aborts serialization; never client-side post-filters",async()=>{const {db}=port(true);for(const section of ["users","sessions","subscriptions"] as const)await assert.rejects(()=>readAdminModel(db,context("A"),section),/TENANT_DENIED/);});
test("foreign nested memberships or organization names are rejected",()=>{for(const row of [{id:"u",organization:"NEXA CONSEIL"},{id:"u",organization_id:"A",memberships:[{organization_id:"B",organization:"NEXA CONSEIL"}]}])assert.throws(()=>assertTenantProjection(context("A"),[row]),/TENANT_DENIED/);});
test("root and every former tenant global alias use explicit shared tenant server route",()=>{
 for(const alias of ["","utilisateurs/","abonnements/","securite/","parametrage/","organisations/"]){const source=readFileSync(`src/app/[orgId]/(protected)/admin/${alias}page.tsx`,"utf8");assert.ok(source.includes('scope="tenant"'),alias);assert.ok(!/AdminUsersPage|AdminSaasControlPlane|AdminSubscriptionsPage|AdministrationModulePage/.test(source),alias);}
});
test("context switch resets drawer/selection and client refuses mismatched server model",()=>{const route=readFileSync("src/components/admin/AdminRoute.tsx","utf8");assert.ok(route.includes('key={`${context.scope}:${context.activeTenantId'));const workspace=readFileSync("src/components/admin/AdminWorkspace.tsx","utf8");assert.ok(workspace.includes('model.scope !== context.scope || model.activeTenantId !== context.activeTenantId'));});

test("audit identity labels use only actor IDs from the already tenant-scoped page, with one targeted batch",async()=>{
 const {db,calls}=port(false,true);const model=await readAdminModel(db,context("A"),"audit");
 assert.equal(model.rows[0].actor_name,"Acteur A");
 const audit=calls.find(call=>call.table === "canonical_audit_events")!;
 assert.ok(audit.filters.some(([key,value])=>key === "organization_id" && value === "A"));
 const profiles=calls.filter(call=>call.table === "profiles");assert.equal(profiles.length,1);
 assert.equal(profiles[0].select,"id,full_name");assert.deepEqual(profiles[0].filters,[["id",["actor-A"]]]);
 assert.ok(!JSON.stringify(model).includes("actor-B"));assert.ok(!JSON.stringify(model).includes("Acteur C"));
});

test("tenant overview distinguishes a confirmed zero from missing, invalid or duplicate seat rows",async()=>{
 for(const [values,expected] of [[["0"],0],[[5],5],[[],null],[[null],null],[[""],null],[[0,5],null]] as const){
  const {db}=port(false,false,[...values]);
  const model=await readAdminModel(db,context("A"),"overview");
  assert.ok("metrics" in model && model.metrics && "seatsUsed" in model.metrics);
  assert.equal(model.metrics.seatsUsed,expected);
 }
});

test("invitation module options use the tenant owner's canonical SHARE decision without relying on the subscription view",async()=>{
 const owner={...context("C",false,"owner"),entitlements:[],invitationActions:["create_invitation"] as AdminContext["invitationActions"]};
 const {db,rpcCalls}=port(false,false,undefined,{profile:true,projects:true,finance:false});
 const read=await readAdminModel(db,owner,"invitations");
 assert.ok("productOptions" in read);
 assert.deepEqual(read.productOptions?.modules,[{key:"profile",label:"profile"},{key:"projects",label:"projects"}]);
 assert.deepEqual(rpcCalls.filter(call=>call.name==="p6one_authorize").map(call=>call.args),
  ["profile","projects","finance"].map(module=>({
   p_organization_id:"C",p_module_key:module,p_permission_key:"SHARE",p_scope_key:"tenant",p_scope_id:null,
  })));
 const protectedCatalogue=port(false,false,undefined,{profile:true,projects:true,finance:false},true);
 const fallback=await readAdminModel(protectedCatalogue.db,owner,"invitations");
 assert.ok("productOptions" in fallback);
 assert.deepEqual(fallback.productOptions?.modules,[{key:"profile",label:"Profil"},{key:"projects",label:"Projets"}]);
 const denied=port(false,false,undefined,{profile:null});
 await assert.rejects(()=>readAdminModel(denied.db,owner,"invitations"),/SOURCE_OF_TRUTH_UNAVAILABLE/);
 const ungated=port(false,false,undefined,{profile:true});
 const noCapability=await readAdminModel(ungated.db,{...owner,invitationActions:[]},"invitations");
 assert.ok("productOptions" in noCapability);
 assert.deepEqual(noCapability.productOptions?.modules,[]);
 assert.ok(!ungated.rpcCalls.some(call=>call.name==="p6one_authorize"));
});


test("Founder invitation options require an effective exact plan and canonical SHARE",async()=>{
 const founder:AdminContext={...context("C"),authoritySource:"tenant_owner",entitlements:[],invitationActions:["create_invitation"]};
 const subscription={
  tenant_id:"C",subscription_id:"sub-C",plan_version_id:"plan-C",status:"active",
  subscription_starts_at:"2020-01-01T00:00:00Z",subscription_ends_at:"2100-01-01T00:00:00Z",
  entitlement_set:["module.projects","module.finance"],
 };
 const share={projects:true,finance:false,resources:true};
 const valid=port(false,false,undefined,share,true,subscription);
 const model=await readAdminModel(valid.db,founder,"invitations");
 assert.ok("productOptions" in model);
 assert.deepEqual(model.productOptions?.modules,[{key:"projects",label:"Projets"}]);
 assert.deepEqual(valid.rpcCalls.filter(call=>call.name==="p6one_authorize").map(call=>call.args)
  .sort((a,b)=>String(a.p_module_key).localeCompare(String(b.p_module_key))),["finance","projects"].map(module=>({
  p_organization_id:"C",p_module_key:module,p_permission_key:"SHARE",p_scope_key:"tenant",p_scope_id:null,
 })));
 for(const inactive of [
  {...subscription,status:"expired"},
  {...subscription,subscription_starts_at:"2100-01-01T00:00:00Z"},
  {...subscription,subscription_ends_at:"2021-01-01T00:00:00Z"},
  {...subscription,plan_version_id:null},
 ]){
  const closed=port(false,false,undefined,share,true,inactive);
  const read=await readAdminModel(closed.db,founder,"invitations");
  assert.ok("productOptions" in read);
  assert.deepEqual(read.productOptions?.modules,[]);
  assert.ok(!closed.rpcCalls.some(call=>call.name==="p6one_authorize"));
 }
 const crossTenant=port(false,false,undefined,share,true,{...subscription,tenant_id:"A"});
 await assert.rejects(()=>readAdminModel(crossTenant.db,founder,"invitations"),/TENANT_DENIED/);
 const brokenVerdict=port(false,false,undefined,{projects:null},true,subscription);
 await assert.rejects(()=>readAdminModel(brokenVerdict.db,founder,"invitations"),/SOURCE_OF_TRUTH_UNAVAILABLE/);
});
