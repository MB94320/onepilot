"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import AuthBrandFrame from "@/components/auth/AuthBrandFrame";
import { goldenInputClassName, goldenPrimaryButtonClassName } from "@/components/golden/GoldenPage";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true); setMessage("");
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/auth/callback?intent=recovery` });
      setMessage(error ? "Le service est indisponible. Veuillez réessayer plus tard." : "Si cette adresse correspond à un compte, un lien de récupération vous sera envoyé.");
    } catch { setMessage("Le service est indisponible. Veuillez réessayer plus tard."); }
    finally { setBusy(false); }
  }
  return <AuthBrandFrame title="Retrouver votre accès" subtitle="Recevez un lien sécurisé pour choisir un nouveau mot de passe."><form onSubmit={submit} className="space-y-4"><label htmlFor="recovery-email" className="block text-xs font-bold text-slate-700 dark:text-slate-200">Adresse e-mail</label><input id="recovery-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className={goldenInputClassName} /><button disabled={busy} className={`${goldenPrimaryButtonClassName} w-full disabled:opacity-60`}>{busy ? "Envoi en cours…" : "Envoyer le lien"}</button>{message && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{message}</p>}<Link href="/login" className="block text-center text-xs font-bold text-indigo-600 dark:text-indigo-300">Retour à la connexion</Link></form></AuthBrandFrame>;
}
