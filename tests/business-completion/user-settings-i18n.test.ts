import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import ts from "typescript";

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
import { profileSectionDefaults, readProfileSection } from "../../src/lib/profile/profileWorkspaceSection.ts";
import { mergeWorkspaceQuery } from "../../src/lib/p6-ui/workspaceQuery.ts";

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
  assert.match(workspace,/section==="security"&&rawUser&&!isLoadingAuth&&<ProfileSessionHistory history=\{model\.sessionHistory\}/);
  const history=read("src/components/profile/ProfileSessionHistory.tsx");
  assert.match(history,/formatP6DateTime\(value,\{locale,timeZone,fallback:copy\.unknown\}\)/);
  assert.match(history,/displayValue:row=>format\(row\.created_at\)/);
  assert.match(panel,/const reading=securityPresentation\(/);
  assert.match(panel,/if\(reading\.state==='loading'\) return <P6Loading/);
  assert.match(panel,/if\(reading\.state==='signIn'\) return <P6EmptyState/);
  assert.match(panel,/reading\.assurance\?copy\.currentSession:copy\.unavailable/);
  assert.equal(fr.tabs.security,'Sécurité');
  assert.equal(en.tabs.security,'Security');
  assert.equal(en.unavailable,'Session history unavailable');
  assert.deepEqual(Object.keys(fr.help),Object.keys(en.help));
});

test("direct profile restores the selected section after a fresh URL read",()=>{
  const query=new URLSearchParams(mergeWorkspaceQuery(new URLSearchParams('locale=en'),profileSectionDefaults,{profile_section:'security'}));
  assert.equal(query.get('locale'),'en');
  assert.equal(readProfileSection(query.getAll('profile_section')),'security');
  for(const section of [[],['unknown'],['security','security'],['security','privacy']])assert.equal(readProfileSection(section),'personal');
  const workspace=read("src/components/profile/ProfileWorkspace.tsx");
  assert.match(workspace,/useSearchParams\(\)\.getAll\('profile_section'\)/);
  assert.match(workspace,/onChange=\{value=>\{void changeSection\(value\);\}\}/);
  assert.match(workspace,/setWorkspace\(\{profile_section:next==='personal'\?'':next\}\)/);
  assert.match(workspace,/invalidSection&&<P6CoverageNotice/);
});

