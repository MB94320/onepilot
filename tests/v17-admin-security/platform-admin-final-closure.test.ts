import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (path: string) => fs.readFileSync(path, "utf8");

test("compact Golden lists isolate nested disclosure clicks", () => {
  const source = read("src/components/golden/GoldenCells.tsx");
  assert.match(source, /data-golden-compact-list/);
  assert.match(source, /onClick=\{\(event\) => event\.stopPropagation\(\)\}/);
});

test("Founder lands on a distinct platform control plane", () => {
  const banner = read("src/components/authorization/RoleSimulationBanner.tsx");
  const admin = read("src/components/admin/AdminUsersPage.tsx");
  const adminLayout = read("src/app/[orgId]/(protected)/admin/layout.tsx");
  assert.match(banner, /useState\("founder_superadmin"\)/);
  assert.match(admin, /data-platform-control-plane/);
  assert.match(admin, /get_platform_admin_control_plane/);
  assert.match(admin, /DATA_SOURCE_NOT_YET_CONNECTED|revenue_metrics\.source/);
  assert.match(admin, /fetch\("\/api\/role-simulation"/);
  assert.match(admin, /!simulation\.active/);
  assert.match(admin, /simulation\.active[\s\S]*Promise\.resolve\(\{ data: null, error: null \}\)/);
  assert.match(adminLayout, /guardOrganizationRoute/);
  assert.match(adminLayout, /PILOT_ROUTE_POLICIES\.administration/);
});

test("directory and IAM matrix use explicit identity taxonomy and membership rows", () => {
  const directory = read("src/lib/admin/adminDirectory.ts");
  const admin = read("src/components/admin/AdminUsersPage.tsx");
  for (const status of ["ACCOUNT_LINKED", "RESOURCE_WITHOUT_ACCOUNT", "ACCOUNT_WITHOUT_RESOURCE", "INVITATION_PENDING", "IDENTITY_AMBIGUOUS", "IDENTITY_CONFLICT"])
    assert.match(directory, new RegExp(status));
  assert.match(admin, /membershipRows/);
  assert.match(admin, /Membership tenant/);
  assert.match(admin, /primaryAccessForUser[\s\S]*membershipAccess\(user\)/);
});

test("business activity excludes directory read noise and user filter is wired", () => {
  const admin = read("src/components/admin/AdminUsersPage.tsx");
  assert.match(admin, /dashboardAuditActions/);
  assert.doesNotMatch(admin.match(/const dashboardAuditActions[\s\S]*?\]\);/)?.[0] || "", /user_directory_read/);
  assert.match(admin, /label="Utilisateur"/);
  assert.match(admin, /user: value/);
});

test("seat candidate is fail closed and Founder-only", () => {
  const sql = read("docs/v17-admin-platform-final/candidates/20260919000100_platform_admin_control_plane.sql");
  assert.match(sql, /ADMIN_SEAT_LIMIT_REACHED/);
  assert.match(sql, /NOT public\.is_platform_superadmin\(\)/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.get_platform_admin_control_plane/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.get_platform_admin_control_plane\(\) TO authenticated/);
  assert.match(sql, /DATA_SOURCE_NOT_YET_CONNECTED/);
});

test("SaaS plan, subscription and account summary use bounded canonical operators", () => {
  const migration = read("supabase/migrations/20260920000100_admin_saas_control_plane_v1.sql");
  const summary = read("supabase/migrations/20260920000110_admin_account_subscription_summary.sql");
  const founderUi = read("src/components/admin/AdminSaasControlPlane.tsx");
  const accountUi = read("src/components/profile/AccountSubscriptionPage.tsx");
  const canonicalSubscription = read("src/lib/subscription/canonicalSubscription.ts");
  for (const token of ["platform_plans", "platform_plan_versions", "platform_subscriptions", "account_privacy_requests", "manage_platform_plan", "assign_platform_subscription"]) {
    assert.match(migration, new RegExp(token));
  }
  assert.match(migration, /SECURITY DEFINER/);
  assert.match(migration, /SET search_path = pg_catalog, public, auth/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.manage_platform_plan[\s\S]*FROM PUBLIC,anon,authenticated,service_role/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.manage_platform_plan[\s\S]*TO authenticated/);
  assert.match(summary, /ACTIVE_MEMBERSHIP_REQUIRED/);
  assert.match(summary, /NOT public\.is_platform_superadmin\(\)/);
  assert.match(founderUi, /encodeGoldenAccessSelection/);
  assert.match(founderUi, /Plan enregistré, versionné et audité/);
  assert.match(founderUi, /Abonnement tenant enregistré, capacité synchronisée et auditée/);
  assert.match(accountUi, /fetchCanonicalSubscription/);
  assert.match(canonicalSubscription, /get_account_subscription_summary/);
  assert.match(accountUi, /subscriptionCopy\.paymentUnavailable/);
  const billingCopy = read("src/components/profile/accountSubscriptionSummaryCopy.ts");
  assert.match(billingCopy, /Paiement en ligne et factures non disponibles/);
  assert.match(billingCopy, /Online payments and invoices are unavailable/);
});

test("Golden access selection persists modules, scopes and permissions without free text", () => {
  const selector = read("src/components/golden/GoldenAccessSelector.tsx");
  assert.match(selector, /module:\$\{key\}/);
  assert.match(selector, /scope:\$\{key\}/);
  assert.match(selector, /permission:\$\{key\}/);
  assert.match(selector, /decodeGoldenAccessSelection/);
  assert.match(selector, /commerce\.prospects/);
  assert.match(selector, /projects\.actions/);
  assert.match(selector, /quality\.actions/);
  assert.match(selector, /placeholder="Rechercher un module ou un domaine/);
  assert.doesNotMatch(selector, /split\(["'],["']\)/);
});

test("privacy foundation is non-destructive, audited and reads the real handled timestamp", () => {
  const migration = read("supabase/migrations/20260920000100_admin_saas_control_plane_v1.sql");
  const privacy = read("src/components/profile/AccountPrivacyPage.tsx");
  const privacyCopy = read("src/components/profile/accountPrivacyCopy.ts");
  assert.match(migration, /privacy_request_submitted/);
  assert.match(migration, /ACTIVE_MEMBERSHIP_REQUIRED/);
  assert.match(privacy, /submit_account_privacy_request/);
  assert.match(privacy, /handled_at/);
  assert.doesNotMatch(privacy, /completed_at/);
  assert.match(privacy, /const requestId=privacySubmissionRequestId\(data,requestType\)/);
  assert.match(privacy, /if \(error \|\| !requestId\)[\s\S]*?return;[\s\S]*?setReceipt\(\{requestId,tenantId,userId:rawUser.id\}\)/);
  assert.match(read("src/lib/profile/privacyRequestDetail.ts"), /created_at,updated_at,handled_at/);
  assert.match(privacyCopy, /Aucune suppression automatique/);
});
