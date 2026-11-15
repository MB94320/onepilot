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
import { notificationPreferencesReturnHref, profileNotificationDestinations, readSettingsPreferences, settingsPreferencesChange, settingsPreferencesMutationVerified } from "../../src/lib/profile/settingsPreferences.ts";
import { ownMfaOverviewKey, securityPresentation } from "../../src/lib/profile/settingsSecurity.ts";
import { getMfaSecurityCopy, localizedMfaFailure } from "../../src/components/profile/mfaSecurityCopy.ts";
import { getProfileSecurityCopy } from "../../src/components/profile/profileSecurityCopy.ts";
import { getProfilePersonalCopy } from "../../src/components/profile/profilePersonalCopy.ts";
import { profileSectionDefaults, readProfileSection } from "../../src/lib/profile/profileWorkspaceSection.ts";
import { mergeWorkspaceQuery } from "../../src/lib/p6-ui/workspaceQuery.ts";
import { visibleTenants } from "../../src/lib/p6-ui/contracts.ts";
import { formatP6DateTime } from "../../src/lib/p6-ui/formatters.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the mounted personal profile renders structured Golden help in FR and EN", () => {
  const fallback=createRequire(import.meta.url);
  const compiled=ts.transpileModule(read("src/components/ui/PageHelp.tsx"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
  }).outputText;
  for(const [language,heading,field] of [
    ["FR","Objectif et prérequis","Nom affiché"],
    ["EN","Purpose and prerequisites","Display name"],
  ] as const){
    const exports:{default?:React.ComponentType<Record<string,unknown>>}={};
    const dependencies:Record<string,unknown>={
      "next/link":{default:"a"},
      "@/components/golden/GoldenPage":{},
      "@/components/p6/P6TenantContext":{useOptionalP6Tenant:()=>null},
      "@/lib/p6-ui/shellCopy":{},
      "@/components/p6/P6Primitives":{
        P6HeaderHelp:({title,children}:React.PropsWithChildren<{title:string}>)=>React.createElement("section",{"aria-label":title},children),
        P6Accordion:({id,title,children}:React.PropsWithChildren<{id:string;title:string}>)=>React.createElement("details",{id},React.createElement("summary",null,title),children),
      },
      "@/components/p6/p6SelectorLanguage":{useP6SelectorLanguage:()=>language},
      "@/lib/p6-ui/typography":{p6Typography:{}},
    };
    new Function("require","exports",compiled)((id:string)=>Object.hasOwn(dependencies,id)?dependencies[id]:fallback(id),exports);
    const copy=getProfilePersonalCopy(language);
    assert.equal(copy.fields.displayName,field);
    assert.ok(exports.default);
    const help=renderToStaticMarkup(React.createElement(exports.default,{title:copy.title,content:copy.help}));
    assert.ok(help.includes(heading));
    assert.ok(help.includes(copy.help.objective));
    assert.ok(help.includes(copy.help.practicalExample));
    assert.ok(help.includes(copy.help.recommendedActions[0]));
    assert.doesNotMatch(help,/<details[^>]*\bopen=/);
    if(language==="EN")assert.doesNotMatch(help,/Informations personnelles|Sommaire|Lorsque|Enregistrer/);
  }
  const page=read("src/app/profile/page.tsx");
  const workspace=read("src/components/profile/ProfileWorkspace.tsx");
  assert.match(page,/<ProfileWorkspace model=\{model\}/);
  assert.match(workspace,/helpAction=\{section==='personal'\?<PageHelp title=\{personalCopy.title\} content=\{personalCopy.help\}/);
  assert.match(workspace,/personalDisabled=model\.canSave\?\(personalStale\?personalCopy\.sourceChanged:undefined\):personalCopy\.saveUnavailable/);
  assert.match(workspace,/personalValid=!personalDisabled&&Boolean\(form\.displayName\.trim\(\)\)/);
  assert.match(workspace,/valid=\{personalValid\}/);
  assert.match(workspace,/formatP6DateTime\(value,\{locale,timeZone:'UTC',fallback:personalCopy.unknown\}\)/);
  assert.match(workspace,/!response\?\.ok \|\| result\?\.verified!==true\)throw new Error\(personalCopy.saveFailure\)/);
});

