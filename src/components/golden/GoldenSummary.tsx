"use client";

import type { ReactNode } from "react";
import { Expand, Minimize2 } from "lucide-react";
import { goldenSecondaryButtonClassName } from "./GoldenPage";

export function GoldenCollapseButton({ open, onToggle, label }: { open: boolean; onToggle: () => void; label: string }) {
  return <button type="button" aria-expanded={open} aria-label={`${open ? "Réduire" : "Agrandir"} ${label}`} onClick={onToggle} className={goldenSecondaryButtonClassName}>{open ? <Minimize2 className="h-4 w-4" /> : <Expand className="h-4 w-4" />}{open ? "Réduire" : "Agrandir"}</button>;
}

export function GoldenSummaryValues({ items }: { items: Array<[string, ReactNode, string?]> }) {
  return <dl className="grid grid-cols-2 gap-3">{items.map(([label, value, tone]) => <div key={label} className="min-w-0 rounded-xl bg-slate-50/60 px-3 py-2 dark:bg-slate-800/30"><dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt><dd className={`mt-1 text-sm font-semibold ${tone || "text-indigo-700 dark:text-indigo-300"}`}>{value}</dd></div>)}</dl>;
}
