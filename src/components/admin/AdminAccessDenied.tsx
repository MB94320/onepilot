"use client";

import Link from "next/link";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";

const copy={
 FR:{title:"Accès refusé",description:"Votre rôle ne permet pas d’ouvrir cette administration. Aucun accès administratif ni aucune donnée de ce périmètre ne vous a été accordé.",
  back:"Revenir à mon espace"},
 EN:{title:"Access denied",description:"Your role does not allow access to this administration area. Administrative functions and data for this area are restricted.",
  back:"Return to my workspace"},
} as const;

export function AdminAccessDenied({code,reference}:{code:string;reference?:string}){
 const labels=copy[useP6SelectorLanguage()==="EN"?"EN":"FR"];
 return <section data-admin-denial={code} className="rounded-2xl border border-rose-300 bg-rose-50 p-6 text-slate-900 dark:border-rose-800 dark:bg-slate-950/30 dark:text-slate-100">
  <h1 className="text-xl font-bold text-rose-800 dark:text-rose-200">{labels.title}</h1>
  <p className="mt-3 text-sm">{labels.description}</p>
  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{code}</p>
  <Link className="mt-4 inline-flex rounded-lg font-semibold text-indigo-700 focus-visible:outline-2 dark:text-indigo-300"
   href={reference?`/${encodeURIComponent(reference)}/dashboard`:"/"}>{labels.back}</Link>
 </section>;
}
