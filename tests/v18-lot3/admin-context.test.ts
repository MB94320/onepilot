import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { adminCanOfferMembershipRoleChange, adminMembershipLifecycleActions, adminMembershipRoleChoices, adminNavigationTarget, resolveAdminContext, adminSections, adminAuditContext, requireAdminSection, adminDenial, type AdminMembership } from "../../src/lib/admin/adminContext.ts";
import { matchesColumnFilter, nextColumnSort } from "../../src/lib/p6-ui/columnFilters.ts";
import { parseAdminCommand } from "../../src/lib/admin/adminCommand.ts";
const member:AdminMembership={organization_id:"A",role:"admin",status:"active"};
const base={scope:"tenant" as const,actorId:"actor",founder:false,tenant:{id:"A",name:"Asteria",reference:"asteria"},membership:member,entitled:true,entitlements:["module.admin"]};
test("Founder global and tenant context preserve platform authority without artificial membership",()=>{
 for(const scope of ["platform","tenant"] as const){const ctx=resolveAdminContext({...base,scope,founder:true,membership:null,tenant:scope === "tenant" ? base.tenant : null});assert.equal(ctx.authoritySource,"platform_superadmin");assert.equal(ctx.actorTenantMembership,null);assert.equal(ctx.activeTenantId,scope === "platform" ? null : "A");}
});
for(const role of ["owner","admin","tenant_owner","tenant_admin"])test(`${role} enters only tenant scope`,()=>{const ctx=resolveAdminContext({...base,membership:{...member,role}});assert.equal(ctx.scope,"tenant");assert.throws(()=>resolveAdminContext({...base,scope:"platform",tenant:null}),/ROLE_DENIED/);});
for(const role of ["manager","member","external","finance","billing_admin","executive_director","finance_director"])test(`${role} has no general admin route even with grants`,()=>{assert.throws(()=>resolveAdminContext({...base,membership:{...member,role}}),/ROLE_DENIED/);});
for(const delta of [{status:"suspended"},{revoked_at:"2026-01-01"},{ends_at:"2000-01-01"},{starts_at:"9999-01-01"},{organization_id:"B"}])test(`inactive or foreign boundary ${JSON.stringify(delta)}`,()=>assert.throws(()=>resolveAdminContext({...base,membership:{...member,...delta}}),/TENANT_DENIED/));
test("role and entitlement are independent boundaries",()=>assert.throws(()=>resolveAdminContext({...base,entitled:false}),/ENTITLEMENT_DENIED/));
test("platform-only sections never enter tenant navigation/direct routes",()=>{const ctx=resolveAdminContext(base);for(const key of ["organizations","plans","integrations"]){assert.ok(!adminSections("tenant").some(s=>s.key === key));assert.throws(()=>requireAdminSection(ctx,key),/ROLE_DENIED/);}});
test("audit separates actor, authority, active context and target",()=>{const ctx=resolveAdminContext({...base,founder:true,membership:null});assert.deepEqual(adminAuditContext(ctx,"A"),{actor:"actor",authority_source:"platform_superadmin",active_context:"A",target_tenant:"A"});assert.throws(()=>adminAuditContext(ctx,"B"),/TENANT_DENIED/);});
test("sort cycle none asc desc reset",()=>{let sort={key:"",direction:"asc" as const} as {key:string;direction:"asc"|"desc"};for(const expected of [{key:"name",direction:"asc"},{key:"name",direction:"desc"},{key:"",direction:"asc"}]){sort=nextColumnSort(sort,"name");assert.deepEqual(sort,expected);}});
test("typed header filters support text, exact options, inclusive range and null denial",()=>{assert.ok(matchesColumnFilter("ASTERIA",{kind:"text"},{text:"ster"}));assert.ok(!matchesColumnFilter("Inactive",{kind:"status"},{text:"active"}));assert.ok(matchesColumnFilter(10,{kind:"number"},{min:"9",max:"10"}));assert.ok(!matchesColumnFilter(null,{kind:"number"},{min:"0"}));assert.ok(matchesColumnFilter("2026-10-01T12:00:00Z",{kind:"date"},{min:"2026-10-01",max:"2026-10-01"}));});
test("global reads stay server-side, selected fields, tenant predicate and bounded ranges",()=>{const wrapper=readFileSync("src/lib/server/admin/readModel.ts","utf8");const source=readFileSync("src/lib/server/admin/readModelCore.ts","utf8");assert.ok(wrapper.includes('import "server-only"'));assert.ok(wrapper.includes("requireAdminSection(context, section)"));assert.ok(source.includes('context.scope === "tenant"'));assert.ok(source.includes('.range(page*pageSize'));assert.ok(!source.includes('.select("*")'));});
test("shared table exposes header filters and controlled full-dataset sort before pagination",()=>{const source=readFileSync("src/components/p6/P6DataTable.tsx","utf8");for(const value of ["P6ColumnFilter","matchesColumnFilter","allowSortReset","rowsAlreadySorted","sortState={sort}","activeHeaderFilters","const pageRows = visible.slice(start, end)"])assert.ok(source.includes(value));});
test("invalid numeric/date bounds fail closed",()=>{assert.equal(matchesColumnFilter(10,{kind:"number"},{min:"invalid"}),false);assert.equal(matchesColumnFilter("2026-10-01",{kind:"date"},{max:"invalid"}),false);});
test("people paginate canonical Auth identities rather than deduplicating a membership page",()=>{const source=readFileSync("src/lib/server/admin/readModelCore.ts","utf8");assert.ok(source.includes('"p6_admin_people"'));assert.ok(!source.includes("new Map<string,AdminRow>()"));});
test("mutation target tenant comes from authorized server context, not arbitrary body",()=>{const tenant="a5700000-0000-4000-8000-000000000001";const ctx=resolveAdminContext({...base,tenant:{...base.tenant,id:tenant},membership:{...member,organization_id:tenant}});const command={action:"suspend_membership",targetId:"b6300000-0000-4000-8000-000000000004",reason:"Reason longer than 12"};assert.equal(parseAdminCommand(ctx,command).tenantId,tenant);assert.throws(()=>parseAdminCommand(ctx,{...command,tenantId:"a5700000-0000-4000-8000-000000000002"}),/TENANT_DENIED/);assert.throws(()=>parseAdminCommand(ctx,{...command,actorId:"forged"}),/VALIDATION_ERROR/);assert.throws(()=>parseAdminCommand(ctx,{...command,action:"set_membership_role",payload:{role:"owner"}}),/ROLE_DENIED/);});
test("product command parser accepts only the ten forward-fix contracts",()=>{
 const tenant="a5700000-0000-4000-8000-000000000001",target="adec97e4-64d0-4de1-83bc-d53a00c3747f",project="c2900000-0000-4000-8000-000000000001";
 const ctx=resolveAdminContext({...base,tenant:{...base.tenant,id:tenant},membership:{...member,organization_id:tenant}});const reason="Recette produit auditée";
 const commands=[
  {action:"modify_profile",payload:{full_name:"Julien Cormier"}},{action:"set_membership_modules",payload:{module_keys:["profile","projects"]}},
  {action:"create_project_grant",payload:{project_id:project,effect:"deny"}},{action:"revoke_project_grant",payload:{}},
  {action:"create_invitation",payload:{email:"qa@example.test",first_name:"QA",last_name:"P6ONE",role:"member",module_keys:["profile"]}},{action:"cancel_invitation",payload:{}},
  {action:"attach_resource",payload:{user_id:target,expected_email:"qa@example.test",confirmed:true}},{action:"detach_resource",payload:{user_id:target,confirmed:true}},
  {action:"create_privacy_request",payload:{request_type:"rectification"}},{action:"cancel_privacy_request",payload:{}},
 ] as const;
 for(const command of commands)assert.equal(parseAdminCommand(ctx,{...command,targetId:target,reason}).action,command.action);
 assert.throws(()=>parseAdminCommand(ctx,{action:"attach_resource",targetId:target,reason,payload:{user_id:target,expected_email:"qa@example.test",confirmed:false}}),/VALIDATION_ERROR/);
 assert.throws(()=>parseAdminCommand(ctx,{action:"create_project_grant",targetId:target,reason,payload:{project_id:project,effect:"owner"}}),/VALIDATION_ERROR/);
 assert.throws(()=>parseAdminCommand(ctx,{action:"modify_profile",targetId:target,reason,payload:{full_name:"QA",role:"owner"}}),/VALIDATION_ERROR/);
});
test("same mutation handler protects platform and tenant endpoints and verifies second DB read",()=>{const source=readFileSync("src/lib/server/admin/commandHandler.ts","utf8");for(const value of ["getAdminContext(scope,reference)","parseAdminCommand(context",'"p6_admin_command"',"request.headers.get(\"origin\")","MUTATION_VERIFICATION_PENDING",".eq(\"organization_id\",command.tenantId)"])assert.ok(source.includes(value));assert.ok(!source.includes("service_role"));});
test("portable denial recognizes canonical errors across render boundaries without turning availability errors into permissions",()=>{assert.equal(adminDenial(new Error("ROLE_DENIED"))?.code,"ROLE_DENIED");assert.equal(adminDenial(new Error("SOURCE_OF_TRUTH_UNAVAILABLE")),null);});

