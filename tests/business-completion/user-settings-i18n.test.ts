import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  getUserSettingsCopy,
  userSettingsLocale,
  userSettingsThemeLabel,
} from "../../src/components/profile/UserSettingsCopy.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("profile preference and security copy covers FR and EN", () => {
  const fr = getUserSettingsCopy("FR");
  const en = getUserSettingsCopy("EN");

  assert.equal(fr.preferences.title, "Préférences");
  assert.equal(en.preferences.title, "Preferences");
  assert.equal(fr.security.changePassword, "Modifier le mot de passe");
  assert.equal(en.security.changePassword, "Change password");
  assert.equal(fr.tabs.account, "Abonnement & accès");
  assert.equal(en.tabs.account, "Subscription & access");
  assert.equal(fr.common.save, "Enregistrer");
  assert.equal(en.common.save, "Save");
  assert.ok(fr.preferencesHelp.howToRead.length >= 2);
  assert.ok(en.securityHelp.recommendedActions.length >= 3);
});

test("settings format helpers keep locale and theme labels deterministic", () => {
  assert.equal(userSettingsLocale("FR"), "fr-FR");
  assert.equal(userSettingsLocale("EN"), "en-GB");
  assert.equal(userSettingsThemeLabel("dark", "FR"), "Sombre");
  assert.equal(userSettingsThemeLabel("light", "EN"), "Light");
});

test("preferences preserve persisted technical values and profile API contract", () => {
  const settings = read("src/components/profile/UserSettingsPage.tsx");

  for (const token of [
    'kind: "preferences"',
    "language, timezone, dateFormat, numberFormat, notificationsApp, notificationsEmail",
    'value="fr-FR"',
    'value="en-US"',
    'setDraftTheme("light")',
    'setDraftTheme("dark")',
  ]) assert.ok(settings.includes(token), `missing ${token}`);
  assert.match(settings, /fetch\("\/api\/account\/profile"/);
  assert.match(settings, /method: "POST"/);
  assert.match(settings, /useShellLanguage\(\)/);
  assert.match(settings, /getUserSettingsCopy\(shellLanguage\)/);
  assert.equal((settings.match(/<GoldenFilterBlock/g) || []).length, 2);
  assert.equal((settings.match(/contextSelect\(/g) || []).length, 8);
  assert.match(settings, /copy\.preferences\.searchPlaceholder/);
  assert.match(settings, /copy\.security\.searchPlaceholder/);
});

test("security actions preserve canonical Supabase authority and account routing", () => {
  const settings = read("src/components/profile/UserSettingsPage.tsx");
  const tabs = read("src/components/profile/AccountSectionTabs.tsx");

  assert.match(settings, /signOut\(\{ scope: "others" \}\)/);
  assert.match(settings, /MfaSecurityPanel[\s\S]*showSummary=\{false\}/);
  assert.match(settings, /supabase\.auth\.mfa\.listFactors\(\)/);
  assert.match(settings, /supabase\.auth\.mfa\.getAuthenticatorAssuranceLevel\(\)/);
  assert.match(tabs, /router\.push\(`\/\$\{encodeURIComponent\(orgId\)\}\/\$\{path\}`\)/);
  assert.match(tabs, /ariaLabel=\{copy\.tabs\.aria\}/);
});
