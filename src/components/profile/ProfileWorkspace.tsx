"use client";
import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { UserRound } from "lucide-react";
import Link from 'next/link';
import { useRouter, useSearchParams } from "next/navigation";
import { GoldenBlock as GoldenBlockBase, goldenInputClassName, goldenSecondaryButtonClassName, useGoldenDiscardChanges } from "@/components/golden/GoldenPage";
import { P6ActionMenu, P6Button, P6CoverageNotice, P6Drawer, P6EmptyState, P6PageHeader, P6SemanticBadge, P6StatusBadge, P6Tabs } from "@/components/p6/P6Primitives";
import {useWorkspaceQuery} from "@/components/p6/useWorkspaceQuery";
import { P6BusinessForm } from "@/components/p6/P6BusinessForm";
import { P6Domains } from "@/components/p6/P6Domains";
import { P6DataTable as P6DataTableBase } from "@/components/p6/P6DataTable";
import { useP6Tenant } from "@/components/p6/P6TenantContext";
import { domainLabel, scopeLabel } from "@/lib/p6-ui/domainLabels";
import { useAuth } from "@/lib/AuthContext";
import { useAccountAvatar } from "@/lib/auth/useAccountAvatar";
import { useThemePreference } from "@/lib/useThemePreference";
import { adminDisplay } from "@/lib/admin/adminPresentation";
import { ProfileAvatarEditor } from "./ProfileAvatarEditor";
import { validTimezone, type ProfilePreferences } from "@/lib/profile/preferences";
import { profileNotificationDestinations } from '@/lib/profile/settingsPreferences';
import { LANGUAGE_CHANGE_EVENT, LANGUAGE_STORAGE_KEY } from "@/config/translations";
import { timezoneOptions } from "@/lib/p6-ui/timezones";
import { P6SearchableSelect } from "@/components/p6/P6SearchableSelect";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {profileSectionDefaults,profileSections,readProfileSection,type ProfileSection} from "@/lib/profile/profileWorkspaceSection";
import MfaSecurityPanel from "./MfaSecurityPanel";
import {getProfileSecurityCopy} from "./profileSecurityCopy";
import {getUserSettingsCopy,userSettingsThemeLabel} from "./UserSettingsCopy";
import {getAccountPrivacyCopy} from "./accountPrivacyCopy";
import {ProfilePrivacyHistory} from "./ProfilePrivacyHistory";
import {ProfileSessionHistory} from "./ProfileSessionHistory";
import {getProfileOrganizationCopy,profileOrganizationGrants,profileOrganizationLabel,profileOrganizationQueryDefaults,readProfileOrganization} from "./profileOrganizationCopy";
import type { PersonalProfile, ProfileModel } from "@/lib/profile/profileContract";
function GoldenBlock(props:Omit<ComponentProps<typeof GoldenBlockBase>,"icon">){return <GoldenBlockBase {...props} icon={UserRound}/>;}
const date=(value:string|null)=>value?new Date(value).toLocaleString("fr-FR"):"Non disponible";
const label=(key:string,value:unknown)=>String(adminDisplay(key,value) ?? "Non renseigné");
const status=(value:string)=>({active:"ACTIVE",pending:"PENDING",suspended:"SUSPENDED",revoked:"REVOKED",archived:"ARCHIVED"} as const)[value as "active"];

