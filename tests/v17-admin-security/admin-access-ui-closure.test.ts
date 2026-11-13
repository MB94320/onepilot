import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the shared access drawer calls only the bounded audited RPC", () => {
  const drawer = read("src/components/admin/AccessGrantOperatorDrawer.tsx");
  for (const operation of ["MODIFY_ACCESS", "SUSPEND_ACCESS", "REACTIVATE_ACCESS"]) {
    assert.match(drawer, new RegExp(operation));
  }
  assert.match(drawer, /rpc\("operate_admin_user_access"/);
  assert.match(drawer, /p_source_type:access\.sourceType/);
  assert.match(drawer, /p_target_user_id:access\.targetUserId/);
  assert.match(drawer, /p_grant_id:access\.sourceType==="grant"/);
  assert.match(drawer, /p_reason:\s*reason\.trim\(\)/);
  assert.match(drawer, /reason\.trim\(\)\.length\s*<\s*12/);
  assert.match(drawer, /GoldenAccessSelector/);
  assert.match(drawer, /rereadCanonicalAccess/);
  assert.match(drawer, /seconde lecture de la base/);
  assert.match(drawer, /uuidPattern\.test\(access\.targetUserId\)/);
  assert.match(drawer, /Aucune mutation n.a été envoyée/);
  assert.doesNotMatch(drawer, /split\(","\)/);
  assert.doesNotMatch(drawer, /service_role|\.from\("(?:platform_access_grants|organization_members)"\)\.(?:update|delete|insert)/i);
});

