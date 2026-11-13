import Link from 'next/link';

/** Expected authorization refusal: no business component or business read is rendered. */
export function P6ModuleDenied({orgId}: {orgId: string}) {
  return <section role="alert" className="mx-auto max-w-xl rounded-xl border border-rose-200 bg-white p-6 text-slate-900 dark:border-rose-900 dark:bg-slate-900 dark:text-slate-100">
    <h1 className="text-xl font-semibold">Accès refusé</h1>
    <p className="mt-3 text-sm">Ce module n’est pas autorisé dans votre contexte actuel. Aucun contenu métier n’a été chargé.</p>
    <Link href={`/${encodeURIComponent(orgId)}/dashboard`} className="mt-4 inline-flex rounded-lg px-3 py-2 text-sm font-semibold text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-indigo-300">Revenir à l’accueil</Link>
  </section>;
}
