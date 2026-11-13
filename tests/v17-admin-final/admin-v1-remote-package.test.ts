import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = process.cwd();
const sql = fs.readFileSync(path.join(root, "docs/v17-admin-final/candidates/20260911000200_admin_v1_remote_completion.sql"), "utf8");
const edge = fs.readFileSync(path.join(root, "docs/v17-admin-final/candidates/admin-user-lifecycle/index.ts"), "utf8");

test("Admin V1 operator is bounded to membership and grant lifecycle", () => {
  assert.match(sql, /operate_admin_user_access/);
  for (const operation of ["MODIFY_MEMBERSHIP_ACCESS", "MODIFY_ACCESS", "SUSPEND_ACCESS", "REACTIVATE_ACCESS", "CREATE_MANUAL_ACCESS"]) {
    assert.match(sql, new RegExp(operation));
  }
  assert.match(sql, /ADMIN_V1_OPERATOR_LAST_OWNER_PROTECTED/);
  assert.match(sql, /is_platform_superadmin\(\)/);
  assert.match(sql, /has_organization_role\(p_organization_id, ARRAY\['owner', 'admin'\]\)/);
  assert.doesNotMatch(sql, /UPDATE\s+public\.platform_superadmins/i);
  assert.doesNotMatch(sql, /DELETE\s+FROM\s+auth\.users/i);
});

test("Admin V1 invitation registry is RLS protected and immutable from the browser", () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.admin_user_invitations/);
  assert.match(sql, /FORCE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON public\.admin_user_invitations FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(sql, /GRANT SELECT ON public\.admin_user_invitations TO authenticated/);
  assert.match(sql, /prepare_admin_user_invitation/);
  assert.match(sql, /finalize_admin_user_invitation/);
});

test("sensitive mutations are audited without secrets", () => {
  assert.match(sql, /authorization_audit_logs/);
  assert.match(sql, /target_user_id/);
  assert.match(sql, /'previous', previous_state, 'new', resulting_state/);
  assert.match(sql, /- ARRAY\['token','password','secret','code'\]/);
});

test("Auth Admin edge boundary never returns passwords or broad unscoped users", () => {
  assert.match(edge, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(edge, /userClient\.rpc\("is_platform_superadmin"\)/);
  assert.match(edge, /has_organization_role/);
  assert.match(edge, /memberIds\.has\(user\.id\)/);
  assert.match(edge, /inviteUserByEmail/);
  assert.match(edge, /resetPasswordForEmail/);
  assert.doesNotMatch(edge, /password\s*:/i);
  assert.doesNotMatch(edge, /serviceKey[^\n]*return/i);
});

