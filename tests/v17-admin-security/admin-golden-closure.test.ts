import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("account profile persists Auth identity metadata without an HR dependency", () => {
  const profile = read("src/components/profile/ProfileFoundationPage.tsx");
  const route = read("src/app/api/account/profile/route.ts");
  assert.match(profile, /\/api\/account\/profile/);
  assert.match(route, /supabase\.auth\.getUser/);
  assert.match(profile, /Extension RH/);
  for (const token of ["Téléphone de contact", "Organisation active", "Platform Superadmin", "Rôle organisation", "MFA", "Création du compte", "Dernière connexion"]) {
    assert.match(profile, new RegExp(token));
  }
  assert.match(profile, /useAccountAvatar\(rawUser\)/);
  assert.match(read("src/app/api/account/avatar/route.ts"), /MAX_BYTES = 5 \* 1024 \* 1024/);
  assert.doesNotMatch(route, /hr_employees|profiles\.role/);
  assert.match(route, /auth\.updateUser/);
});

test("one canonical avatar source feeds Profile, Topbar and account menu fallbacks", () => {
  const profile = read("src/components/profile/ProfileFoundationPage.tsx");
  const topbar = read("src/components/layout/Topbar.tsx");
  const avatar = read("src/components/profile/AccountAvatar.tsx");
  const source = read("src/lib/auth/useAccountAvatar.ts");

  assert.match(profile, /useAccountAvatar\(rawUser\)/);
  assert.match(topbar, /useAccountAvatar\(auth\.rawUser\)/);
  assert.equal((topbar.match(/<AccountAvatar/g) || []).length, 2);
  assert.match(source, /\/api\/account\/avatar/);
  assert.match(source, /avatar_path/);
  assert.match(source, /cache:\s*"no-store"/);
  assert.match(avatar, /failedUrl !== avatarUrl/);
  assert.match(avatar, /onError=\{\(\) => setFailedUrl\(avatarUrl\)\}/);
  assert.match(avatar, /getAccountInitials/);
});

test("account surfaces reuse the shared Golden page and tab family", () => {
  for (const path of ["src/components/profile/ProfileFoundationPage.tsx", "src/components/profile/UserSettingsPage.tsx", "src/components/profile/AccountSubscriptionPage.tsx"]) {
    const source = read(path);
    assert.match(source, /GoldenHeader|<P6PageHeader/);
    assert.match(source, /AccountSectionTabs/);
    assert.doesNotMatch(source, /<PageHeader|bg-white(?![^\n]*dark:bg)/);
  }
  const tabs = read("src/components/profile/AccountSectionTabs.tsx");
  const copy = read("src/components/profile/UserSettingsCopy.ts");
  assert.match(tabs, /getUserSettingsCopy/);
  assert.match(copy, /account:'Abonnement & accès'/);
  assert.match(copy, /account:'Subscription & access'/);
});

