import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {noDelegatedAudit,parseDelegatedAuditCapability,parseDelegatedAuditPage} from "../../src/lib/admin/delegatedAudit.ts";

test("Audit capability is isolated from tenant Admin and tied to the same organization",()=>{
 const value={organization_id:"A",can_read:true,can_manage:false};
 assert.deepEqual(parseDelegatedAuditCapability(value,"A"),{canRead:true,canManage:false});
 assert.deepEqual(parseDelegatedAuditCapability(value,"B"),noDelegatedAudit);
 assert.deepEqual(parseDelegatedAuditCapability({...value,can_read:"true"},"A"),noDelegatedAudit);
 assert.deepEqual(parseDelegatedAuditCapability(null,"A"),noDelegatedAudit);
});

test("delegated audit projection keeps only its four authorized fields",()=>{
 const value={organization_id:"A",limit:50,offset:0,total:1,rows:[{id:1,action_key:"admin.suspend_membership",result:"success",occurred_at:"2026-12-03T08:00:00Z",actor_user_id:"private"}]};
 assert.deepEqual(parseDelegatedAuditPage(value,"A",0),{offset:0,total:1,rows:[{
  id:"1",action_key:"admin.suspend_membership",result:"success",occurred_at:"2026-12-03T08:00:00Z",
 }]});
 assert.equal(parseDelegatedAuditPage(value,"B",0),null);
 assert.equal(parseDelegatedAuditPage(value,"A",50),null);
 assert.equal(parseDelegatedAuditPage({...value,rows:[null]},"A",0),null);
});

test("Only exact Audit route and action menu consume the delegated capability",()=>{
 const path="src/app/[orgId]/(protected)/(admin-audit-access)/admin/audit/page.tsx";
 const page=readFileSync(path,"utf8");
 const sidebar=readFileSync("src/components/layout/Sidebar.tsx","utf8");
 const actions=readFileSync("src/components/admin/AdminProductActions.tsx","utf8");
 const defense=readFileSync("src/lib/server/admin/commandHandler.ts","utf8");
 const workspace=readFileSync("src/components/admin/DelegatedAuditWorkspace.tsx","utf8");
 assert.ok(page.includes('getDelegatedAuditCapability(tenant.id)).canRead'));
 assert.ok(page.includes('<AdminLayout params={params}><AdminRoute scope="tenant"'));
 assert.ok(workspace.includes('canCopy={false} canExport={false}'));
 assert.match(sidebar,/delegatedAuditDestination\(!adminTarget&&Boolean\(orgId\)&&!simulation\?\.active&&context\.canReadDelegatedAdminAudit/);
 assert.match(sidebar,/audit&&link\(audit\.label,base\+audit\.href/);
 assert.ok(actions.includes('context.canManageAuditDelegations===true&&options.auditDelegations!==undefined'));
 assert.ok(defense.includes('if(context.canManageAuditDelegations!==true)return failure'));
 assert.ok(actions.includes('begin("create_audit_delegation")'));
 assert.ok(actions.includes('begin("revoke_audit_delegation",grant.id)'));
});
