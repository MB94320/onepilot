'use client';

import Link from 'next/link';
import {useP6SelectorLanguage} from './p6SelectorLanguage';

/** Expected authorization refusal: no business component or business read is rendered. */
export function P6ModuleDenied({orgId, reason}: {orgId: string; reason?: 'missing-right' | 'role-preview' | 'unavailable' | 'assurance'}) {
  const english=useP6SelectorLanguage()==='EN';
  const description = reason === 'assurance'
    ? (english ? 'Verify your session with multi-factor authentication to view the access register.' : 'Vérifiez votre session par authentification multifacteur pour consulter le registre des accès.')
    : reason === 'role-preview'
    ? (english ? 'Switch off role preview to check your assigned access.' : 'Quittez l’aperçu de rôle pour vérifier vos droits attribués.')
    : reason === 'missing-right'
      ? (english ? 'Ask your organisation administrator to check your access to this section.' : 'Demandez à votre administrateur de vérifier votre habilitation à cette section.')
      : reason === 'unavailable'
        ? (english ? 'Access verification is temporarily unavailable. Reload to try again.' : 'La vérification des droits est momentanément indisponible. Rechargez la page pour réessayer.')
        : (english ? 'Your current access permissions do not cover this page.' : 'Vos droits actuels ne couvrent pas cette page.');
  return <section role="alert" className="mx-auto max-w-xl rounded-xl border border-rose-200 bg-white p-6 text-slate-900 dark:border-rose-900 dark:bg-slate-900 dark:text-slate-100">
    <h1 className="text-xl font-semibold">{reason === 'unavailable' ? (english ? 'Access verification unavailable' : 'Vérification des droits indisponible') : (english ? 'Access denied' : 'Accès refusé')}</h1>
    <p className="mt-3 text-sm">{description}</p>
    <Link href={`/${encodeURIComponent(orgId)}/dashboard`} className="mt-4 inline-flex rounded-lg px-3 py-2 text-sm font-semibold text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-indigo-300">{english?'Return home':'Revenir à l’accueil'}</Link>
  </section>;
}
