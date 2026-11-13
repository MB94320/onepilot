import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  buildAdminSignals,
  buildAdminUsers,
  classifyAdminAccess,
  filterAdminUsers,
  isActiveAccess,
  ROLE_SIMULATION_PERSONAS,
} from "../../src/lib/admin/adminDirectory.ts";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("directory uses memberships and explicit grants without inventing Auth or billing data", () => {
  const rows = buildAdminUsers([
    { id: "user-a", organization_id: "org-a", name: "User A", email: "a@example.invalid", role: "manager", status: "active", profile_available: true },
  ], [
    { id: "grant-a", user_id: "user-a", module_key: "projects", submodule_keys: ["portfolio"], action_keys: ["view", "edit"], status: "active" },
  ], "Tenant A", Date.parse("2026-09-10T00:00:00Z"));

  assert.equal(rows.length, 1);
  assert.equal(rows[0].organization, "Tenant A");
  assert.equal(rows[0].modules, "projects");
  assert.equal(rows[0].scopes, "portfolio");
  assert.equal(rows[0].entitlements, "view, edit");
  assert.equal(rows[0].mfa_status, "Non disponible");
  assert.equal(rows[0].subscription_status, "Non disponible");
  assert.equal(rows[0].invitation_status, "Non disponible");
  assert.equal(rows[0].entity_kind, "CANONICAL_ACCOUNT");
});

test("expired, suspended and archived grants never become active access", () => {
  const now = Date.parse("2026-09-10T00:00:00Z");
  assert.equal(isActiveAccess({ status: "active", ends_at: "2026-09-09T00:00:00Z" }, now), false);
  assert.equal(isActiveAccess({ status: "active", suspended_at: "2026-09-01T00:00:00Z" }, now), false);
  assert.equal(isActiveAccess({ status: "active", archived_at: "2026-09-01T00:00:00Z" }, now), false);
  assert.equal(isActiveAccess({ status: "active", starts_at: "2026-09-01T00:00:00Z", ends_at: "2026-10-01T00:00:00Z" }, now), true);
});

test("unlinked employee grants remain visible and are never promoted to a canonical account", () => {
  const orphan = { id: "grant-orphan", organization_id: "org-a", employee_id: "employee-a", employee_name: "Ressource historique", employee_user_id: null, module_key: "commerce", status: "active" };
  assert.equal(classifyAdminAccess(orphan), "EMPLOYEE_LINKED_UNAUTHENTICATED_ACCESS");
  const rows = buildAdminUsers([], [orphan], "Tenant A");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].identity_link_status, "UNLINKED");
  assert.equal(rows[0].access_source, "access_record");
  assert.equal(rows[0].user_id, undefined);
  assert.equal(rows[0].modules, "commerce");
  assert.equal(rows[0].invitation_status, "Aucune invitation active");
  assert.equal(rows[0].identity_status, "RESOURCE_WITHOUT_ACCOUNT");
  assert.equal(rows[0].entity_kind, "ORPHAN_ACCESS");
  assert.equal(buildAdminSignals(rows, [orphan]).unlinkedAccesses, 1);
});

test("directory aggregates grants of one resource without merging homonymous resources", () => {
  const rows = buildAdminUsers([], [
    { id: "grant-a-hr", organization_id: "org-a", employee_id: "employee-a", employee_name: "Nom identique", employee_user_id: null, module_key: "hr", submodule_keys: ["hr.resources"], action_keys: ["view"], status: "active" },
    { id: "grant-a-projects", organization_id: "org-a", employee_id: "employee-a", employee_name: "Nom identique", employee_user_id: null, module_key: "projects", submodule_keys: ["projects.portfolio"], action_keys: ["edit"], status: "active" },
    { id: "grant-b-projects", organization_id: "org-a", employee_id: "employee-b", employee_name: "Nom identique", employee_user_id: null, module_key: "projects", submodule_keys: ["projects.actions"], action_keys: ["view"], status: "active" },
  ], "Tenant A");

  assert.equal(rows.length, 2);
  assert.equal(rows[0].modules, "hr, projects");
  assert.equal(rows[0].scopes, "hr.resources, projects.portfolio");
  assert.equal(rows[0].entitlements, "view, edit");
  assert.equal(rows[0].identity_status, "IDENTITY_AMBIGUOUS");
  assert.equal(rows[1].identity_status, "IDENTITY_AMBIGUOUS");
  assert.notEqual(rows[0].resource_id, rows[1].resource_id);
});

