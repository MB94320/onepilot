"use client";

import { useState } from 'react';
import Link from 'next/link';
import AuthBrandFrame from '@/components/auth/AuthBrandFrame';
import { goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from '@/components/golden/GoldenPage';

import { getRecoveryUiCopy, recoveryUiFailure, type RecoveryUiFailure } from '@/components/auth/recoveryUiCopy';
import { useP6SelectorLanguage } from '@/components/p6/p6SelectorLanguage';

export default function RecoveryCodesPage() {
  const localized = getRecoveryUiCopy(useP6SelectorLanguage());
  const copy = localized.codes;
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[]>([]);
  const [message, setMessage] = useState<{kind: 'failure'; code: RecoveryUiFailure} | {kind: 'notice'; code: 'rejected' | 'generated' | 'revoked'} | null>(null);
  const [busy, setBusy] = useState(false);
  async function perform(operation: 'codes-generate' | 'codes-revoke') {
    if (busy) return;
    setBusy(true); setCodes([]); setMessage(null);
    try {
      const verified = await fetch('/api/mfa-recovery/reauthenticate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
      setCode('');
      if (!verified.ok) {
        const retryableCode = verified.status !== 401 && verified.status !== 429 && verified.status < 500;
        setMessage(retryableCode ? {kind: 'notice', code: 'rejected'} : {kind: 'failure', code: recoveryUiFailure(verified.status)});
        return;
      }
      const response = await fetch(`/api/mfa-recovery/${operation}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (!response.ok) { setMessage({kind: 'failure', code: recoveryUiFailure(response.status)}); return; }
      const data = await response.json();
      setCodes(data.codes ?? []);
      setMessage({kind: 'notice', code: operation === 'codes-generate' ? 'generated' : 'revoked'});
    } catch { setMessage({kind: 'failure', code: 'unavailable'}); }
    finally { setBusy(false); }
  }
  return <AuthBrandFrame title={copy.title} subtitle={copy.subtitle}>
    <section className="space-y-5 text-sm text-slate-700 dark:text-slate-200" aria-busy={busy}>
      <p>{copy.guidance}</p>
      <label className="block" htmlFor="codes-totp">{copy.totp}</label>
      <input id="codes-totp" type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g,''))} className={goldenInputClassName}/>
      <div className="flex flex-wrap gap-3"><button disabled={busy || code.length !== 6} onClick={() => void perform('codes-generate')} className={goldenPrimaryButtonClassName}>{copy.generate}</button><button disabled={busy || code.length !== 6} onClick={() => void perform('codes-revoke')} className={goldenSecondaryButtonClassName}>{copy.revoke}</button></div>
      {message && <p role="status">{message.kind === 'failure' ? localized.failure[message.code] : copy[message.code]}</p>}
      {codes.length>0 && <div className="rounded-xl border border-amber-300 p-4"><p className="mb-3 font-semibold">{copy.hideWarning}</p><ul className="space-y-2 break-all font-mono text-xs">{codes.map((value,index) => <li key={index}>{value}</li>)}</ul><button className={goldenSecondaryButtonClassName} onClick={() => setCodes([])}>{copy.hide}</button></div>}
      <div className="flex flex-wrap gap-3"><Link href="/" className={goldenSecondaryButtonClassName}>{copy.workspace}</Link><Link href="/auth/recovery" className={goldenSecondaryButtonClassName}>{copy.recover}</Link></div>
    </section>
  </AuthBrandFrame>;
}
