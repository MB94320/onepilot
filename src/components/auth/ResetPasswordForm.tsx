"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import AuthBrandFrame from "@/components/auth/AuthBrandFrame";
import { getAuthEntryCopy, type PasswordResetFailure } from "@/components/auth/authEntryCopy";
import { goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordForm() {
  const copy = getAuthEntryCopy(useP6SelectorLanguage()).reset;
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PasswordResetFailure | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) {
      setError("mismatch");
      return;
    }
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error: result } = await createClient().auth.updateUser({ password });
      if (result) setError("rejected");
      else { setPassword(""); setConfirmation(""); setSaved(true); }
    } catch {
      setError("unavailable");
    } finally {
      setBusy(false);
    }
  }

  return <AuthBrandFrame title={copy.title} subtitle={copy.subtitle}>
    {saved ? <div role="status" className="space-y-3">
      <p className="text-sm text-emerald-700 dark:text-emerald-300">{copy.saved}</p>
      <Link href="/" className={goldenSecondaryButtonClassName}>{copy.back}</Link>
    </div> : <form method="post" onSubmit={submit} aria-busy={busy} className="space-y-4">
      <label className="block space-y-2 text-xs font-bold text-slate-700 dark:text-slate-200">{copy.title}
        <input type="password" autoComplete="new-password" minLength={12} required value={password}
          onChange={(event) => setPassword(event.target.value)} className={goldenInputClassName} />
      </label>
      <label className="block space-y-2 text-xs font-bold text-slate-700 dark:text-slate-200">{copy.confirm}
        <input type="password" autoComplete="new-password" minLength={12} required value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)} className={goldenInputClassName}
          aria-invalid={error === "mismatch" || undefined} aria-describedby={error ? "reset-error" : undefined} />
      </label>
      {error && <p id="reset-error" role="alert" className="text-sm text-rose-600 dark:text-rose-300">{copy.errors[error]}</p>}
      <button type="submit" disabled={busy} className={`${goldenPrimaryButtonClassName} w-full disabled:opacity-60`}>
        {busy ? copy.submitting : copy.submit}
      </button>
    </form>}
  </AuthBrandFrame>;
}