test("Golden access selector is hierarchical, canonical and excludes Platform Superadmin", () => {
  const selector = read("src/components/golden/GoldenAccessSelector.tsx");
  for (const token of ["Tout sélectionner", "Tout désélectionner", 'label: "Commerce"', 'label: "Projets"', 'label: "Ressources humaines"', "indeterminate", "ORGANIZATION_ACTIONS", "Platform Superadmin"]) {
    assert.match(selector, new RegExp(token));
  }
  assert.match(selector, /GOLDEN_ACCESS_GROUPS/);
  assert.match(selector, /useEffect\(\(\) => \{ if \(ref\.current\) ref\.current\.indeterminate = partial/);
  assert.doesNotMatch(selector, /scopes: \["Vue d’ensemble"/);
  assert.doesNotMatch(selector, /service_role/);
});

test("legacy email grants resolve to the authorized membership Auth UUID", () => {
  const admin = read("src/components/admin/AdminUsersPage.tsx");
  assert.match(admin, /targetUserForGrant/);
  assert.match(admin, /grant\.external_email/);
  assert.match(admin, /grant\.user_id \|\| targetUserId/);
});

test("all three current access surfaces wire canonical modify suspend and reactivate actions", () => {
  const admin = read("src/components/admin/AdminUsersPage.tsx");
  const subscription = read("src/components/profile/AccountSubscriptionPage.tsx");
  for (const source of [admin, subscription]) {
    assert.match(source, /AccessGrantOperatorDrawer/);
    assert.match(source, /onEdit=/);
    assert.match(source, /onArchive=/);
    assert.match(source, /onReactivate=/);
    assert.match(source, /MODIFY_ACCESS/);
    assert.match(source, /SUSPEND_ACCESS/);
    assert.match(source, /REACTIVATE_ACCESS/);
    assert.match(source, /query\.refetch\(\)/);
  }
  assert.match(admin, /title="Annuaire opérationnel"[\s\S]*title="Accès & rôles"/);
  assert.match(subscription, /title="Accès courant"/);
});

test("the canonical shell uses document scroll and semantic cells own dark fullscreen colors", () => {
  const layout = read("src/app/[orgId]/layout.tsx");
  const shell = read("src/components/layout/AppShell.tsx");
  const globals = read("src/app/globals.css");
  const cells = read("src/components/golden/GoldenCells.tsx");
  assert.match(layout, /<AuthGuard><AppShell[^>]*>\{children\}<\/AppShell><\/AuthGuard>/);
  assert.match(shell, /data-onepilot-scroll-shell className="min-h-screen/);
  assert.match(shell, /data-page-content className="min-w-0 flex-1/);
  assert.doesNotMatch(shell, /data-(?:onepilot-scroll-shell|page-(?:scroll-owner|content))[^>]*overflow-y-auto/);
  assert.doesNotMatch(globals, /body:has\(\[data-onepilot-scroll-shell\]\)[\s\S]{0,180}overflow:\s*hidden/);
  assert.match(cells, /data-golden-semantic-cell data-tone=\{semantic\.tone\}/);
  for (const tone of ["emerald", "amber", "rose", "sky", "slate"]) {
    assert.match(globals, new RegExp(`\\.dark :fullscreen \\[data-golden-semantic-cell\\]\\[data-tone="${tone}"\\]`));
  }
});

test("canonical ActionMenu hides every action without a real handler", () => {
  const menu = read("src/components/ui/ActionMenu.tsx");
  assert.match(menu, /editUnavailableReason\?: string/);
  assert.match(menu, /lifecycleUnavailableReason\?: string/);
  assert.match(menu, /Cette ligne est en lecture seule/);
  assert.match(menu, /disabled=\{!action\}/);
  assert.match(menu, /item\.action && allowedLabels\.has\(item\.contractLabel\)/);
  assert.match(menu, /archiveLabel\?: "Archiver" \| "Suspendre"/);
  assert.match(menu, /contractLabel: "Archiver"/);
  assert.match(menu, /extraItems\?: readonly ActionMenuExtraItem\[\]/);
  assert.match(menu, /showUnavailableStandardActions/);
  assert.match(menu, /showUnavailableStandardActions = false/);
  assert.match(menu, /extraItems[\s\S]*\.filter\(\(item\) =>[\s\S]*isActionMenuItemVisible/);
});

test("the last active tenant owner never receives a destructive lifecycle action", () => {
  const page = read("src/components/admin/AdminUsersPage.tsx");
  assert.match(page, /const activeOwnerCount = users\.filter/);
  assert.match(page, /const isProtectedLastOwner =/);
  assert.match(
    page,
    /canonical && grant && !suspended && !isProtectedLastOwner/,
  );
  assert.match(page, /archiveLabel="Suspendre"/);
});

test("Admin entity actions are row-specific and provisioning reuses Golden access selection", () => {
  const admin = read("src/components/admin/AdminUsersPage.tsx");
  const subscriptions = read("src/components/admin/AdminSubscriptionsPage.tsx");
  for (const token of ["RESOURCE_ONLY", "CANONICAL_ACCOUNT", "EXPLICIT_ACCESS_GRANT", "ORPHAN_ACCESS", "Créer / rattacher un compte", "Rattacher à un compte", "Gérer les accès", "GoldenAccessSelector"]) {
    assert.match(admin, new RegExp(token));
  }
  assert.match(admin, /moduleKeys:\s*inviteAccess\.moduleKeys/);
  assert.match(admin, /resourceId:\s*provisioning\?\.resource_id/);
  assert.match(admin, /Correspondance ambiguë/);
  assert.match(admin, /Rattacher ce compte/);
  assert.match(admin, /provisioningConfirmed/);
  assert.match(admin, /profileUpdateConfigured/);
  assert.match(admin, /capabilities\?\.updateUserProfile === true/);
  assert.match(admin, /user\.email \|\| user\.resource_id/);
  assert.match(admin, /selected\.email \|\|[\s\S]*selected\.resource_id/);
  assert.match(subscriptions, /showUnavailableStandardActions=\{false\}/);
  assert.doesNotMatch(subscriptions, /label: "Rattacher à un compte"/);
  assert.match(subscriptions, /rows=\{manualAccesses\}/);
});

test("the profile edit action is capability-gated until the deployed Edge supports it", () => {
  const admin = read("src/components/admin/AdminUsersPage.tsx");
  const edge = read("supabase/functions/admin-user-lifecycle/index.ts");
  assert.match(edge, /updateUserProfile:\s*true/);
  assert.match(admin, /canonical && user\.user_id && query\.data\.profileUpdateConfigured/);
});

test("invitation and resource provisioning use a non-sending server preview before confirmation", () => {
  const admin = read("src/components/admin/AdminUsersPage.tsx");
  const edge = read("supabase/functions/admin-user-lifecycle/index.ts");
  const authorizationGate = edge.indexOf('if (!await authorize(userClient, organizationId))');
  const previewStart = edge.indexOf('if (operation === "PREVIEW_INVITATION")');
  const previewEnd = edge.indexOf('if (operation === "INVITE_USER"');
  const previewBranch = edge.slice(previewStart, previewEnd);
  assert.match(admin, /operation:\s*"PREVIEW_INVITATION"/);
  assert.match(admin, /READY_TO_SEND/);
  assert.match(admin, /Enregistrer READY_TO_SEND/);
  assert.match(admin, /rpc\("prepare_admin_user_invitation"/);
  assert.match(admin, /Aucun compte Auth ni e-mail n.a été créé ou envoyé/);
  assert.match(admin, /Invitation déjà en attente/);
  assert.match(admin, /Saisissez une adresse e-mail valide/);
  assert.match(admin, /Corrigez les champs signalés avant de continuer/);
  assert.match(admin, /finally \{[\s\S]*setInvitePending\(false\)/);
  assert.match(admin, /setInvitePreview\(null\)/);
  assert.match(admin, /invalidateQueries\(\{ queryKey: \["account-access-golden", orgId\] \}\)/);
  assert.match(edge, /operation === "PREVIEW_INVITATION"/);
  assert.ok(authorizationGate >= 0 && authorizationGate < previewStart);
  assert.match(edge, /\.from\("admin_user_invitations"\)/);
  assert.match(previewBranch, /\.eq\("organization_id", organizationId\)/);
  assert.match(edge, /\.in\("status", \["pending", "sent"\]\)/);
  for (const status of ["pending_invitation", "existing_account", "ready_to_send"]) {
    assert.match(edge, new RegExp(status));
  }
  assert.doesNotMatch(previewBranch, /inviteUserByEmail|prepare_admin_user_invitation|provision_admin_resource_account|record_admin_auth_event|\.insert\(|\.update\(|\.delete\(/);
  assert.doesNotMatch(previewBranch, /app_metadata|phone|identities/);
});

test("Admin audit uses the authorized server reader rather than direct table SELECT", () => {
  const admin = read("src/components/admin/AdminUsersPage.tsx");
  const edge = read("supabase/functions/admin-user-lifecycle/index.ts");
  const authorizationGate = edge.indexOf('if (!await authorize(userClient, organizationId))');
  const auditBranch = edge.indexOf('if (operation === "LIST_AUDIT")');
  assert.doesNotMatch(admin, /\.from\("authorization_audit_logs"\)/);
  assert.match(admin, /operation:\s*"LIST_AUDIT"/);
  assert.match(edge, /operation === "LIST_AUDIT"/);
  assert.ok(authorizationGate >= 0 && authorizationGate < auditBranch);
  assert.match(edge, /403, \{ error: "FORBIDDEN" \}/);
  assert.match(edge, /\.eq\("organization_id", organizationId\)/);
  assert.match(edge, /id,occurred_at,user_id,target_user_id,organization_id,module_key,submodule_key,action_key,resource_type,resource_id,decision,reason,decision_source/);
  assert.doesNotMatch(edge, /select\("\*"\)[\s\S]*operation === "LIST_AUDIT"/);
});

test("resource account provisioning is exact-identity, tenant-scoped and audit-ready", () => {
  const edge = read("supabase/functions/admin-user-lifecycle/index.ts");
  const acceptanceCandidate = read(
    "supabase/migrations/20260920000120_admin_product_acceptance_v1.sql",
  );
  const candidate = read(
    "docs/v17-admin-final/candidates/20260913000100_admin_resource_account_provisioning.sql",
  );
  for (const token of [
    "PROVISION_RESOURCE_ACCOUNT",
    "AMBIGUOUS_AUTH_IDENTITY",
    "AUTH_EMAIL_NOT_VERIFIED",
    "provision_admin_resource_account",
  ]) {
    assert.match(edge, new RegExp(token));
  }
  assert.match(candidate, /is_platform_superadmin\(\)/);
  assert.match(candidate, /resource_account_linked/);
  assert.match(candidate, /ADMIN_RESOURCE_PROVISION_IDENTITY_NOT_UNIQUE/);
  assert.match(candidate, /ADMIN_RESOURCE_PROVISION_VERIFICATION_REQUIRED/);
  assert.match(candidate, /ADMIN_RESOURCE_PROVISION_INPUT_REQUIRED/);
  assert.match(candidate, /REVOKE ALL ON FUNCTION[\s\S]*FROM PUBLIC, anon, service_role/);
  assert.match(candidate, /GRANT EXECUTE ON FUNCTION[\s\S]*TO authenticated/);
  assert.doesNotMatch(candidate, /profiles\.role\s*=/i);
  assert.match(edge, /provision_admin_resource_account_v2/);
  assert.match(edge, /p_expected_email: email/);
  assert.match(acceptanceCandidate, /ADMIN_RESOURCE_PROVISION_RESOURCE_EMAIL_CONFLICT/);
  assert.match(acceptanceCandidate, /resource_identity_email_established/);
  assert.match(acceptanceCandidate, /count\(\*\) FROM auth\.users WHERE lower\(btrim\(email\)\)=normalized_email/);
});

test("pending invitation lifecycle is allowlisted server-side and exposes resend or cancellation", () => {
  const admin = read("src/components/admin/AdminUsersPage.tsx");
  const edge = read("supabase/functions/admin-user-lifecycle/index.ts");
  assert.match(edge, /operation === "RESEND_INVITATION" \|\| operation === "CANCEL_INVITATION"/);
  assert.match(edge, /\.select\("id,organization_id,email,status,resource_id,access_record_id,invited_user_id,created_at,updated_at,expires_at,revoked_at"\)/);
  assert.match(edge, /p_outcome: "revoked"/);
  assert.match(admin, /invitationId: user\.invitation_id/);
  assert.match(admin, /Annuler l’invitation/);
  assert.doesNotMatch(admin, /\.from\("admin_user_invitations"\)/);
});
