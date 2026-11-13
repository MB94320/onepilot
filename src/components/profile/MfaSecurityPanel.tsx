"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { KeyRound, Laptop, LockKeyhole, ShieldCheck, Trash2 } from "lucide-react";

import { GoldenBlock, goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { createClient } from "@/lib/supabase/client";
import {
  beginTotpEnrollment,
  loadMfaOverview,
  mfaErrorMessage,
  removeMfaFactor,
  renewTotpChallenge,
  verifyTotpEnrollment,
  type MfaApi,
  type MfaFactor,
  type TotpEnrollment,
} from "@/lib/auth/mfaFlow";

function factorLabel(factor: MfaFactor) {
  return factor.friendly_name || (factor.factor_type === "totp" ? "Application d’authentification" : "Facteur MFA");
}

function factorDate(factor: MfaFactor) {
  return new Date(factor.created_at).toLocaleDateString("fr-FR");
}

export default function MfaSecurityPanel({ rawUser, refreshUser, showSummary = true }: Readonly<{ rawUser: User | null; refreshUser: () => Promise<void>; showSummary?: boolean }>) {
  const supabase = useMemo(() => createClient(), []);
  const mfaApi = supabase.auth.mfa as MfaApi;
  const queryClient = useQueryClient();
  const queryKey = ["own-mfa-overview", rawUser?.id] as const;
  const mfa = useQuery({ queryKey, enabled: Boolean(rawUser), queryFn: () => loadMfaOverview(mfaApi) });
  const [enrollment, setEnrollment] = useState<TotpEnrollment | null>(null);
  const [code, setCode] = useState("");
  const [busyAction, setBusyAction] = useState<"enroll" | "verify" | "challenge" | "remove" | null>(null);
  const [pendingRemovalId, setPendingRemovalId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
      setNotice("Scannez ce QR code avec votre application d’authentification, puis saisissez le code à 6 chiffres.");
    } catch (caught) { setError(mfaErrorMessage(caught)); await refreshOverview(); }
    finally { setBusyAction(null); }
  };

  const renewChallenge = async () => {
    if (!enrollment) return;
    setBusyAction("challenge"); setError(null); setNotice(null);
    try {
      setEnrollment(await renewTotpChallenge(mfaApi, enrollment));
      setCode("");
      setNotice("Nouveau défi créé. Utilisez un code récent de votre application.");
    } catch (caught) { setError(mfaErrorMessage(caught)); }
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
      setNotice("MFA activé. Cette session est maintenant vérifiée au niveau AAL2.");
    } catch (caught) { setError(mfaErrorMessage(caught)); }
    finally { setBusyAction(null); }
  };

  const removeFactor = async (factor: MfaFactor) => {
    setBusyAction("remove"); setError(null); setNotice(null);
    try {
      await removeMfaFactor(mfaApi, factor.id);
      setPendingRemovalId(null);
      if (enrollment?.factorId === factor.id) { setEnrollment(null); setCode(""); }
      await refreshOverview();
      setNotice("Le facteur MFA a été retiré du compte.");
    } catch (caught) { setError(mfaErrorMessage(caught)); }
    finally { setBusyAction(null); }
  };

  const verified = mfa.data?.verifiedFactors ?? [];
  const unverified = mfa.data?.unverifiedFactors ?? [];
  const currentLevel = mfa.data?.currentLevel;

  return <>
    {showSummary && <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <GoldenBlock icon={ShieldCheck} title="E-mail vérifié"><p className="text-sm font-black text-slate-950 dark:text-white">{rawUser?.email_confirmed_at ? "Oui" : "À vérifier"}</p></GoldenBlock>
      <GoldenBlock icon={LockKeyhole} title="MFA"><p className="text-sm font-black text-slate-950 dark:text-white">{mfa.isPending ? "Vérification…" : mfa.error ? "État indisponible" : verified.length > 0 ? "MFA actif" : "Aucun facteur vérifié"}</p></GoldenBlock>
      <GoldenBlock icon={KeyRound} title="Niveau de session"><p className="text-sm font-black text-slate-950 dark:text-white">{mfa.isPending ? "Vérification…" : currentLevel === "aal2" ? "AAL2 vérifié" : "AAL1"}</p></GoldenBlock>
      <GoldenBlock icon={Laptop} title="Sessions"><p className="text-sm font-black text-slate-950 dark:text-white">Session active courante</p></GoldenBlock>
    </section>}

    <GoldenBlock icon={LockKeyhole} title="Authentification multifacteur" subtitle="Le facteur TOTP et la session sont gérés exclusivement par Supabase Auth.">
      <div className="space-y-4">
        <Link href="/auth/recovery/codes" className="text-sm font-semibold underline">Préparer mes codes de secours à usage unique</Link>
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
        {notice && <p aria-live="polite" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{notice}</p>}

        {mfa.error && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200"><span>Impossible de lire l’état MFA. Vérifiez la session et le réseau.</span><button type="button" onClick={() => void mfa.refetch()} className={goldenSecondaryButtonClassName}>Réessayer</button></div>}

        {!mfa.isPending && !mfa.error && verified.length === 0 && !enrollment && <div className="flex flex-col gap-3 rounded-xl border border-dashed border-slate-300 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700"><div><p className="text-sm font-black text-slate-900 dark:text-white">Renforcez la sécurité de votre compte</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Utilisez une application compatible TOTP. ONEPILOT ne stocke jamais la clé secrète.</p></div><button type="button" onClick={() => void startEnrollment()} disabled={busyAction !== null || unverified.length > 0} className={`${goldenPrimaryButtonClassName} disabled:cursor-not-allowed disabled:opacity-50`}>{busyAction === "enroll" ? "Préparation…" : "Configurer l’authentification multifacteur"}</button></div>}

        {unverified.length > 0 && !enrollment && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/30"><p className="text-sm font-black text-amber-900 dark:text-amber-200">Configuration MFA incomplète</p><p className="mt-1 text-xs text-amber-800 dark:text-amber-300">Le QR secret n’est plus disponible après rechargement. Retirez ce facteur incomplet avant de recommencer.</p>{unverified.map((factor) => pendingRemovalId === factor.id ? <div key={factor.id} className="mt-3 flex flex-wrap items-center gap-2"><span className="text-xs font-semibold text-amber-900 dark:text-amber-200">Confirmer le retrait de cette configuration incomplète ?</span><button type="button" onClick={() => void removeFactor(factor)} disabled={busyAction !== null} className={goldenPrimaryButtonClassName}>Confirmer le retrait</button><button type="button" onClick={() => setPendingRemovalId(null)} disabled={busyAction !== null} className={goldenSecondaryButtonClassName}>Annuler</button></div> : <button key={factor.id} type="button" onClick={() => setPendingRemovalId(factor.id)} disabled={busyAction !== null} className={`${goldenSecondaryButtonClassName} mt-3`}><Trash2 className="h-4 w-4" />Retirer la configuration incomplète</button>)}</div>}

        {enrollment && <div className="grid gap-5 lg:grid-cols-[15rem_1fr]">
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-4 shadow-inner dark:border-slate-700">
            {/* Supabase Auth returns a one-time SVG data URI; rendering it directly avoids parsing or reconstructing the TOTP payload. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={enrollment.qrCode} alt="QR code d’activation MFA TOTP" width={224} height={224} className="h-auto w-full max-w-56" />
          </div>
          <form onSubmit={verifyCode} className="space-y-3">
            <div><h3 className="text-sm font-black text-slate-950 dark:text-white">Vérifier l’application d’authentification</h3><ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-300"><li>Scannez le QR code.</li><li>Saisissez le code à 6 chiffres généré par l’application.</li><li>Validez pour obtenir une session AAL2.</li></ol></div>
            <details className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700"><summary className="cursor-pointer font-black text-slate-800 dark:text-slate-200">Afficher la clé de configuration manuelle</summary><p className="mt-2 text-slate-500 dark:text-slate-400">Réservée au cas où le QR code ne peut pas être scanné.</p><code className="mt-2 block break-all rounded-lg bg-slate-100 p-2 font-mono text-slate-900 dark:bg-slate-950 dark:text-slate-100">{enrollment.secret}</code></details>
            <label className="block space-y-1.5"><span className="text-xs font-black text-slate-700 dark:text-slate-200">Code d’authentification</span><input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required aria-describedby="mfa-code-help" className={`${goldenInputClassName} max-w-xs font-mono tracking-[0.35em]`} placeholder="000000" /><span id="mfa-code-help" className="block text-[11px] text-slate-500">Six chiffres, sans espace.</span></label>
            <div className="flex flex-wrap gap-2"><button type="submit" disabled={busyAction !== null || code.length !== 6} className={`${goldenPrimaryButtonClassName} disabled:cursor-not-allowed disabled:opacity-50`}>{busyAction === "verify" ? "Vérification…" : "Vérifier et activer"}</button><button type="button" onClick={() => void renewChallenge()} disabled={busyAction !== null} className={goldenSecondaryButtonClassName}>{busyAction === "challenge" ? "Renouvellement…" : "Générer un nouveau défi"}</button></div>
          </form>
        </div>}

        {verified.length > 0 && <div className="space-y-3"><div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900 dark:bg-emerald-950/30"><p className="text-sm font-black text-emerald-900 dark:text-emerald-200">MFA actif</p><p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">Niveau courant : {currentLevel === "aal2" ? "AAL2 vérifié" : "AAL1 — une nouvelle validation MFA sera demandée"}.</p></div>{verified.map((factor) => <div key={factor.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700"><div><p className="text-sm font-black text-slate-900 dark:text-white">{factorLabel(factor)}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">TOTP · vérifié · ajouté le {factorDate(factor)}</p></div>{pendingRemovalId === factor.id ? <div className="flex flex-wrap gap-2"><button type="button" onClick={() => void removeFactor(factor)} disabled={busyAction !== null} className={goldenPrimaryButtonClassName}>Confirmer le retrait</button><button type="button" onClick={() => setPendingRemovalId(null)} disabled={busyAction !== null} className={goldenSecondaryButtonClassName}>Annuler</button></div> : <button type="button" onClick={() => setPendingRemovalId(factor.id)} disabled={busyAction !== null} className={goldenSecondaryButtonClassName}><Trash2 className="h-4 w-4" />Retirer</button>}</div>)}</div>}

        <p className="text-xs text-slate-500 dark:text-slate-400">Aucun secret TOTP n’est envoyé aux tables applicatives, aux journaux ou à la documentation.</p>
      </div>
    </GoldenBlock>
  </>;
}
