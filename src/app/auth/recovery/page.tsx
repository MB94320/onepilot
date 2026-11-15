"use client";

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import AuthBrandFrame from '@/components/auth/AuthBrandFrame';
import type { RecoveryState } from '@/lib/auth/mfaRecoveryContract';
import { getRecoveryUiCopy, recoveryDateLabel, recoveryStateCopy, recoveryUiFailure, type RecoveryUiFailure } from '@/components/auth/recoveryUiCopy';
import { useP6SelectorLanguage } from '@/components/p6/p6SelectorLanguage';
import { goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from '@/components/golden/GoldenPage';

export default function RecoveryPage() {
  const language = useP6SelectorLanguage();
  const localized = getRecoveryUiCopy(language);
  const copy = localized.state;
  const [state, setState] = useState<RecoveryState>({ state: 'LOADING' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<RecoveryUiFailure | 'revoked' | null>(null);
  const [proof, setProof] = useState('');
  const [otp, setOtp] = useState('');
  const [challenge, setChallenge] = useState('');
  const [image, setImage] = useState('');
  const [codes, setCodes] = useState<string[]>([]);
  const [reason, setReason] = useState('LOST_AUTHENTICATOR');
  const refresh = useCallback(async () => {
    try {
      const result = await fetch('/api/mfa-recovery/state', { cache: 'no-store' });
      if (!result.ok) {
        setMessage(recoveryUiFailure(result.status));
        setState({state: 'UNAVAILABLE'});
        return;
      }
      setState(await result.json());
    } catch {
      setMessage('unavailable');
      setState({state: 'UNAVAILABLE'});
    }
  }, []);
  useEffect(() => {
    const initial = setTimeout(() => { void refresh(); }, 0);
    const timer = setInterval(() => { void refresh(); }, 5000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [refresh]);
  useEffect(() => () => { if (image) URL.revokeObjectURL(image); }, [image]);
  async function action(name: string, payload: Record<string, unknown> = {}) {
    if (busy) return;
    setBusy(true); setMessage(null);
    try {
      const result = await fetch(`/api/mfa-recovery/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(state.id ? { id: state.id } : {}), ...payload }) });
      if (!result.ok) { setMessage(recoveryUiFailure(result.status)); return; }
      if (result.headers.get('content-type')?.includes('image/svg+xml')) {
        if (image) URL.revokeObjectURL(image);
        setImage(URL.createObjectURL(await result.blob()));
      } else {
        const body = await result.json();

        if (body.challenge) setChallenge(body.challenge);
        if (body.codes) setCodes(body.codes);
        if (body.state) setState(body);
        if (name === 'verify-challenge') setMessage('revoked');
      }
      setProof(''); setOtp('');
      await refresh();
    } catch { setMessage('unavailable'); }
    finally { setBusy(false); }
  }
  const text = recoveryStateCopy(state.state, language);
  const readyAt = state.readyAt ? recoveryDateLabel(state.readyAt, language) : null;
  const feedback = message === 'revoked' ? copy.revoked : message && localized.failure[message];
  const ready = state.securityReady === true;
  return <AuthBrandFrame title={copy.title} subtitle={copy.subtitle}>
    <section aria-busy={busy} className="space-y-5 text-sm text-slate-700 dark:text-slate-200">
      <div aria-live="polite"><h2 className="font-semibold">{text.title}</h2><p className="mt-2 leading-6">{text.detail}</p></div>
      {state.accountLabel && <p className="break-all">{copy.account} · <strong>{state.accountLabel}</strong></p>}
      {readyAt && <p>{copy.readyAt} · <time dateTime={state.readyAt}>{readyAt}</time></p>}
      {feedback && <p role="alert" className="rounded-xl border border-amber-300 p-3 dark:border-amber-700">{feedback}</p>}
      {state.state === 'NONE' && <><label className="block" htmlFor="recovery-reason">{copy.reason}</label><select id="recovery-reason" className={goldenInputClassName} value={reason} onChange={e => setReason(e.target.value)}><option value="LOST_AUTHENTICATOR">{localized.reasons.LOST_AUTHENTICATOR}</option><option value="PHONE_CHANGED">{localized.reasons.PHONE_CHANGED}</option><option value="FACTOR_INACCESSIBLE">{localized.reasons.FACTOR_INACCESSIBLE}</option></select><label className="block" htmlFor="initial-recovery-code">{copy.initialCode}</label><input id="initial-recovery-code" type="password" autoComplete="off" value={proof} onChange={e => setProof(e.target.value)} className={goldenInputClassName}/><button className={goldenPrimaryButtonClassName} disabled={busy} onClick={() => void action('start', { reason, ...(proof ? { code: proof } : {}) })}>{copy.request}</button></>}
      {state.state === 'REQUESTED' && <div className="space-y-3"><label className="block" htmlFor="recovery-proof">{copy.backupCode}</label><input id="recovery-proof" type="password" autoComplete="off" className={goldenInputClassName} value={proof} onChange={e => setProof(e.target.value)} /><button className={goldenPrimaryButtonClassName} disabled={busy || !proof} onClick={() => void action('authorize-code', { code: proof })}>{copy.verifyBackupCode}</button><hr className="dark:border-slate-700"/><button className={goldenSecondaryButtonClassName} disabled={busy} onClick={() => void action('identity-start')}>{copy.sendEmailCode}</button><label className="block" htmlFor="recovery-email-code">{copy.emailCode}</label><input id="recovery-email-code" inputMode="numeric" autoComplete="one-time-code" className={goldenInputClassName} value={otp} onChange={e => setOtp(e.target.value)} /><button disabled={busy || !otp} className={goldenPrimaryButtonClassName} onClick={() => void action('identity-verify', { code: otp })}>{copy.verifyIdentity}</button>{state.identityVerified && <p>{copy.identityVerified}</p>}</div>}
      {['WAITING_SECURITY_DELAY','AUTHORIZED','CHALLENGE_ISSUED'].includes(state.state) && <div className="space-y-3"><button className={goldenPrimaryButtonClassName} disabled={busy || !ready} onClick={() => void action('challenge')}>{copy.prepare}</button>{challenge && <button className={goldenPrimaryButtonClassName} disabled={busy} onClick={() => { void action('verify-challenge', { challenge }); setChallenge(''); }}>{copy.confirm}</button>}</div>}
      {state.state === 'REENROLLMENT_REQUIRED' && <button className={goldenPrimaryButtonClassName} disabled={busy} onClick={() => void action('enroll')}>{copy.enroll}</button>}
      {image && <div className="flex justify-center rounded-xl bg-white p-4"><Image unoptimized src={image} width={240} height={240} alt={copy.qr} /></div>}
      {state.state === 'NEW_FACTOR_PENDING' && <div className="space-y-3"><label htmlFor="recovery-new-code" className="block">{copy.newCode}</label><input id="recovery-new-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={goldenInputClassName} value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g,''))} /><button className={goldenPrimaryButtonClassName} disabled={busy || otp.length !== 6} onClick={() => void action('verify-factor', { code: otp })}>{copy.verifyNew}</button></div>}
      {state.state === 'COMPLETED' && <div className="space-y-3"><Link href="/" className={goldenPrimaryButtonClassName}>{copy.back}</Link><button disabled={busy} className={goldenSecondaryButtonClassName} onClick={() => void action('codes-generate')}>{copy.generate}</button></div>}
      {state.state === 'NEW_FACTOR_PENDING' && <div className="flex flex-wrap gap-3"><button className={goldenSecondaryButtonClassName} disabled={busy} onClick={() => void action('reset-enrollment')}>{copy.resetEnrollment}</button><button className={goldenSecondaryButtonClassName} disabled={busy} onClick={() => void action('complete')}>{copy.complete}</button></div>}
      {['CANCELLED','EXPIRED'].includes(state.state) && <button className={goldenPrimaryButtonClassName} disabled={busy} onClick={() => void action('resume')}>{copy.resume}</button>}
      {['FAILED','REVOKING'].includes(state.state) && <button className={goldenPrimaryButtonClassName} disabled={busy} onClick={() => void action('reconcile')}>{copy.reconcile}</button>}
      <div className="flex flex-wrap gap-3"><Link className={goldenSecondaryButtonClassName} href="/auth/recovery/codes">{copy.codes}</Link><Link className={goldenSecondaryButtonClassName} href="/auth/recovery/approvals">{copy.review}</Link></div>
      {codes.length>0 && <div className="space-y-3 rounded-xl border border-amber-300 p-4"><p>{copy.storage}</p><ul className="break-all font-mono text-xs">{codes.map((value,index) => <li key={index}>{value}</li>)}</ul><button className={goldenSecondaryButtonClassName} onClick={() => setCodes([])}>{copy.hideCodes}</button></div>}
      {['REQUESTED','WAITING_SECURITY_DELAY','AUTHORIZED','CHALLENGE_ISSUED'].includes(state.state) && <button disabled={busy} className={goldenSecondaryButtonClassName} onClick={() => void action('cancel')}>{copy.cancel}</button>}
      <div className="flex flex-wrap gap-4"><button className={goldenSecondaryButtonClassName} disabled={busy} onClick={() => void refresh()}>{copy.refresh}</button><Link href="/login" className={goldenSecondaryButtonClassName}>{copy.signIn}</Link><Link href="/logout" className={goldenSecondaryButtonClassName}>{copy.signOut}</Link></div>
    </section>
  </AuthBrandFrame>;
}
