import Link from "next/link";

export default async function AccessDeniedPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  return <main className="min-h-screen bg-slate-50 p-6 text-slate-900"><section className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-white p-8 shadow-sm"><h1 className="text-2xl font-bold text-rose-800">Accès refusé</h1><p className="mt-3 text-sm text-slate-600">La session ne dispose pas de l’autorisation serveur requise pour ce tenant et cette action.</p>{code ? <p className="mt-3 font-mono text-xs text-slate-500">Code : {code}</p> : null}<Link href="/select-organization" className="mt-6 inline-flex font-semibold text-teal-700 hover:text-teal-900">Revenir aux organisations</Link></section></main>;
}
