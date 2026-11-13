"use client";

import { useState } from 'react';
import Link from 'next/link';
import AuthBrandFrame from '@/components/auth/AuthBrandFrame';
import { goldenInputClassName, goldenPrimaryButtonClassName } from '@/components/golden/GoldenPage';

type Review = { id: string; state: string; requestedAt: string; reason: string; tenantId: string | null; identityVerified: boolean };
const reasons: Record<string,string> = { LOST_AUTHENTICATOR:'Application perdue', PHONE_CHANGED:'Téléphone remplacé', FACTOR_INACCESSIBLE:'Facteur inaccessible' };
export default function RecoveryApprovalsPage() {
  const [requests, setRequests] = useState<Review[]>([]);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function perform(id?: string) {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const verified = await fetch('/api/mfa-recovery/reauthenticate', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ code }) });
      setCode('');
      if (!verified.ok) { setMessage('Vérification MFA refusée. Aucune approbation effectuée.'); return; }
      if (id) {
        const approved = await fetch('/api/mfa-recovery/approve', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ id }) });
        if (!approved.ok) { setMessage('Approbation refusée : vérifiez votre autorité indépendante et la vérification d’identité.'); return; }
        setMessage('Approbation enregistrée et auditée. Le délai de sécurité reste obligatoire.');
      }
      const response = await fetch('/api/mfa-recovery/review', { cache:'no-store' });
      const data = await response.json();
      if (!response.ok) { setRequests([]); setMessage('La revue est réservée à une autorité plateforme indépendante habilitée, avec MFA récent. Un Admin organisationnel ne dispose pas de cette autorité.'); return; }
      setRequests(data.requests);
      if (!id && data.requests.length === 0) setMessage('Aucune demande à examiner.');
    } catch { setMessage('Revue indisponible. Aucun succès n’est présumé.'); }
    finally { setBusy(false); }
  }
  return <AuthBrandFrame title="Revue de récupération" subtitle="Autorité plateforme indépendante uniquement — aucune auto-approbation.">
    <section className="space-y-5 text-sm text-slate-700 dark:text-slate-200" aria-busy={busy}>
      <p>Le serveur exige une identité vérifiée séparément et contrôle votre autorité plateforme existante. Cette page n’accorde aucun rôle ni droit.</p>
      <label htmlFor="review-totp" className="block">Code actuel de votre application Authenticator</label><input id="review-totp" type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g,''))} className={goldenInputClassName}/>
      <button disabled={busy || code.length !== 6} className={goldenPrimaryButtonClassName} onClick={() => void perform()}>Vérifier mon autorité et charger les demandes</button>
      {message && <p role="status">{message}</p>}
      <ul className="space-y-4">{requests.map(request => <li key={request.id} className="space-y-3 rounded-xl border border-slate-300 p-4 dark:border-slate-600"><p className="break-all font-mono text-xs">Demande {request.id}</p><p>{Object.hasOwn(reasons,request.reason) ? reasons[request.reason] : 'Récupération de compte'}</p><p>Demandée le {new Date(request.requestedAt).toLocaleString('fr-FR')}</p><p>{request.identityVerified ? 'Identité vérifiée par le canal existant' : 'Vérification d’identité encore manquante'}</p><button disabled={busy || !request.identityVerified || code.length !== 6} className={goldenPrimaryButtonClassName} onClick={() => void perform(request.id)}>Approuver cette demande avec une nouvelle vérification MFA</button></li>)}</ul>
      <Link href="/" className="underline">Revenir à mon espace</Link>
    </section>
  </AuthBrandFrame>;
}
