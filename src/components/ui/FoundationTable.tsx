"use client";

import type { ComponentPropsWithoutRef, KeyboardEvent, ReactNode } from "react";
import { AlertTriangle, LoaderCircle, Rows3 } from "lucide-react";

type FoundationTableProps = Readonly<{
  label: string;
  children: ReactNode;
  isLoading?: boolean;
  error?: string | null;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  minWidthClassName?: string;
}>;

export function FoundationTable({ label, children, isLoading = false, error = null, isEmpty = false, emptyTitle = "Aucun résultat", emptyDescription = "Modifiez les filtres ou créez un premier élément.", minWidthClassName = "min-w-[860px]" }: FoundationTableProps) {
  if (isLoading) return <div role="status" className="flex min-h-40 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"><LoaderCircle className="h-5 w-5 animate-spin" />Chargement…</div>;
  if (error) return <div role="alert" className="flex min-h-32 items-center justify-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-bold text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200"><AlertTriangle className="h-5 w-5" />{error}</div>;
  if (isEmpty) return <div className="flex min-h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center dark:border-slate-700 dark:bg-slate-900/60"><Rows3 className="h-8 w-8 text-slate-400" /><p className="mt-3 text-sm font-black text-slate-900 dark:text-white">{emptyTitle}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{emptyDescription}</p></div>;
  return <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900"><div className="max-h-[62vh] overflow-auto"><table aria-label={label} className={`w-full text-left text-sm ${minWidthClassName}`}>{children}</table></div></div>;
}

export function FoundationTableHead({ children }: Readonly<{ children: ReactNode }>) {
  return <thead className="sticky top-0 z-10 bg-slate-100/95 text-[10px] font-black uppercase tracking-[0.08em] text-slate-500 backdrop-blur dark:bg-slate-800/95 dark:text-slate-300">{children}</thead>;
}

type InteractiveTableRowProps = ComponentPropsWithoutRef<"tr"> & Readonly<{ selected?: boolean; onActivate: () => void }>;

export function InteractiveTableRow({ selected = false, onActivate, className = "", children, ...props }: InteractiveTableRowProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onActivate();
    }
  };
  return <tr {...props} tabIndex={0} aria-selected={selected} onClick={onActivate} onKeyDown={handleKeyDown} className={`cursor-pointer border-b border-slate-100 outline-none transition last:border-b-0 hover:bg-indigo-50/70 focus-visible:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 aria-selected:bg-indigo-50 dark:border-slate-800 dark:hover:bg-indigo-950/30 dark:focus-visible:bg-indigo-950/40 dark:aria-selected:bg-indigo-950/40 ${className}`}>{children}</tr>;
}

export const tableCellClassName = "px-4 py-3.5 align-middle text-slate-600 dark:text-slate-300";
export const tableHeaderClassName = "px-4 py-3 text-left";
