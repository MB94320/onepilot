import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  getUserSettingsCopy,
  userSettingsLanguageLabel,
  userSettingsLocale,
  userSettingsThemeLabel,
} from "../../src/components/profile/UserSettingsCopy.ts";
import { readSettingsPreferences, settingsPreferencesChange } from "../../src/lib/profile/settingsPreferences.ts";
import { ownMfaOverviewKey, securityPresentation } from "../../src/lib/profile/settingsSecurity.ts";
import { getMfaSecurityCopy, localizedMfaFailure } from "../../src/components/profile/mfaSecurityCopy.ts";
import { getProfileSecurityCopy } from "../../src/components/profile/profileSecurityCopy.ts";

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
  assert.equal(userSettingsThemeLabel("system", "EN"), "System");
  assert.equal(userSettingsLanguageLabel("en-US", "FR"), "Anglais");
  assert.equal(userSettingsLanguageLabel("fr-FR", "EN"), "French");
  assert.equal(getUserSettingsCopy("FR").preferenceDetails.dateFormats["MM/dd/yyyy"], "MM/JJ/AAAA");
  assert.equal(getUserSettingsCopy("EN").preferenceDetails.dateFormats["MM/dd/yyyy"], "MM/DD/YYYY");
});

test("preferences preserve persisted technical values and profile API contract", () => {
  const settings = read("src/components/profile/UserSettingsPage.tsx");
  const route = read("src/app/[orgId]/(protected)/preferences/page.tsx");
  const helper = read("src/lib/profile/settingsPreferences.ts");

  for (const token of [
    'value="fr-FR"',
    'value="en-US"',
    'value="light"',
    'value="dark"',
    'value="system"',
  ]) assert.ok(settings.includes(token), `missing ${token}`);
  assert.match(route, /<UserSettingsPage params=\{params\} mode="preferences"/);
  assert.match(helper, /kind: "preferences"/);
  assert.match(settings, /fetch\("\/api\/account\/profile"/);
  assert.match(settings, /method: "POST"/);
  assert.match(settings, /result.updated !== true/);
  assert.match(settings, /finally \{\s+setSaving\(false\)/);
  assert.match(settings, /setPreferencesEdit\(\{ saved, draft: saved \}\)/);
  assert.match(settings, /useShellLanguage\(\)/);
  assert.match(settings, /getUserSettingsCopy\(shellLanguage\)/);
  assert.match(settings, /localStorage\.setItem\(LANGUAGE_STORAGE_KEY, nextLanguage\)/);
  assert.match(settings, /new CustomEvent\(LANGUAGE_CHANGE_EVENT/);
  assert.match(settings, /<P6PageShell composition=\{\{[\s\S]*navigation:[\s\S]*header:[\s\S]*form:[\s\S]*kpis:[\s\S]*scope:/);
  assert.match(settings, /beforeNavigate=\{canDiscard\}/);
  assert.match(settings, /<P6FormFooter/);
  assert.equal((settings.match(/<GoldenFilterBlock/g) || []).length, 2);
  assert.equal((settings.match(/contextSelect\(/g) || []).length, 8);
  assert.match(settings, /copy\.preferences\.searchPlaceholder/);
  assert.match(settings, /copy\.security\.searchPlaceholder/);
});

test("preferences load legacy values safely and produce no write for unchanged or theme-only edits", () => {
  const saved = readSettingsPreferences({ language: "en", timezone: "America/Toronto", date_format: "MM/dd/yyyy", notifications_app: false }, "system");
  assert.equal(saved.language, "en-US");
  assert.equal(saved.timezone, "America/Toronto");
  assert.equal(saved.notificationsApp, false);
  assert.deepEqual(settingsPreferencesChange(saved, saved), { valid: true, dirty: false, account: null });
  assert.deepEqual(settingsPreferencesChange(saved, { ...saved, theme: "dark" }), { valid: true, dirty: true, account: null });
  assert.equal(settingsPreferencesChange(saved, { ...saved, timezone: "invalid" }).valid, false);
  const changed = settingsPreferencesChange(saved, { ...saved, timezone: " UTC ", notificationsEmail: true });
  assert.deepEqual(JSON.parse(JSON.stringify(changed.account)), {
    kind: "preferences", timezone: "UTC", dateFormat: "MM/dd/yyyy", numberFormat: "fr-FR", notificationsApp: false, notificationsEmail: true,
  });
  const legacy = readSettingsPreferences({ language: "es-ES" }, "system");
  assert.equal(legacy.language, "es");
  assert.equal(settingsPreferencesChange(legacy, { ...legacy, notificationsEmail: true }).account?.language, undefined);
  assert.equal(settingsPreferencesChange(legacy, { ...legacy, language: "fr-FR" }).account?.language, "fr-FR");
});

test("security actions preserve canonical Supabase authority and account routing", () => {
  const settings = read("src/components/profile/UserSettingsPage.tsx");
  const tabs = read("src/components/profile/AccountSectionTabs.tsx");
  const mfa = read("src/lib/auth/mfaFlow.ts");

  assert.match(settings, /signOut\(\{ scope: "others" \}\)/);
  assert.match(settings, /MfaSecurityPanel[\s\S]*showSummary=\{false\}/);
  assert.match(settings, /loadMfaOverview\(supabase\.auth\.mfa as MfaApi\)/);
  assert.match(mfa, /mfa\.listFactors\(\), mfa\.getAuthenticatorAssuranceLevel\(\)/);
  assert.match(tabs, /router\.push\(`\/\$\{encodeURIComponent\(orgId\)\}\/\$\{path\}`\)/);
  assert.match(tabs, /beforeNavigate && !await beforeNavigate\(\)/);
  assert.match(tabs, /ariaLabel=\{copy\.tabs\.aria\}/);
});

test("security never turns an unavailable read or unknown assurance into MFA setup or AAL1", () => {
  const base = {signedIn:true,loading:false,failed:false};
  assert.deepEqual(securityPresentation({...base,signedIn:false}),{state:'signIn',mfa:'unknown',assurance:null});
  assert.deepEqual(securityPresentation({...base,loading:true}),{state:'loading',mfa:'unknown',assurance:null});
  const overview = {verifiedFactors:[{}],currentLevel:'aal2'};
  assert.deepEqual(securityPresentation({...base,overview}),{state:'ready',mfa:'verified',assurance:'AAL2'});
  assert.deepEqual(securityPresentation({...base,overview,failed:true}),{state:'unavailable',mfa:'unknown',assurance:null});
  assert.deepEqual(securityPresentation({...base,overview:{verifiedFactors:[],currentLevel:null}}),{state:'ready',mfa:'unconfigured',assurance:null});
  assert.deepEqual(securityPresentation({...base,overview:{verifiedFactors:[],currentLevel:'aal1'}}),{state:'ready',mfa:'unconfigured',assurance:'AAL1'});
  assert.notDeepEqual(ownMfaOverviewKey('a'),ownMfaOverviewKey('b'));
});

test("security route shares MFA refresh, renders an accessible retry and localizes the factor lifecycle", () => {
  const settings=read("src/components/profile/UserSettingsPage.tsx");
  const panel=read("src/components/profile/MfaSecurityPanel.tsx");
  assert.match(settings,/queryKey:ownMfaOverviewKey\(rawUser\?\.id\)/);
  assert.match(panel,/const queryKey = ownMfaOverviewKey\(rawUser\?\.id\)/);
  assert.match(panel,/invalidateQueries\(\{ queryKey \}\)/);
  assert.match(panel,/currentLevel === "aal1" \? copy\.aal1 : copy\.unavailable/);
  assert.match(settings,/reading\.state==='unavailable'&&<P6CoverageNotice/);
  assert.match(settings,/rawUser&&reading\.state==='ready'&&matches&&<MfaSecurityPanel/);
  assert.match(settings,/contextSelect\(copy\.security\.mfaStatus, "primary", reading\.mfa, mfaLabel\)/);
  assert.equal(getMfaSecurityCopy('EN').configure,'Set up multi-factor authentication');
  assert.deepEqual(Object.keys(getMfaSecurityCopy('FR')),Object.keys(getMfaSecurityCopy('EN')));
  assert.equal(localizedMfaFailure(Error('JWT expired'),'EN'),getMfaSecurityCopy('EN').errors.expired);
});

test("direct profile reads confirmed current assurance from the shared MFA panel and translates its security history", () => {
  const route=read("src/app/profile/page.tsx");
  const workspace=read("src/components/profile/ProfileWorkspace.tsx");
  const panel=read("src/components/profile/MfaSecurityPanel.tsx");
  const fr=getProfileSecurityCopy('FR');
  const en=getProfileSecurityCopy('EN');
  assert.match(route,/<ProfileWorkspace model=\{model\}/);
  assert.match(workspace,/section==="security"&&<MfaSecurityPanel key=\{rawUser\?\.id\} rawUser=\{rawUser\} refreshUser=\{refreshUser\} isLoadingAuth=\{isLoadingAuth\}/);
  assert.doesNotMatch(workspace,/model\.security\.(?:aal|methods)/);
  assert.match(workspace,/section==="security"&&rawUser&&!isLoadingAuth&&<GoldenBlock title=\{copy\.sessions\}/);
  assert.match(workspace,/formatP6DateTime\(row\.created_at,\{locale,fallback:copy\.unknown\}\)/);
  assert.match(panel,/const reading=securityPresentation\(/);
  assert.match(panel,/if\(reading\.state==='loading'\) return <P6Loading/);
  assert.match(panel,/if\(reading\.state==='signIn'\) return <P6EmptyState/);
  assert.match(panel,/reading\.assurance\?copy\.currentSession:copy\.unavailable/);
  assert.equal(fr.tabs.security,'Sécurité');
  assert.equal(en.tabs.security,'Security');
  assert.equal(en.unavailable,'Session history unavailable');
  assert.deepEqual(Object.keys(fr.help),Object.keys(en.help));
});
