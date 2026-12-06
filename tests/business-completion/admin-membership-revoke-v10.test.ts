import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { AdminContext } from "../../src/lib/admin/adminContext.ts";
import * as adminContext from "../../src/lib/admin/adminContext.ts";
import * as commands from "../../src/lib/admin/adminCommand.ts";
import * as delegation from "../../src/lib/admin/adminAccessDelegation.ts";
import * as invitations from "../../src/lib/admin/adminInvitationCommandReceipt.ts";
import { adminCanOfferMembershipRevocation, adminMembershipLifecycleActions } from "../../src/lib/admin/adminContext.ts";
import { parseMembershipHistory } from "../../src/lib/admin/adminMembershipHistory.ts";
import { validAuditReason } from "../../src/lib/p6-ui/reason.ts";
import { isExecutiveOrganizationRole } from "../../src/lib/server/authorization/requireOrganizationAccessCore.ts";

const tenant = "10000000-0000-4000-8000-000000000001";
const foreignTenant = "10000000-0000-4000-8000-000000000002";
const actor = "20000000-0000-4000-8000-000000000003";
const target = "2a000000-0000-4000-8000-000000000004";
const revokedAt = "2028-08-03T11:30:00+00:00";
const context: AdminContext = {
 scope: "tenant", activeTenantId: tenant, tenantReference: "fixture", tenantName: "Fixture", actorId: actor,
 actorPlatformRole: null, actorTenantMembership: null, authoritySource: "tenant_admin",
 permissions: ["READ", "ADMIN"], entitlements: [], entitlementPlanVersionId: null,
 membershipLifecycleActions: ["revoke_membership"],
};
const command = { action: "revoke_membership", targetId: target.toUpperCase(), tenantId: tenant, reason: "End membership", payload: {} };

test("revocation is offered only for started internal memberships that have not been revoked", () => {
 const member = { organization_id: tenant, role: "member", status: "active", starts_at: "2027-01-01", ends_at: "2028-01-01" };
 const now = Date.parse(revokedAt);
 assert.deepEqual(adminMembershipLifecycleActions({ authority: "tenant_admin", actions: ["revoke_membership"] }, "tenant_admin"), ["revoke_membership"]);
 assert.equal(adminCanOfferMembershipRevocation(context, member, now), true);
 assert.equal(adminCanOfferMembershipRevocation(context, { ...member, status: "suspended" }, now), true);
 for (const denied of [
  { ...member, starts_at: "2029-01-01" }, { ...member, status: "revoked" },
  { ...member, revoked_at: revokedAt }, { ...member, role: "owner" },
  { ...member, role: "admin" }, { ...member, role: "external" }, { ...member, organization_id: foreignTenant },
 ]) assert.equal(adminCanOfferMembershipRevocation(context, denied, now), false);
 assert.equal(adminCanOfferMembershipRevocation({ ...context, membershipLifecycleActions: [] }, member, now), false);
});

test("command accepts only a user target and empty payload in the verified tenant", () => {
 assert.deepEqual(commands.parseAdminCommand(context, command), { ...command, targetId: target });
 assert.throws(() => commands.parseAdminCommand({ ...context, scope: "platform" }, command), /ROLE_DENIED/);
 assert.throws(() => commands.parseAdminCommand({ ...context, membershipLifecycleActions: [] }, command), /ROLE_DENIED/);
 assert.throws(() => commands.parseAdminCommand(context, { ...command, tenantId: foreignTenant }));
 assert.throws(() => commands.parseAdminCommand(context, { ...command, payload: { status: "active" } }), /VALIDATION_ERROR/);
 assert.throws(() => commands.parseAdminCommand(context, { ...command, targetId: "fixture" }), /VALIDATION_ERROR/);
});

