"use client";

import { type ReactNode } from "react";
import { GoldenFilterPanel, goldenInputClassName } from "@/components/golden/GoldenPage";

export type P6ScopeField = {
  key: string;
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
};

/** Controlled presentation only: authorized options must come from the page's trusted context. */
export function P6ScopeFilterPanel({ scope, filters = [], resultCount, active, onReset, children }: {
  scope: readonly P6ScopeField[];
  filters?: readonly P6ScopeField[];
  resultCount: number;
  active: boolean;
  onReset: () => void;
  children?: ReactNode;
}) {
  const fields = (items: readonly P6ScopeField[]) => items.map(field => <label key={field.key} className="block text-xs font-semibold text-slate-700 dark:text-slate-200">{field.label}<select value={field.value} onChange={event => field.onChange(event.target.value)} className={`mt-2 ${goldenInputClassName}`}>{field.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>);
  return <GoldenFilterPanel title="Périmètre et filtres" summary={`${resultCount} résultats`} active={active} onReset={onReset}>
    {scope.length > 0 && <fieldset><legend className="mb-3 text-xs font-semibold tracking-wide">PÉRIMÈTRE</legend><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{fields(scope)}</div></fieldset>}
    {(filters.length > 0 || children) && <fieldset className="border-t border-slate-200 pt-4 dark:border-slate-700"><legend className="px-1 text-xs font-semibold tracking-wide">FILTRES</legend><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{fields(filters)}{children}</div></fieldset>}
  </GoldenFilterPanel>;
}
