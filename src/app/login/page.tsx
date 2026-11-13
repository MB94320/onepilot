"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { createClient } from "@/lib/supabase/client";
import AuthBrandFrame from "@/components/auth/AuthBrandFrame";
import MfaChallengeForm from "@/components/auth/MfaChallengeForm";
import { goldenInputClassName, goldenPrimaryButtonClassName } from "@/components/golden/GoldenPage";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  useEffect(() => {
    let active = true;
    async function resumeMfa() {
      const client = createClient();
      const user = await client.auth.getUser();
      if (!active || !user.data.user) return;
      const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assurance.error || !assurance.data) throw new Error("Assurance unavailable");
      if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2") {
        const factors = await client.auth.mfa.listFactors();
        const factor = factors.data?.totp.find(item => item.status === "verified");
        if (active) {
          if (factors.error || !factor) setError("Votre facteur n’est pas disponible. Utilisez la récupération sécurisée de votre compte ; aucun facteur ne sera supprimé automatiquement.");
          else setFactorId(factor.id);
        }
      }
    }
    void resumeMfa().catch(() => { if (active) setError("La vérification de sécurité est indisponible. Réessayez."); });
    return () => { active = false; };
  }, []);
  async function resolveDestination() {
    const client = createClient();
    const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance.error || !assurance.data) throw new Error("Assurance unavailable");
    if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2") {
      const factors = await client.auth.mfa.listFactors();
      const factor = factors.data?.totp.find(item => item.status === "verified");
      if (factors.error || !factor) { setError("Votre facteur n’est pas disponible. Utilisez la récupération sécurisée du compte."); return; }
      setFactorId(factor.id);
      return;
    }
    router.replace("/"); router.refresh();
  }
  async function verifyMfa(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!factorId || loading) return;
    setLoading(true); setError("");
    try {
      const result = await createClient().auth.mfa.challengeAndVerify({ factorId, code });
      if (result.error) { setError("Code d’authentification incorrect ou expiré. Réessayez."); return; }
      await resolveDestination();
    } catch { setError("La vérification de sécurité est indisponible. Réessayez."); }
    finally { setLoading(false); }
  }
  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const result = await login(email.trim(), password);
      if (result.error) setError("Connexion impossible. Vérifiez vos identifiants et réessayez.");
      else await resolveDestination();
    } catch {
      setError("Le service de connexion est indisponible. Réessayez dans un instant.");
    } finally { setLoading(false); }
  }
  return <AuthBrandFrame title={factorId ? "Vérification en deux étapes" : "Connexion sécurisée"} subtitle={factorId ? "Confirmez votre identité pour accéder à votre espace." : "Connectez-vous à votre espace professionnel."}>
    {factorId ? <MfaChallengeForm code={code} onCodeChange={setCode} onSubmit={verifyMfa} loading={loading} error={error} onRecoveryRequired={() => router.push("/auth/recovery")} /> : <form method="post" onSubmit={handleLogin} aria-busy={loading} className="space-y-5">
      <div><label htmlFor="login-email" className="mb-2 block text-xs font-bold text-slate-700 dark:text-slate-200">Adresse e-mail professionnelle</label><div className="relative"><Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" /><input id="login-email" name="email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nom@entreprise.fr" className={`${goldenInputClassName} pl-10`} /></div></div>
      <div><div className="mb-2 flex items-center justify-between gap-3"><label htmlFor="login-password" className="text-xs font-bold text-slate-700 dark:text-slate-200">Mot de passe</label><Link href="/forgot-password" className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300">Mot de passe oublié ?</Link></div><div className="relative"><LockKeyhole className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" /><input id="login-password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} aria-describedby={error ? "login-error" : undefined} className={`${goldenInputClassName} pl-10 pr-12`} /><button type="button" aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"} aria-pressed={visible} onClick={() => setVisible((value) => !value)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-slate-500 focus-visible:ring-2 focus-visible:ring-indigo-500">{visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></div>
      {error && <p id="login-error" role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
      <button type="submit" disabled={loading} className={`${goldenPrimaryButtonClassName} h-11 w-full disabled:cursor-wait disabled:opacity-60`}>{loading ? <><LoaderCircle className="h-4 w-4 animate-spin" />Connexion en cours…</> : <>Se connecter<ArrowRight className="h-4 w-4" /></>}</button>
      <p className="text-center text-xs leading-5 text-slate-600 dark:text-slate-300">Votre accès à chaque organisation dépend des droits de votre compte.</p>
    </form>}
  </AuthBrandFrame>;
}