test("personal profile fields and account dates render in the active locale",()=>{
  const fallback=createRequire(import.meta.url);
  const compiled=ts.transpileModule(read("src/components/profile/ProfileWorkspace.tsx"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
  }).outputText;
  for(const [language,title,date] of [["FR","Informations personnelles","14/11/2026"],["EN","Personal information","2026/11/14"]] as const){
    const exports:{ProfileWorkspace?:React.ComponentType<Record<string,unknown>>}={};
    const empty=()=>null;
    const wrapper=({title,children}:React.PropsWithChildren<{title?:string}>)=>React.createElement("section",null,title&&React.createElement("h2",null,title),children);
    const dependencies:Record<string,unknown>={
      "next/link":{default:"a"},"next/navigation":{useRouter:()=>null,useSearchParams:()=>new URLSearchParams()},
      "@/components/golden/GoldenPage":{GoldenBlock:wrapper,useGoldenDiscardChanges:()=>({request:empty,confirmation:null})},
      "@/components/p6/P6Primitives":{P6PageHeader:empty,P6Tabs:empty,P6StatusBadge:empty,P6CoverageNotice:wrapper,
       P6Button:({children,disabled}:React.PropsWithChildren<{disabled?:boolean}>)=>React.createElement("button",{disabled},children)},
      "@/components/p6/P6BusinessForm":{},"@/components/p6/P6Domains":{},"@/components/p6/P6DataTable":{},
      "@/components/p6/P6TenantContext":{useP6Tenant:()=>({})},
      "@/components/p6/P6SearchableSelect":{},"@/components/p6/useWorkspaceQuery":{useWorkspaceQuery:()=>[{},empty]},
      "@/components/p6/p6SelectorLanguage":{useP6SelectorLanguage:()=>language},
      "@/components/ui/PageHelp":{default:empty},"@/lib/p6-ui/domainLabels":{},
      "@/lib/AuthContext":{useAuth:()=>({})},"@/lib/auth/useAccountAvatar":{useAccountAvatar:()=>({})},
      "@/lib/useThemePreference":{useThemePreference:()=>[null,empty]},"@/lib/p6-ui/formatters":{formatP6DateTime},
      "@/lib/profile/preferences":{validTimezone:()=>true},"@/lib/profile/settingsPreferences":{profileNotificationDestinations:()=>({destinations:[]})},
      "@/lib/p6-ui/timezones":{timezoneOptions:()=>[]},"@/config/translations":{},
      "@/lib/profile/profileWorkspaceSection":{profileSections:[],profileSectionDefaults,readProfileSection},
      "./ProfileAvatarEditor":{ProfileAvatarEditor:empty},"./MfaSecurityPanel":{},"./ProfilePrivacyHistory":{},"./ProfileSessionHistory":{},
      "./profileSecurityCopy":{getProfileSecurityCopy},"./UserSettingsCopy":{getUserSettingsCopy},"./profilePersonalCopy":{getProfilePersonalCopy},
      "./accountPrivacyCopy":{},"./profileOrganizationCopy":{},
    };
    new Function("require","exports",compiled)((id:string)=>Object.hasOwn(dependencies,id)?dependencies[id]:fallback(id),exports);
    assert.ok(exports.ProfileWorkspace);
    const html=renderToStaticMarkup(React.createElement(exports.ProfileWorkspace,{model:{
      personal:{firstName:"Alex",lastName:"Sample",displayName:"Alex Sample",phone:""},
      account:{email:"alex@example.test",status:"active",createdAt:"2026-11-14T12:34:56Z",lastSignIn:null},
      preferences:{theme:"system",language:"fr",dateFormat:"dd/MM/yyyy",timezone:"UTC"},
      unavailable:["Informations canoniques"],canSave:true,
    }}));
    const copy=getProfilePersonalCopy(language);
    for(const phrase of [title,date,copy.fields.displayName,copy.edit,copy.partial,copy.unknown])assert.ok(html.includes(phrase),phrase);
    if(language==="EN")assert.doesNotMatch(html,/Informations personnelles|Informations canoniques|Nom affiché|Non renseigné/);
  }
});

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
  assert.match(settings, /finally \{\s+preferenceSave\.current=false;\s+if\(mounted\.current\)\{\s+setSaving\(false\)/);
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

test('organization Preferences keeps a verified save visible and retries only the account read',async()=>{
 const page=read('src/components/profile/UserSettingsPage.tsx');
 const source=page.slice(page.indexOf('  async function reloadPreferences(){'),page.indexOf('  const draft = preferencesEdit?.draft;'));
 assert.ok(source.includes('const save = async'));
 const javascript=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(javascript.diagnostics?.length,0);
 const saved=readSettingsPreferences({language:'fr-FR',timezone:'Europe/Paris'},'system');
 const draft={...saved,language:'en-US' as const,timezone:' UTC ',theme:'dark' as const};
 const change=settingsPreferencesChange(saved,draft);
 const events:string[]=[];
 const body:unknown[]=[];
 const mounted={current:true};
 const preferenceSave={current:false};
 let reply=Response.json({updated:true,verified:false});
 let userResult:unknown={error:{message:'fixture read failed'},data:{user:null}};
 const ports={rawUser:{id:'user-a'},isLoadingAuth:false,preferencesEdit:{saved,draft},change,preferenceSave,mounted,accountSnapshot:'original',
  readingPreferences:{current:false},readbackTarget:{current:null},setReadback:(value:string|null)=>events.push(`read:${value}`),
  supabase:{auth:{getUser:async()=>{events.push('read-account');return userResult;}}},settingsPreferencesMutationVerified,
  fetch:async(url:string,init:RequestInit)=>{assert.equal(url,'/api/account/profile');assert.equal(init.method,'POST');body.push(JSON.parse(String(init.body)));return reply;},
  setSaving:(value:boolean)=>events.push(`saving:${value}`),setPreferenceResult:(value:string|null)=>events.push(`result:${value}`),
  setConfirmed:(value:unknown)=>{assert.deepEqual(value,{before:'original',value:{...draft,timezone:'UTC'}});events.push('confirmed');},
  setTheme:(value:string)=>{events.push(`theme:${value}`);return true;},setPreferencesEdit:(value:unknown)=>{assert.equal(value,null);events.push('closed');},
  LANGUAGE_STORAGE_KEY:'lang',LANGUAGE_CHANGE_EVENT:'language',localStorage:{setItem:(_key:string,value:string)=>events.push(`lang:${value}`)},
  document:{documentElement:{lang:'fr',setAttribute(key:string,value:string){assert.equal(key,'lang');this.lang=value;}}},window:{dispatchEvent:()=>events.push('language-event')},
 };
 const handlers=new Function('ports',`const {${Object.keys(ports).join(',')}}=ports; ${javascript.outputText} return {save,reloadPreferences};`)(ports) as {
  save:(event:{preventDefault:()=>void})=>Promise<void>;reloadPreferences:()=>Promise<void>;
 };
 const event={preventDefault:()=>{}};
 await handlers.save(event);
 assert.deepEqual(events,['saving:true','result:null','result:failed','saving:false']);
 assert.equal(body.length,1);
 events.length=0;
 reply=Response.json({updated:true,verified:true});
 await Promise.all([handlers.save(event),handlers.save(event)]);
 assert.equal(body.length,2);
 assert.deepEqual(body[1],JSON.parse(JSON.stringify(change.account)));
 assert.ok(events.indexOf('confirmed')<events.indexOf('lang:EN'));
 assert.ok(events.includes('theme:dark'));
 assert.ok(events.includes('closed'));
 assert.ok(events.includes('read:unavailable'));
 assert.ok(!events.includes('result:failed'));
 assert.equal(ports.document.documentElement.lang,'en');
 const metadata={language:'en-US',timezone:'UTC',date_format:'dd/MM/yyyy',number_format:'fr-FR',notifications_app:true,notifications_email:false};
 for(const user of [{id:'user-b',user_metadata:metadata},{id:'user-a',user_metadata:{...metadata,timezone:'Europe/Paris'}}]){
  userResult={error:null,data:{user}};
  await handlers.reloadPreferences();
  assert.equal(events.at(-1),'read:unavailable');
 }
 userResult={error:null,data:{user:{id:'user-a',user_metadata:metadata}}};
 await handlers.reloadPreferences();
 assert.equal(body.length,2);
 assert.equal(events.at(-1),'read:null');
 assert.match(page,/confirmed\?\.before===accountSnapshot/);
 assert.match(page,/onClick=\{\(\)=>void reloadPreferences\(\)\}/);
 assert.match(page,/UserSettingsWorkspace key=\{JSON.stringify\(\[mode,orgId,auth\.organization\?\.id,auth\.rawUser\?\.id\]\)\}/);
 assert.match(getUserSettingsCopy('FR').preferenceDetails.readbackDetail,/L’enregistrement a été confirmé/);
 assert.match(getUserSettingsCopy('EN').preferenceDetails.readbackDetail,/The save was confirmed/);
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
 const script=source.slice(source.indexOf(' function applyPreferenceLanguage('),source.indexOf(' const profileHelp='));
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
 assert.deepEqual(effects,['confirmed','onepilot.language:EN','language-event','saved','refetch-user','refresh']);
 effects.length=0;
 failLocal=true;
 await save();
 assert.deepEqual(effects,['confirmed','saved-local-failed','refetch-user','refresh']);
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

test('Profile routes notification preferences through the accessible organization and returns after resolving a local draft',async()=>{
 const id='a1111111-1111-4111-8111-111111111111';
 const expired='b1111111-1111-4111-8111-111111111111';
 const now=Date.parse('2026-11-14');
 const organizations=[{id,name:'ASTERIA',slug:'asteria-industries'},{id:expired,name:'Expired',slug:'expired'},{id:'../outside',name:'Invalid',slug:null}];
 const memberships=[{organization_id:id,status:'active'},{organization_id:expired,status:'active',ends_at:'2026-11-14'}];
 const session={authenticated:true,loading:false};
 const context={tenants:visibleTenants(organizations,memberships,false,now),loading:false,error:false};
 const destinations=profileNotificationDestinations(context,session);
 assert.deepEqual(destinations,{state:'ready',destinations:[{id,name:'ASTERIA',href:`/${id}/preferences?preferencesOrigin=profile#notification-preferences`}]});
 const [destination]=destinations.destinations;
 const origins=new URL(destination.href,'http://localhost').searchParams.getAll('preferencesOrigin');
 const profileReturnHref=notificationPreferencesReturnHref(origins);
 assert.equal(profileReturnHref,'/profile?profile_section=preferences');
 assert.equal(notificationPreferencesReturnHref(['profile','profile']),null);
 assert.equal(notificationPreferencesReturnHref(['https://outside.invalid']),null);
 const settings=read('src/components/profile/UserSettingsPage.tsx');
 const block=settings.slice(settings.indexOf('  const returnToProfile = async'),settings.indexOf('  const save = async'));
 const js=ts.transpileModule(block,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const actions:string[]=[];
 let discard=false;
 const run=new Function('profileReturnHref','canDiscard','setPreferencesEdit','router',`${js}\nreturn returnToProfile;`)(profileReturnHref,async()=>discard,()=>actions.push('clear'),{push:(path:string)=>actions.push(path)}) as ()=>Promise<void>;
 await run();
 assert.deepEqual(actions,[]);
 discard=true;
 await run();
 assert.deepEqual(actions,['clear',profileReturnHref]);
 assert.match(settings,/id="notification-preferences"/);
 assert.match(settings,/profileReturnHref&&<P6Button disabled=\{saving\}/);
 assert.match(read('src/components/profile/ProfileWorkspace.tsx'),/notificationDestinations\.map\(destination/);
 assert.equal(getUserSettingsCopy('EN').profilePreference.notifyBack,'Back to profile preferences');
});

test('Founder notification navigation uses canonical shell tenants without adding memberships or displaying stale links',()=>{
 const id='a1111111-1111-4111-8111-111111111111';
 const organizations=[{id,name:'ASTERIA',slug:'asteria-industries'},{id:'../outside',name:'Invalid',slug:null}];
 const session={authenticated:true,loading:false};
 const context={tenants:visibleTenants(organizations,[],true),loading:false,error:false};
 assert.deepEqual(profileNotificationDestinations(context,session),{state:'ready',destinations:[{id,name:'ASTERIA',href:`/${id}/preferences?preferencesOrigin=profile#notification-preferences`}]});
 assert.deepEqual(profileNotificationDestinations({...context,tenants:[]},session),{state:'empty',destinations:[]});
 assert.deepEqual(profileNotificationDestinations({...context,loading:true},session),{state:'loading',destinations:[]});
 assert.deepEqual(profileNotificationDestinations({...context,error:true},session),{state:'unavailable',destinations:[]});
 assert.deepEqual(profileNotificationDestinations(context,{authenticated:false,loading:false}),{state:'unavailable',destinations:[]});
 assert.deepEqual(profileNotificationDestinations(context,{authenticated:false,loading:true}),{state:'loading',destinations:[]});
 const profile=read('src/components/profile/ProfileWorkspace.tsx');
 const layout=read('src/app/[orgId]/layout.tsx');
 assert.match(profile,/const tenantContext=useP6Tenant\(\)/);
 assert.match(profile,/profileNotificationDestinations\(tenantContext,\{authenticated:Boolean\(rawUser\),loading:isLoadingAuth\}\)/);
 assert.match(layout,/if \(!context\.tenants\.some\(t => t\.id === orgId \|\| t\.slug === orgId\)\) redirect\("\/access-denied\?code=TENANT_DENIED"\)/);
 assert.equal(getUserSettingsCopy('FR').profilePreference.notifyContextUnavailable,'Organisations indisponibles');
 assert.equal(getUserSettingsCopy('EN').profilePreference.notifyContextUnavailable,'Organizations unavailable');
});

test('the outgoing notification link uses the mounted Profile preference form guard',async()=>{
 const profile=read('src/components/profile/ProfileWorkspace.tsx');
 const form=read('src/components/p6/P6BusinessForm.tsx');
 const guard=read('src/components/p6/useP6DirtyGuard.ts');
 const route=read('src/app/[orgId]/(protected)/preferences/page.tsx');
 assert.match(route,/<UserSettingsPage params=\{params\} mode="preferences"/);
 assert.match(profile,/<P6BusinessForm\s+key=\{savedPreferencesKey\}\s+dirty=\{preferenceDirty\}/);
 assert.match(profile,/notificationDestinations\.map\(destination=><li[^>]+><Link prefetch=\{false\} href=\{destination\.href\}/);
 assert.match(form,/useP6CanonicalDirtyGuard\(formDirty,busy\)/);
 const body=guard.slice(guard.indexOf('export function useP6CanonicalDirtyGuard'),guard.indexOf('/** DEPRECATE_TEMPORARILY')).replace('export ','');
 const code=ts.transpileModule(body,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const href='http://localhost/a1111111-1111-4111-8111-111111111111/preferences?preferencesOrigin=profile#notification-preferences';
 const navigation:string[]=[];
 class LinkTarget {closest(selector:string){assert.equal(selector,'a[href]');return {href,hasAttribute:()=>false};}}
 let navigate:((event:unknown)=>void)|undefined;
 let approved=false;
 let confirmations=0;
 const getGuard=new Function('useEffect','useGoldenDiscardChanges','window','document','Element',`${code}\nreturn useP6CanonicalDirtyGuard;`)(
  (effect:()=>void)=>effect(),()=>({request:async()=>{confirmations++;return approved;}}),
  {addEventListener:()=>{},location:{assign:(url:string)=>navigation.push(url)}},
  {addEventListener:(type:string,handler:(event:unknown)=>void,capture:boolean)=>{assert.equal(type,'click');assert.equal(capture,true);navigate=handler;}},
  LinkTarget,
 ) as (dirty:boolean,busy:boolean)=>unknown;
 const click=async()=>{
  const event={button:0,target:new LinkTarget(),prevented:false,stopped:false,preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;}};
  navigate?.(event);
  await Promise.resolve();
  assert.equal(event.prevented,true);
  assert.equal(event.stopped,true);
 };
 getGuard(true,false);
 await click();
 assert.equal(confirmations,1);
 assert.deepEqual(navigation,[]);
 approved=true;
 await click();
 assert.equal(confirmations,2);
 assert.deepEqual(navigation,[href]);
 getGuard(true,true);
 await click();
 assert.equal(confirmations,2);
 assert.deepEqual(navigation,[href]);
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

test("the active theme store preserves the browser selection across account refresh, navigation and a fresh page", () => {
  const path = "src/lib/useThemePreference.ts";
  const compiled = ts.transpileModule(read(path), {
    compilerOptions: {module:ts.ModuleKind.CommonJS},
  }).outputText;
  const state = new Map<string, string>();
  const writes: string[] = [];
  let readBlocked = false;
  let writeBlocked = false;
  const storage = {
    getItem(key: string) {
      if (readBlocked) throw new Error("storage disabled");
      return state.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (writeBlocked) throw new Error("storage disabled");
      writes.push(value);
      state.set(key, value);
    },
  };
  function mount() {
    const window = new EventTarget();
    const media = Object.assign(new EventTarget(), {matches: false});
    const classes = new Set<string>();
    const fakeReact = {
      useEffect(effect: () => void) { effect(); },
      useSyncExternalStore<T>(subscribe: (fn: () => void) => () => void, getSnapshot: () => T) {
        const unsubscribe = subscribe(() => undefined);
        unsubscribe();
        return getSnapshot();
      },
    };
    const browser = Object.assign(window, {matchMedia: (query: string) => {
      assert.equal(query, "(prefers-color-scheme: dark)");
      return media;
    }});
    const document = {documentElement: {classList: {toggle: (key: string, enabled: boolean) => {
      if (enabled) classes.add(key);
      else classes.delete(key);
    }}}};
    const exports = {} as {
      useAccountThemePreference: (value: unknown) => void;
      useThemePreference: () => readonly [string, (value: string) => boolean, string];
    };
    new Function("require", "exports", "localStorage", "window", "document", compiled)(
      (name: string) => { assert.equal(name, "react"); return fakeReact; }, exports, storage, browser, document,
    );
    return {...exports, media, window, classes};
  }

  const initial = mount();
  initial.useAccountThemePreference("dark");
  const [firstTheme, setTheme, firstMode] = initial.useThemePreference();
  assert.equal(firstTheme, "dark");
  assert.equal(firstMode, "dark");
  assert.equal(initial.classes.has("dark"), true);
  assert.deepEqual(writes, []);

  assert.equal(setTheme("light"), true);
  initial.useAccountThemePreference("dark");
  assert.equal(initial.useThemePreference()[2], "light");
  assert.equal(initial.classes.has("dark"), false);
  assert.deepEqual(writes, ["light"]);

  const refreshed = mount();
  refreshed.useAccountThemePreference("dark");
  assert.equal(refreshed.useThemePreference()[0], "light");
  assert.equal(refreshed.useThemePreference()[2], "light");
  state.set("onepilot.theme", "system");
  refreshed.window.dispatchEvent(Object.assign(new Event("storage"), {key: "onepilot.theme"}));
  refreshed.media.matches = true;
  refreshed.media.dispatchEvent(new Event("change"));
  assert.equal(refreshed.classes.has("dark"), true);
  assert.equal(refreshed.useThemePreference()[2], "system");

  readBlocked = writeBlocked = true;
  assert.equal(refreshed.useThemePreference()[1]("light"), false);
  refreshed.useAccountThemePreference("dark");
  assert.equal(refreshed.useThemePreference()[2], "light");
  assert.equal(refreshed.classes.has("dark"), false);
  assert.deepEqual(writes, ["light"]);

  const provider = read("src/lib/AuthContext.tsx");
  const profile = read("src/components/profile/ProfileWorkspace.tsx");
  assert.match(provider, /useAccountThemePreference\(rawUser\?\.user_metadata\?\.theme\)/);
  assert.doesNotMatch(profile, /setTheme\(model\.preferences\.theme\)/);
  assert.match(profile, /prefs\.theme === savedPreferences\.theme \|\| setTheme\(prefs\.theme\)/);
  assert.match(getUserSettingsCopy("FR").preferenceDetails.browserThemeNotPersisted, /mémoriser/);
  assert.match(getUserSettingsCopy("EN").preferenceDetails.browserThemeNotPersisted, /remember/);
});
