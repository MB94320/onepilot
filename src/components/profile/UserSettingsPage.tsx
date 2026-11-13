"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Building2, Globe2, KeyRound, Languages, Laptop, MapPin, Moon, Pencil, Save, Search, ShieldCheck, Sun, UserRound, X } from "lucide-react";

import AccountSectionTabs from "@/components/profile/AccountSectionTabs";
import {
  GoldenBlock,
  GoldenFilterBlock,
  GoldenFormSection,
  GoldenHeader,
  GoldenKpi,
  goldenInputClassName,
  goldenPrimaryButtonClassName,
  goldenSecondaryButtonClassName,
} from "@/components/golden/GoldenPage";
import MfaSecurityPanel from "@/components/profile/MfaSecurityPanel";
import PageHelp from "@/components/ui/PageHelp";
import { useAuth } from "@/lib/AuthContext";
import { createClient } from "@/lib/supabase/client";
import { useThemePreference } from "@/lib/useThemePreference";
import {useShellLanguage} from '@/lib/p6-ui/shellCopy';
import {getUserSettingsCopy,userSettingsLocale,userSettingsThemeLabel} from './UserSettingsCopy';

type SettingsMode = "preferences" | "security";

export default function UserSettingsPage({ params, mode }: Readonly<{ params: Promise<{ orgId: string }>; mode: SettingsMode }>) {
  const { orgId } = use(params);
  const shellLanguage=useShellLanguage(),copy=getUserSettingsCopy(shellLanguage),locale=userSettingsLocale(shellLanguage);
  const { rawUser, refreshUser, organization } = useAuth();
  const [theme, setTheme] = useThemePreference();
  const metadata = rawUser?.user_metadata ?? {};
  const savedLanguage = typeof metadata.language === "string" ? metadata.language : "fr-FR";
  const savedTimezone = typeof metadata.timezone === "string" ? metadata.timezone : "Europe/Paris";
  const savedDateFormat = typeof metadata.date_format === "string" ? metadata.date_format : "dd/MM/yyyy";
  const savedNumberFormat = typeof metadata.number_format === "string" ? metadata.number_format : "fr-FR";
  const savedNotificationsApp = typeof metadata.notifications_app === "boolean" ? metadata.notifications_app : true;
  const savedNotificationsEmail = typeof metadata.notifications_email === "boolean" ? metadata.notifications_email : false;
  const [language, setLanguage] = useState(savedLanguage);
  const [timezone, setTimezone] = useState(savedTimezone);
  const [dateFormat, setDateFormat] = useState(savedDateFormat);
  const [numberFormat, setNumberFormat] = useState(savedNumberFormat);
  const [notificationsApp, setNotificationsApp] = useState(savedNotificationsApp);
  const [notificationsEmail, setNotificationsEmail] = useState(savedNotificationsEmail);
  const [draftTheme, setDraftTheme] = useState<typeof theme | null>(null);
  const selectedTheme = draftTheme ?? theme;
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [editing, setEditing] = useState(false);
  const [search, setSearch] = useState("");
  const [context, setContext] = useState({ organization: "", accountType: "", primary: "", secondary: "" });
  const supabase = useMemo(() => createClient(), []);
  const accountType = typeof metadata.user_type === "string" ? metadata.user_type : typeof rawUser?.app_metadata?.user_type === "string" ? rawUser.app_metadata.user_type : copy.common.internalAccount;
  const organizationName = organization?.name || copy.common.organizationUnavailable;
  const security = useQuery({ queryKey: ["settings-security-context", rawUser?.id], enabled: mode === "security" && Boolean(rawUser), queryFn: async () => {
    const [factors, assurance] = await Promise.all([supabase.auth.mfa.listFactors(), supabase.auth.mfa.getAuthenticatorAssuranceLevel()]);
    if (factors.error || assurance.error) throw factors.error || assurance.error;
    return { verified: factors.data.all.filter((factor) => factor.status === "verified").length, aal: assurance.data.currentLevel?.toUpperCase() || "AAL1" };
  }});
  const filtersActive = Boolean(search || Object.values(context).some(Boolean));
  const resetFilters = () => { setSearch(""); setContext({ organization: "", accountType: "", primary: "", secondary: "" }); };
  const commonMatches = (!context.organization || context.organization === organizationName) && (!context.accountType || context.accountType === accountType);
  const matchesSearch = (...values: unknown[]) => !search.trim() || values.some((value) => String(value || "").toLocaleLowerCase(locale).includes(search.trim().toLocaleLowerCase(locale)));
  const contextSelect = (label: string, key: keyof typeof context, option: string) => <label className="space-y-1"><span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{label}</span><select aria-label={label} className={goldenInputClassName} value={context[key]} onChange={(event) => setContext((current) => ({ ...current, [key]: event.target.value }))}><option value="">{copy.common.all}</option><option>{option}</option></select></label>;

  const preferencesHelp = copy.preferencesHelp;
  const securityHelp = copy.securityHelp;

  if (mode === "security") {
    const mfaLabel = security.data?.verified ? copy.security.mfaActive : security.isPending ? copy.security.mfaLoading : copy.security.mfaConfigure;
    const sessionLabel = security.data?.aal || copy.common.unavailable;
    const matches = matchesSearch(organizationName, accountType, mfaLabel, sessionLabel, copy.security.title, copy.security.sessionAssurance) && commonMatches && (!context.primary || context.primary === mfaLabel) && (!context.secondary || context.secondary === sessionLabel);
    const revokeOtherSessions = async () => {
      setSaving(true);
      setFeedback("");
      const result = await supabase.auth.signOut({ scope: "others" });
      setFeedback(result.error ? copy.security.revokeFailed : copy.security.revoked);
      setSaving(false);
    };
    return <div className="space-y-4">
      <GoldenHeader title={copy.security.title} subtitle={copy.security.subtitle} helpAction={<> {<PageHelp title={copy.security.helpTitle} content={securityHelp} />} </>}  />
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <GoldenKpi icon={ShieldCheck} label={copy.security.accountStatus} value={rawUser?.email_confirmed_at ? copy.security.verifiedEmail : copy.security.verifyEmail} description={copy.security.authIdentity} tone="emerald" />
        <GoldenKpi icon={KeyRound} label={copy.security.mfa} value={mfaLabel} description={copy.security.mfaDescription} tone="indigo" />
        <GoldenKpi icon={Laptop} label={copy.security.sessionAssurance} value={sessionLabel} description={copy.security.currentLevel} tone="amber" />
        <GoldenKpi icon={UserRound} label={copy.common.accountType} value={accountType} description={organizationName} tone="rose" />
      </section>
      <GoldenFilterBlock resultCount={matches ? 1 : 0} totalCount={1} active={filtersActive} onReset={resetFilters} subtitle={copy.security.filterSubtitle}>
        <label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" /><input aria-label={copy.security.searchAria} className={`${goldenInputClassName} pl-10`} placeholder={copy.security.searchPlaceholder} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        {contextSelect(copy.common.organization, "organization", organizationName)}
        {contextSelect(copy.common.accountType, "accountType", accountType)}
        {contextSelect(copy.security.mfaStatus, "primary", mfaLabel)}
        {contextSelect(copy.security.sessionLevel, "secondary", sessionLabel)}
      </GoldenFilterBlock>
      <AccountSectionTabs orgId={orgId} />
      {matches && <><MfaSecurityPanel rawUser={rawUser} refreshUser={refreshUser} showSummary={false} />
      <GoldenBlock icon={Globe2} title={copy.security.actions} subtitle={copy.security.actionsSubtitle}>
        <div className="flex flex-wrap gap-2"><Link href="/forgot-password" className={goldenSecondaryButtonClassName}>{copy.security.changePassword}</Link><button type="button" disabled={saving} onClick={() => void revokeOtherSessions()} className={goldenSecondaryButtonClassName}><Laptop className="h-4 w-4" />{saving ? copy.security.revoking : copy.security.revoke}</button></div>
        {rawUser?.last_sign_in_at && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{copy.security.lastSignIn} : {new Date(rawUser.last_sign_in_at).toLocaleString(locale)}</p>}
        {feedback && <p role="status" className="mt-3 text-xs font-bold text-indigo-700 dark:text-indigo-300">{feedback}</p>}
      </GoldenBlock>
      </>}
    </div>;
  }

  const cancel = () => {
    setLanguage(savedLanguage);
    setTimezone(savedTimezone);
    setDateFormat(savedDateFormat);
    setNumberFormat(savedNumberFormat);
    setNotificationsApp(savedNotificationsApp);
    setNotificationsEmail(savedNotificationsEmail);
    setDraftTheme(null);
    setFeedback("");
    setEditing(false);
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFeedback("");
    const response = await fetch("/api/account/profile", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "preferences", language, timezone, dateFormat, numberFormat, notificationsApp, notificationsEmail }),
    });
    if (response.ok) {
      setTheme(selectedTheme);
      setDraftTheme(null);
      await refreshUser();
      setFeedback(copy.preferences.saved);
      setEditing(false);
    } else {
      setFeedback(copy.preferences.saveFailed);
    }
    setSaving(false);
  };

  const matches = matchesSearch(organizationName, accountType, savedLanguage, savedTimezone, savedDateFormat, savedNumberFormat, theme, savedNotificationsApp ? copy.preferences.applicationNotifications : copy.common.inactive, copy.preferences.title) && commonMatches && (!context.primary || context.primary === savedLanguage) && (!context.secondary || context.secondary === theme);
  return <div className="space-y-4">
    <GoldenHeader title={copy.preferences.title} subtitle={copy.preferences.subtitle} helpAction={<> {<PageHelp title={copy.preferences.title} content={preferencesHelp} />} </>}  />
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <GoldenKpi icon={Languages} label={copy.preferences.language} value={savedLanguage} description={copy.preferences.authPreference} tone="indigo" />
      <GoldenKpi icon={MapPin} label={copy.preferences.timezone} value={savedTimezone} description={copy.preferences.authPreference} tone="emerald" />
      <GoldenKpi icon={theme === "dark" ? Moon : Sun} label={copy.preferences.theme} value={userSettingsThemeLabel(theme,shellLanguage)} description={copy.preferences.localPreference} tone="amber" />
      <GoldenKpi icon={Building2} label={copy.preferences.notifications} value={savedNotificationsApp || savedNotificationsEmail ? copy.common.active : copy.common.inactive} description={`${savedNotificationsApp ? copy.preferences.channels.application : ""}${savedNotificationsApp && savedNotificationsEmail ? " + " : ""}${savedNotificationsEmail ? copy.preferences.channels.email : ""}` || copy.preferences.channels.none} tone="rose" />
    </section>
    <GoldenFilterBlock resultCount={matches ? 1 : 0} totalCount={1} active={filtersActive} onReset={resetFilters} subtitle={copy.preferences.filterSubtitle}>
      <label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" /><input aria-label={copy.preferences.searchAria} className={`${goldenInputClassName} pl-10`} placeholder={copy.preferences.searchPlaceholder} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      {contextSelect(copy.common.organization, "organization", organizationName)}
      {contextSelect(copy.common.accountType, "accountType", accountType)}
      {contextSelect(copy.preferences.language, "primary", savedLanguage)}
      {contextSelect(copy.preferences.theme, "secondary", theme)}
    </GoldenFilterBlock>
    <AccountSectionTabs orgId={orgId} />
    {matches && !editing && <GoldenBlock icon={Languages} title={copy.preferences.activeTitle} subtitle={copy.preferences.activeSubtitle} right={<button type="button" onClick={() => setEditing(true)} className={goldenSecondaryButtonClassName}><Pencil className="h-4 w-4" />{copy.common.edit}</button>}><dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><div><dt className="text-xs font-bold text-slate-500">{copy.preferences.language}</dt><dd className="mt-1 font-semibold dark:text-white">{savedLanguage}</dd></div><div><dt className="text-xs font-bold text-slate-500">{copy.preferences.timezoneShort}</dt><dd className="mt-1 font-semibold dark:text-white">{savedTimezone}</dd></div><div><dt className="text-xs font-bold text-slate-500">{copy.preferences.dateFormat}</dt><dd className="mt-1 font-semibold dark:text-white">{savedDateFormat}</dd></div><div><dt className="text-xs font-bold text-slate-500">{copy.preferences.numberFormat}</dt><dd className="mt-1 font-semibold dark:text-white">{savedNumberFormat}</dd></div><div><dt className="text-xs font-bold text-slate-500">{copy.preferences.theme}</dt><dd className="mt-1 font-semibold dark:text-white">{userSettingsThemeLabel(theme,shellLanguage)}</dd></div><div><dt className="text-xs font-bold text-slate-500">{copy.preferences.applicationNotifications}</dt><dd className="mt-1 font-semibold dark:text-white">{savedNotificationsApp ? copy.common.active : copy.common.inactive}</dd></div><div><dt className="text-xs font-bold text-slate-500">{copy.preferences.emailNotifications}</dt><dd className="mt-1 font-semibold dark:text-white">{savedNotificationsEmail ? copy.common.active : copy.common.inactive}</dd></div></dl>{feedback && <p role="status" className="mt-3 text-xs font-bold text-emerald-700 dark:text-emerald-300">{feedback}</p>}</GoldenBlock>}
    {matches && editing && <form onSubmit={save} className="space-y-4">
      <GoldenFormSection title={copy.preferences.regionalization}>
        <label className="space-y-1.5"><span className="flex items-center gap-2 text-xs font-black text-slate-700 dark:text-slate-200"><Languages className="h-4 w-4" />{copy.preferences.language}</span><select value={language} onChange={(event) => setLanguage(event.target.value)} className={goldenInputClassName}><option value="fr-FR">Français</option><option value="en-US">English</option></select></label>
        <label className="space-y-1.5"><span className="flex items-center gap-2 text-xs font-black text-slate-700 dark:text-slate-200"><MapPin className="h-4 w-4" />{copy.preferences.timezone}</span><input value={timezone} onChange={(event) => setTimezone(event.target.value)} className={goldenInputClassName} /></label>
        <label className="space-y-1.5"><span className="text-xs font-black text-slate-700 dark:text-slate-200">{copy.preferences.dateFormat}</span><select value={dateFormat} onChange={(event) => setDateFormat(event.target.value)} className={goldenInputClassName}><option value="dd/MM/yyyy">DD/MM/YYYY</option><option value="MM/dd/yyyy">MM/DD/YYYY</option><option value="yyyy-MM-dd">YYYY-MM-DD</option></select></label>
        <label className="space-y-1.5"><span className="text-xs font-black text-slate-700 dark:text-slate-200">{copy.preferences.numberFormat}</span><select value={numberFormat} onChange={(event) => setNumberFormat(event.target.value)} className={goldenInputClassName}><option value="fr-FR">{copy.preferences.frenchNumber}</option><option value="en-US">{copy.preferences.englishNumber}</option></select></label>
      </GoldenFormSection>
      <GoldenFormSection title={copy.preferences.appearance}>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={selectedTheme === "light"} onClick={() => setDraftTheme("light")} className={selectedTheme === "light" ? goldenPrimaryButtonClassName : goldenSecondaryButtonClassName}><Sun className="h-4 w-4" />{copy.preferences.light}</button>
          <button type="button" aria-pressed={selectedTheme === "dark"} onClick={() => setDraftTheme("dark")} className={selectedTheme === "dark" ? goldenPrimaryButtonClassName : goldenSecondaryButtonClassName}><Moon className="h-4 w-4" />{copy.preferences.dark}</button>
        </div>
      </GoldenFormSection>
      <GoldenFormSection title={copy.preferences.notifications} description={copy.preferences.notificationsDescription}>
        <label className="flex items-center gap-3 text-sm font-semibold text-slate-700 dark:text-slate-200"><input type="checkbox" checked={notificationsApp} onChange={(event) => setNotificationsApp(event.target.checked)} />{copy.preferences.inApp}</label>
        <label className="flex items-center gap-3 text-sm font-semibold text-slate-700 dark:text-slate-200"><input type="checkbox" checked={notificationsEmail} onChange={(event) => setNotificationsEmail(event.target.checked)} />{copy.preferences.byEmail}</label>
      </GoldenFormSection>
      {feedback && <p role="status" className="text-xs font-bold text-indigo-700 dark:text-indigo-300">{feedback}</p>}
      <footer className="flex justify-end gap-2">
        <button type="button" onClick={cancel} className={goldenSecondaryButtonClassName}><X className="h-4 w-4" />{copy.common.cancel}</button>
        <button type="submit" disabled={saving} className={goldenPrimaryButtonClassName}><Save className="h-4 w-4" />{saving ? copy.common.saving : copy.common.save}</button>
      </footer>
    </form>}
  </div>;
}