test("directory keeps resource-only identities distinct from accounts and access grants", () => {
  const rows = buildAdminUsers([], [], "Tenant A", Date.parse("2026-09-10T00:00:00Z"), [
    { id: "employee-resource", organization_id: "org-a", employee_number: "E-42", first_name: "Ressource", last_name: "Sans compte", professional_email: "resource@example.invalid", employment_status: "active", is_active: true },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].entity_kind, "RESOURCE_ONLY");
  assert.equal(rows[0].account_status, "Ressource uniquement");
  assert.equal(rows[0].invitation_status, "Aucune invitation active");
  assert.equal(rows[0].identity_status, "RESOURCE_WITHOUT_ACCOUNT");
  assert.equal(rows[0].resource_id, "employee-resource");
  assert.equal(rows[0].user_id, undefined);
});

test("a persisted invitation moves a resource row to the pending lifecycle without direct browser table access", () => {
  const rows = buildAdminUsers(
    [],
    [],
    "Tenant A",
    Date.parse("2026-09-20T00:00:00Z"),
    [
      {
        id: "employee-pending",
        organization_id: "org-a",
        first_name: "Camille",
        last_name: "QA",
        professional_email: "camille@example.invalid",
      },
    ],
    [
      {
        id: "invite-pending",
        organization_id: "org-a",
        email: "camille@example.invalid",
        status: "sent",
        resource_id: "employee-pending",
        access_record_id: null,
        invited_user_id: null,
        expires_at: "2026-09-27T00:00:00Z",
        revoked_at: null,
      },
    ],
  );
  assert.equal(rows[0].identity_status, "INVITATION_PENDING");
  assert.equal(rows[0].invitation_status, "Invitation en attente");
  assert.equal(rows[0].account_status, "Provisionnement en cours");
  assert.equal(rows[0].invitation_id, "invite-pending");

  const source = read("src/components/admin/AdminUsersPage.tsx");
  assert.doesNotMatch(source, /\.from\("admin_user_invitations"\)/);
});

test("a standalone pending invitation is visible without inventing an account or resource", () => {
  const rows = buildAdminUsers(
    [],
    [],
    "Tenant A",
    Date.parse("2026-09-24T00:00:00Z"),
    [],
    [
      {
        id: "invite-only",
        organization_id: "org-a",
        email: "qa-invite@example.invalid",
        status: "pending",
        created_at: "2026-09-24T08:00:00Z",
      },
    ],
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].entity_kind, "INVITATION_ONLY");
  assert.equal(rows[0].identity_status, "INVITATION_PENDING");
  assert.equal(rows[0].invitation_status, "Invitation en attente");
  assert.equal(rows[0].email, "qa-invite@example.invalid");
  assert.equal(rows[0].user_id, undefined);
  assert.equal(rows[0].resource_id, null);
});

test("linked standalone grants remain explicit access rather than orphan records", () => {
  const rows = buildAdminUsers([], [
    { id: "grant-linked", organization_id: "org-a", user_id: "11111111-1111-4111-8111-111111111111", module_key: "commerce", status: "active" },
  ], "Tenant A");
  assert.equal(rows[0].entity_kind, "EXPLICIT_ACCESS_GRANT");
  assert.equal(rows[0].identity_link_status, "LINKED");
  assert.equal(rows[0].account_status, "active");
});

test("filters keep tenant-scoped exact rows and canonical wording", () => {
  const rows = buildAdminUsers([
    { id: "user-a", organization_id: "org-a", name: "Alice", role: "owner", status: "active" },
    { id: "user-b", organization_id: "org-a", name: "Bob", role: "reader", status: "suspended" },
  ], [], "Tenant A");
  const visible = filterAdminUsers(rows, {
    search: "alice",
    organization: "Tenant A",
    role: "owner",
    accountStatus: "Compte sans ressource rattachée",
    mfaStatus: "",
    invitationStatus: "",
    subscriptionStatus: "",
    accessType: "Rôle organisation",
    userType: "",
  });
  assert.deepEqual(visible.map((row) => row.id), ["user-a"]);
});

