"use client";
import { useMemo, useRef, useState, type ComponentProps } from "react";
import { UserRound } from "lucide-react";
import Link from 'next/link';
import { useRouter, useSearchParams } from "next/navigation";
import { GoldenBlock as GoldenBlockBase, goldenInputClassName, goldenSecondaryButtonClassName, useGoldenDiscardChanges } from "@/components/golden/GoldenPage";
import { P6ActionMenu, P6Button, P6CoverageNotice, P6Drawer, P6EmptyState, P6PageHeader, P6PageShell, P6SemanticBadge, P6StatusBadge } from "@/components/p6/P6Primitives";
import { P6WorkflowSelector } from "@/components/p6/P6LocalSectionSelect";
import {useWorkspaceQuery} from "@/components/p6/useWorkspaceQuery";
import { P6BusinessForm } from "@/components/p6/P6BusinessForm";
import { P6Domains } from "@/components/p6/P6Domains";
import { P6DataTable as P6DataTableBase } from "@/components/p6/P6DataTable";
import { useP6Tenant } from "@/components/p6/P6TenantContext";
import { domainLabel, scopeLabel } from "@/lib/p6-ui/domainLabels";
import { useAuth } from "@/lib/AuthContext";
import { useAccountAvatar } from "@/lib/auth/useAccountAvatar";
import { useThemePreference } from "@/lib/useThemePreference";
import { formatP6DateTime } from "@/lib/p6-ui/formatters";
import PageHelp from "@/components/ui/PageHelp";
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
import {getProfilePersonalCopy} from "./profilePersonalCopy";
import {getProfileOrganizationCopy,profileOrganizationGrants,profileOrganizationLabel,profileOrganizationQueryDefaults,readProfileOrganization} from "./profileOrganizationCopy";
import type { PersonalProfile, ProfileModel } from "@/lib/profile/profileContract";
function GoldenBlock(props:Omit<ComponentProps<typeof GoldenBlockBase>,"icon">){return <GoldenBlockBase {...props} icon={UserRound}/>;}
const status=(value:string)=>({active:"ACTIVE",pending:"PENDING",suspended:"SUSPENDED",revoked:"REVOKED",archived:"ARCHIVED"} as const)[value as "active"];

