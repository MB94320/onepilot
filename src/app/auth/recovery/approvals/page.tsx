"use client";

import { useState } from 'react';
import Link from 'next/link';
import AuthBrandFrame from '@/components/auth/AuthBrandFrame';
import { goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from '@/components/golden/GoldenPage';

import { getRecoveryUiCopy, recoveryDateLabel } from '@/components/auth/recoveryUiCopy';
import { useP6SelectorLanguage } from '@/components/p6/p6SelectorLanguage';

type Review = { id: string; state: string; requestedAt: string; reason: string; tenantId: string | null; identityVerified: boolean };

export default function RecoveryApprovalsPage() {
  const language = useP6SelectorLanguage();
  const localized = getRecoveryUiCopy(language);
  const copy = localized.review;
  const [requests, setRequests] = useState<Review[]>([]);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<'mfaRejected' | 'approvalRejected' | 'approved' | 'reviewDenied' | 'empty' | 'unavailable' | null>(null);
  const [busy, setBusy] = useState(false);
  async function perform(id?: string) {
    if (busy) return;
    setBusy(true); setMessage(null);
    try {
      const verified = await fetch('/api/mfa-recovery/reauthenticate', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ code }) });
      setCode('');
      if (!verified.ok) { setMessage('mfaRejected'); return; }
      if (id) {
        const approved = await fetch('/api/mfa-recovery/approve', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ id }) });
        if (!approved.ok) { setMessage('approvalRejected'); return; }
        setMessage('approved');
      }
      const response = await fetch('/api/mfa-recovery/review', { cache:'no-store' });
      const data = await response.json();
      if (!response.ok) { setRequests([]); setMessage('reviewDenied'); return; }
      setRequests(data.requests);
      if (!id && data.requests.length === 0) setMessage('empty');
    } catch { setMessage('unavailable'); }
    finally { setBusy(false); }
  }
  return <AuthBrandFrame title={copy.title} subtitle={copy.subtitle}>
    <section className="space-y-5 text-sm text-slate-700 dark:text-slate-200" aria-busy={busy}>
      <p>{copy.guidance}</p>
      <label htmlFor="review-totp" className="block">{copy.totp}</label><input id="review-totp" type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g,''))} className={goldenInputClassName}/>
      <button disabled={busy || code.length !== 6} className={goldenPrimaryButtonClassName} onClick={() => void perform()}>{copy.load}</button>
      {message && <p role="status">{copy[message]}</p>}
      <ul className="space-y-4">{requests.map(request => <li key={request.id} className="space-y-3 rounded-xl border border-slate-300 p-4 dark:border-slate-600"><p className="break-all font-mono text-xs">{copy.request} {request.id}</p><p>{Object.hasOwn(localized.reasons, request.reason) ? localized.reasons[request.reason as keyof typeof localized.reasons] : copy.otherReason}</p><p>{copy.requestedAt} · {recoveryDateLabel(request.requestedAt, language) ?? localized.failure.unavailable}</p><p>{request.identityVerified ? copy.identityVerified : copy.identityMissing}</p><button disabled={busy || !request.identityVerified || code.length !== 6} className={goldenPrimaryButtonClassName} onClick={() => void perform(request.id)}>{copy.approve}</button></li>)}</ul>
      <Link href="/" className={goldenSecondaryButtonClassName}>{copy.back}</Link>
    </section>
  </AuthBrandFrame>;
}