test("alerts are derived only from measurable profile and access state", () => {
  const now = Date.parse("2026-09-10T00:00:00Z");
  const users = buildAdminUsers([
    { id: "user-a", status: "active", profile_available: false },
    { id: "user-b", status: "suspended", profile_available: true, email: "b@example.invalid" },
  ], [], "Tenant A", now);
  const signals = buildAdminSignals(users, [
    { external_email: "external@example.invalid", status: "active" },
    { user_id: "user-a", status: "active", ends_at: "2026-09-20T00:00:00Z" },
  ], now);
  assert.equal(signals.incompleteProfiles, 1);
  assert.equal(signals.suspendedUsers, 1);
  assert.equal(signals.externalWithoutExpiry, 1);
  assert.equal(signals.expiringAccesses, 1);
  assert.equal(signals.subscriptionDataAvailable, false);
});

test("Voir comme personas map to canonical roles without creating new authorities", () => {
  const canonical = new Set(["owner", "admin", "direction", "project_director", "project_manager", "rh", "manager", "member", "reader", "external_client", "external_supplier"]);
  for (const persona of ROLE_SIMULATION_PERSONAS) assert.ok(canonical.has(persona.canonicalRole), persona.label);
  for (const label of ["DG / Direction générale", "Directeur commercial", "DAF", "Contrôleur de gestion", "Directeur Qualité", "PMO", "Sous-traitant / prestataire externe"]) {
    assert.ok(ROLE_SIMULATION_PERSONAS.some((persona) => persona.label === label), label);
  }
});

test("Admin UX is Golden, password-safe and wired to the bounded Auth Admin operator", () => {
  const source = read("src/components/admin/AdminUsersPage.tsx");
  for (const token of ["Inviter un utilisateur", "GoldenFilterBlock", "GoldenTable", "GoldenColumnFilter", "Non disponible", "Aucun mot de passe", "admin-user-lifecycle", "LIST_USERS", "INVITE_USER", "RESEND_INVITATION", "SEND_PASSWORD_RESET", "Authorization", "Synthèse", "Alertes", "Recommandations", "Analyse décisionnelle"]) {
    assert.ok(source.includes(token), token);
  }
  assert.doesNotMatch(source, /FoundationTable|PageHeader/);
  assert.doesNotMatch(source, /Voir le mot de passe|Renvoyer le mot de passe|mot de passe permanent/i);
  assert.doesNotMatch(source, /stripe|paiement réussi|conversion.*\d+\s*%/i);
  assert.match(source, /supabase\.auth\.getSession\(\)/);
  assert.match(source, /reason:\s*authReason\.trim\(\)/);
  assert.match(source, /La révocation des sessions d’un tiers reste indisponible/);
});

test("obsolete Foundation message is removed and the role simulation remains reversible", () => {
  const source = read("src/components/authorization/RoleSimulationBanner.tsx");
  const copy = read("src/components/authorization/RoleSimulationCopy.ts");
  assert.doesNotMatch(source, /Fondation locale\/dev non activée/);
  assert.match(copy, /Service Voir comme indisponible/);
  assert.match(copy, /Quitter Voir comme/);
  assert.match(copy, /Votre identité réelle reste Founder Superadmin/);
});

test("subscription view never maps organizations to user roles or fake billing events", () => {
  const source = read("src/components/admin/AdminSubscriptionsPage.tsx");
  const saas = read("src/components/admin/AdminSaasControlPlane.tsx");
  for (const token of ["Abonnements & accès", "Abonnements", "Accès manuels", "Plans & tarifs", "Non disponible", "fournisseur Billing"]) assert.ok(source.includes(token), token);
  assert.doesNotMatch(source, /RÔLE Collaborateur|paiement réussi|subscription_status:\s*["']active["']|offer:\s*["'](?:free|pro|enterprise)["']/i);
  assert.match(saas, /Aucune donnée Billing n’est simulée/);
  assert.match(source, /Accès non rattaché à un compte/);
  assert.match(source, /isUnlinkedAdminAccess/);
  assert.match(source, /AdminSaasControlPlane/);
  assert.match(source, /canonicalSubscriptionStatuses/);
});

test("legacy administration keeps exports in the table block", () => {
  const source = read("src/components/admin/AdministrationModulePage.tsx");
  assert.doesNotMatch(source, /PageHeader[^\n]*DataExportMenu/);
  assert.match(source, /<DataExportMenu data=\{visibleRows\}/);
});
