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
  const copy = await readFile("src/components/profile/mfaSecurityCopy.ts", "utf8");
  assert.match(panel, /copy\.configure/);
  assert.match(panel, /alt=\{copy\.qr\}/);
  assert.match(panel, /copy\.manualKey/);
  assert.match(panel, /pattern="\[0-9\]\{6\}"/);
  assert.match(panel, /copy\.verify/);
  assert.match(panel, /copy\.active/);
  assert.match(panel, /copy\.aal2/);
  assert.match(panel, /\{copy\.remove\}/);
  assert.match(copy, /Configurer l’authentification multifacteur/);
  assert.match(copy, /Set up multi-factor authentication/);
});

test("the page delegates authority to the canonical Supabase MFA flow", async () => {
  const panel = await readFile(panelPath, "utf8");
  assert.match(panel, /beginTotpEnrollment\(mfaApi\)/);
  assert.match(panel, /verifyTotpEnrollment\(mfaApi, enrollment, code\)/);
  assert.match(panel, /removeMfaFactor\(mfaApi, factor\.id\)/);
  assert.doesNotMatch(panel, /console\.(?:log|info|debug|warn|error)/);
  assert.doesNotMatch(panel, /\.from\(/);
});

