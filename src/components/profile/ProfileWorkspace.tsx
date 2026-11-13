"use client";
import { useEffect, useMemo, useState, type ComponentProps } from "react";
import { UserRound } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { GoldenBlock as GoldenBlockBase, goldenInputClassName } from "@/components/golden/GoldenPage";
import { P6Button, P6CoverageNotice, P6EmptyState, P6PageHeader, P6StatusBadge, P6Tabs } from "@/components/p6/P6Primitives";
import {useWorkspaceQuery} from "@/components/p6/useWorkspaceQuery";
import { P6BusinessForm } from "@/components/p6/P6BusinessForm";
import { P6Domains } from "@/components/p6/P6Domains";
import { P6DataTable as P6DataTableBase } from "@/components/p6/P6DataTable";
import { scopeLabel } from "@/lib/p6-ui/domainLabels";
import { useAuth } from "@/lib/AuthContext";
import { useAccountAvatar } from "@/lib/auth/useAccountAvatar";
import { useThemePreference } from "@/lib/useThemePreference";
import { adminDisplay } from "@/lib/admin/adminPresentation";
import { ProfileAvatarEditor } from "./ProfileAvatarEditor";
import { type ProfilePreferences } from "@/lib/profile/preferences";
import { timezoneOptions } from "@/lib/p6-ui/timezones";
import { P6SearchableSelect } from "@/components/p6/P6SearchableSelect";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {formatP6DateTime} from "@/lib/p6-ui/formatters";
import {profileSectionDefaults,profileSections,readProfileSection} from "@/lib/profile/profileWorkspaceSection";
import MfaSecurityPanel from "./MfaSecurityPanel";
import {getProfileSecurityCopy} from "./profileSecurityCopy";
import type { PersonalProfile, ProfileModel } from "@/lib/profile/profileContract";
function GoldenBlock(props:Omit<ComponentProps<typeof GoldenBlockBase>,"icon">){return <GoldenBlockBase {...props} icon={UserRound}/>;}
function P6DataTable<T extends {id?:string}>(props:Parameters<typeof P6DataTableBase<T>>[0]){return <P6DataTableBase {...props} exportConfig={{fileName:"p6-profile",sheetName:props.label}} columns={props.columns.map(column=>({...column,filter:column.filter ?? {kind:"text"}}))}/>;}
const date=(value:string|null)=>value?new Date(value).toLocaleString("fr-FR"):"Non disponible";
const label=(key:string,value:unknown)=>String(adminDisplay(key,value) ?? "Non renseigné");
const status=(value:string)=>({active:"ACTIVE",pending:"PENDING",suspended:"SUSPENDED",revoked:"REVOKED",archived:"ARCHIVED"} as const)[value as "active"];

