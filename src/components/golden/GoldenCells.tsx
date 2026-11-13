"use client";

import { projectPrioritySemantic } from "@/lib/projects/projectSemantics";
import { formatP6Currency, formatP6Date, formatP6Percent } from "@/lib/p6-ui/formatters";
import { P6SemanticBadge } from "@/components/p6/P6Primitives";
import { p6Typography } from "@/lib/p6-ui/typography";
import { P6RecordStatusBadge } from "@/components/p6/P6BusinessBadge";
import {P6Progress} from '@/components/p6/P6Progress';

export function ProjectNumberCell({ value }: Readonly<{ value?: string | null }>) {
  return <span className="font-normal text-indigo-700 dark:text-indigo-300">{value || "—"}</span>;
}

export function PrimaryLabelCell({ value }: Readonly<{ value?: string | null }>) {
  return <span className={`${p6Typography.data} text-slate-950 dark:text-white`} title={value || undefined}>{value || "—"}</span>;
}

export function SecondaryLabelCell({ value }: Readonly<{ value?: string | null }>) {
  return <span className="font-normal text-slate-700 dark:text-slate-200" title={value || undefined}>{value || "—"}</span>;
}

export function CompactListCell({
  values,
  emptyLabel = "Aucun",
  visible = 3,
}: Readonly<{
  values?: readonly string[] | string | null;
  emptyLabel?: string;
  visible?: number;
}>) {
  const items = (Array.isArray(values) ? values : String(values || "").split(","))
    .map((value) => value.trim())
    .filter(Boolean);
  if (!items.length) return <SecondaryLabelCell value={emptyLabel} />;
  const shown = items.slice(0, visible);
  const remaining = items.slice(visible);
  return (
    <div className="flex max-w-72 flex-wrap items-center gap-1.5" data-golden-compact-list>
      {shown.map((item) => (
        <span key={item} className="inline-flex max-w-40 truncate rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200" title={item}>
          {item}
        </span>
      ))}
      {remaining.length > 0 && (
        <details className="relative" onClick={(event) => event.stopPropagation()}>
          <summary className="cursor-pointer list-none rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-normal text-indigo-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200">
            +{remaining.length}
          </summary>
          <div className="absolute left-0 z-40 mt-2 max-h-56 min-w-64 overflow-auto rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <p className="mb-2 text-[10px] font-normal uppercase tracking-wide text-slate-500">Toutes les valeurs</p>
            <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
              {items.map((item) => <li key={item} className="border-b border-slate-100 px-2 py-1 last:border-0 dark:border-slate-800">{item}</li>)}
            </ul>
          </div>
        </details>
      )}
    </div>
  );
}

export function StatusCell({ value, label }: Readonly<{ value?: string | null; label?: string }>) {
  return <P6RecordStatusBadge status={value} label={label}/>;
}

export function PriorityCell({ value }: Readonly<{ value?: string | null }>) {
  const semantic = projectPrioritySemantic(value || "");
  return <P6SemanticBadge label={semantic.label} tone={semantic.tone === "rose" ? "danger" : semantic.tone === "amber" ? "warning" : "neutral"} data-golden-semantic-cell data-tone={semantic.tone}/>;
}

export function PersonCell({ value }: Readonly<{ value?: string | null }>) {
  return <span className="font-normal text-indigo-700 dark:text-indigo-300" title={value || undefined}>{value || "Non renseigné"}</span>;
}

export function MoneyCell({ value, currency = "EUR", risk = false }: Readonly<{ value?: number | null; currency?: string; risk?: boolean }>) {
  const text = value == null ? "—" : formatP6Currency(value, { currency, fallback: "—" });
  return <span className={`font-normal ${value==null ? "text-slate-500 dark:text-slate-400" : risk ? "text-rose-700 dark:text-rose-300" : "text-slate-700 dark:text-slate-200"}`}>{text}</span>;
}

export function ProgressCell({ value }: Readonly<{ value?: number | null }>) {
  return <P6Progress value={value}/>;
}

const countTones = { risks: "text-rose-700 dark:text-rose-300", actions: "text-sky-700 dark:text-sky-300", deliverables: "text-emerald-700 dark:text-emerald-300", nonconformities: "text-amber-700 dark:text-amber-300" } as const;
export function CountSignalCell({ active, total, tone }: Readonly<{ active: number; total: number; tone: keyof typeof countTones }>) {
  return <span className={`font-normal ${countTones[tone]}`}>{active}/{total}</span>;
}

export function AuditScoreCell({ date, score }: Readonly<{ date?: string | null; score?: number | null }>) {
  if (!date) return <>Non disponible</>;
  const formatted = Number.isNaN(Date.parse(date)) ? date : formatP6Date(date, { fallback: "Non disponible" });
  const tone = score == null ? "text-slate-500" : score >= 80 ? "text-emerald-700 dark:text-emerald-300" : score >= 65 ? "text-amber-700 dark:text-amber-300" : "text-rose-700 dark:text-rose-300";
  return <div><span className="font-normal">{formatted}</span><span className={`block text-[10px] font-normal ${tone}`}>{score == null ? "Score non renseigné" : formatP6Percent(score, { precision: 1 })}</span></div>;
}

export function CommentCell({ value }: Readonly<{ value?: string | null }>) {
  const text = value || "—";
  return <span className="block max-w-56 truncate" title={value || "Aucun commentaire courant"}>{text}</span>;
}
