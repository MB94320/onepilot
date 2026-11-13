"use client";
import type { FormEvent } from "react";
import { goldenInputClassName, goldenPrimaryButtonClassName } from "@/components/golden/GoldenPage";

/** TOTP only: no enrollment, factor reset or removal. */
export default function MfaChallengeForm({ code, onCodeChange, onSubmit, loading, error, onRecoveryRequired }: {
  code: string; onCodeChange: (code: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  loading: boolean; error: string; onRecoveryRequired: () => void;
}) {
  return <form method="post" onSubmit={onSubmit} aria-busy={loading} className="space-y-5">
    <p id="mfa-instruction" className="text-sm leading-6">Saisissez le code à 6 chiffres affiché dans votre application d’authentification.</p>
    <div><label className="mb-2 block text-xs font-bold" htmlFor="login-mfa">Code d’authentification</label><input id="login-mfa" name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoFocus value={code} onChange={event => onCodeChange(event.target.value)} aria-invalid={Boolean(error)} aria-describedby={`mfa-instruction mfa-help${error ? " login-mfa-error" : ""}`} className={goldenInputClassName} /></div>
    <p id="mfa-help" className="text-xs leading-5 text-slate-600 dark:text-slate-300">Vous trouverez ce code dans l’application d’authentification associée à votre compte.</p>
    {error && <p id="login-mfa-error" role="alert" className="text-sm text-rose-700 dark:text-rose-200">{error}</p>}
    <button type="submit" disabled={loading} className={`${goldenPrimaryButtonClassName} w-full`}>{loading ? "Vérification…" : "Vérifier le code"}</button>
    <button type="button" onClick={onRecoveryRequired} className="text-xs font-semibold text-indigo-700 underline dark:text-indigo-300">Je n’ai plus accès à mon application</button>
  </form>;
}
