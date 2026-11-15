"use client";

import { use, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from "@tanstack/react-query";
import { Building2, Globe2, KeyRound, Languages, Laptop, MapPin, Moon, Pencil, Search, ShieldCheck, Sun, UserRound } from "lucide-react";

import AccountSectionTabs from "@/components/profile/AccountSectionTabs";
import {
  GoldenBlock,
  GoldenFilterBlock,
  GoldenFormSection,
  goldenInputClassName,
  goldenSecondaryButtonClassName,
} from "@/components/golden/GoldenPage";
import MfaSecurityPanel from "@/components/profile/MfaSecurityPanel";
import { P6Button, P6CoverageNotice, P6EmptyState, P6KpiCard, P6KpiGrid, P6Loading, P6PageHeader, P6PageShell, P6PropertyGrid } from "@/components/p6/P6Primitives";
import { P6FormFooter } from "@/components/p6/P6FormFooter";
import { useP6CanonicalDirtyGuard } from "@/components/p6/useP6DirtyGuard";
import PageHelp from "@/components/ui/PageHelp";
import { LANGUAGE_CHANGE_EVENT, LANGUAGE_STORAGE_KEY } from "@/config/translations";
import { useAuth } from "@/lib/AuthContext";
import { createClient } from "@/lib/supabase/client";
import { useThemePreference } from "@/lib/useThemePreference";
import {useShellLanguage} from '@/lib/p6-ui/shellCopy';
import { notificationPreferencesReturnHref, readSettingsPreferences, settingsPreferencesChange, settingsPreferencesMutationVerified, type SettingsPreferences, type SettingsPreferencesMutation } from "@/lib/profile/settingsPreferences";
import {ownMfaOverviewKey,securityPresentation} from "@/lib/profile/settingsSecurity";
import {loadMfaOverview,type MfaApi} from "@/lib/auth/mfaFlow";
import {formatP6DateTime} from "@/lib/p6-ui/formatters";
import {normalizeSearch} from '@/lib/p6-ui/search';
import {getUserSettingsCopy,userSettingsLanguageLabel,userSettingsLocale,userSettingsThemeLabel} from './UserSettingsCopy';

type SettingsMode = "preferences" | "security";

export default function UserSettingsPage({ params, mode }: Readonly<{ params: Promise<{ orgId: string }>; mode: SettingsMode }>) {
  const { orgId } = use(params);
  const auth=useAuth();
  return <UserSettingsWorkspace key={JSON.stringify([mode,orgId,auth.organization?.id,auth.rawUser?.id])} orgId={orgId} mode={mode} auth={auth}/>;
}

function UserSettingsWorkspace({orgId,mode,auth}:{orgId:string;mode:SettingsMode;auth:ReturnType<typeof useAuth>}){
  const router=useRouter();
  const searchParams=useSearchParams();
  const profileReturnHref=mode==='preferences'?notificationPreferencesReturnHref(searchParams.getAll('preferencesOrigin')):null;
  const shellLanguage=useShellLanguage(),copy=getUserSettingsCopy(shellLanguage),locale=userSettingsLocale(shellLanguage);
  const { rawUser, refreshUser, organization, isLoadingAuth } = auth;
  const [theme, setTheme, themeMode] = useThemePreference();
  const metadata = rawUser?.user_metadata ?? {};
  const loaded = readSettingsPreferences(metadata, themeMode);
  const accountSnapshot=JSON.stringify([loaded.language,loaded.timezone,loaded.dateFormat,loaded.numberFormat,loaded.notificationsApp,loaded.notificationsEmail]);
  const [confirmed,setConfirmed]=useState<{before:string;value:SettingsPreferences}|null>(null);
  const saved=confirmed?.before===accountSnapshot?{...confirmed.value,theme:loaded.theme}:loaded;
  const [preferencesEdit, setPreferencesEdit] = useState<{ saved: SettingsPreferences; draft: SettingsPreferences } | null>(null);
  const [preferenceResult, setPreferenceResult] = useState<"saved" | "savedWithoutLocalLanguage" | "savedWithoutLocalAppearance" | "browserThemeNotPersisted" | "failed" | "session" | null>(null);
  const preferenceFormId = useId();
  const [saving, setSaving] = useState(false);
  const [readback,setReadback]=useState<'reading'|'unavailable'|null>(null);
  const readbackTarget=useRef<SettingsPreferencesMutation|null>(null);
  const readingPreferences=useRef(false);
  const preferenceSave=useRef(false);
  const mounted=useRef(false);
  useLayoutEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  const [feedback, setFeedback] = useState("");
  const change = preferencesEdit && settingsPreferencesChange(preferencesEdit.saved, preferencesEdit.draft);
  const { canDiscard, confirmation } = useP6CanonicalDirtyGuard(mode === "preferences" && Boolean(change?.dirty), mode === "preferences" && saving);
  const [search, setSearch] = useState("");
  const [context, setContext] = useState({ organization: "", accountType: "", primary: "", secondary: "" });
  const supabase = useMemo(() => createClient(), []);
  const accountType = typeof metadata.user_type === "string" ? metadata.user_type : typeof rawUser?.app_metadata?.user_type === "string" ? rawUser.app_metadata.user_type : copy.common.internalAccount;
  const organizationName = organization?.name || copy.common.organizationUnavailable;
  const security = useQuery({queryKey:ownMfaOverviewKey(rawUser?.id),enabled:mode==="security"&&Boolean(rawUser)&&!isLoadingAuth,
    queryFn:()=>loadMfaOverview(supabase.auth.mfa as MfaApi),retry:false});
  const filtersActive = Boolean(search || Object.values(context).some(Boolean));
  const resetFilters = () => { setSearch(""); setContext({ organization: "", accountType: "", primary: "", secondary: "" }); };
  const commonMatches = (!context.organization || context.organization === organizationName) && (!context.accountType || context.accountType === accountType);
  const searchTerm=normalizeSearch(search);
  const matchesSearch = (...values: string[]) => !searchTerm || values.some(value=>normalizeSearch(value).includes(searchTerm));
  const contextSelect = (label: string, key: keyof typeof context, option: string, optionLabel = option) => <label className="space-y-1"><span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{label}</span><select aria-label={label} className={goldenInputClassName} value={context[key]} onChange={(event) => setContext((current) => ({ ...current, [key]: event.target.value }))}><option value="">{copy.common.all}</option><option value={option}>{optionLabel}</option></select></label>;

  const preferencesHelp = copy.preferencesHelp;
  const securityHelp = copy.securityHelp;

  if (mode === "security") {
    const reading=securityPresentation({signedIn:Boolean(rawUser),loading:isLoadingAuth||Boolean(rawUser)&&security.isPending,failed:security.isError,overview:security.data});
    const mfaLabel=reading.mfa==='verified'?copy.security.mfaActive:reading.mfa==='unconfigured'?copy.security.mfaConfigure:copy.common.unavailable;
    const sessionLabel=reading.assurance??copy.common.unavailable;
    const emailStatus=rawUser?.email_confirmed_at?copy.security.verifiedEmail:copy.security.verifyEmail;
    const lastSignIn=rawUser?.last_sign_in_at?formatP6DateTime(rawUser.last_sign_in_at,{locale:locale==='en-GB'?'en':'fr'}):null;
    const matches = matchesSearch(organizationName,accountType,mfaLabel,sessionLabel,emailStatus,copy.security.title,copy.security.sessionAssurance,
      copy.security.mfaStatus,copy.security.accountStatus,copy.security.changePassword,copy.security.revoke,copy.security.lastSignIn,lastSignIn??'') &&
      commonMatches&&(!context.primary||context.primary===reading.mfa)&&(!context.secondary||context.secondary===(reading.assurance??'unknown'));
    const revokeOtherSessions = async () => {
      if (!rawUser) return;
      setSaving(true);
      setFeedback("");
      try {
        const result = await supabase.auth.signOut({ scope: "others" });
        setFeedback(result.error ? copy.security.revokeFailed : copy.security.revoked);
      } catch {
        setFeedback(copy.security.revokeFailed);
      } finally {
        setSaving(false);
      }
    };
    return <P6PageShell composition={{
      navigation:<AccountSectionTabs orgId={orgId}/>,
      header:<P6PageHeader title={copy.security.title} description={copy.security.subtitle} helpAction={<PageHelp title={copy.security.helpTitle} content={securityHelp}/>}/>,
      kpis:rawUser&&!isLoadingAuth&&<P6KpiGrid>
        <P6KpiCard icon={ShieldCheck} label={copy.security.accountStatus} value={emailStatus} description={copy.security.authIdentity} tone={rawUser.email_confirmed_at?'success':'warning'} />
        <P6KpiCard icon={KeyRound} label={copy.security.mfa} value={mfaLabel} description={copy.security.mfaDescription} tone={reading.mfa==='verified'?'success':'neutral'} />
        <P6KpiCard icon={Laptop} label={copy.security.sessionAssurance} value={sessionLabel} description={copy.security.currentLevel} tone="neutral" />
        <P6KpiCard icon={UserRound} label={copy.common.accountType} value={accountType} description={organizationName} tone="neutral" />
      </P6KpiGrid>,
      scope:reading.state==='ready'&&<GoldenFilterBlock resultCount={matches ? 1 : 0} totalCount={1} active={filtersActive} onReset={resetFilters} subtitle={copy.security.filterSubtitle}>
        <label className="relative block"><Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" /><input type="search" aria-label={copy.security.searchAria} className={`${goldenInputClassName} pl-10`} placeholder={copy.security.searchPlaceholder} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        {contextSelect(copy.common.organization, "organization", organizationName)}
        {contextSelect(copy.common.accountType, "accountType", accountType)}
        {contextSelect(copy.security.mfaStatus, "primary", reading.mfa, mfaLabel)}
        {contextSelect(copy.security.sessionLevel, "secondary", reading.assurance??'unknown', sessionLabel)}
      </GoldenFilterBlock>,
    }}>
      {reading.state==='loading'&&<P6Loading label={copy.securityStates.loading}/>}
      {reading.state==='signIn'&&<P6EmptyState title={copy.securityStates.signIn}/>}
      {reading.state==='unavailable'&&<P6CoverageNotice title={copy.securityStates.unavailable} tone="warning"
        action={<P6Button onClick={()=>void security.refetch()}>{copy.securityStates.retry}</P6Button>}>{copy.common.unavailable}</P6CoverageNotice>}
      {reading.state==='ready'&&!matches&&<P6EmptyState title={copy.securityStates.noMatch}/>}
      {rawUser&&reading.state==='ready'&&matches&&<MfaSecurityPanel rawUser={rawUser} refreshUser={refreshUser} showSummary={false} />}
      {rawUser&&reading.state==='ready'&&matches&&
      <GoldenBlock icon={Globe2} title={copy.security.actions} subtitle={copy.security.actionsSubtitle}>
        <div className="flex flex-wrap gap-2"><Link href="/forgot-password" className={goldenSecondaryButtonClassName}>{copy.security.changePassword}</Link><button type="button" disabled={saving} onClick={() => void revokeOtherSessions()} className={goldenSecondaryButtonClassName}><Laptop className="h-4 w-4" />{saving ? copy.security.revoking : copy.security.revoke}</button></div>
        {lastSignIn&&<p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{copy.security.lastSignIn} · {lastSignIn}</p>}
        {feedback && <p role="status" className="mt-3 text-xs font-bold text-indigo-700 dark:text-indigo-300">{feedback}</p>}
      </GoldenBlock>}
    </P6PageShell>;
  }

  const details = copy.preferenceDetails;
  const languageLabel = userSettingsLanguageLabel(saved.language, shellLanguage);
  const themeLabel = userSettingsThemeLabel(saved.theme, shellLanguage);
  const numberFormatLabel = saved.numberFormat === "en-US" ? copy.preferences.englishNumber : copy.preferences.frenchNumber;
  const notificationAppLabel=saved.notificationsApp?copy.common.active:copy.common.inactive;
  const notificationEmailLabel=saved.notificationsEmail?copy.common.active:copy.common.inactive;
  const matches = matchesSearch(organizationName,accountType,languageLabel,saved.timezone,details.dateFormats[saved.dateFormat],numberFormatLabel,themeLabel,
    copy.preferences.title,copy.preferences.language,copy.preferences.timezone,copy.preferences.dateFormat,copy.preferences.numberFormat,copy.preferences.theme,
    copy.preferences.applicationNotifications,copy.preferences.emailNotifications,notificationAppLabel,notificationEmailLabel) &&
    commonMatches && (!context.primary || context.primary === saved.language) && (!context.secondary || context.secondary === saved.theme);

  const editPreferences = () => {
    setPreferenceResult(null);
    setPreferencesEdit({ saved, draft: saved });
  };
  const updateDraft = (patch: Partial<SettingsPreferences>) => {
    setPreferenceResult(null);
    setPreferencesEdit((current) => current && { ...current, draft: { ...current.draft, ...patch } });
  };
  const cancel = async () => {
    if (!await canDiscard()) return;
    setPreferenceResult(null);
    setPreferencesEdit(null);
  };
  const returnToProfile = async () => {
    if(!profileReturnHref||!await canDiscard())return;
    setPreferencesEdit(null);
    router.push(profileReturnHref);
  };
  async function reloadPreferences(){
    const expected=readbackTarget.current;
    if(!rawUser||!expected||readingPreferences.current)return;
    const userId=rawUser.id;
    readingPreferences.current=true;
    setReadback('reading');
    try{
      const {data,error}=await supabase.auth.getUser();
      if(!mounted.current)return;
      if(error||data.user?.id!==userId||!settingsPreferencesMutationVerified(data.user.user_metadata,expected)){
        setReadback('unavailable');
      }else{
        readbackTarget.current=null;
        setReadback(null);
      }
    }catch{
      if(mounted.current)setReadback('unavailable');
    }finally{
      readingPreferences.current=false;
    }
  }
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (preferenceSave.current || readingPreferences.current || !rawUser || isLoadingAuth || !preferencesEdit || !change?.dirty || !change.valid) return;
    preferenceSave.current=true;
    setSaving(true);
    setPreferenceResult(null);
    let accountSaved=false;
    try {
      if (change.account) {
        const response = await fetch("/api/account/profile", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(change.account),
        });
        if(!mounted.current)return;
        if (response.status === 401) {
          setPreferenceResult("session");
          return;
        }
        const result: unknown = await response.json().catch(() => null);
        if(!mounted.current)return;
        if (!response.ok || !result || typeof result !== "object" || !("updated" in result) || result.updated !== true || !("verified" in result) || result.verified !== true) {
          setPreferenceResult("failed");
          return;
        }
        accountSaved=true;
        readbackTarget.current=change.account;
        setConfirmed({before:accountSnapshot,value:{...preferencesEdit.draft,timezone:change.account.timezone}});
      }
      const themePersisted = preferencesEdit.draft.theme === preferencesEdit.saved.theme ||
        setTheme(preferencesEdit.draft.theme);
      if (change.account?.language) {
        const nextLanguage = change.account.language === "en-US" ? "EN" : "FR";
        try {
          localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
        } catch {
          setPreferenceResult(themePersisted ? "savedWithoutLocalLanguage" : "savedWithoutLocalAppearance");
          setPreferencesEdit(null);
          return;
        }
        document.documentElement.setAttribute('lang',nextLanguage.toLowerCase());
        window.dispatchEvent(new CustomEvent(LANGUAGE_CHANGE_EVENT, { detail: nextLanguage }));
      }
      setPreferenceResult(themePersisted ? "saved" : accountSaved ? "savedWithoutLocalAppearance" : "browserThemeNotPersisted");
      setPreferencesEdit(null);
    } catch {
      if(mounted.current){
        setPreferenceResult(accountSaved?"savedWithoutLocalAppearance":"failed");
        if(accountSaved)setPreferencesEdit(null);
      }
    } finally {
      preferenceSave.current=false;
      if(mounted.current){
        setSaving(false);
        if(accountSaved)void reloadPreferences();
      }
    }
  };

  const draft = preferencesEdit?.draft;
  const failure = preferenceResult === "session" ? details.sessionExpired : preferenceResult === "failed" ? copy.preferences.saveFailed : null;
  const canView = Boolean(rawUser) && !isLoadingAuth;
  return <P6PageShell composition={{
    navigation: <AccountSectionTabs orgId={orgId} beforeNavigate={canDiscard} />,
    header: <P6PageHeader title={copy.preferences.title} description={copy.preferences.subtitle}
      helpAction={<PageHelp title={copy.preferences.title} content={preferencesHelp} />}
      actions={profileReturnHref&&<P6Button disabled={saving} onClick={()=>void returnToProfile()}>{copy.profilePreference.notifyBack}</P6Button>}
      primaryAction={canView && !draft ? <P6Button variant="primary" disabled={readback==='reading'} onClick={editPreferences}><Pencil aria-hidden className="h-4 w-4" />{copy.common.edit}</P6Button> : undefined} />,
    form: canView && draft && change ? <GoldenBlock icon={Languages} title={copy.common.edit}>
      <form id={preferenceFormId} onSubmit={save} aria-busy={saving} data-p6-form data-p6-form-dirty={change.dirty} className="space-y-4">
        <fieldset disabled={saving} className="space-y-4">
          <GoldenFormSection title={copy.preferences.regionalization}>
            <label className="block space-y-1 text-sm">{copy.preferences.language}
              <select value={draft.language} onChange={(event) => updateDraft({ language: event.target.value as SettingsPreferences["language"] })} className={goldenInputClassName}>
                {preferencesEdit?.saved.language === "es" && <option value="es">{details.legacyLanguage}</option>}
                <option value="fr-FR">{details.french}</option><option value="en-US">{details.english}</option>
              </select>
            </label>
            <label className="block space-y-1 text-sm">{copy.preferences.timezone}
              <input required maxLength={80} value={draft.timezone} onChange={(event) => updateDraft({ timezone: event.target.value })} className={goldenInputClassName}
                aria-invalid={!change.valid || undefined} aria-describedby={!change.valid ? `${preferenceFormId}-timezone` : undefined} />
              {!change.valid && <span id={`${preferenceFormId}-timezone`} className="block text-xs text-rose-700 dark:text-rose-300">{details.invalidTimezone}</span>}
            </label>
            <label className="block space-y-1 text-sm">{copy.preferences.dateFormat}
              <select value={draft.dateFormat} onChange={(event) => updateDraft({ dateFormat: event.target.value as SettingsPreferences["dateFormat"] })} className={goldenInputClassName}>
                {Object.entries(details.dateFormats).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-sm">{copy.preferences.numberFormat}
              <select value={draft.numberFormat} onChange={(event) => updateDraft({ numberFormat: event.target.value as SettingsPreferences["numberFormat"] })} className={goldenInputClassName}>
                <option value="fr-FR">{copy.preferences.frenchNumber}</option><option value="en-US">{copy.preferences.englishNumber}</option>
              </select>
            </label>
          </GoldenFormSection>
          <GoldenFormSection title={copy.preferences.appearance}>
            <label className="block space-y-1 text-sm">{copy.preferences.theme}
              <select value={draft.theme} onChange={(event) => updateDraft({ theme: event.target.value as SettingsPreferences["theme"] })} className={goldenInputClassName}>
                <option value="system">{details.system}</option><option value="light">{copy.preferences.light}</option><option value="dark">{copy.preferences.dark}</option>
              </select>
            </label>
          </GoldenFormSection>
          <GoldenFormSection title={copy.preferences.notifications} description={copy.preferences.notificationsDescription}>
            <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={draft.notificationsApp} onChange={(event) => updateDraft({ notificationsApp: event.target.checked })} />{copy.preferences.inApp}</label>
            <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={draft.notificationsEmail} onChange={(event) => updateDraft({ notificationsEmail: event.target.checked })} />{copy.preferences.byEmail}</label>
          </GoldenFormSection>
        </fieldset>
        {failure && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{failure}</p>}
        <P6FormFooter formId={preferenceFormId} onCancel={() => { void cancel(); }} busy={saving} disabled={readback==='reading'||!change.dirty||!change.valid} disabledReason={readback==='reading'?details.readbackLoading:!change.valid?details.invalidTimezone:undefined} />
      </form>
    </GoldenBlock> : undefined,
    kpis: canView ? <P6KpiGrid>
      <P6KpiCard icon={Languages} label={copy.preferences.language} value={languageLabel} description={copy.preferences.authPreference} accent="indigo" />
      <P6KpiCard icon={MapPin} label={copy.preferences.timezone} value={saved.timezone} description={copy.preferences.authPreference} tone="success" />
      <P6KpiCard icon={theme === "dark" ? Moon : Sun} label={copy.preferences.theme} value={themeLabel} description={copy.preferences.localPreference} accent="amber" />
      <P6KpiCard icon={Building2} label={copy.preferences.notifications} value={saved.notificationsApp || saved.notificationsEmail ? copy.common.active : copy.common.inactive}
        description={[saved.notificationsApp && copy.preferences.channels.application, saved.notificationsEmail && copy.preferences.channels.email].filter(Boolean).join(" + ") || copy.preferences.channels.none} accent="rose" />
    </P6KpiGrid> : undefined,
    scope: canView ? <GoldenFilterBlock resultCount={matches ? 1 : 0} totalCount={1} active={filtersActive} onReset={resetFilters} subtitle={copy.preferences.filterSubtitle}>
      <label className="relative block"><Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" /><input type="search" aria-label={copy.preferences.searchAria} className={`${goldenInputClassName} pl-10`} placeholder={copy.preferences.searchPlaceholder} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      {contextSelect(copy.common.organization, "organization", organizationName)}
      {contextSelect(copy.common.accountType, "accountType", accountType)}
      {contextSelect(copy.preferences.language, "primary", saved.language, languageLabel)}
      {contextSelect(copy.preferences.theme, "secondary", saved.theme, themeLabel)}
    </GoldenFilterBlock> : undefined,
  }}>
    {confirmation}
    {isLoadingAuth ? <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{details.loading}</p>
      : !rawUser ? <P6EmptyState title={details.unavailable} description={details.unavailableDetail} />
      : matches ? <section id="notification-preferences" tabIndex={-1} className="scroll-mt-24" aria-label={copy.preferences.activeTitle}><GoldenBlock icon={Languages} title={copy.preferences.activeTitle} subtitle={copy.preferences.activeSubtitle}>
          <P6PropertyGrid items={[
            { label: copy.preferences.language, value: languageLabel },
            { label: copy.preferences.timezone, value: saved.timezone },
            { label: copy.preferences.dateFormat, value: details.dateFormats[saved.dateFormat] },
            { label: copy.preferences.numberFormat, value: numberFormatLabel },
            { label: copy.preferences.theme, value: themeLabel },
            { label: copy.preferences.applicationNotifications, value: notificationAppLabel },
            { label: copy.preferences.emailNotifications, value: notificationEmailLabel },
          ]} />
        </GoldenBlock></section>
      : <P6EmptyState title={details.noMatches} description={details.noMatchesDetail} />}
    {preferenceResult === "saved" && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{copy.preferences.saved}</p>}
    {preferenceResult === "savedWithoutLocalLanguage" && <p role="status" className="text-sm text-amber-700 dark:text-amber-200">{details.savedWithoutLocalLanguage}</p>}
    {preferenceResult === "savedWithoutLocalAppearance" && <p role="status" className="text-sm text-amber-700 dark:text-amber-200">{details.savedWithoutLocalAppearance}</p>}
    {preferenceResult === "browserThemeNotPersisted" && <p role="status" className="text-sm text-amber-700 dark:text-amber-200">{details.browserThemeNotPersisted}</p>}
    {readback==='reading'&&<p role="status" className="text-sm text-slate-600 dark:text-slate-300">{details.readbackLoading}</p>}
    {readback==='unavailable'&&<P6CoverageNotice title={details.readbackUnavailable} tone="warning"
      action={<P6Button onClick={()=>void reloadPreferences()}>{details.readbackRetry}</P6Button>}>{details.readbackDetail}</P6CoverageNotice>}
  </P6PageShell>;
}