test('the direct Profile applies the saved locale only after the server verifies the preference',async()=>{
 const source=read('src/components/profile/ProfileWorkspace.tsx');
 const script=source.slice(source.indexOf(' function applyPreferenceLanguage('),source.indexOf(' const help='));
 const code=ts.transpileModule(script,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const values={language:'en',theme:'dark',dateFormat:'yyyy-MM-dd',timezone:'UTC'};
 const effects:string[]=[];
 let reply={status:409,ok:false,json:async()=>({verified:false})};
 let failLocal=false;
 const run=new Function('ports',`const {prefs,savedPreferences,loadedPreferences,settingsCopy,fetch,localStorage,document,window,CustomEvent,LANGUAGE_STORAGE_KEY,LANGUAGE_CHANGE_EVENT,setPreferenceFeedback,setConfirmedPreferences,setTheme,refreshUser,router,savingPreference,changingPreferenceSection,setPreferenceSaving,setPreferenceDraft,preferenceDirty,preferenceValid}=ports; ${code} return savePreferences;`);
 const save=run({prefs:values,savedPreferences:{...values,language:'fr'},loadedPreferences:'before',settingsCopy:getUserSettingsCopy('EN'),
  fetch:async (_url:string,options:{body:string})=>{assert.deepEqual(JSON.parse(options.body),{kind:'profile_preferences',...values});return reply;},
  localStorage:{setItem:(key:string,value:string)=>{if(failLocal)throw Error('blocked');effects.push(`${key}:${value}`);}},
  document:{documentElement:{lang:'fr'}},window:{dispatchEvent:()=>effects.push('language-event')},CustomEvent:class {},
  LANGUAGE_STORAGE_KEY:'onepilot.language',LANGUAGE_CHANGE_EVENT:'onepilot-language-change',
  setPreferenceFeedback:(value:string|null)=>{if(value)effects.push(value);},setConfirmedPreferences:()=>effects.push('confirmed'),setTheme:()=>effects.push('theme'),
  savingPreference:{current:false},changingPreferenceSection:{current:false},setPreferenceSaving:()=>{},setPreferenceDraft:()=>{},preferenceDirty:true,preferenceValid:true,
  refreshUser:async()=>effects.push('refetch-user'),router:{refresh:()=>effects.push('refresh')},
 });
 await assert.rejects(save(),/Unable to save/);
 assert.deepEqual(effects,[]);
 reply={status:200,ok:true,json:async()=>({verified:true})};
 await save();
 assert.deepEqual(effects,['confirmed','theme','onepilot.language:EN','language-event','saved','refetch-user','refresh']);
 effects.length=0;
 failLocal=true;
 await save();
 assert.deepEqual(effects,['confirmed','theme','saved-local-failed','refetch-user','refresh']);
 assert.match(source,/savedLanguage!==language&&<P6Button/);
 assert.match(source,/profile-preferences',\.\.\.preferenceCopy\.help/);
 assert.equal(getUserSettingsCopy('FR').profilePreference.useSavedLanguage,'Appliquer la langue du compte dans ce navigateur');
});

test('leaving Profile Preferences waits for an explicit discard and restores keyboard focus on refusal',async()=>{
 const source=read('src/components/profile/ProfileWorkspace.tsx');
 const script=source.slice(source.indexOf(' async function changeSection('),source.indexOf(' async function save(){'));
 const code=ts.transpileModule(script,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const actions:string[]=[];
 const savingPreference={current:false},changingPreferenceSection={current:false};
 const answer=Promise.withResolvers<boolean>();
 let confirmation=answer.promise;
 const run=new Function('ports',`const {section,invalidSection,preferenceDirty,savingPreference,changingPreferenceSection,focusSelectedTab,confirmPreferenceDiscard,resetPreferenceDraft,setWorkspace}=ports; ${code} return changeSection;`);
 const select=run({section:'preferences',invalidSection:false,preferenceDirty:true,savingPreference,changingPreferenceSection,
  focusSelectedTab:()=>actions.push('focus'),confirmPreferenceDiscard:()=>{actions.push('confirm');return confirmation;},
  resetPreferenceDraft:()=>actions.push('discard'),setWorkspace:(value:{profile_section:string})=>actions.push(value.profile_section),
 }) as (section:string)=>Promise<void>;
 const pending=select('security');
 await select('privacy');
 assert.deepEqual(actions,['confirm']);
 answer.resolve(false);
 await pending;
 assert.deepEqual(actions,['confirm','focus']);
 savingPreference.current=true;
 await select('security');
 assert.deepEqual(actions,['confirm','focus','focus']);
 savingPreference.current=false;
 confirmation=Promise.resolve(true);
 await select('security');
 assert.deepEqual(actions,['confirm','focus','focus','confirm','discard','security']);
 assert.match(source,/preferenceSnapshot!==savedPreferencesKey[\s\S]{0,160}setPreferenceDraft\(null\)/);
 assert.match(source,/preferenceValid=model\.canSave&&validTimezone\(prefs\.timezone\)/);
 assert.equal(source.match(/disabled=\{preferenceReadOnly\}/g)?.length,4);
 assert.equal(getUserSettingsCopy('EN').profilePreference.reloadedTitle,'Preferences refreshed');
});

test("the real canonical badge render preserves FR and EN labels on Profile and Admin",()=>{
  const primitives=read("src/components/p6/P6Primitives.tsx");
  const badge=read("src/components/p6/P6SemanticBadge.tsx");
  const slice=(source:string,start:string,end:string)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
  const registry=slice(read("src/lib/v18-core/index.ts"),'export const StatusRegistry','export const PermissionRegistry').replace('export ','');
  const implementation=slice(primitives,'export function P6StatusBadge','export function P6Button');
  const semantic=badge.slice(badge.indexOf('export function P6SemanticBadge')).replace('export ','');
  const script=ts.transpileModule(registry+semantic+implementation,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
  const require=createRequire(import.meta.url);
  const load=new Function('require','exports','useP6SelectorLanguage','semanticEntry','badgeCategory','categoryBadgeColor','ColorRegistry','BadgeStateColors','BadgeCategoryColors',script);
  const render=(language:string,status:string)=>{
    const exports:{P6StatusBadge?:React.ComponentType<{status:string}>}={};
    load(require,exports,()=>language,(key:string)=>['active','ACTIVE'].includes(key)?{label:'Actif',tone:'success',badgeColor:'active'}:undefined,
      ()=>null,()=>null,{success:'success',neutral:'neutral'},{active:'active'},{});
    assert.ok(exports.P6StatusBadge);
    return renderToStaticMarkup(React.createElement(exports.P6StatusBadge,{status}));
  };
  assert.match(render('FR','ACTIVE'),/data-p6-badge-value="ACTIVE"[^>]*>Actif<\/span>/);
  assert.match(render('EN','ACTIVE'),/data-p6-badge-value="ACTIVE"[^>]*>Active<\/span>/);
  assert.match(render('EN','PENDING'),/>Pending<\/span>/);
  assert.match(render('EN','not-a-status'),/data-p6-badge-tone="neutral"[^>]*>Unknown status<\/span>/);
  assert.match(render('FR','__proto__'),/>Statut inconnu<\/span>/);
  assert.match(read("src/components/profile/ProfileWorkspace.tsx"),/<P6StatusBadge status=\{status\(model\.account\.status\)\}/);
  assert.match(read("src/components/admin/AdminWorkspace.tsx"),/<P6StatusBadge status=\{canonicalStatus\(row\[key\]\)\}/);
});