function ProfileOrganizations({model,language}:{model:ProfileModel;language:string}){
 const copy=getProfileOrganizationCopy(language),locale=language==='EN'?'en':'fr';
 const selection=useSearchParams().getAll('profile_organization');
 const [,updateWorkspace]=useWorkspaceQuery(profileOrganizationQueryDefaults);
 const selected=readProfileOrganization(model.organizations,selection);
 const grants=selected?profileOrganizationGrants(model,selected.id):null;
 const setSelected=(id:string)=>updateWorkspace({profile_organization:id});
 const domains=(keys:string[])=>[...new Set(keys.map(key=>domainLabel(key,locale)))].join(', ');
 const scopes=(keys:string[])=>keys.length?[...new Set(keys.map(key=>scopeLabel(key,locale)))].join(', '):copy.fallbackScopes;
 const roleLabel=(value:string)=>profileOrganizationLabel('roles',value,language);
 const statusLabel=(value:string)=>profileOrganizationLabel('statuses',value,language);
 return <GoldenBlock title={copy.title} subtitle={copy.description}>
  {model.account.founder&&<p className="mb-3 text-sm">{copy.founder}</p>}
  {selection.length>0&&!selected&&<P6CoverageNotice title={copy.missing} tone="warning" action={<P6Button onClick={()=>setSelected('')}>{copy.back}</P6Button>}>{copy.missingDescription}</P6CoverageNotice>}
  <P6DataTableBase contextKey="profile-organizations" label={copy.table} rows={model.organizations} emptyTitle={copy.empty} legend={copy.membershipCoverage}
   selectedId={selected?.id} onSelect={row=>setSelected(row.id)} actions={row=><P6ActionMenu label={row.name} onView={()=>setSelected(row.id)}/>} columns={[
    {key:'name',label:copy.organization,value:row=>row.name,filter:{kind:'text'}},
    {key:'role',label:copy.role,value:row=>row.role,displayValue:row=>roleLabel(row.role),filter:{kind:'role',options:[...new Set(model.organizations.map(row=>row.role))].map(value=>({value,label:roleLabel(value)}))},render:row=><P6SemanticBadge label={roleLabel(row.role)} semanticValue={row.role} category="role" categoryValue={row.role}/>},
    {key:'status',label:copy.status,value:row=>row.status,displayValue:row=>statusLabel(row.status),filter:{kind:'status',options:[...new Set(model.organizations.map(row=>row.status))].map(value=>({value,label:statusLabel(value)}))},render:row=>status(row.status)?<P6StatusBadge status={status(row.status)}/>:statusLabel(row.status)},
    {key:'domains',label:copy.modules,value:row=>domains(row.domains),render:row=><P6Domains domains={row.domains}/>,filter:{kind:'text'}},
    {key:'scopes',label:copy.scopes,value:row=>scopes(row.scopes),filter:{kind:'text'}},
   ]} exportConfig={{fileName:'p6-profile-organizations',sheetName:copy.table,columns:[
    {key:'name',label:copy.organization,value:row=>row.name},
    {key:'role',label:copy.role,value:row=>roleLabel(row.role)},
    {key:'status',label:copy.status,value:row=>statusLabel(row.status)},
    {key:'domains',label:copy.modules,value:row=>domains(row.domains)},
    {key:'scopes',label:copy.scopes,value:row=>scopes(row.scopes)},
   ]}}/>
  {selected&&grants&&<P6Drawer title={selected.name} subtitle={copy.title} onClose={()=>setSelected('')} footer={<P6Button onClick={()=>setSelected('')}>{copy.back}</P6Button>}>
   <dl className="grid gap-3 sm:grid-cols-2">
    <div><dt>{copy.role}</dt><dd className="text-sm">{roleLabel(selected.role)}</dd></div>
    <div><dt>{copy.status}</dt><dd className="text-sm">{status(selected.status)?<P6StatusBadge status={status(selected.status)}/>:statusLabel(selected.status)}</dd></div>
    <div><dt>{copy.modules}</dt><dd><P6Domains domains={selected.domains}/></dd></div>
    <div><dt>{copy.scopes}</dt><dd className="text-sm">{scopes(selected.scopes)}</dd></div>
   </dl>
   <section className="mt-4 space-y-2" aria-label={copy.grants}>
    <h3 className="text-sm font-semibold">{copy.grants}</h3>
    {grants.state==='unavailable'?<P6CoverageNotice title={copy.grantsUnavailable} tone="warning">{copy.grantsUnavailableDetail}</P6CoverageNotice>:grants.state==='empty'?<P6EmptyState title={copy.noGrants}/>:<><p className="text-xs text-slate-600 dark:text-slate-300">{copy.grantScope}</p>
     <ul className="divide-y divide-slate-200 dark:divide-slate-700">{grants.rows.map(grant=><li key={grant.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
      <span>{domainLabel(grant.module_key,locale)}</span><span className="text-slate-600 dark:text-slate-300">{scopeLabel(grant.scope_key,locale)}</span>
      <P6SemanticBadge label={profileOrganizationLabel('effects',grant.effect,language)} semanticValue={grant.effect} tone={grant.effect==='allow'?'success':grant.effect==='deny'?'danger':'neutral'}/>
     </li>)}</ul></>}
   </section>
  </P6Drawer>}
 </GoldenBlock>;
}

export function ProfileWorkspace({model}:{model:ProfileModel}) {
 const router=useRouter();const {rawUser,refreshUser,isLoadingAuth}=useAuth();const avatar=useAccountAvatar(rawUser);
 const tenantContext=useP6Tenant();
 const language=useP6SelectorLanguage(),copy=getProfileSecurityCopy(language),locale=language==='EN'?'en':'fr';
 const settingsCopy=getUserSettingsCopy(language),preferenceCopy=settingsCopy.profilePreference;
 const sectionValues=useSearchParams().getAll('profile_section');
 const section=readProfileSection(sectionValues);
 const invalidSection=sectionValues.length>0&&(sectionValues.length!==1||sectionValues[0]!==section);
 const [,setWorkspace]=useWorkspaceQuery(profileSectionDefaults);
 const [form,setForm]=useState<PersonalProfile>(model.personal);
 const [,setTheme]=useThemePreference();
 const [editing,setEditing]=useState(false);
 const [preferenceDraft,setPreferenceDraft]=useState<ProfilePreferences|null>(null);
 const [confirmedPreferences,setConfirmedPreferences]=useState<{previous:string;value:ProfilePreferences}|null>(null);
 const [preferenceFeedback,setPreferenceFeedback]=useState<'saved'|'saved-local-failed'|'local-failed'|'reloaded'|null>(null);
 const [preferenceSaving,setPreferenceSaving]=useState(false);
 const savingPreference=useRef(false);
 const changingPreferenceSection=useRef(false);
 const tabsRef=useRef<HTMLDivElement>(null);
 const {request:confirmPreferenceDiscard,confirmation:preferenceDiscard}=useGoldenDiscardChanges();
 useEffect(()=>setTheme(model.preferences.theme),[model.preferences.theme,setTheme]);
 const loadedPreferences=JSON.stringify(model.preferences);
 const savedPreferences=confirmedPreferences?.previous===loadedPreferences?confirmedPreferences.value:model.preferences;
 const savedPreferencesKey=JSON.stringify(savedPreferences);
 const [preferenceSnapshot,setPreferenceSnapshot]=useState(savedPreferencesKey);
 if(preferenceSnapshot!==savedPreferencesKey){
  setPreferenceSnapshot(savedPreferencesKey);
  if(preferenceDraft){setPreferenceDraft(null);setPreferenceFeedback('reloaded');}
 }
 const prefs=preferenceDraft??savedPreferences;
 const preferenceDirty=JSON.stringify(prefs)!==savedPreferencesKey;
 const preferenceValid=model.canSave&&validTimezone(prefs.timezone);
 const preferenceReadOnly=preferenceSaving||!model.canSave;
 const notificationAccess=profileNotificationDestinations(tenantContext,{authenticated:Boolean(rawUser),loading:isLoadingAuth});
 const notificationDestinations=notificationAccess.destinations;
 const timezones=useMemo(()=>timezoneOptions(savedPreferences.timezone).map(option=>locale==='en'?{...option,group:option.value.split('/')[0],label:option.value==='UTC'?'UTC — Coordinated Universal Time':option.value.replaceAll('_',' ')}:option),[savedPreferences.timezone,locale]);
 const languages={fr:settingsCopy.preferenceDetails.french,en:settingsCopy.preferenceDetails.english,es:settingsCopy.preferenceDetails.legacyLanguage};
 const savedLanguage=savedPreferences.language.toUpperCase();
 const dirty=JSON.stringify(form)!==JSON.stringify(model.personal);
 function resetPreferenceDraft(){setPreferenceDraft(null);setPreferenceFeedback(null);}
 function editPreferences(patch:Partial<ProfilePreferences>){
  if(preferenceReadOnly||savingPreference.current)return;
  setPreferenceFeedback(null);
  setPreferenceDraft(previous=>({...(previous??savedPreferences),...patch}));
 }
 function focusSelectedTab(){requestAnimationFrame(()=>tabsRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus());}
 async function changeSection(next:ProfileSection){
  if(next===section&&!invalidSection)return;
  if(section==='preferences'){
   if(savingPreference.current){focusSelectedTab();return;}
   if(changingPreferenceSection.current)return;
   if(preferenceDirty){
    changingPreferenceSection.current=true;
    try{
     if(!await confirmPreferenceDiscard()){focusSelectedTab();return;}
    }finally{changingPreferenceSection.current=false;}
   }
   if(savingPreference.current){focusSelectedTab();return;}
   resetPreferenceDraft();
  }
  setWorkspace({profile_section:next==='personal'?'':next});
 }
 async function save(){
  const response=await fetch("/api/account/profile",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(form)});
  const result=await response.json();
  if(!response.ok || !result.verified)throw new Error("L’enregistrement n’a pas été confirmé.");
  await refreshUser();setEditing(false);router.refresh();
 }
 function applyPreferenceLanguage(value:ProfilePreferences['language']){
  const nextLanguage=value.toUpperCase();
  try{localStorage.setItem(LANGUAGE_STORAGE_KEY,nextLanguage);}catch{return false;}
  document.documentElement.lang=value;
  window.dispatchEvent(new CustomEvent(LANGUAGE_CHANGE_EVENT,{detail:nextLanguage}));
  return true;
 }
 async function savePreferences(){
  if(savingPreference.current||changingPreferenceSection.current||!preferenceDirty||!preferenceValid)return;
  savingPreference.current=true;
  setPreferenceSaving(true);
  setPreferenceFeedback(null);
  try{
   const response=await fetch("/api/account/profile",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"profile_preferences",...prefs})}).catch(()=>null);
   if(response?.status===401)throw Error(settingsCopy.preferenceDetails.sessionExpired);
   const result=await response?.json().catch(()=>null);
   if(!response?.ok||result?.verified!==true)throw Error(settingsCopy.preferences.saveFailed);
   setConfirmedPreferences({previous:loadedPreferences,value:prefs});
   setPreferenceDraft(null);
   setTheme(prefs.theme);
   setPreferenceFeedback(prefs.language===savedPreferences.language||applyPreferenceLanguage(prefs.language)?'saved':'saved-local-failed');
   await refreshUser().catch(()=>undefined);router.refresh();
  }finally{
   savingPreference.current=false;
   setPreferenceSaving(false);
  }
 }
 const help={page:`profile-${section}`,why:"Consulter et gérer votre propre compte et comprendre vos accès.",contains:copy.tabs[section]+" de votre identité uniquement.",audience:"Tout utilisateur authentifié. L’autorité Founder reste distincte des appartenances aux organisations.",actions:section==="personal"?"Le nom affiché est obligatoire. Enregistrer devient disponible après une modification valide. Annuler demande de confirmer l’abandon du brouillon modifié. L’identité canonique et la trace d’audit sont confirmées par une seconde lecture.":section==="organizations"?"Consulter vos organisations, rôles, modules et périmètres. Cliquez sur +N pour voir tous les modules. Les droits sont gérés dans Administration.":section==="security"?"Vérifier le niveau de session et gérer les facteurs MFA avec le workflow sécurisé existant. Une application d’authentification produit les codes TOTP.":section==="preferences"?"Langue, thème, format de date et fuseau horaire sont enregistrés dans votre compte après confirmation. Annuler demande de confirmer l’abandon du brouillon modifié. La traduction anglaise/espagnole n’est pas complète. Aucun réglage de notification sans moteur.":section==="privacy"?"Consulter les demandes enregistrées. Aucune suppression automatique n’est déclenchée.":"Consulter les informations réellement disponibles. Les capacités non connectées sont expliquées.",relations:"Compte → Auth ; organisations → IAM ; sessions → sécurité ; demandes → confidentialité ; aucun changement de profil n’accorde de permission."};
 const profileHelp=section==='security'?{page:'profile-security',...copy.help}:section==='organizations'?{page:'profile-organizations',...getProfileOrganizationCopy(language).help}:section==='privacy'?{page:'profile-privacy',...getAccountPrivacyCopy(language).profile.help}:section==='preferences'?{page:'profile-preferences',...preferenceCopy.help}:help;
 return <div className="golden-page space-y-4" data-profile-self="true"><P6PageHeader title={copy.title} description={copy.description} help={profileHelp}/>
  <GoldenBlock title={model.personal.displayName || copy.account}><div className="flex flex-wrap items-center gap-3"><ProfileAvatarEditor url={avatar.avatarUrl} name={model.personal.displayName} onRefresh={async()=>{await refreshUser();await avatar.refetch();}}/><div><p className="break-all text-sm">{model.account.email}</p><p className="mt-1 text-xs">{model.account.founder?"Founder / Platform Superadmin":copy.user}</p></div>{status(model.account.status)&&<P6StatusBadge status={status(model.account.status)}/>}</div></GoldenBlock>
  <div ref={tabsRef}><P6Tabs items={profileSections.map(key=>({key,label:copy.tabs[key],icon:UserRound}))} value={section}
    onChange={value=>{void changeSection(value);}} ariaLabel={copy.sections} wrap/></div>
  {preferenceDiscard}
  {invalidSection&&<P6CoverageNotice title={copy.invalidSection} tone="warning"
    action={<P6Button onClick={()=>{void changeSection('personal');}}>{copy.tabs.personal}</P6Button>}>{copy.title}</P6CoverageNotice>}
  {section==='personal'&&model.unavailable.length>0&&<p role="status" className="text-sm text-amber-800 dark:text-amber-200">Sources momentanément indisponibles : {model.unavailable.join(", ")}.</p>}
  {section==="personal"&&<GoldenBlock title="Informations personnelles" subtitle="Le nom affiché provient du profil canonique. Les autres champs disponibles complètent votre identité.">{editing?<P6BusinessForm
    key={JSON.stringify(model.personal)}
    dirty={dirty}
    valid={model.canSave&&Boolean(form.displayName.trim())}
    disabledReason={model.canSave?undefined:"Enregistrement en attente d’activation du socle Profile."}
    onCancel={()=>{setForm(model.personal);setEditing(false);}}
    onSave={save}
   ><div className="grid gap-3 sm:grid-cols-2">{([["firstName","Prénom"],["lastName","Nom"],["displayName","Nom affiché"],["phone","Téléphone"]] as const).map(([key,title])=><label key={key} className="block space-y-1 text-sm"><span>{title}{key==="displayName"&&<span aria-hidden className="text-rose-600 dark:text-rose-400"> *</span>}</span><input className={goldenInputClassName} required={key==="displayName"} aria-required={key==="displayName"} autoComplete={key==="firstName"?"given-name":key==="lastName"?"family-name":key==="phone"?"tel":"nickname"} maxLength={key==="displayName"?160:key==="phone"?50:100} value={form[key]} onChange={event=>setForm(current=>({...current,[key]:event.target.value}))}/></label>)}</div></P6BusinessForm>:<><dl className="grid gap-3 sm:grid-cols-2">{Object.entries(model.personal).map(([key,value])=><div key={key}><dt className="text-xs text-slate-500 dark:text-slate-400">{{firstName:"Prénom",lastName:"Nom",displayName:"Nom affiché",phone:"Téléphone"}[key]}</dt><dd className="text-sm">{value||"Non renseigné"}</dd></div>)}</dl><P6Button className="mt-4" onClick={()=>setEditing(true)}>Modifier</P6Button></>}</GoldenBlock>}
  {section==="personal"&&<GoldenBlock title="Compte"><dl className="grid gap-4 sm:grid-cols-2">{[["E-mail",model.account.email],["Statut",label("status",model.account.status)],["Création",date(model.account.createdAt)],["Dernière connexion",date(model.account.lastSignIn)]].map(([key,value])=><div key={key}><dt className="text-xs text-slate-500 dark:text-slate-400">{key}</dt><dd className="break-words text-sm">{value}</dd></div>)}</dl></GoldenBlock>}
  {section==="security"&&<MfaSecurityPanel key={rawUser?.id} rawUser={rawUser} refreshUser={refreshUser} isLoadingAuth={isLoadingAuth}/>}
  {section==="preferences"&&<GoldenBlock title={settingsCopy.preferences.title} subtitle={preferenceCopy.subtitle}>
   <dl className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[[settingsCopy.preferences.language,languages[savedPreferences.language]],[settingsCopy.preferences.theme,userSettingsThemeLabel(savedPreferences.theme,language)],[settingsCopy.preferences.dateFormat,settingsCopy.preferenceDetails.dateFormats[savedPreferences.dateFormat]],[settingsCopy.preferences.timezone,savedPreferences.timezone]].map(([label,value])=><div key={label}><dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt><dd className="text-sm font-semibold">{value}</dd></div>)}</dl>
   {savedLanguage!==language&&<P6Button className="mb-4" disabled={preferenceSaving} onClick={()=>setPreferenceFeedback(applyPreferenceLanguage(savedPreferences.language)?null:'local-failed')}>{preferenceCopy.useSavedLanguage}</P6Button>}
   {preferenceFeedback==='reloaded'&&<P6CoverageNotice title={preferenceCopy.reloadedTitle} tone="warning">{preferenceCopy.reloadedDescription}</P6CoverageNotice>}
   {preferenceFeedback==='saved'&&<p role="status" className="mb-4 text-sm text-emerald-700 dark:text-emerald-300">{settingsCopy.preferences.saved}</p>}
   {preferenceFeedback==='saved-local-failed'&&<P6CoverageNotice title={settingsCopy.preferences.saved} tone="warning">{settingsCopy.preferenceDetails.savedWithoutLocalLanguage}</P6CoverageNotice>}
   {preferenceFeedback==='local-failed'&&<P6CoverageNotice title={preferenceCopy.browserLanguageFailed} tone="warning">{preferenceCopy.useSavedLanguage}</P6CoverageNotice>}
   <P6BusinessForm
    key={savedPreferencesKey}
    dirty={preferenceDirty}
    valid={preferenceValid}
    disabledReason={model.canSave?undefined:preferenceCopy.unavailable}
    onCancel={resetPreferenceDraft}
    onSave={savePreferences}
   ><div className="grid gap-4 sm:grid-cols-2">
   <label className="block text-sm">{settingsCopy.preferences.language}<select disabled={preferenceReadOnly} className={goldenInputClassName} value={prefs.language} onChange={event=>editPreferences({language:event.target.value as ProfilePreferences["language"]})}><option value="fr">{languages.fr}</option><option value="en">{languages.en}</option><option value="es">{languages.es}</option></select></label>
   <label className="block text-sm">{settingsCopy.preferences.theme}<select disabled={preferenceReadOnly} className={goldenInputClassName} value={prefs.theme} onChange={event=>editPreferences({theme:event.target.value as ProfilePreferences["theme"]})}>{(['light','dark','system'] as const).map(value=><option key={value} value={value}>{userSettingsThemeLabel(value,language)}</option>)}</select></label>
   <label className="block text-sm">{settingsCopy.preferences.dateFormat}<select disabled={preferenceReadOnly} className={goldenInputClassName} value={prefs.dateFormat} onChange={event=>editPreferences({dateFormat:event.target.value as ProfilePreferences["dateFormat"]})}>{Object.entries(settingsCopy.preferenceDetails.dateFormats).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></label>
   <P6SearchableSelect disabled={preferenceReadOnly} label={settingsCopy.preferences.timezone} value={prefs.timezone} options={timezones} onChange={timezone=>editPreferences({timezone})}/>
  </div></P6BusinessForm><section className="mt-5 space-y-2 border-t border-slate-200 pt-4 dark:border-slate-700"><h3 className="text-sm font-semibold">{settingsCopy.preferences.notifications}</h3><p className="text-sm text-slate-600 dark:text-slate-300">{preferenceCopy.notifyUnavailable}</p>
   {notificationAccess.state==='loading'?<p role="status" className="text-sm">{preferenceCopy.notifyChecking}</p>:notificationAccess.state==='unavailable'?<P6CoverageNotice title={preferenceCopy.notifyContextUnavailable} tone="warning">{preferenceCopy.notifyContextUnavailableDetail}</P6CoverageNotice>:notificationAccess.state==='empty'?<p className="text-sm">{preferenceCopy.notifyNoOrganization}</p>:
    <ul className="flex flex-wrap gap-2">{notificationDestinations.map(destination=><li key={destination.id}><Link prefetch={false} href={destination.href} className={goldenSecondaryButtonClassName}>{preferenceCopy.notifyOpen(destination.name)}</Link></li>)}</ul>}
  </section></GoldenBlock>}
  {section==='organizations'&&<ProfileOrganizations model={model} language={language}/>}
  {section==="security"&&rawUser&&!isLoadingAuth&&<ProfileSessionHistory history={model.sessionHistory} lastSignIn={model.account.lastSignIn}
   language={language} timeZone={savedPreferences.timezone}/>}
  {section==='privacy'&&<ProfilePrivacyHistory model={model} language={language}/>}
 </div>;
}
