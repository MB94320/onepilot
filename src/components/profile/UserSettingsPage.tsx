"use client";

import { use, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Building2, Globe2, KeyRound, Languages, Laptop, MapPin, Moon, Pencil, Search, ShieldCheck, Sun, UserRound } from "lucide-react";

import AccountSectionTabs from "@/components/profile/AccountSectionTabs";
import {
  GoldenBlock,
  GoldenFilterBlock,
  GoldenFormSection,
  GoldenHeader,
  GoldenKpi,
  goldenInputClassName,
  goldenSecondaryButtonClassName,
} from "@/components/golden/GoldenPage";
import MfaSecurityPanel from "@/components/profile/MfaSecurityPanel";
import { P6Button, P6EmptyState, P6KpiCard, P6KpiGrid, P6PageHeader, P6PageShell, P6PropertyGrid } from "@/components/p6/P6Primitives";
import { P6FormFooter } from "@/components/p6/P6FormFooter";
import { useP6CanonicalDirtyGuard } from "@/components/p6/useP6DirtyGuard";
import PageHelp from "@/components/ui/PageHelp";
import { LANGUAGE_CHANGE_EVENT, LANGUAGE_STORAGE_KEY } from "@/config/translations";
import { useAuth } from "@/lib/AuthContext";
import { createClient } from "@/lib/supabase/client";
import { useThemePreference } from "@/lib/useThemePreference";
import {useShellLanguage} from '@/lib/p6-ui/shellCopy';
import { readSettingsPreferences, settingsPreferencesChange, type SettingsPreferences } from "@/lib/profile/settingsPreferences";
import {getUserSettingsCopy,userSettingsLanguageLabel,userSettingsLocale,userSettingsThemeLabel} from './UserSettingsCopy';

type SettingsMode = "preferences" | "security";

export default function UserSettingsPage({ params, mode }: Readonly<{ params: Promise<{ orgId: string }>; mode: SettingsMode }>) {
  const { orgId } = use(params);
  const shellLanguage=useShellLanguage(),copy=getUserSettingsCopy(shellLanguage),locale=userSettingsLocale(shellLanguage);
  const { rawUser, refreshUser, organization, isLoadingAuth } = useAuth();
  const [theme, setTheme, themeMode] = useThemePreference();
  const metadata = rawUser?.user_metadata ?? {};
  const saved = readSettingsPreferences(metadata, themeMode);
  const [preferencesEdit, setPreferencesEdit] = useState<{ saved: SettingsPreferences; draft: SettingsPreferences } | null>(null);
  const [preferenceResult, setPreferenceResult] = useState<"saved" | "savedWithoutLocalLanguage" | "failed" | "session" | null>(null);
  const preferenceFormId = useId();
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const change = preferencesEdit && settingsPreferencesChange(preferencesEdit.saved, preferencesEdit.draft);
  const { canDiscard, confirmation } = useP6CanonicalDirtyGuard(mode === "preferences" && Boolean(change?.dirty), mode === "preferences" && saving);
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
  const contextSelect = (label: string, key: keyof typeof context, option: string, optionLabel = option) => <label className="space-y-1"><span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{label}</span><select aria-label={label} className={goldenInputClassName} value={context[key]} onChange={(event) => setContext((current) => ({ ...current, [key]: event.target.value }))}><option value="">{copy.common.all}</option><option value={option}>{optionLabel}</option></select></label>;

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

  const details = copy.preferenceDetails;
  const languageLabel = userSettingsLanguageLabel(saved.language, shellLanguage);
  const themeLabel = userSettingsThemeLabel(saved.theme, shellLanguage);
  const numberFormatLabel = saved.numberFormat === "en-US" ? copy.preferences.englishNumber : copy.preferences.frenchNumber;
  const matches = matchesSearch(organizationName, accountType, languageLabel, saved.timezone, details.dateFormats[saved.dateFormat], numberFormatLabel, themeLabel,
    saved.notificationsApp ? copy.preferences.applicationNotifications : copy.common.inactive, copy.preferences.title) &&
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
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || !rawUser || !preferencesEdit || !change?.dirty || !change.valid) return;
    setSaving(true);
    setPreferenceResult(null);
    try {
      if (change.account) {
        const response = await fetch("/api/account/profile", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(change.account),
        });
        if (response.status === 401) {
          setPreferenceResult("session");
          return;
        }
        const result: unknown = await response.json().catch(() => null);
        if (!response.ok || !result || typeof result !== "object" || !("updated" in result) || result.updated !== true) {
          setPreferenceResult("failed");
          return;
        }
        await refreshUser();
      }
      if (preferencesEdit.draft.theme !== preferencesEdit.saved.theme) setTheme(preferencesEdit.draft.theme);
      if (change.account?.language) {
        const nextLanguage = change.account.language === "en-US" ? "EN" : "FR";
        try {
          localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
        } catch {
          setPreferenceResult("savedWithoutLocalLanguage");
          setPreferencesEdit(null);
          return;
        }
        document.documentElement.lang = nextLanguage.toLowerCase();
        window.dispatchEvent(new CustomEvent(LANGUAGE_CHANGE_EVENT, { detail: nextLanguage }));
      }
      setPreferenceResult("saved");
      setPreferencesEdit(null);
    } catch {
      setPreferenceResult("failed");
    } finally {
      setSaving(false);
    }
  };

  const draft = preferencesEdit?.draft;
  const failure = preferenceResult === "session" ? details.sessionExpired : preferenceResult === "failed" ? copy.preferences.saveFailed : null;
  const canView = Boolean(rawUser) && !isLoadingAuth;
  return <P6PageShell composition={{
    navigation: <AccountSectionTabs orgId={orgId} beforeNavigate={canDiscard} />,
    header: <P6PageHeader title={copy.preferences.title} description={copy.preferences.subtitle}
      helpAction={<PageHelp title={copy.preferences.title} content={preferencesHelp} />}
      primaryAction={canView && !draft ? <P6Button variant="primary" onClick={editPreferences}><Pencil aria-hidden className="h-4 w-4" />{copy.common.edit}</P6Button> : undefined} />,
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
        <P6FormFooter formId={preferenceFormId} onCancel={() => { void cancel(); }} busy={saving} disabled={!change.dirty || !change.valid} disabledReason={!change.valid ? details.invalidTimezone : undefined} />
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
      : matches ? <GoldenBlock icon={Languages} title={copy.preferences.activeTitle} subtitle={copy.preferences.activeSubtitle}>
          <P6PropertyGrid items={[
            { label: copy.preferences.language, value: languageLabel },
            { label: copy.preferences.timezone, value: saved.timezone },
            { label: copy.preferences.dateFormat, value: details.dateFormats[saved.dateFormat] },
            { label: copy.preferences.numberFormat, value: numberFormatLabel },
            { label: copy.preferences.theme, value: themeLabel },
            { label: copy.preferences.applicationNotifications, value: saved.notificationsApp ? copy.common.active : copy.common.inactive },
            { label: copy.preferences.emailNotifications, value: saved.notificationsEmail ? copy.common.active : copy.common.inactive },
          ]} />
        </GoldenBlock>
      : <P6EmptyState title={details.noMatches} description={details.noMatchesDetail} />}
    {preferenceResult === "saved" && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{copy.preferences.saved}</p>}
    {preferenceResult === "savedWithoutLocalLanguage" && <p role="status" className="text-sm text-amber-700 dark:text-amber-200">{details.savedWithoutLocalLanguage}</p>}
  </P6PageShell>;
}
