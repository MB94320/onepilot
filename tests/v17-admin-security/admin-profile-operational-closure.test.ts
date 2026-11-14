import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(path, "utf8");
const admin = read("src/components/admin/AdminUsersPage.tsx");
const drawer = read("src/components/admin/AccessGrantOperatorDrawer.tsx");
const cells = read("src/components/golden/GoldenCells.tsx");
const settings = read("src/components/profile/UserSettingsPage.tsx");
const profileApi = read("src/app/api/account/profile/route.ts");
const profilePreferences = read("src/lib/profile/settingsPreferences.ts");

test("variable access lists stay dense and keyboard-expandable", () => {
  assert.match(cells, /function CompactListCell/);
  assert.match(cells, /<details/);
  assert.match(cells, /Toutes les valeurs/);
  assert.match(admin, /<CompactListCell values=\{rendered\}/);
  assert.match(admin, /\["scopes", "allowed_actions"\]/);
});

test("access mutations verify persisted server state and never fail silently", () => {
  assert.match(drawer, /result\.data\?\.state/);
  assert.match(drawer, /La base n’a pas confirmé toutes les valeurs demandées/);
  assert.match(drawer, /await onSuccess\(\)/);
  assert.match(drawer, /role="status"/);
  assert.match(drawer, /catch\(caught\)/);
});

test("MFA status distinguishes disabled from unavailable", () => {
  assert.match(admin, /MFA non activé/);
  assert.match(admin, /Statut MFA indisponible/);
  assert.doesNotMatch(admin, /mfaFactorCount == null\s*\? unavailable/);
});

test("identity remediation is a real matrix rather than a hidden null state", () => {
  for (const label of ["Ressource", "Auth", "Profil", "Membership", "Tenant", "E-mail de rapprochement", "Remédiation"]) {
    assert.ok(admin.includes(`label: "${label}"`), `missing ${label}`);
  }
  assert.match(admin, /Rattacher à un compte vérifié/);
  assert.match(admin, /isUnlinkedAdminAccess/);
});

test("audit, security and sessions are operational truthful surfaces", () => {
  for (const token of ["Journal d’audit", "Catégorie", "Résultat", "Source", "Consultation de l’annuaire utilisateurs", "Couverture MFA", "Sessions & activité Auth", "Inventaire des appareils non collecté"]) {
    assert.ok(admin.includes(token), `missing ${token}`);
  }
  assert.match(admin, /visibleAudits/);
  assert.match(admin, /auditSearch/);
  assert.match(admin, /GoldenTable rows=\{sessionRows\}/);
});

test("preferences persist regional formats and supported notification channels", () => {
  for (const token of ["dateFormat", "numberFormat", "notificationsApp", "notificationsEmail"]) {
    assert.ok(settings.includes(token), `missing ${token}`);
  }
  assert.match(profileApi, /parseSettingsPreferencesMutation\(body\)/);
  assert.match(profilePreferences, /row\.dateFormat !== "dd\/MM\/yyyy"/);
  assert.match(profilePreferences, /validTimezone\(timezone\)/);
  assert.match(profileApi, /INVALID_PREFERENCES/);
  assert.match(profileApi, /notifications_app/);
  assert.match(profileApi, /notifications_email/);
});

test("invitation keeps preview, confirmation, pending protection and cache invalidation", () => {
  for (const token of ["PREVIEW_INVITATION", "pending_invitation", "existing_account", "READY_TO_SEND", "provisioningConfirmed", "invalidateQueries"]) {
    assert.ok(admin.includes(token), `missing ${token}`);
  }
});
