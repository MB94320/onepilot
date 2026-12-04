"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { createClient } from "@/lib/supabase/client";
import { invitationSignupCallback, invitationSignupDestination, localInvitationSignupEnabled, syntheticInvitationEmail } from "@/lib/auth/invitationSignup";

const text = {
  FR: {
    open: "Créer mon compte de recette", close: "Revenir à la connexion", email: "Adresse e-mail de recette",
    password: "Mot de passe", submit: "Créer le compte", busy: "Création en cours…",
    confirmation: "Ouvrez le lien dans le message de confirmation pour retrouver votre invitation. Vous pourrez ensuite configurer le double facteur et communiquer votre référence de compte à votre administrateur.",
    unavailable: "La création est indisponible. Réessayez ou connectez-vous si vous avez déjà un compte.",
    invalidEmail: "Utilisez une adresse de recette @p6one.invalid.",
  },
  EN: {
    open: "Create my test account", close: "Back to sign-in", email: "Test email address",
    password: "Password", submit: "Create account", busy: "Creating account…",
    confirmation: "Open the confirmation link in your message to return to the invitation. Then set up two-factor authentication and share your account reference with your administrator.",
    unavailable: "Account creation is unavailable. Try again or sign in if you already have an account.",
    invalidEmail: "Use a @p6one.invalid test email address.",
  },
} as const;

const subscribe = () => () => {};
const serverSnapshot = () => null;
function browserDestination() {
  if (!localInvitationSignupEnabled(window.location.origin)) return null;
  const next = new URLSearchParams(window.location.search).getAll("next");
  return next.length === 1 ? invitationSignupDestination(next[0]) : null;
}

export default function LocalInvitationSignup() {
  const destination = useSyncExternalStore(subscribe, browserDestination, serverSnapshot);
  const labels = text[useP6SelectorLanguage() === "EN" ? "EN" : "FR"];
  const [opened, setOpened] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<"invalidEmail" | "confirmation" | "unavailable" | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!destination || destination !== browserDestination() || busy) return;
    const address = email.trim();
    if (!syntheticInvitationEmail(address)) { setNotice("invalidEmail"); return; }
    setBusy(true);
    setNotice(null);
    try {
      const client = createClient();
      const result = await client.auth.signUp({ email: address, password, options: {
        emailRedirectTo: invitationSignupCallback(window.location.origin, destination),
      } });
      if (result.data.session) await client.auth.signOut({ scope: "local" });
      setNotice(result.error || result.data.session || !result.data.user ? "unavailable" : "confirmation");
    } catch { setNotice("unavailable"); }
    finally { setPassword(""); setBusy(false); }
  }

  if (!destination) return null;
  return <section className="mt-5 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700">
    <button type="button" className={goldenSecondaryButtonClassName} aria-expanded={opened}
      onClick={() => { setPassword(""); setNotice(null); setOpened(value => !value); }} disabled={busy}>
      {opened ? labels.close : labels.open}
    </button>
    {opened && <>
      {notice !== "confirmation" && <form method="post" onSubmit={submit} aria-busy={busy} className="space-y-3">
        <label className="block space-y-1 text-[13px] font-semibold">{labels.email}
          <input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className={goldenInputClassName}/>
        </label>
        <label className="block space-y-1 text-[13px] font-semibold">{labels.password}
          <input required type="password" autoComplete="new-password" minLength={12} value={password}
            onChange={event => setPassword(event.target.value)} className={goldenInputClassName}/>
        </label>
        <button type="submit" disabled={busy} className={`${goldenPrimaryButtonClassName} w-full`}>{busy ? labels.busy : labels.submit}</button>
      </form>}
      {notice && <p role={notice === "confirmation" ? "status" : "alert"} className="text-[13px]">{labels[notice]}</p>}
    </>}
  </section>;
}