test("Admin navigation preserves separate platform and tenant authorities, including simulation refusal",()=>{
 const nav={reference:"asteria-industries",canAdmin:true,founder:true,membership:{...member,role:"external"}};
 assert.equal(adminNavigationTarget(nav),"platform");
 assert.equal(adminNavigationTarget({...nav,founder:false}),null);
 assert.equal(adminNavigationTarget({...nav,inSimulation:true}),null);
 assert.equal(adminNavigationTarget({...nav,canAdmin:false}),"platform");
 assert.equal(adminNavigationTarget({...nav,canAdmin:false,membership:member}),"platform");
 assert.equal(adminNavigationTarget({...nav,canAdmin:false,founder:false,membership:member}),null);
 assert.equal(adminNavigationTarget({...nav,founder:false,membership:member}),"tenant");
 assert.equal(adminNavigationTarget({...nav,founder:false,membership:{...member,status:"suspended"}}),null);
});

test("Founder uses the verified tenant role without losing the separate platform identity",()=>{
 const context=resolveAdminContext({...base,founder:true,verifiedFounderTenantRole:"tenant_admin"});
 assert.equal(context.authoritySource,"tenant_admin");
 assert.equal(context.actorPlatformRole,"platform_superadmin");
 assert.equal(adminAuditContext(context,"A").authority_source,"tenant_admin");
 assert.equal(resolveAdminContext({...base,scope:"platform",tenant:null,founder:true}).authoritySource,"platform_superadmin");
 assert.throws(()=>resolveAdminContext({...base,founder:true,verifiedFounderTenantRole:"tenant_owner"}),/ROLE_DENIED/);
 assert.throws(()=>resolveAdminContext({...base,founder:true,verifiedFounderTenantRole:null}),/ROLE_DENIED/);
 assert.throws(()=>resolveAdminContext({...base,founder:true,verifiedFounderTenantRole:"tenant_admin",entitled:false}),/ENTITLEMENT_DENIED/);
 assert.throws(()=>resolveAdminContext({...base,founder:true,verifiedFounderTenantRole:"tenant_admin",membership:{...member,status:"suspended"}}),/TENANT_DENIED/);
 assert.throws(()=>resolveAdminContext({...base,founder:true,verifiedFounderTenantRole:"tenant_admin",membership:{...member,organization_id:"B"}}),/TENANT_DENIED/);
});

