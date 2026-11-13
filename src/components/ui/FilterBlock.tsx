"use client";

import { Filter, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

type FilterBlockProps = Readonly<{
  title?: string;
  resultCount: number;
  active: boolean;
  onReset: () => void;
  children: ReactNode;
}>;

export default function FilterBlock({ title = "Filtres", resultCount, active, onReset, children }: FilterBlockProps) {
  return (
    <section aria-label={title} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <header className="mb-3 flex items-center gap-3">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"><Filter className="h-4 w-4" /></span>
        <div><h2 className="text-sm font-black text-slate-950 dark:text-white">{title}</h2><p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{resultCount.toLocaleString("fr-FR")} résultat{resultCount > 1 ? "s" : ""}</p></div>
      </header>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">{children}</div>
      {active && <div className="mt-3 flex justify-end border-t border-slate-100 pt-3 dark:border-slate-800"><button type="button" onClick={onReset} className="inline-flex h-9 items-center gap-2 rounded-xl px-3 text-xs font-black text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950/40"><RotateCcw className="h-4 w-4" />Réinitialiser les filtres</button></div>}
    </section>
  );
}
