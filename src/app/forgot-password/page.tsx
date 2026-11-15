"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import AuthBrandFrame from "@/components/auth/AuthBrandFrame";
import { getAuthEntryCopy } from "@/components/auth/authEntryCopy";
import { goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const copy = getAuthEntryCopy(useP6SelectorLanguage()).forgot;
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<"sent" | "unavailable" | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/auth/callback?intent=recovery` });
      setMessage(error ? "unavailable" : "sent");
    } catch {
      setMessage("unavailable");
    } finally {
      setBusy(false);
    }
  }

  return <AuthBrandFrame title={copy.title} subtitle={copy.subtitle} showLinkFeedback>
    <form method="post" onSubmit={submit} aria-busy={busy} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="recovery-email" className="block text-xs font-bold text-slate-700 dark:text-slate-200">{copy.email}</label>
        <input id="recovery-email" type="email" autoComplete="email" required value={email}
          onChange={(event) => setEmail(event.target.value)} className={goldenInputClassName} />
      </div>
      <button type="submit" disabled={busy} className={`${goldenPrimaryButtonClassName} w-full disabled:opacity-60`}>
        {busy ? copy.submitting : copy.submit}
      </button>
      {message && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{copy[message]}</p>}
      <Link href="/login" className={`${goldenSecondaryButtonClassName} justify-center w-full`}>{copy.back}</Link>
    </form>
  </AuthBrandFrame>;
}
