"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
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
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmationVisible, setConfirmationVisible] = useState(false);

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
      <div className="space-y-2">
        <label htmlFor="reset-password" className="block text-xs font-bold text-slate-700 dark:text-slate-200">{copy.title}</label>
        <div className="flex items-stretch gap-2">
          <input id="reset-password" type={passwordVisible ? "text" : "password"} autoComplete="new-password" minLength={12}
            required value={password} onChange={event => setPassword(event.target.value)} className={`${goldenInputClassName} min-w-0 flex-1`} />
          <button type="button" aria-controls="reset-password" aria-label={passwordVisible ? copy.hidePassword : copy.showPassword}
            onClick={() => setPasswordVisible(visible => !visible)} className={goldenSecondaryButtonClassName}>
            {passwordVisible ? <EyeOff aria-hidden className="h-4 w-4" /> : <Eye aria-hidden className="h-4 w-4" />}
            {passwordVisible ? copy.hide : copy.show}
          </button>
        </div>
      </div>
      <div className="space-y-2">
        <label htmlFor="reset-confirmation" className="block text-xs font-bold text-slate-700 dark:text-slate-200">{copy.confirm}</label>
        <div className="flex items-stretch gap-2">
          <input id="reset-confirmation" type={confirmationVisible ? "text" : "password"} autoComplete="new-password" minLength={12}
            required value={confirmation} onChange={event => setConfirmation(event.target.value)} className={`${goldenInputClassName} min-w-0 flex-1`}
            aria-invalid={error === "mismatch" || undefined} aria-describedby={error ? "reset-error" : undefined} />
          <button type="button" aria-controls="reset-confirmation" aria-label={confirmationVisible ? copy.hideConfirmation : copy.showConfirmation}
            onClick={() => setConfirmationVisible(visible => !visible)} className={goldenSecondaryButtonClassName}>
            {confirmationVisible ? <EyeOff aria-hidden className="h-4 w-4" /> : <Eye aria-hidden className="h-4 w-4" />}
            {confirmationVisible ? copy.hide : copy.show}
          </button>
        </div>
      </div>
      {error && <p id="reset-error" role="alert" className="text-sm text-rose-600 dark:text-rose-300">{copy.errors[error]}</p>}
      <button type="submit" disabled={busy} className={`${goldenPrimaryButtonClassName} w-full disabled:opacity-60`}>
        {busy ? copy.submitting : copy.submit}
      </button>
    </form>}
  </AuthBrandFrame>;
}
