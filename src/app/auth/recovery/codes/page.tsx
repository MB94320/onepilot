"use client";

import { useState } from 'react';
import Link from 'next/link';
import AuthBrandFrame from '@/components/auth/AuthBrandFrame';
import { goldenInputClassName, goldenPrimaryButtonClassName } from '@/components/golden/GoldenPage';

export default function RecoveryCodesPage() {
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function perform(operation: 'codes-generate' | 'codes-revoke') {
    if (busy) return;
    setBusy(true); setCodes([]); setMessage('');
    try {
      const verified = await fetch('/api/mfa-recovery/reauthenticate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
      setCode('');
      if (!verified.ok) { setMessage('La vérification du code a été refusée. Aucun changement confirmé.'); return; }
      const response = await fetch(`/api/mfa-recovery/${operation}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const data = await response.json();
      if (!response.ok) { setMessage(data.message); return; }
      setCodes(data.codes ?? []);
      setMessage(operation === 'codes-generate' ? 'Les anciens codes sont révoqués. Ces nouveaux codes ne seront affichés qu’une seule fois.' : 'Tous vos codes de secours inutilisés ont été révoqués.');
    } catch { setMessage('Le service est indisponible. Aucun succès n’est présumé.'); }
    finally { setBusy(false); }
  }
  return <AuthBrandFrame title="Codes de secours" subtitle="Préparez une récupération future avant de perdre votre application.">
    <section className="space-y-5 text-sm text-slate-700 dark:text-slate-200" aria-busy={busy}>
      <p>Chaque code fort est à usage unique. Conservez-les hors de ce navigateur, dans un lieu sûr. Ils ne remplacent jamais une preuve manquante pour un incident déjà ouvert.</p>
      <label className="block" htmlFor="codes-totp">Code actuel de votre application Authenticator</label>
      <input id="codes-totp" type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g,''))} className={goldenInputClassName}/>
      <div className="flex flex-wrap gap-3"><button disabled={busy || code.length !== 6} onClick={() => void perform('codes-generate')} className={goldenPrimaryButtonClassName}>Générer / remplacer mes codes</button><button disabled={busy || code.length !== 6} onClick={() => void perform('codes-revoke')} className="underline">Révoquer les codes inutilisés</button></div>
      {message && <p role="status">{message}</p>}
      {codes.length>0 && <div className="rounded-xl border border-amber-300 p-4"><p className="mb-3 font-semibold">Affichage unique — ne partagez pas ces codes.</p><ul className="space-y-2 break-all font-mono text-xs">{codes.map((value,index) => <li key={index}>{value}</li>)}</ul><button className="mt-4 underline" onClick={() => setCodes([])}>J’ai conservé mes codes : masquer</button></div>}
      <div className="flex flex-wrap gap-3"><Link href="/" className="underline">Mon espace</Link><Link href="/auth/recovery" className="underline">Récupérer mon accès</Link></div>
    </section>
  </AuthBrandFrame>;
}