export function ProfileWorkspace({model}:{model:ProfileModel}) {
 const router=useRouter();const {rawUser,refreshUser,isLoadingAuth}=useAuth();const avatar=useAccountAvatar(rawUser);
 const language=useP6SelectorLanguage(),copy=getProfileSecurityCopy(language),locale=language==='EN'?'en':'fr';
 const sectionValues=useSearchParams().getAll('profile_section');
 const section=readProfileSection(sectionValues);
 const invalidSection=sectionValues.length>0&&(sectionValues.length!==1||sectionValues[0]!==section);
 const [,setWorkspace]=useWorkspaceQuery(profileSectionDefaults);
 const [form,setForm]=useState<PersonalProfile>(model.personal);
 const [,setTheme]=useThemePreference();
 const [editing,setEditing]=useState(false);const [prefs,setPrefs]=useState<ProfilePreferences>(model.preferences);
 useEffect(()=>setTheme(model.preferences.theme),[model.preferences.theme,setTheme]);
 const timezones=useMemo(()=>timezoneOptions(model.preferences.timezone),[model.preferences.timezone]);
 const dirty=JSON.stringify(form)!==JSON.stringify(model.personal);
 async function save(){
  const response=await fetch("/api/account/profile",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(form)});
  const result=await response.json();
  if(!response.ok || !result.verified)throw new Error("L’enregistrement n’a pas été confirmé.");
  await refreshUser();setEditing(false);router.refresh();
 }
 async function savePreferences(){
  const response=await fetch("/api/account/profile",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"profile_preferences",...prefs})});
  const result=await response.json();if(!response.ok||!result.verified)throw Error("L’enregistrement des préférences n’a pas été confirmé.");
  setTheme(prefs.theme);await refreshUser();router.refresh();
 }
 const help={page:`profile-${section}`,why:"Consulter et gérer votre propre compte et comprendre vos accès.",contains:copy.tabs[section]+" de votre identité uniquement.",audience:"Tout utilisateur authentifié. L’autorité Founder reste distincte des appartenances aux organisations.",actions:section==="personal"?"Le nom affiché est obligatoire. Enregistrer devient disponible après une modification valide. Annuler demande de confirmer l’abandon du brouillon modifié. L’identité canonique et la trace d’audit sont confirmées par une seconde lecture.":section==="organizations"?"Consulter vos organisations, rôles, modules et périmètres. Cliquez sur +N pour voir tous les modules. Les droits sont gérés dans Administration.":section==="security"?"Vérifier le niveau de session et gérer les facteurs MFA avec le workflow sécurisé existant. Une application d’authentification produit les codes TOTP.":section==="preferences"?"Langue, thème, format de date et fuseau horaire sont enregistrés dans votre compte après confirmation. Annuler demande de confirmer l’abandon du brouillon modifié. La traduction anglaise/espagnole n’est pas complète. Aucun réglage de notification sans moteur.":section==="privacy"?"Consulter les demandes enregistrées. Aucune suppression automatique n’est déclenchée.":"Consulter les informations réellement disponibles. Les capacités non connectées sont expliquées.",relations:"Compte → Auth ; organisations → IAM ; sessions → sécurité ; demandes → confidentialité ; aucun changement de profil n’accorde de permission."};
 return <div className="golden-page space-y-4" data-profile-self="true"><P6PageHeader title={copy.title} description={copy.description} help={section==="security"?{page:"profile-security",...copy.help}:help}/>
  <GoldenBlock title={model.personal.displayName || copy.account}><div className="flex flex-wrap items-center gap-3"><ProfileAvatarEditor url={avatar.avatarUrl} name={model.personal.displayName} onRefresh={async()=>{await refreshUser();await avatar.refetch();}}/><div><p className="break-all text-sm">{model.account.email}</p><p className="mt-1 text-xs">{model.account.founder?"Founder / Platform Superadmin":copy.user}</p></div>{status(model.account.status)&&<P6StatusBadge status={status(model.account.status)}/>}</div></GoldenBlock>
  <P6Tabs items={profileSections.map(key=>({key,label:copy.tabs[key],icon:UserRound}))} value={section}
    onChange={value=>setWorkspace({profile_section:value==='personal'?'':value})} ariaLabel={copy.sections} wrap/>
  {invalidSection&&<P6CoverageNotice title={copy.invalidSection} tone="warning"
    action={<P6Button onClick={()=>setWorkspace({profile_section:""})}>{copy.tabs.personal}</P6Button>}>{copy.title}</P6CoverageNotice>}
  {section!=="security"&&model.unavailable.length>0&&<p role="status" className="text-sm text-amber-800 dark:text-amber-200">Sources momentanément indisponibles : {model.unavailable.join(", ")}.</p>}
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
  {section==="preferences"&&<GoldenBlock title="Préférences"><P6BusinessForm
    key={JSON.stringify(model.preferences)}
    dirty={JSON.stringify(prefs)!==JSON.stringify(model.preferences)}
    valid={model.canSave}
    disabledReason={model.canSave?undefined:"Persistance utilisateur préparée, activation du socle Profile requise."}
    onCancel={()=>setPrefs(model.preferences)}
    onSave={savePreferences}
   ><div className="grid gap-4 sm:grid-cols-2">
   <label className="block text-sm">Langue<select className={goldenInputClassName} value={prefs.language} onChange={event=>setPrefs(current=>({...current,language:event.target.value as ProfilePreferences["language"]}))}><option value="fr">Français</option><option value="en">English — traduction partielle / à venir</option><option value="es">Español — traduction partielle / à venir</option></select></label>
   <label className="block text-sm">Thème<select className={goldenInputClassName} value={prefs.theme} onChange={event=>setPrefs(current=>({...current,theme:event.target.value as ProfilePreferences["theme"]}))}><option value="light">Clair</option><option value="dark">Sombre</option><option value="system">Système</option></select></label>
   <label className="block text-sm">Format de date<select className={goldenInputClassName} value={prefs.dateFormat} onChange={event=>setPrefs(current=>({...current,dateFormat:event.target.value as ProfilePreferences["dateFormat"]}))}><option value="dd/MM/yyyy">JJ/MM/AAAA</option><option value="MM/dd/yyyy">MM/JJ/AAAA</option><option value="yyyy-MM-dd">AAAA-MM-JJ</option></select></label>
   <P6SearchableSelect label="Fuseau horaire" value={prefs.timezone} options={timezones} onChange={timezone=>setPrefs(current=>({...current,timezone}))}/>
  </div></P6BusinessForm><section className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-700"><h3 className="text-sm font-semibold">Notifications</h3><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Préférences de notifications non encore disponibles.</p></section></GoldenBlock>}
  {section==="organizations"&&<><GoldenBlock title="Organisations & rôles">{model.account.founder&&<p className="mb-3 text-sm">Autorité plateforme : Founder / Platform Superadmin. Aucune appartenance artificielle à une organisation.</p>}<P6DataTable label="Mes organisations" rows={model.organizations} columns={[{key:"name",label:"Organisation",value:row=>row.name},{key:"role",label:"Rôle",value:row=>label("role",row.role)},{key:"status",label:"Statut",value:row=>label("status",row.status),render:row=>status(row.status)?<P6StatusBadge status={status(row.status)}/>:label("status",row.status)},{key:"domains",label:"Modules",value:row=>row.domains.join(", "),render:row=><P6Domains domains={row.domains}/>},{key:"scopes",label:"Périmètres",value:row=>row.scopes.length?[...new Set(row.scopes.map(scopeLabel))].join(", "):"Selon le rôle et les accès ciblés"}]}/></GoldenBlock><GoldenBlock title="Accès ciblés"><p className="text-sm">{model.grants.length?`${model.grants.length} accès ciblé(s) enregistré(s) sur vos organisations.`:"Aucun accès ciblé disponible."}</p></GoldenBlock></>}
  {section==="security"&&rawUser&&!isLoadingAuth&&<GoldenBlock title={copy.sessions}>
    <p className="mb-3 text-sm">{copy.latest} · {formatP6DateTime(model.account.lastSignIn,{locale,fallback:copy.unknown})}</p>
    {model.sessions?<P6DataTable label={copy.sessions} rows={model.sessions} emptyTitle={copy.noSessions} columns={[
      {key:"created_at",label:copy.login,value:row=>row.created_at,displayValue:row=>formatP6DateTime(row.created_at,{locale,fallback:copy.unknown}),filter:{kind:"date"}},
      {key:"updated_at",label:copy.activity,value:row=>row.updated_at,displayValue:row=>formatP6DateTime(row.updated_at,{locale,fallback:copy.unknown}),filter:{kind:"date"}},
      {key:"aal",label:copy.assurance,value:row=>row.aal?.toLowerCase()==="aal1"?"AAL1":row.aal?.toLowerCase()==="aal2"?"AAL2":copy.unknown},
      {key:"current",label:copy.session,value:row=>row.current?copy.current:copy.other},
    ]}/>:<P6EmptyState title={copy.unavailable} description={copy.unavailableDetail}/>}
  </GoldenBlock>}
  {section==="privacy"&&<GoldenBlock title="Confidentialité"><p className="mb-3 text-sm">Demandes personnelles enregistrées, sans suppression automatique.</p><P6DataTable label="Mes demandes" rows={model.privacy} columns={[{key:"request_type",label:"Demande",value:row=>label("request_type",row.request_type)},{key:"status",label:"Statut",value:row=>label("status",row.status)},{key:"created_at",label:"Date",value:row=>date(row.created_at)}]}/></GoldenBlock>}
 </div>;
}