test("Founder port uses the active tenant role attestation and denies unverifiable results",()=>{
 const port=readFileSync("src/lib/server/admin/context.ts","utf8");
 const view=readFileSync("src/components/admin/AdminWorkspace.tsx","utf8");
 assert.ok(port.includes('founder && adminRole(membership?.role)'));
 assert.match(port,/cookies\(\)\)\.has\(ROLE_SIMULATION_COOKIE\)/);
 assert.match(port,/p6_admin_verified_tenant_role" as never,\{p_organization_id:org\.id\}/);
 assert.ok(port.includes('if (verified.data === null) throw new AdminDenied("ROLE_DENIED")'));
 assert.ok(port.includes('if (verified.error) throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE")'));
 assert.ok(port.includes('if (verified.data !== adminRole(membership?.role)) throw new AdminDenied("ROLE_DENIED")'));
 assert.match(view,/context\.authoritySource==='platform_superadmin'\?invitationCopy\.platformAuthority/);
});

test("Membership lifecycle readback works without module_keys", () => {
 const source=readFileSync("src/lib/server/admin/commandHandler.ts","utf8");
 const start=source.indexOf('if(command.action==="suspend_membership" || command.action==="reactivate_membership")');
 const end=source.indexOf('if(command.action==="set_membership_role")',start);
 assert.ok(start>=0&&end>start);
 const lifecycle=source.slice(start,end);
 assert.ok(lifecycle.includes('.select("status,suspended_at")'));
 assert.ok(lifecycle.includes('.eq("organization_id",command.tenantId).eq("user_id",command.targetId)'));
 assert.ok(!lifecycle.includes("module_keys"));
 assert.ok(lifecycle.includes('Boolean(read.data.suspended_at) : read.data.suspended_at===null'));
});

