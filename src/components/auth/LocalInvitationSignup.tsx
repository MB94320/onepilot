"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { createClient } from "@/lib/supabase/client";
import { demoInvitationSignupAvailable, invitationSignupCallback, invitationSignupDestination, localInvitationSignupEnabled, submitDemoInvitationSignup, syntheticInvitationEmail } from "@/lib/auth/invitationSignup";

import { ovhPublicDemoOrigin } from "@/lib/auth/ovhDemoDeployment";

const text = {
  FR: {
    open: "Créer mon compte de recette", close: "Revenir à la connexion", email: "Adresse e-mail de recette",
    password: "Mot de passe", submit: "Créer le compte", busy: "Création en cours…",
    confirmation: "Ouvrez le lien dans le message de confirmation pour retrouver votre invitation. Vous pourrez ensuite configurer le double facteur et communiquer votre référence de compte à votre administrateur.",
    unavailable: "La création est indisponible. Réessayez ou connectez-vous si vous avez déjà un compte.",
    invalidEmail: "Utilisez une adresse de recette @p6one.invalid.",
    admissionCode: "Code de création à usage unique",
    attached: "Connectez-vous avec votre nouveau compte, configurez le double facteur, puis communiquez votre référence de compte à votre administrateur pour le rattachement.",
    admissionUnavailable: "La création n’a pas pu être confirmée. Essayez de vous connecter avec le compte prévu ou demandez à votre administrateur de vérifier l’invitation.",
  },
  EN: {
    open: "Create my test account", close: "Back to sign-in", email: "Test email address",
    password: "Password", submit: "Create account", busy: "Creating account…",
    confirmation: "Open the confirmation link in your message to return to the invitation. Then set up two-factor authentication and share your account reference with your administrator.",
    unavailable: "Account creation is unavailable. Try again or sign in if you already have an account.",
    invalidEmail: "Use a @p6one.invalid test email address.",
    admissionCode: "One-time account creation code",
    attached: "Sign in with your new account, set up two-factor authentication, and share your account reference with your administrator to finish attachment.",
    admissionUnavailable: "Account creation could not be confirmed. Try signing in with the intended account or ask your administrator to check the invitation.",
  },
} as const;

const subscribe = () => () => {};
const serverSnapshot = () => null;
function browserDestination() {
  if (!localInvitationSignupEnabled(window.location.origin) && window.location.origin !== ovhPublicDemoOrigin) return null;
  const next = new URLSearchParams(window.location.search).getAll("next");
  return next.length === 1 ? invitationSignupDestination(next[0]) : null;
}

export default function LocalInvitationSignup() {
  const destination = useSyncExternalStore(subscribe, browserDestination, serverSnapshot);
  const labels = text[useP6SelectorLanguage() === "EN" ? "EN" : "FR"];
  const [availableDemoDestination, setAvailableDemoDestination] = useState<string | null>(null);
  useEffect(() => {
    if (!destination || window.location.origin !== ovhPublicDemoOrigin) return;
    const controller = new AbortController();
    void demoInvitationSignupAvailable(window.location.origin, controller.signal).then(available => {
      if (!controller.signal.aborted) setAvailableDemoDestination(available ? destination : null);
    });
    return () => controller.abort();
  }, [destination]);
  const demo = Boolean(destination && availableDemoDestination === destination);
  const [opened, setOpened] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<"invalidEmail" | "confirmation" | "unavailable" | "attached" | "admissionUnavailable" | null>(null);

  useEffect(() => {
    if (!demo) return;
    const clear = () => { setPassword(""); setCode(""); };
    window.addEventListener("pagehide", clear);
    return () => window.removeEventListener("pagehide", clear);
  }, [demo]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!destination || destination !== browserDestination() || submitting.current ||
      (!demo && !localInvitationSignupEnabled(window.location.origin))) return;
    const address = email.trim();
    if (!syntheticInvitationEmail(address)) { setNotice("invalidEmail"); return; }
    submitting.current = true;
    setBusy(true);
    setNotice(null);
    try {
      if (demo) {
        const result = await submitDemoInvitationSignup(window.location.origin, destination, { email: address, password, code });
        setNotice(result === "attachment_required" ? "attached" : "admissionUnavailable");
        return;
      }
      const client = createClient();
      const result = await client.auth.signUp({ email: address, password, options: {
        emailRedirectTo: invitationSignupCallback(window.location.origin, destination),
      } });
      if (result.data.session) await client.auth.signOut({ scope: "local" });
      setNotice(result.error || result.data.session || !result.data.user ? "unavailable" : "confirmation");
    } catch { setNotice(demo ? "admissionUnavailable" : "unavailable"); }
    finally { submitting.current = false; setPassword(""); setCode(""); setBusy(false); }
  }

  if (!destination || (!demo && !localInvitationSignupEnabled(window.location.origin))) return null;
  return <section className="mt-5 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700">
    <button type="button" className={goldenSecondaryButtonClassName} aria-expanded={opened}
      onClick={() => { setPassword(""); setCode(""); setNotice(null); setOpened(value => !value); }} disabled={busy}>
      {opened ? labels.close : labels.open}
    </button>
    {opened && <>
      {notice !== "confirmation" && notice !== "attached" && notice !== "admissionUnavailable" && <form method="post" onSubmit={submit} aria-busy={busy} className="space-y-3">
        <label className="block space-y-1 text-[13px] font-semibold">{labels.email}
          <input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className={goldenInputClassName}/>
        </label>
        <label className="block space-y-1 text-[13px] font-semibold">{labels.password}
          <input required type="password" autoComplete="new-password" minLength={demo ? 16 : 12} maxLength={demo ? 128 : undefined} value={password}
            onChange={event => setPassword(event.target.value)} className={goldenInputClassName}/>
        </label>
        {demo && <label className="block space-y-1 text-[13px] font-semibold">{labels.admissionCode}
          <input required type="password" autoComplete="off" spellCheck={false} minLength={64} maxLength={64}
            pattern="[0-9a-fA-F]{64}" value={code} onChange={event => setCode(event.target.value)} className={goldenInputClassName}/>
        </label>}
        <button type="submit" disabled={busy} className={`${goldenPrimaryButtonClassName} w-full`}>{busy ? labels.busy : labels.submit}</button>
      </form>}
      {notice && <p role={notice === "confirmation" || notice === "attached" ? "status" : "alert"} className="text-[13px]">{labels[notice]}</p>}
    </>}
  </section>;
}
