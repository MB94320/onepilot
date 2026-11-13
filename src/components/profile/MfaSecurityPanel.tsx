"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { KeyRound, Laptop, LockKeyhole, ShieldCheck, Trash2 } from "lucide-react";

import { GoldenBlock, goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import {P6Button,P6CoverageNotice,P6EmptyState,P6KpiCard,P6KpiGrid,P6Loading} from "@/components/p6/P6Primitives";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {formatP6Date} from "@/lib/p6-ui/formatters";
import {ownMfaOverviewKey,securityPresentation} from "@/lib/profile/settingsSecurity";
import {getMfaSecurityCopy,localizedMfaFailure} from "./mfaSecurityCopy";
import { createClient } from "@/lib/supabase/client";
import {
  beginTotpEnrollment,
  loadMfaOverview,
  removeMfaFactor,
  renewTotpChallenge,
  verifyTotpEnrollment,
  type MfaApi,
  type MfaFactor,
  type TotpEnrollment,
} from "@/lib/auth/mfaFlow";

export default function MfaSecurityPanel({ rawUser, refreshUser, showSummary = true, isLoadingAuth = false }: Readonly<{
  rawUser: User | null; refreshUser: () => Promise<void>; showSummary?: boolean; isLoadingAuth?: boolean;
}>) {
  const language=useP6SelectorLanguage();
  const locale=language==="EN"?"en":"fr";
  const copy=getMfaSecurityCopy(language);
  const supabase = useMemo(() => createClient(), []);
  const mfaApi = supabase.auth.mfa as MfaApi;
  const queryClient = useQueryClient();
  const queryKey = ownMfaOverviewKey(rawUser?.id);
  const mfa = useQuery({ queryKey, enabled: Boolean(rawUser) && !isLoadingAuth, queryFn: () => loadMfaOverview(mfaApi), retry:false, refetchOnMount:false });
  const [enrollment, setEnrollment] = useState<TotpEnrollment | null>(null);
  const [code, setCode] = useState("");
  const [busyAction, setBusyAction] = useState<"enroll" | "verify" | "challenge" | "remove" | null>(null);
  const [pendingRemovalId, setPendingRemovalId] = useState<string | null>(null);
  const [error, setError] = useState<{cause:unknown} | null>(null);
  const [notice, setNotice] = useState<"scan"|"renewed"|"activated"|"removed"|null>(null);

  const refreshOverview = async () => {
    await queryClient.invalidateQueries({ queryKey });
    await refreshUser();
  };

  const startEnrollment = async () => {
    setBusyAction("enroll"); setError(null); setNotice(null);
    try {
      const nextEnrollment = await beginTotpEnrollment(mfaApi);
      setEnrollment(nextEnrollment);
      setCode("");
      setNotice("scan");
    } catch (caught) { setError({cause:caught}); await refreshOverview(); }
    finally { setBusyAction(null); }
  };

  const renewChallenge = async () => {
    if (!enrollment) return;
    setBusyAction("challenge"); setError(null); setNotice(null);
    try {
      setEnrollment(await renewTotpChallenge(mfaApi, enrollment));
      setCode("");
      setNotice("renewed");
    } catch (caught) { setError({cause:caught}); }
    finally { setBusyAction(null); }
  };

  const verifyCode = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!enrollment) return;
    setBusyAction("verify"); setError(null); setNotice(null);
    try {
      await verifyTotpEnrollment(mfaApi, enrollment, code);
      setEnrollment(null); setCode("");
      await refreshOverview();
      setNotice("activated");
    } catch (caught) { setError({cause:caught}); }
    finally { setBusyAction(null); }
  };

  const removeFactor = async (factor: MfaFactor) => {
    setBusyAction("remove"); setError(null); setNotice(null);
    try {
      await removeMfaFactor(mfaApi, factor.id);
      setPendingRemovalId(null);
      if (enrollment?.factorId === factor.id) { setEnrollment(null); setCode(""); }
      await refreshOverview();
      setNotice("removed");
    } catch (caught) { setError({cause:caught}); }
    finally { setBusyAction(null); }
  };

  const verified = mfa.isError ? [] : mfa.data?.verifiedFactors ?? [];
  const unverified = mfa.isError ? [] : mfa.data?.unverifiedFactors ?? [];
  const currentLevel = mfa.isError ? null : mfa.data?.currentLevel;
  const assurance = currentLevel === "aal2" ? copy.aal2 : currentLevel === "aal1" ? copy.aal1 : copy.unavailable;
  const reading=securityPresentation({signedIn:Boolean(rawUser),loading:isLoadingAuth||Boolean(rawUser)&&mfa.isPending,failed:mfa.isError,overview:mfa.data});
  if(reading.state==='loading') return <P6Loading label={copy.checking}/>;
  if(reading.state==='signIn') return <P6EmptyState title={copy.signedOut}/>;

  return <>
    {showSummary && <P6KpiGrid>
      <P6KpiCard icon={ShieldCheck} label={copy.email} value={rawUser?.email_confirmed_at?copy.yes:copy.verifyEmail} tone={rawUser?.email_confirmed_at?'success':'warning'}/>
      <P6KpiCard icon={LockKeyhole} label={copy.mfa} value={reading.mfa==='verified'?copy.active:reading.mfa==='unconfigured'?copy.none:copy.unavailable}/>
      <P6KpiCard icon={KeyRound} label={copy.level} value={reading.assurance==='AAL2'?copy.aal2:reading.assurance==='AAL1'?copy.aal1:copy.unavailable}/>
      <P6KpiCard icon={Laptop} label={copy.sessions} value={reading.assurance?copy.currentSession:copy.unavailable}/>
    </P6KpiGrid>}

    <GoldenBlock icon={LockKeyhole} title={copy.title} subtitle={copy.subtitle}>
      <div className="space-y-4">
        <Link href="/auth/recovery/codes" className="text-sm font-semibold underline">{copy.recovery}</Link>
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">{localizedMfaFailure(error.cause,language)}</p>}
        {notice && <p aria-live="polite" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{copy[notice]}</p>}

        {mfa.error && <P6CoverageNotice title={copy.unavailable} tone="warning" action={<P6Button onClick={()=>void mfa.refetch()}>{copy.retry}</P6Button>}>{copy.readFailed}</P6CoverageNotice>}

        {!mfa.isPending && !mfa.error && verified.length === 0 && !enrollment && <div className="flex flex-col gap-3 rounded-xl border border-dashed border-slate-300 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700"><div><p className="text-sm font-black text-slate-900 dark:text-white">{copy.improve}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{copy.app}</p></div><button type="button" onClick={() => void startEnrollment()} disabled={busyAction !== null || unverified.length > 0} className={`${goldenPrimaryButtonClassName} disabled:cursor-not-allowed disabled:opacity-50`}>{busyAction === "enroll" ? copy.preparing : copy.configure}</button></div>}

        {unverified.length > 0 && !enrollment && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/30"><p className="text-sm font-black text-amber-900 dark:text-amber-200">{copy.incomplete}</p><p className="mt-1 text-xs text-amber-800 dark:text-amber-300">{copy.incompleteDetail}</p>{unverified.map((factor) => pendingRemovalId === factor.id ? <div key={factor.id} className="mt-3 flex flex-wrap items-center gap-2"><span className="text-xs font-semibold text-amber-900 dark:text-amber-200">{copy.confirmIncomplete}</span><button type="button" onClick={() => void removeFactor(factor)} disabled={busyAction !== null} className={goldenPrimaryButtonClassName}>{copy.confirmRemove}</button><button type="button" onClick={() => setPendingRemovalId(null)} disabled={busyAction !== null} className={goldenSecondaryButtonClassName}>{copy.cancel}</button></div> : <button key={factor.id} type="button" onClick={() => setPendingRemovalId(factor.id)} disabled={busyAction !== null} className={`${goldenSecondaryButtonClassName} mt-3`}><Trash2 className="h-4 w-4" />{copy.removeIncomplete}</button>)}</div>}

        {enrollment && <div className="grid gap-5 lg:grid-cols-[15rem_1fr]">
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-4 shadow-inner dark:border-slate-700">
            {/* Supabase Auth returns a one-time SVG data URI; rendering it directly avoids parsing or reconstructing the TOTP payload. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={enrollment.qrCode} alt={copy.qr} width={224} height={224} className="h-auto w-full max-w-56" />
          </div>
          <form onSubmit={verifyCode} className="space-y-3">
            <div><h3 className="text-sm font-black text-slate-950 dark:text-white">{copy.verifyApp}</h3><ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-300">{copy.steps.map(step=><li key={step}>{step}</li>)}</ol></div>
            <details className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700"><summary className="cursor-pointer font-black text-slate-800 dark:text-slate-200">{copy.manualKey}</summary><p className="mt-2 text-slate-500 dark:text-slate-400">{copy.manualHelp}</p><code className="mt-2 block break-all rounded-lg bg-slate-100 p-2 font-mono text-slate-900 dark:bg-slate-950 dark:text-slate-100">{enrollment.secret}</code></details>
            <label className="block space-y-1.5"><span className="text-xs font-black text-slate-700 dark:text-slate-200">{copy.code}</span><input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required aria-describedby="mfa-code-help" className={`${goldenInputClassName} max-w-xs font-mono tracking-[0.35em]`} placeholder="000000" /><span id="mfa-code-help" className="block text-[11px] text-slate-500">{copy.codeHelp}</span></label>
            <div className="flex flex-wrap gap-2"><button type="submit" disabled={busyAction !== null || code.length !== 6} className={`${goldenPrimaryButtonClassName} disabled:cursor-not-allowed disabled:opacity-50`}>{busyAction === "verify" ? copy.checking : copy.verify}</button><button type="button" onClick={() => void renewChallenge()} disabled={busyAction !== null} className={goldenSecondaryButtonClassName}>{busyAction === "challenge" ? copy.renewing : copy.renew}</button></div>
          </form>
        </div>}

        {verified.length > 0 && <div className="space-y-3"><div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900 dark:bg-emerald-950/30"><p className="text-sm font-black text-emerald-900 dark:text-emerald-200">{copy.active}</p><p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">{copy.currentLevel} · {currentLevel === "aal1" ? copy.aal1Action : assurance}</p></div>{verified.map((factor) => <div key={factor.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700"><div><p className="text-sm font-black text-slate-900 dark:text-white">{factor.friendly_name || (factor.factor_type === "totp" ? copy.authenticator : copy.factor)}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{factor.factor_type.toUpperCase()} · {copy.verifiedOn} {formatP6Date(factor.created_at,{locale})}</p></div>{pendingRemovalId === factor.id ? <div className="flex flex-wrap gap-2"><button type="button" onClick={() => void removeFactor(factor)} disabled={busyAction !== null} className={goldenPrimaryButtonClassName}>{copy.confirmRemove}</button><button type="button" onClick={() => setPendingRemovalId(null)} disabled={busyAction !== null} className={goldenSecondaryButtonClassName}>{copy.cancel}</button></div> : <button type="button" onClick={() => setPendingRemovalId(factor.id)} disabled={busyAction !== null} className={goldenSecondaryButtonClassName}><Trash2 className="h-4 w-4" />{copy.remove}</button>}</div>)}</div>}

        <p className="text-xs text-slate-500 dark:text-slate-400">{copy.secret}</p>
      </div>
    </GoldenBlock>
  </>;
}