test("Voir comme carries a server-validated persona and changes navigation without impersonation", () => {
  const api = read("src/app/api/role-simulation/route.ts");
  const banner = read("src/components/authorization/RoleSimulationBanner.tsx");
  const sidebar = read("src/components/layout/Sidebar.tsx");
  assert.match(api, /httpOnly:\s*true/);
  assert.match(api, /resolve_platform_role_simulation/);
  assert.match(api, /personaId/);
  const shell = read("src/components/layout/AppShell.tsx");
  assert.match(shell, /fetch\("\/api\/role-simulation",\{cache:"no-store",signal:controller\.signal\}\)/);
  assert.match(shell, /return \(\)=>controller\.abort\(\)/);
  assert.match(shell, /simulation=\{simulation\}/);
  assert.match(shell, /simulationState\?\.actorId===actorId/);
  assert.match(shell, /<RoleSimulationBanner key=\{actorId\} status=\{simulation\} onStatusChange=\{status=>setSimulationState\(\{actorId,status\}\)\}/);
  assert.match(banner, /onStatusChange\(\{\.\.\.next,available:true\}\)/);
  assert.match(banner, /router\.refresh/);
  assert.match(sidebar, /navigationSectionsForPersona/);
  assert.doesNotMatch(sidebar, /fetch\(['"]\/api\/role-simulation/);
  assert.doesNotMatch(api, /service_role|hardcoded.*email/i);
});

test("Admin tables use Golden sorting, sticky cells, table export and four real chart panels", () => {
  const users = read("src/components/admin/AdminUsersPage.tsx");
  assert.match(users, /GoldenTable/);
  assert.match(users, /GoldenColumnFilter/);
  assert.match(users, /DataExportMenu/);
  assert.match(users, /ProjectVisualActions/);
  assert.equal((users.match(/<ProjectChartPanel/g) || []).length, 4);
  assert.match(users, /counter=\{visibleUsers\.length\}/);
  assert.match(users, /title="Analyse décisionnelle"/);
  assert.doesNotMatch(users, /FoundationTable/);
  for (const token of ["Administrateur entreprise", "DG / Direction générale", "Chef de projet", "Responsable RH", "Utilisateur standard", "Utilisateur externe client", "1 semaine", "2 ans", "GoldenFormSection"]) {
    assert.match(users, new RegExp(token));
  }
  assert.doesNotMatch(users, /option[^>]*>Platform Superadmin/);
});

test("lockdown makes every Admin and account access column filterable with a semantic identifier", () => {
  const users = read("src/components/admin/AdminUsersPage.tsx");
  const access = read("src/components/profile/AccountSubscriptionPage.tsx");
  assert.match(users, /exportColumns\.map[\s\S]*GoldenColumnFilter/);
  assert.match(users, /accessExportColumns\.map[\s\S]*GoldenColumnFilter/);
  assert.match(users, /column\.key === "user"[\s\S]*PersonCell/);
  assert.match(users, /column\.key === "identity"[\s\S]*PersonCell/);
  assert.match(access, /exportColumns\.map[\s\S]*headerAddon:\s*<P6ColumnFilter[^\n]*columnFilterDefinition\(column\.key\)/);
  assert.match(access, /render:\s*index\s*===\s*0\s*\?\s*row\s*=>\s*<PersonCell/);
  assert.match(access, /<select aria-label=\{accessCopy\.columns\.organization\}/);
  assert.match(access, /const contextSelect=[^\n]*=><select\s+aria-label=\{label\}/);
  assert.match(access, /value=\{accountWorkspace\[key\]\}[^\n]*updateAccountWorkspace\(\{\[key\]:event\.target\.value\}\)/);
  for (const [key,label] of [['type','columns.accessType'],['status','columns.status'],['expiration','expiration'],['module','columns.modules'],['offer','columns.offer']]) {
    assert.ok(access.includes(`contextSelect('account.access.${key}',accessCopy.${label},`),key);
  }
});

test("Preferences and Security expose four Golden KPIs, four real context filters and supported actions", () => {
  const settings = read("src/components/profile/UserSettingsPage.tsx");
  const copy = read("src/components/profile/UserSettingsCopy.ts");
  assert.equal((settings.match(/<P6KpiGrid/g) || []).length, 2);
  assert.equal((settings.match(/<P6KpiCard/g) || []).length, 8);
  assert.equal((settings.match(/<GoldenFilterBlock/g) || []).length, 2);
  for (const binding of ["copy.common.organization", "copy.common.accountType", "copy.security.mfaStatus", "copy.security.sessionLevel", "copy.preferences.language", "copy.preferences.theme"]) {
    assert.match(settings, new RegExp(binding.replaceAll(".", "\\.")));
  }
  for (const label of ["Modifier", "Annuler", "Enregistrer", "Edit", "Cancel", "Save"]) assert.match(copy, new RegExp(label));
  assert.match(settings, /copy\.common\.edit/);
  assert.match(settings, /<P6FormFooter[^\n]*onCancel=/);
  assert.match(settings, /signOut\(\{ scope: "others" \}\)/);
  assert.match(settings, /MfaSecurityPanel[\s\S]*showSummary=\{false\}/);
});

test("every Account filter block is search-first and keeps at least four real filters where required", () => {
  const subscription = read("src/components/profile/AccountSubscriptionPage.tsx");
  const settings = read("src/components/profile/UserSettingsPage.tsx");
  const subscriptionBlock = subscription.match(/<GoldenFilterBlock\b[\s\S]*?<\/GoldenFilterBlock>/)?.[0] || "";
  const settingsBlocks = settings.match(/<GoldenFilterBlock\b[\s\S]*?<\/GoldenFilterBlock>/g) || [];
  assert.match(subscriptionBlock, /subtitle=\{accessCopy\.filter\}/);
  assert.match(subscriptionBlock, /<label className="relative block">\s*<Search\b[\s\S]*?<input[^>]*aria-label=\{accessCopy\.search\}[^>]*placeholder=\{accessCopy\.placeholder\}[\s\S]*?<select\b/);
  const filterKeys=[...subscriptionBlock.matchAll(/contextSelect\('account\.access\.([a-z]+)'/g)].map(match=>match[1]);
  assert.deepEqual(filterKeys,['type','status','expiration','module','offer']);
  assert.match(subscriptionBlock, /onReset=\{\(\)=>\{updateAccountWorkspace\(\{\.\.\.accountAccessFilters/);
  assert.equal((subscriptionBlock.match(/<select aria-label=\{accessCopy\.columns\.organization\}/g)||[]).length,1);
  assert.equal(settingsBlocks.length, 2);
  for (const block of settingsBlocks) {
    assert.match(block, /subtitle=\{copy\.(?:preferences|security)\.filterSubtitle\}>\s*<label className="relative block"><Search\b/);
    assert.equal((block.match(/contextSelect\(/g) || []).length, 4);
  }
  const accessCopy=read("src/components/profile/accountAccessCopy.ts");
  assert.match(accessCopy, /search:'Rechercher dans les accès',placeholder:'Utilisateur, offre, accès, organisation…'/);
  assert.match(accessCopy, /search:'Search account access',placeholder:'User, plan, access, organization…'/);
  const copy = read("src/components/profile/UserSettingsCopy.ts");
  assert.match(settings, /copy\.preferences\.searchPlaceholder/);
  assert.match(settings, /copy\.security\.searchPlaceholder/);
  assert.match(copy, /Rechercher dans les préférences/);
  assert.match(copy, /Search preferences/);
  assert.match(copy, /Rechercher dans la sécurité/);
  assert.match(copy, /Search security/);
});
