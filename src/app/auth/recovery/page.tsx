"use client";

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import AuthBrandFrame from '@/components/auth/AuthBrandFrame';
import { recoveryMessage, type RecoveryState } from '@/lib/auth/mfaRecoveryContract';
import { goldenInputClassName, goldenPrimaryButtonClassName } from '@/components/golden/GoldenPage';

export default function RecoveryPage() {
  const [state, setState] = useState<RecoveryState>({ state: 'LOADING' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [proof, setProof] = useState('');
  const [otp, setOtp] = useState('');
  const [challenge, setChallenge] = useState('');
  const [image, setImage] = useState('');
  const [codes, setCodes] = useState<string[]>([]);
  const [reason, setReason] = useState('LOST_AUTHENTICATOR');
  const refresh = useCallback(async () => {
    try {
    const result = await fetch('/api/mfa-recovery/state', { cache: 'no-store' });
    const body = await result.json();
    if (!result.ok) { setMessage(body.message ?? 'La vérification est indisponible.'); setState({state:'UNAVAILABLE'}); return; }
    setState(body);
    } catch { setMessage('Le service est indisponible. Réessayez sans renvoyer une opération sensible.'); setState({state:'UNAVAILABLE'}); }
  }, []);
  useEffect(() => {
    const initial = setTimeout(() => { void refresh(); }, 0);
    const timer = setInterval(() => { void refresh(); }, 5000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [refresh]);
  useEffect(() => () => { if (image) URL.revokeObjectURL(image); }, [image]);
  async function action(name: string, payload: Record<string, unknown> = {}) {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const result = await fetch(`/api/mfa-recovery/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(state.id ? { id: state.id } : {}), ...payload }) });
      if (result.ok && result.headers.get('content-type')?.includes('image/svg+xml')) {
        if (image) URL.revokeObjectURL(image);
        setImage(URL.createObjectURL(await result.blob()));
      } else {
        const body = await result.json();
        if (!result.ok) { setMessage(body.message ?? 'Cette opération ne peut pas être confirmée.'); return; }
        if (body.challenge) setChallenge(body.challenge);
        if (body.codes) setCodes(body.codes);
        if (body.state) setState(body);
        if (name === 'verify-challenge') setMessage('Le facteur a été révoqué. Reconnectez-vous avec votre mot de passe pour associer la nouvelle application.');
      }
      setProof(''); setOtp('');
      await refresh();
    } catch { setMessage('Le service est momentanément indisponible. Aucun succès n’est présumé.'); }
    finally { setBusy(false); }
  }
  const text = recoveryMessage(state.state);
  const ready = state.securityReady === true;
  return <AuthBrandFrame title="Récupération sécurisée" subtitle="Votre compte reste protégé jusqu’à la vérification de votre nouvelle application.">
    <section aria-busy={busy} className="space-y-5 text-sm text-slate-700 dark:text-slate-200">
      <div aria-live="polite"><h2 className="font-semibold">{text.title}</h2><p className="mt-2 leading-6">{text.detail}</p></div>
      {state.accountLabel && <p className="break-all">Compte concerné : <strong>{state.accountLabel}</strong></p>}
      {state.readyAt && <p>Fin du délai de sécurité : <time dateTime={state.readyAt}>{new Date(state.readyAt).toLocaleString('fr-FR')}</time></p>}
      {message && <p role="alert" className="rounded-xl border border-amber-300 p-3 dark:border-amber-700">{message}</p>}
      {state.state === 'NONE' && <><label className="block" htmlFor="recovery-reason">Motif</label><select id="recovery-reason" className={goldenInputClassName} value={reason} onChange={e => setReason(e.target.value)}><option value="LOST_AUTHENTICATOR">Application Authenticator perdue</option><option value="PHONE_CHANGED">Changement de téléphone</option><option value="FACTOR_INACCESSIBLE">Facteur inaccessible</option></select><label className="block" htmlFor="initial-recovery-code">Code de secours préexistant (facultatif)</label><input id="initial-recovery-code" type="password" autoComplete="off" value={proof} onChange={e => setProof(e.target.value)} className={goldenInputClassName}/><button className={goldenPrimaryButtonClassName} disabled={busy} onClick={() => void action('start', { reason, ...(proof ? { code: proof } : {}) })}>Demander la récupération</button></>}
      {state.state === 'REQUESTED' && <div className="space-y-3"><label className="block" htmlFor="recovery-proof">Code de secours conservé avant cet incident</label><input id="recovery-proof" type="password" autoComplete="off" className={goldenInputClassName} value={proof} onChange={e => setProof(e.target.value)} /><button className={goldenPrimaryButtonClassName} disabled={busy || !proof} onClick={() => void action('authorize-code', { code: proof })}>Vérifier mon code de secours</button><hr className="dark:border-slate-700"/><button className="underline" disabled={busy} onClick={() => void action('identity-start')}>Recevoir une vérification par e-mail pour la revue indépendante</button><label className="block" htmlFor="recovery-email-code">Code reçu par e-mail</label><input id="recovery-email-code" inputMode="numeric" autoComplete="one-time-code" className={goldenInputClassName} value={otp} onChange={e => setOtp(e.target.value)} /><button disabled={busy || !otp} className={goldenPrimaryButtonClassName} onClick={() => void action('identity-verify', { code: otp })}>Vérifier mon identité</button>{state.identityVerified && <p>Identité vérifiée. Une autorité plateforme indépendante doit maintenant approuver la demande.</p>}</div>}
      {['WAITING_SECURITY_DELAY','AUTHORIZED','CHALLENGE_ISSUED'].includes(state.state) && <div className="space-y-3"><button className={goldenPrimaryButtonClassName} disabled={busy || !ready} onClick={() => void action('challenge')}>Préparer la confirmation sécurisée</button>{challenge && <button className={goldenPrimaryButtonClassName} disabled={busy} onClick={() => { void action('verify-challenge', { challenge }); setChallenge(''); }}>Confirmer la récupération et remplacer mon ancien facteur</button>}</div>}
      {state.state === 'REENROLLMENT_REQUIRED' && <button className={goldenPrimaryButtonClassName} disabled={busy} onClick={() => void action('enroll')}>Associer ma nouvelle application</button>}
      {image && <div className="flex justify-center rounded-xl bg-white p-4"><Image unoptimized src={image} width={240} height={240} alt="Code QR temporaire pour associer votre nouvelle application Authenticator" /></div>}
      {state.state === 'NEW_FACTOR_PENDING' && <div className="space-y-3"><label htmlFor="recovery-new-code" className="block">Code de votre nouvelle application</label><input id="recovery-new-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={goldenInputClassName} value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g,''))} /><button className={goldenPrimaryButtonClassName} disabled={busy || otp.length !== 6} onClick={() => void action('verify-factor', { code: otp })}>Vérifier et rétablir mon accès</button></div>}
      {state.state === 'COMPLETED' && <div className="space-y-3"><Link href="/" className={goldenPrimaryButtonClassName}>Revenir à mon espace</Link><button disabled={busy} className="underline" onClick={() => void action('codes-generate')}>Générer mes nouveaux codes de secours</button></div>}
      {state.state === 'NEW_FACTOR_PENDING' && <div className="flex flex-wrap gap-3"><button className="underline" disabled={busy} onClick={() => void action('reset-enrollment')}>QR perdu : recommencer l’association non vérifiée</button><button className="underline" disabled={busy} onClick={() => void action('complete')}>J’ai déjà vérifié le nouveau facteur : finaliser</button></div>}
      {['CANCELLED','EXPIRED'].includes(state.state) && <button className={goldenPrimaryButtonClassName} disabled={busy} onClick={() => void action('resume')}>Reprendre avec une nouvelle vérification</button>}
      {['FAILED','REVOKING'].includes(state.state) && <button className={goldenPrimaryButtonClassName} disabled={busy} onClick={() => void action('reconcile')}>Vérifier le résultat et reprendre sans désactiver la protection</button>}
      <div className="flex flex-wrap gap-3"><Link className="underline" href="/auth/recovery/codes">Mes codes de secours</Link><Link className="underline" href="/auth/recovery/approvals">Revue indépendante plateforme</Link></div>
      {codes.length>0 && <div className="space-y-3 rounded-xl border border-amber-300 p-4"><p>Conservez ces codes dans un lieu sûr. Ils ne pourront plus être relus. Chaque code est à usage unique.</p><ul className="break-all font-mono text-xs">{codes.map((value,index) => <li key={index}>{value}</li>)}</ul><button className="underline" onClick={() => setCodes([])}>J’ai conservé mes codes, masquer</button></div>}
      {['REQUESTED','WAITING_SECURITY_DELAY','AUTHORIZED','CHALLENGE_ISSUED'].includes(state.state) && <button disabled={busy} className="block underline" onClick={() => void action('cancel')}>Annuler la récupération — l’accès restera protégé</button>}
      <div className="flex flex-wrap gap-4"><button className="underline" disabled={busy} onClick={() => void refresh()}>Actualiser l’état</button><Link href="/login" className="underline">Me reconnecter</Link><Link href="/logout" className="underline">Me déconnecter</Link></div>
    </section>
  </AuthBrandFrame>;
}