test("Membership capabilities require the matching tenant authority and only expose supported actions", () => {
 const data={authority:"tenant_admin",actions:["reactivate_membership","suspend_membership","reactivate_membership"]};
 assert.deepEqual(adminMembershipLifecycleActions(data,"tenant_admin"),["suspend_membership","reactivate_membership"]);
 assert.deepEqual(adminMembershipLifecycleActions(data,"tenant_owner"),[]);
 const roleActions={authority:"tenant_admin",actions:[...data.actions,"set_membership_role"]};
 assert.deepEqual(adminMembershipLifecycleActions(roleActions,"tenant_admin"),["suspend_membership","reactivate_membership","set_membership_role"]);
 assert.deepEqual(adminMembershipLifecycleActions({authority:"tenant_admin",actions:["change_plan"]},"tenant_admin"),[]);
 assert.deepEqual(adminMembershipLifecycleActions(null,"tenant_admin"),[]);
});

test("Missing Founder tenant attestation never falls back to platform authority", () => {
 const tenantFounder={...base,founder:true};
 assert.throws(()=>resolveAdminContext(tenantFounder),/SOURCE_OF_TRUTH_UNAVAILABLE/);
 assert.throws(()=>resolveAdminContext({...tenantFounder,membership:{...member,status:"suspended"}}),/TENANT_DENIED/);
 assert.throws(()=>resolveAdminContext({...tenantFounder,membership:{...member,organization_id:"B"}}),/TENANT_DENIED/);
 assert.equal(resolveAdminContext({...tenantFounder,scope:"platform",tenant:null}).authoritySource,"platform_superadmin");
 assert.equal(resolveAdminContext({...tenantFounder,membership:{...member,role:"external"}}).authoritySource,"platform_superadmin");
});