function ProfileOrganizations({model,language}:{model:ProfileModel;language:string}){
 const copy=getProfileOrganizationCopy(language),locale=language==='EN'?'en':'fr';
 const selection=useSearchParams().getAll('profile_organization');
 const [,updateWorkspace]=useWorkspaceQuery(profileOrganizationQueryDefaults);
 const selected=readProfileOrganization(model.organizations,selection);
 const grants=selected?profileOrganizationGrants(model,selected.id):null;
 const setSelected=(id:string)=>updateWorkspace({profile_organization:id});
 const membershipAccessUnavailable=language==='EN'?'Source unavailable':'Source indisponible';
 const domains=(keys:string[]|null)=>keys===null?membershipAccessUnavailable:[...new Set(keys.map(key=>domainLabel(key,locale)))].join(', ');
 const scopes=(keys:string[]|null)=>keys===null?membershipAccessUnavailable:keys.length?[...new Set(keys.map(key=>scopeLabel(key,locale)))].join(', '):copy.fallbackScopes;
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
    {key:'domains',label:copy.modules,value:row=>domains(row.domains),render:row=>row.domains===null?membershipAccessUnavailable:<P6Domains domains={row.domains}/>,filter:{kind:'text'}},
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
    <div><dt>{copy.modules}</dt><dd>{selected.domains===null?membershipAccessUnavailable:<P6Domains domains={selected.domains}/>}</dd></div>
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
 const personalCopy=getProfilePersonalCopy(language);
 const personalDate=(value:string|null)=>formatP6DateTime(value,{locale,timeZone:'UTC',fallback:personalCopy.unknown});
 const settingsCopy=getUserSettingsCopy(language),preferenceCopy=settingsCopy.profilePreference;
 const sectionValues=useSearchParams().getAll('profile_section');
 const section=readProfileSection(sectionValues);
 const invalidSection=sectionValues.length>0&&(sectionValues.length!==1||sectionValues[0]!==section);
 const [,setWorkspace]=useWorkspaceQuery(profileSectionDefaults);
 const [personalDraft,setPersonalDraft]=useState<{owner:string|null;baseline:string;values:PersonalProfile}|null>(null);
 const [personalSaving,setPersonalSaving]=useState(false);
 const savingPersonal=useRef(false);
 const changingPersonalSection=useRef(false);
 const [,setTheme,browserThemeMode]=useThemePreference();
 const [preferenceDraft,setPreferenceDraft]=useState<ProfilePreferences|null>(null);
 const [confirmedPreferences,setConfirmedPreferences]=useState<{previous:string;value:ProfilePreferences}|null>(null);
 const [preferenceFeedback,setPreferenceFeedback]=useState<'saved'|'saved-local-failed'|'local-failed'|'theme-applied'|'theme-local-failed'|'reloaded'|null>(null);
 const [unpersistedTheme,setUnpersistedTheme]=useState<ProfilePreferences['theme']|null>(null);
 const [preferenceSaving,setPreferenceSaving]=useState(false);
 const savingPreference=useRef(false);
 const changingPreferenceSection=useRef(false);
 const sectionSelectorRef=useRef<HTMLDivElement>(null);
 const {request:confirmPreferenceDiscard,confirmation:preferenceDiscard}=useGoldenDiscardChanges();

 const loadedPreferences=JSON.stringify(model.preferences);
 const savedPreferences=confirmedPreferences?.previous===loadedPreferences?confirmedPreferences.value:model.preferences;
 const savedThemeCanApply=browserThemeMode!==savedPreferences.theme||unpersistedTheme===savedPreferences.theme;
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
 const languages={fr:settingsCopy.preferenceDetails.french,en:settingsCopy.preferenceDetails.english,es:language==='EN'?'Spanish (coming soon)':'Espagnol (bientôt)'};
 const savedLanguageCanApply=savedPreferences.language!=='es'&&savedPreferences.language.toUpperCase()!==language;
 const personalOwner=rawUser?.id??null;
 const personalBaseline=JSON.stringify(model.personal);
 const personalEdit=personalDraft?.owner===personalOwner?personalDraft:null;
 const form=personalEdit?.values??model.personal;
 const dirty=Boolean(personalEdit&&JSON.stringify(form)!==personalEdit.baseline);
 const personalStale=Boolean(personalEdit&&personalEdit.baseline!==personalBaseline);
 const personalDisabled=model.canSave?(personalStale?personalCopy.sourceChanged:undefined):personalCopy.saveUnavailable;
 const personalValid=!personalDisabled&&Boolean(form.displayName.trim());
 function editPersonal(){
  if(!model.canSave||savingPersonal.current)return;
  setPersonalDraft({owner:personalOwner,baseline:personalBaseline,values:{...model.personal}});
 }
 function resetPersonalDraft(){setPersonalDraft(null);}
 function resetPreferenceDraft(){setPreferenceDraft(null);setPreferenceFeedback(null);}
 function editPreferences(patch:Partial<ProfilePreferences>){
  if(preferenceReadOnly||savingPreference.current)return;
  setPreferenceFeedback(null);
  setPreferenceDraft(previous=>({...(previous??savedPreferences),...patch}));
 }
 function focusSectionSelector(){requestAnimationFrame(()=>sectionSelectorRef.current?.querySelector('select')?.focus());}
 async function changeSection(next:ProfileSection){
  if(next===section&&!invalidSection)return;
  if(section==='personal'&&next!==section){
   if(savingPersonal.current){focusSectionSelector();return;}
   if(changingPersonalSection.current)return;
   if(dirty){
    changingPersonalSection.current=true;
    try{
     if(!await confirmPreferenceDiscard()){focusSectionSelector();return;}
    }finally{changingPersonalSection.current=false;}
   }
   if(savingPersonal.current){focusSectionSelector();return;}
   resetPersonalDraft();
  }
  if(section==='preferences'){
   if(savingPreference.current){focusSectionSelector();return;}
   if(changingPreferenceSection.current)return;
   if(preferenceDirty){
    changingPreferenceSection.current=true;
    try{
     if(!await confirmPreferenceDiscard()){focusSectionSelector();return;}
    }finally{changingPreferenceSection.current=false;}
   }
   if(savingPreference.current){focusSectionSelector();return;}
   resetPreferenceDraft();
  }
  setWorkspace({profile_section:next==='personal'?'':next});
 }
 async function save(){
  if(!personalEdit||!personalValid)throw Error(personalDisabled??personalCopy.displayNameRequired);
  if(savingPersonal.current||changingPersonalSection.current)return;
  savingPersonal.current=true;
  setPersonalSaving(true);
  try{
   const response=await fetch("/api/account/profile",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(form)}).catch(()=>null);
   const result=await response?.json().catch(()=>null);
   if(!response?.ok || result?.verified!==true)throw new Error(personalCopy.saveFailure);
   await refreshUser();
   resetPersonalDraft();
   router.refresh();
  }finally{
   savingPersonal.current=false;
   setPersonalSaving(false);
  }
 }
 function applyPreferenceLanguage(value:ProfilePreferences['language']){
  if(value==='es')return false;
  const nextLanguage=value.toUpperCase();
  try{localStorage.setItem(LANGUAGE_STORAGE_KEY,nextLanguage);}catch{return false;}
  document.documentElement.lang=value;
  window.dispatchEvent(new CustomEvent(LANGUAGE_CHANGE_EVENT,{detail:nextLanguage}));
  return true;
 }
 function applySavedTheme(){
  if(savingPreference.current)return;
  const theme=savedPreferences.theme;
  const persisted=setTheme(theme);
  setUnpersistedTheme(persisted?null:theme);
  setPreferenceFeedback(persisted?'theme-applied':'theme-local-failed');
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
   const themePersisted = prefs.theme === savedPreferences.theme || setTheme(prefs.theme);
   if(prefs.theme!==savedPreferences.theme)setUnpersistedTheme(themePersisted?null:prefs.theme);
   const languageApplied = prefs.language === savedPreferences.language || applyPreferenceLanguage(prefs.language);
   setPreferenceFeedback(themePersisted && languageApplied ? 'saved' : 'saved-local-failed');
   await refreshUser().catch(()=>undefined);router.refresh();
  }finally{
   savingPreference.current=false;
   setPreferenceSaving(false);
  }
 }
 const profileHelp=section==='security'?{page:'profile-security',...copy.help}:section==='organizations'?{page:'profile-organizations',...getProfileOrganizationCopy(language).help}:section==='privacy'?{page:'profile-privacy',...getAccountPrivacyCopy(language).profile.help}:section==='preferences'?{page:'profile-preferences',...preferenceCopy.help}:undefined;
 const founderLabel=language==='EN'?'Founder · Platform Superadmin':'Fondateur · Superadministrateur plateforme';
 const personalAction=section==='personal'&&!personalEdit?<P6Button variant="primary" disabled={!model.canSave||personalSaving} disabledReason={model.canSave?undefined:personalCopy.saveUnavailable} onClick={editPersonal}>{personalCopy.edit}</P6Button>:undefined;
 const header=<div className="space-y-4">
  <P6PageHeader title={copy.title} description={copy.description} primaryAction={personalAction} help={profileHelp} helpAction={section==='personal'?<PageHelp title={personalCopy.title} content={personalCopy.help}/>:undefined}/>
  <GoldenBlock title={model.personal.displayName || copy.account}><div className="flex flex-wrap items-center gap-3"><ProfileAvatarEditor url={avatar.avatarUrl} name={model.personal.displayName} onRefresh={async()=>{await refreshUser();await avatar.refetch();}}/><div><p className="break-all text-sm">{model.account.email}</p><p className="mt-1 text-xs">{model.account.founder?founderLabel:copy.user}</p></div>{status(model.account.status)&&<P6StatusBadge status={status(model.account.status)}/>}</div></GoldenBlock>
 </div>;
 const selector=<div ref={sectionSelectorRef}><P6WorkflowSelector items={profileSections.map(key=>({key,label:copy.tabs[key]}))} value={section}
  onChange={value=>{void changeSection(value);}} label={copy.sections}/></div>;
 return <div className="golden-page" data-profile-self="true"><P6PageShell composition={{header,selector}}>
  {preferenceDiscard}
  {invalidSection&&<P6CoverageNotice title={copy.invalidSection} tone="warning"
    action={<P6Button onClick={()=>{void changeSection('personal');}}>{copy.tabs.personal}</P6Button>}>{copy.title}</P6CoverageNotice>}
  {section==='personal'&&model.unavailable.includes('Informations canoniques')&&<P6CoverageNotice title={personalCopy.partial} tone="warning">{personalCopy.partialDetail}</P6CoverageNotice>}
  {section==="personal"&&<GoldenBlock title={personalCopy.title} subtitle={personalCopy.subtitle}>{personalEdit?<P6BusinessForm
    key={personalEdit.baseline}
    dirty={dirty}
    valid={personalValid}
    disabledReason={personalDisabled}
    onCancel={resetPersonalDraft}
    onSave={save}
   ><div className="grid gap-3 sm:grid-cols-2">{(Object.keys(personalCopy.fields) as Array<keyof PersonalProfile>).map(key=><label key={key} className="block space-y-1 text-sm"><span>{personalCopy.fields[key]}{key==="displayName"&&<span aria-hidden className="text-rose-600 dark:text-rose-400"> *</span>}</span><input name={key} className={goldenInputClassName} required={key==="displayName"} aria-required={key==="displayName"} disabled={personalSaving||Boolean(personalDisabled)} autoComplete={key==="firstName"?"given-name":key==="lastName"?"family-name":key==="phone"?"tel":"nickname"} maxLength={key==="displayName"?160:key==="phone"?50:100} value={form[key]} onChange={event=>{
    const value=event.target.value;
    setPersonalDraft(current=>current?{...current,values:{...current.values,[key]:value}}:null);
   }}/></label>)}</div></P6BusinessForm>:<dl className="grid gap-3 sm:grid-cols-2">{Object.entries(model.personal).map(([key,value])=><div key={key}><dt className="text-xs text-slate-500 dark:text-slate-400">{personalCopy.fields[key as keyof PersonalProfile]}</dt><dd className="text-sm">{value||personalCopy.unknown}</dd></div>)}</dl>}</GoldenBlock>}
  {section==="personal"&&<GoldenBlock title={personalCopy.account}><dl className="grid gap-4 sm:grid-cols-2">
   <div><dt className="text-xs text-slate-500 dark:text-slate-400">{personalCopy.email}</dt><dd className="break-words text-sm">{model.account.email||personalCopy.unknown}</dd></div>
   <div><dt className="text-xs text-slate-500 dark:text-slate-400">{personalCopy.status}</dt><dd className="text-sm">{status(model.account.status)?<P6StatusBadge status={status(model.account.status)}/>:personalCopy.unknown}</dd></div>
   {[[personalCopy.created,personalDate(model.account.createdAt)],[personalCopy.signedIn,personalDate(model.account.lastSignIn)]].map(([key,value])=><div key={key}><dt className="text-xs text-slate-500 dark:text-slate-400">{key}</dt><dd className="text-sm">{value}</dd></div>)}
  </dl></GoldenBlock>}
  {section==="security"&&<MfaSecurityPanel key={rawUser?.id} rawUser={rawUser} refreshUser={refreshUser} isLoadingAuth={isLoadingAuth}/>}
  {section==="preferences"&&<GoldenBlock title={settingsCopy.preferences.title} subtitle={preferenceCopy.subtitle}>
   <dl className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[[settingsCopy.preferences.language,languages[savedPreferences.language]],[settingsCopy.preferences.theme,userSettingsThemeLabel(savedPreferences.theme,language)],[settingsCopy.preferences.dateFormat,settingsCopy.preferenceDetails.dateFormats[savedPreferences.dateFormat]],[settingsCopy.preferences.timezone,savedPreferences.timezone]].map(([label,value])=><div key={label}><dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt><dd className="text-sm font-semibold">{value}</dd></div>)}</dl>
   {(savedLanguageCanApply||savedThemeCanApply)&&<div className="mb-4 flex flex-wrap gap-2">
    {savedLanguageCanApply&&<P6Button disabled={preferenceSaving} onClick={()=>setPreferenceFeedback(applyPreferenceLanguage(savedPreferences.language)?null:'local-failed')}>{preferenceCopy.useSavedLanguage}</P6Button>}
    {savedThemeCanApply&&<P6Button disabled={preferenceSaving} onClick={applySavedTheme}>{preferenceCopy.useSavedTheme}</P6Button>}
   </div>}
   {preferenceFeedback==='reloaded'&&<P6CoverageNotice title={preferenceCopy.reloadedTitle} tone="warning">{preferenceCopy.reloadedDescription}</P6CoverageNotice>}
   {preferenceFeedback==='saved'&&<p role="status" className="mb-4 text-sm text-emerald-700 dark:text-emerald-300">{settingsCopy.preferences.saved}</p>}
   {preferenceFeedback==='saved-local-failed'&&<P6CoverageNotice title={settingsCopy.preferences.saved} tone="warning">{settingsCopy.preferenceDetails.savedWithoutLocalAppearance}</P6CoverageNotice>}
   {preferenceFeedback==='local-failed'&&<P6CoverageNotice title={preferenceCopy.browserLanguageFailed} tone="warning">{preferenceCopy.useSavedLanguage}</P6CoverageNotice>}
   {preferenceFeedback==='theme-applied'&&<p role="status" className="mb-4 text-sm text-emerald-700 dark:text-emerald-300">{preferenceCopy.browserThemeSaved}</p>}
   {preferenceFeedback==='theme-local-failed'&&<P6CoverageNotice title={preferenceCopy.browserThemeFailed} tone="warning">{preferenceCopy.browserThemeFailedDetail}</P6CoverageNotice>}
   <P6BusinessForm
    key={savedPreferencesKey}
    dirty={preferenceDirty}
    valid={preferenceValid}
    disabledReason={model.canSave?undefined:preferenceCopy.unavailable}
    onCancel={resetPreferenceDraft}
    onSave={savePreferences}
   ><div className="grid gap-4 sm:grid-cols-2">
   <label className="block text-sm">{settingsCopy.preferences.language}<select disabled={preferenceReadOnly} className={goldenInputClassName} value={prefs.language} onChange={event=>editPreferences({language:event.target.value as ProfilePreferences["language"]})}><option value="fr">{languages.fr}</option><option value="en">{languages.en}</option><option value="es" disabled>{languages.es}</option></select></label>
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
 </P6PageShell></div>;
}