const source = ts.transpileModule(readFileSync("src/lib/server/admin/commandHandler.ts", "utf8"), {
 compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
class AdminDenied extends Error { readonly code = "FORBIDDEN"; readonly status = 403; }
const row = { status: "revoked", revoked_at: revokedAt, suspended_at: null };
const receipt = { ...row, organization_id: tenant, user_id: target };
function mount(actual: unknown = row, returned: unknown = receipt) {
 const calls: unknown[] = [];
 const imports: Record<string, unknown> = {
  "server-only": {},
  "next/server": { NextResponse: Response },
  "./context": { getAdminContext: async () => context },
  "@/lib/admin/adminContext": { AdminDenied },
  "@/lib/admin/adminCommand": commands,
  "@/lib/admin/adminInvitationCommandReceipt": invitations,
  "./invitationCommands": {},
  "@/lib/admin/adminAccessDelegation": delegation,
  "./accessDelegation": {},
  "@/lib/subscription/accountSubscriptionConfirmation": {},
  "@/lib/supabase/server": { createClient: async () => ({
   rpc: async (name: string, args: unknown) => { calls.push([name, args]); return { error: null, data: { result: returned } }; },
   from: (table: string) => {
    const query = {
     select: (fields: string) => { calls.push([table, fields]); return query; },
     eq: (column: string, value: string) => { calls.push([column, value]); return query; },
     maybeSingle: async () => ({ error: null, data: actual }),
    };
    return query;
   },
  }) },
 };
 const fallback = createRequire(import.meta.url);
 const handlers = {} as { handleAdminCommand(request: Request, scope: string, reference: string): Promise<Response> };
 new Function("require", "exports", source)((path: string) => imports[path] ?? fallback(path), handlers);
 return { calls, send: () => handlers.handleAdminCommand(new Request("https://p6one.test/api/organizations/fixture/admin/commands", {
  method: "POST", headers: { origin: "https://p6one.test", "sec-fetch-site": "same-origin" }, body: JSON.stringify(command),
 }), "tenant", "fixture") };
}

test("actual command verifies durable revocation, exact tenant and recipient", async () => {
 const good = mount();
 const success = await good.send();
 assert.equal(success.status, 200);
 assert.equal((await success.json()).verified, true);
 assert.deepEqual(good.calls.slice(-3), [["organization_members", "status,revoked_at,suspended_at"], ["organization_id", tenant], ["user_id", target]]);
 for (const rejected of [
  mount({ ...row, status: "suspended" }), mount({ ...row, suspended_at: revokedAt }),
  mount({ ...row, revoked_at: null }), mount(row, { ...receipt, user_id: actor }),
  mount(row, { ...receipt, organization_id: foreignTenant }),
 ]) assert.equal((await rejected.send()).status, 409);
});

test("revocation appears in scoped history without audit metadata", () => {
 const event = { id: "42", organization_id: tenant, target_id: target, target_type: "membership", result: "success",
  action_key: "admin.revoke_membership", occurred_at: revokedAt, metadata: { private: "hidden" } };
 assert.deepEqual(parseMembershipHistory([event], tenant, target), {
  rows: [{ id: "42", action: event.action_key, occurredAt: revokedAt }], limited: false,
 });
 assert.equal(parseMembershipHistory([{ ...event, organization_id: foreignTenant }], tenant, target), null);
});

const actionModule = ts.transpileModule(readFileSync("src/components/admin/AdminProductActions.tsx", "utf8"), {
 compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022},
}).outputText;
const activeMember = {organization_id: tenant, organization: "Fixture", role: "member", status: "active"};
const fixtureUser = {id: target, email: "fixture-member@example.test"};
type Modal = {title:string;confirmLabel:string;onConfirm?:()=>Promise<void>;onClose:()=>void;loading?:boolean};

function mountRevocation(language: "FR" | "EN", fetchCommand: typeof fetch, userActions=false) {
 const fallback = createRequire(import.meta.url);
 const states: unknown[] = [];
 const refs: {current:unknown}[] = [];
 let stateIndex = 0, refIndex = 0, refreshes = 0;
 let open: (()=>void) | undefined, editReason: ((value:string)=>void) | undefined, modal: Modal | undefined;
 const ports: Record<string,unknown> = {
  react: {...React,useEffect:()=>undefined,useState:(initial:unknown)=>{
   const index=stateIndex++;
   if(!(index in states))states[index]=initial;
   return [states[index],(value:unknown)=>{states[index]=value;}];
  },useRef:(initial:unknown)=>{
   const index=refIndex++;
   return refs[index]??(refs[index]={current:initial});
  }},
  "next/navigation": {useRouter:()=>({refresh:()=>{refreshes++;}})},
  "@/lib/admin/adminContext": adminContext,
  "@/components/p6/p6SelectorLanguage": {useP6SelectorLanguage:()=>language},
  "@/lib/admin/adminAccessDelegation": {adminDelegationOptionsForRecipient:()=>[]},
  "@/lib/p6-ui/reason": {validAuditReason},
  "@/lib/server/authorization/requireOrganizationAccessCore": {isExecutiveOrganizationRole},
  "@/components/p6/P6Primitives": {
   P6ActionMenu: ({extraItems}:{extraItems?:{label:string;onSelect:()=>void}[]})=>{
    const action=extraItems?.find(item=>item.label==="Suspend membership");
    open=action?.onSelect;
    return React.createElement("button",{type:"button"},action?.label);
   },
   P6Modal: ({children,...props}:React.PropsWithChildren<Modal>)=>{
    if((props as Modal & {open?:boolean}).open===false)return null;
    modal=props;
    return React.createElement("section",{role:"dialog","aria-label":props.title},children);
   },
   P6Button: ({children,onClick,...props}:React.PropsWithChildren<React.ComponentProps<"button">>)=>{
    open=onClick as (()=>void)|undefined;
    return React.createElement("button",{type:"button","aria-haspopup":props["aria-haspopup"]},children);
   },
  },
  "@/components/p6/P6ReasonField": {
   P6ReasonField: ({value,onChange,disabled}:{value:string;onChange:(value:string)=>void;disabled:boolean})=>{
    editReason=onChange;
    return React.createElement("label",null,language==="FR"?"Motif":"Reason",React.createElement("textarea",{value,disabled,readOnly:true}));
   },
  },
 };
 const exports:Record<string,React.ComponentType<Record<string,unknown>>>={};
 new Function("require","exports","fetch",actionModule)(
  (id:string)=>ports[id]??(id.startsWith(".")||id.startsWith("@/")?{}:fallback(id)),exports,fetchCommand);
 function render(props:Record<string,unknown>={}):{html:string;modal:Modal|undefined} {
  stateIndex=0;
  refIndex=0;
  open=undefined;
  editReason=undefined;
  modal=undefined;
  const html=renderToStaticMarkup(React.createElement(userActions?exports.AdminUserProductActions:exports.AdminMembershipRevocationAction,{
   context,row:fixtureUser,membership:activeMember,language,...props,
  }));
  return {html,modal};
 }
 return {
  render,refreshes:()=>refreshes,
  open:()=>{assert.ok(open);open();},
  reason:(value:string)=>{assert.ok(editReason);editReason(value);},
 };
}

test("the mounted user-detail action confirms the exact membership under a single submission",async()=>{
 const pending=Promise.withResolvers<Response>();
 const calls:unknown[]=[];
 const view=mountRevocation("FR",async(input,init)=>{
  assert.equal(input,"/api/organizations/fixture/admin/commands");
  assert.equal(init?.method,"POST");
  calls.push(JSON.parse(String(init?.body)));
  return pending.promise;
 });
 assert.match(view.render().html,/aria-haspopup="dialog">Révoquer l’adhésion/);
 view.open();
 const preview=view.render();
 assert.match(preview.html,/role="dialog" aria-label="Révoquer l’adhésion"/);
 assert.match(preview.html,/fixture-member@example\.test/);
 assert.match(preview.html,/>Fixture</);
 assert.equal(preview.modal?.confirmLabel,"Confirmer la révocation");
 assert.equal(preview.modal?.onConfirm,undefined);
 assert.equal(calls.length,0);
 view.reason("Fin de l’adhésion de recette");
 const confirm=view.render().modal?.onConfirm;
 assert.ok(confirm);
 const submit=Promise.all([confirm(),confirm()]);
 assert.deepEqual(calls,[{action:"revoke_membership",targetId:target,tenantId:tenant,
  reason:"Fin de l’adhésion de recette",payload:{}}]);
 assert.equal(view.render().modal?.loading,true);
 view.render().modal?.onClose();
 assert.ok(view.render().modal);
 pending.resolve(Response.json({verified:true,result:receipt}));
 await submit;
 await confirm();
 assert.equal(calls.length,1);
 assert.equal(view.refreshes(),1);
 assert.match(view.render().html,/role="status"[^>]*>Adhésion révoquée et seconde lecture confirmée/);
 assert.doesNotMatch(view.render().html,/aria-haspopup="dialog"/);
});

test("a stale verified receipt cannot confirm another member and requires readback before retry",async()=>{
 let calls=0;
 const view=mountRevocation("EN",async()=>{
  calls++;
  return Response.json({verified:true,result:{...receipt,user_id:actor}});
 });
 assert.match(view.render().html,/aria-haspopup="dialog">Revoke membership/);
 view.open();
 assert.equal(view.render().modal?.confirmLabel,"Confirm revocation");
 view.reason("Close the test membership");
 const submit=view.render().modal?.onConfirm;
 assert.ok(submit);
 await submit();
 await submit();
 const current=view.render();
 assert.equal(calls,1);
 assert.equal(current.modal?.onConfirm,undefined);
 assert.match(current.html,/role="alert"[^>]*>The revocation result still needs verification/);
 current.modal?.onClose();
 assert.equal(view.refreshes(),1);
 assert.equal(view.render().modal,undefined);
});

test("the direct control stays hidden for protected, foreign and revoked memberships",()=>{
 const view=mountRevocation("EN",async()=>{throw new Error("No POST expected");});
 for(const props of [
  {row:{...fixtureUser,id:actor}},
  {row:{...fixtureUser,role:"Platform Superadmin"}},
  {row:{...fixtureUser,role:"platform_founder"}},
  {membership:{...activeMember,organization_id:foreignTenant}},
  {membership:{...activeMember,status:"revoked"}},
  {context:{...context,membershipLifecycleActions:[]}},
  {context:{...context,authoritySource:"platform_superadmin"}},
 ])assert.equal(view.render(props).html,"");
 const details=readFileSync("src/components/admin/AdminUserDetails.tsx","utf8");
 assert.match(details,/membership\.organization_id===context\.activeTenantId&&[\s\S]*?<AdminMembershipRevocationAction[^>]+membership=\{membership\}/);
});

test("suspension waits for readback after an ambiguous response and sends one command",async()=>{
 const pending=Promise.withResolvers<Response>();
 const calls:unknown[]=[];
 const view=mountRevocation("EN",async(_input,init)=>{
  calls.push(JSON.parse(String(init?.body)));
  return pending.promise;
 },true);
 const props={context:{...context,membershipLifecycleActions:["suspend_membership"]},
  row:{...fixtureUser,memberships:[activeMember]},options:{modules:[],projects:[],grants:[]}};
 assert.match(view.render(props).html,/Suspend membership/);
 view.open();
 assert.equal(view.render(props).modal?.title,"Suspend membership");
 view.reason("Suspend the synthetic membership");
 const confirm=view.render(props).modal?.onConfirm;
 assert.ok(confirm);
 const results=Promise.all([confirm(),confirm()]);
 assert.deepEqual(calls,[{action:"suspend_membership",targetId:target,tenantId:tenant,
  reason:"Suspend the synthetic membership",payload:{}}]);
 pending.resolve(Response.json({verified:false,error:"MUTATION_VERIFICATION_PENDING"},{status:409}));
 await results;
 const next=view.render(props);
 assert.equal(next.modal?.onConfirm,undefined);
 assert.match(next.html,/Reload the user details before trying again/);
 next.modal?.onClose();
 assert.equal(view.refreshes(),1);
});