test("role action follows live capabilities and rejects inactive or protected targets", () => {
 const admin=resolveAdminContext(base);
 const owner=resolveAdminContext({...base,membership:{...member,role:"owner"}});
 const target={...member,role:"member"};
 assert.equal(adminCanOfferMembershipRoleChange({...admin,membershipLifecycleActions:["suspend_membership","reactivate_membership"]},target),false);
 const enabled={...admin,membershipLifecycleActions:["set_membership_role"] as const};
 assert.equal(adminCanOfferMembershipRoleChange(enabled,target),true);
 assert.equal(adminCanOfferMembershipRoleChange(enabled,{...target,status:"suspended"}),false);
 assert.equal(adminCanOfferMembershipRoleChange(enabled,{...target,organization_id:"B"}),false);
 assert.equal(adminCanOfferMembershipRoleChange(enabled,{...target,role:"external"}),false);
 assert.equal(adminCanOfferMembershipRoleChange(enabled,{...target,role:"owner"}),false);
 assert.equal(adminCanOfferMembershipRoleChange(enabled,member),false);
 assert.equal(adminCanOfferMembershipRoleChange({...owner,membershipLifecycleActions:enabled.membershipLifecycleActions},member),true);
});
test("Audit delegation commands remain tenant-only and cannot accept caller-supplied scope",()=>{
 const tenant="a5700000-0000-4000-8000-000000000001";
 const target="b6300000-0000-4000-8000-000000000004";
 const context=resolveAdminContext({...base,tenant:{...base.tenant,id:tenant},membership:{...member,organization_id:tenant}});
 const baseCommand={action:"create_audit_delegation",targetId:target.toUpperCase(),reason:"Validation documentée"};
 assert.equal(parseAdminCommand(context,{...baseCommand,payload:{ends_at:"2027-01-01T10:00:00Z"}}).targetId,target);
 assert.throws(()=>parseAdminCommand(context,{...baseCommand,payload:{scope:"tenant"}}),/VALIDATION_ERROR/);
 assert.throws(()=>parseAdminCommand(context,{...baseCommand,payload:{ends_at:"2027-01-01"}}),/VALIDATION_ERROR/);
 assert.throws(()=>parseAdminCommand(context,{...baseCommand,tenantId:target}),/TENANT_DENIED/);
 const global=resolveAdminContext({...base,scope:"platform",tenant:null,founder:true});
 assert.throws(()=>parseAdminCommand(global,{...baseCommand,tenantId:tenant}),/ROLE_DENIED/);
 assert.throws(()=>parseAdminCommand(context,{...baseCommand,action:"revoke_audit_delegation",payload:{ends_at:"2027-01-01T10:00:00Z"}}),/VALIDATION_ERROR/);
});

test("only the verified owner can offer and submit a canonical executive role",()=>{
 const tenant="a5700000-0000-4000-8000-000000000001";
 const target="b6300000-0000-4000-8000-000000000004";
 const admin={...base,membership:{...member,organization_id:tenant},tenant:{...base.tenant,id:tenant}};
 const owner={...resolveAdminContext({...admin,membership:{...admin.membership,role:"owner"}}),
   canTransitionExecutiveMembership:true,membershipLifecycleActions:["set_membership_role"] as const};
 const memberTarget:AdminMembership={organization_id:tenant,role:"member",status:"active"};
 const directorTarget={...memberTarget,role:"finance_director"};
 const ordinary={...resolveAdminContext(admin),canTransitionExecutiveMembership:true,membershipLifecycleActions:["set_membership_role"] as const};
 assert.ok(adminMembershipRoleChoices(owner,memberTarget).includes("executive_director"));
 assert.ok(adminMembershipRoleChoices(owner,memberTarget).includes("finance_director"));
 assert.ok(!adminMembershipRoleChoices(owner,{...memberTarget,role:"admin"}).includes("executive_director"));
 assert.ok(!adminMembershipRoleChoices(ordinary,memberTarget).includes("executive_director"));
 assert.ok(adminCanOfferMembershipRoleChange(owner,directorTarget));
 assert.ok(!adminCanOfferMembershipRoleChange(ordinary,directorTarget));
 const command={action:"set_membership_role",targetId:target,reason:"Recette synthétique exécutive",payload:{role:"finance_director"}};
 assert.equal(parseAdminCommand(owner,command).payload.role,"finance_director");
 for(const forbidden of [ordinary,{...owner,canTransitionExecutiveMembership:false},{...owner,scope:"platform" as const},{...owner,actorId:target}]){
  assert.throws(()=>parseAdminCommand(forbidden,{...command,tenantId:tenant}),/ROLE_DENIED/);
 }
 assert.throws(()=>parseAdminCommand(owner,{...command,tenantId:target}),/TENANT_DENIED/);
});
