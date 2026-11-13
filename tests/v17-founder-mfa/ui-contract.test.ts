import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const routePath = "src/app/[orgId]/(protected)/security/page.tsx";
const settingsPath = "src/components/profile/UserSettingsPage.tsx";
const panelPath = "src/components/profile/MfaSecurityPanel.tsx";

test("the existing Security route is reused", async () => {
  const route = await readFile(routePath, "utf8");
  const settings = await readFile(settingsPath, "utf8");
  assert.match(route, /UserSettingsPage/);
  assert.match(route, /mode="security"/);
  assert.match(settings, /<MfaSecurityPanel/);
});

test("no factor, enrollment, verified, and removal states are actionable", async () => {
  const panel = await readFile(panelPath, "utf8");
  assert.match(panel, /Configurer l’authentification multifacteur/);
  assert.match(panel, /QR code d’activation MFA TOTP/);
  assert.match(panel, /Afficher la clé de configuration manuelle/);
  assert.match(panel, /pattern="\[0-9\]\{6\}"/);
  assert.match(panel, /Vérifier et activer/);
  assert.match(panel, /MFA actif/);
  assert.match(panel, /AAL2 vérifié/);
  assert.match(panel, />Retirer</);
});

test("the page delegates authority to the canonical Supabase MFA flow", async () => {
  const panel = await readFile(panelPath, "utf8");
  assert.match(panel, /beginTotpEnrollment\(mfaApi\)/);
  assert.match(panel, /verifyTotpEnrollment\(mfaApi, enrollment, code\)/);
  assert.match(panel, /removeMfaFactor\(mfaApi, factor\.id\)/);
  assert.doesNotMatch(panel, /console\.(?:log|info|debug|warn|error)/);
  assert.doesNotMatch(panel, /\.from\(/);
});

