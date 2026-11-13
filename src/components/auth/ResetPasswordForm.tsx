"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import AuthBrandFrame from "@/components/auth/AuthBrandFrame";
import { goldenInputClassName, goldenPrimaryButtonClassName } from "@/components/golden/GoldenPage";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) { setError("Les mots de passe ne correspondent pas."); return; }
    if (busy) return;
    setBusy(true); setError("");
    try {
      const { error: result } = await createClient().auth.updateUser({ password });
      if (result) setError("Le changement n’a pas abouti. Vérifiez le lien et réessayez.");
      else { setPassword(""); setConfirmation(""); setSaved(true); }
    } catch { setError("Le service est indisponible."); }
    finally { setBusy(false); }
  }
  return <AuthBrandFrame title="Nouveau mot de passe" subtitle="Choisissez une phrase de passe unique d’au moins 12 caractères.">{saved ? <div role="status"><p className="text-sm text-emerald-700 dark:text-emerald-300">Votre mot de passe a été mis à jour.</p><Link href="/" className="mt-4 inline-block text-sm font-bold text-indigo-600 dark:text-indigo-300">Revenir à ONEPILOT</Link></div> : <form onSubmit={submit} className="space-y-4"><label className="block space-y-2 text-xs font-bold text-slate-700 dark:text-slate-200">Nouveau mot de passe<input type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(event) => setPassword(event.target.value)} className={goldenInputClassName} /></label><label className="block space-y-2 text-xs font-bold text-slate-700 dark:text-slate-200">Confirmer le mot de passe<input type="password" autoComplete="new-password" minLength={12} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className={goldenInputClassName} /></label>{error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{error}</p>}<button disabled={busy} className={`${goldenPrimaryButtonClassName} w-full disabled:opacity-60`}>{busy ? "Enregistrement…" : "Enregistrer le mot de passe"}</button></form>}</AuthBrandFrame>;
}
