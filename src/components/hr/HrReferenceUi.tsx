"use client";
import {P6WorkflowSelector} from "@/components/p6/P6LocalSectionSelect";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Filter, Search, X, type LucideIcon } from "lucide-react";
import { GoldenBlock, goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import {ResourceKpiCard} from "./ResourceKpiCard";
import { P6ActionMenu, P6Info, P6SemanticBadge, type P6Tone } from "@/components/p6/P6Primitives";
import { type BusinessTone } from "@/lib/business/semantics";
import {semanticEntry} from "@/lib/business/taxonomies";

export type HrAccent = "indigo" | "emerald" | "amber" | "rose" | "sky" | "slate";

export const hrSelectClassName = goldenInputClassName;
export const hrInputClassName = goldenInputClassName;
export const hrCancelButtonClassName = goldenSecondaryButtonClassName;
export const hrSaveButtonClassName = goldenPrimaryButtonClassName;
export const hrResetButtonClassName = goldenSecondaryButtonClassName;

export const hrTableClassName =
  "w-full border-separate border-spacing-0 bg-white text-xs font-normal text-slate-700 dark:bg-slate-700/70 dark:text-slate-200";

export const hrTableHeaderClassName =
  "sticky top-0 z-20 bg-sky-50 text-[10px] font-black uppercase tracking-wide text-slate-500 dark:bg-slate-600 dark:text-slate-200";

export function HrResetFilters({ onReset, label = "Réinitialiser les filtres" }: { onReset: () => void; label?: string }) {
  return <div className="flex justify-end"><button type="button" onClick={onReset} className={hrResetButtonClassName}><X className="h-4 w-4" />{label}</button></div>;
}

export function HrColumnFilterMenu({
  label,
  values,
  compact = false,
  selected,
  onChange,
}: {
  label: string;
  compact?: boolean;
  values: string[];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState({ left: 16, top: 16 });
  const options = useMemo(() => [...new Set(values.map((value) => value.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true, sensitivity: "base" })), [values]);
  const visible = options.filter((value) => value.toLocaleLowerCase("fr").includes(search.trim().toLocaleLowerCase("fr")));
  const active = selected.length > 0;

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const bounds = anchorRef.current?.getBoundingClientRect();
      if (!bounds) return;
      const menuWidth = 288;
      const left = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, bounds.right - menuWidth));
      const estimatedHeight = Math.min(430, 182 + Math.min(options.length, 8) * 38);
      const openAbove = bounds.bottom + estimatedHeight > window.innerHeight && bounds.top > estimatedHeight;
      setPosition({ left, top: openAbove ? Math.max(12, bounds.top - estimatedHeight - 8) : Math.min(window.innerHeight - 80, bounds.bottom + 8) });
    };
    updatePosition();
    const close = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!anchorRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, options.length]);

  function toggle(value: string) {
    onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  }

  const menu = open && typeof document !== "undefined" ? createPortal(<div ref={menuRef} onClick={(event) => event.stopPropagation()} style={{ left: position.left, top: position.top }} className="fixed z-[300] w-72 overflow-hidden rounded-xl border border-slate-200 bg-white text-left normal-case tracking-normal shadow-2xl dark:border-slate-600 dark:bg-slate-700">
      <div className="border-b border-slate-100 p-3 dark:border-slate-600"><label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-indigo-500" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher dans la colonne" className={`${hrInputClassName} h-9 w-full pl-9 text-xs font-medium`} /></label></div>
      <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 dark:border-slate-600"><button type="button" onClick={() => onChange(options)} className="text-xs font-bold text-indigo-700 hover:underline dark:text-indigo-200">Tout sélectionner</button><button type="button" onClick={() => onChange([])} className="text-xs font-bold text-slate-500 hover:underline dark:text-slate-300">Effacer</button></div>
      <div className="max-h-64 overflow-auto p-2">{visible.map((value) => <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-indigo-50 dark:text-slate-100 dark:hover:bg-indigo-900/30"><input type="checkbox" checked={selected.includes(value)} onChange={() => toggle(value)} className="sr-only" /><span className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border ${selected.includes(value) ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white"}`}>{selected.includes(value) && <Check className="h-3 w-3" />}</span><span className="truncate" title={value}>{value}</span></label>)}{!visible.length && <p className="px-3 py-6 text-center text-xs font-semibold text-slate-400">Aucune valeur</p>}</div>
      <div className="flex justify-end border-t border-slate-100 p-2 dark:border-slate-600"><button type="button" onClick={() => setOpen(false)} className="inline-flex h-8 items-center rounded-lg bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-700">Appliquer</button></div>
    </div>, document.body) : null;

  return <div className="relative min-w-max">
    <button ref={anchorRef} type="button" onClick={(event) => { event.stopPropagation(); setOpen((current) => !current); }} className={`group flex ${compact ? "w-6" : "w-full min-w-28"} items-center justify-between gap-2 text-left ${active ? "text-indigo-700 dark:text-indigo-200" : "text-inherit"}`} aria-label={`Filtrer la colonne ${label}`} aria-expanded={open}>
      {!compact && <span>{label}</span>}<span className={`relative inline-flex h-5 w-5 items-center justify-center rounded-md transition ${active ? "bg-indigo-600 text-white" : "text-slate-400 group-hover:bg-indigo-100 group-hover:text-indigo-700"}`}>{active ? <Filter className="h-3 w-3" /> : <ChevronDown className="h-3.5 w-3.5" />}</span>
    </button>
    {menu}
  </div>;
}

export function HrSectionCard({
  icon: Icon,
  title,
  description,
  right,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return <GoldenBlock semantic="information" icon={Icon} title={title} subtitle={description} right={right}>{children}</GoldenBlock>;
}

export function HrMetricCard(props:Parameters<typeof ResourceKpiCard>[0]) {
  return <ResourceKpiCard {...props}/>;
}

export function HrInfo({ label, value, accent = "slate" }: { label: string; value: ReactNode; accent?: HrAccent }) {
  return <P6Info label={label} value={value} accent={accent}/>;
}

const hrStatusTranslations: Record<string, string> = {
  completed: "Clôturé", closed: "Clôturé", done: "Terminé", delivered: "Livré", accepted: "Accepté",
  approved: "Validé", validated: "Validé", manager_approved: "Validé manager", hr_approved: "Validé RH", hr_provisional: "Validé RH (provisoire)",
  in_progress: "En cours", active: "En cours", pending: "En attente", on_hold: "En attente", submitted: "Soumis",
  prepared: "Préparé", draft: "Brouillon", not_started: "Non démarré", planned: "Planifié", open: "Ouvert", sent_to_manager: "Envoyé au manager",
  rejected: "Refusé", blocked: "Bloqué", delayed: "En retard", late: "En retard", overdue: "En retard", cancelled: "Annulé", archived: "Archivé",
  review: "En revue", compliant: "Conforme", partially_compliant: "Partiellement conforme", non_compliant: "Non conforme",
  not_applicable: "Non applicable", invoiced: "Facturé", collected: "Encaissé", unpaid: "Non réglé", partially_paid: "Partiellement réglé",
};

export function hrStatusLabel(status?: string | null) {
  const normalized = String(status || "").trim().toLowerCase();
  return hrStatusTranslations[normalized] || status || "Non renseigné";
}

export function HrStatusBadge({ status, label }: { status?: string | null; label?: string }) {
  const normalized = String(status || "").toLowerCase();
  const fallbackTone:BusinessTone = normalized === "completed" || normalized === "closed" || normalized === "done" || normalized === "delivered" || normalized === "accepted" || normalized === "approved" || normalized === "validated" || normalized === "manager_approved" || normalized === "hr_approved" || normalized === "hr_provisional" || normalized === "compliant"
    ? "success"
    : normalized === "in_progress" || normalized === "active" || normalized === "pending" || normalized === "on_hold" || normalized === "submitted" || normalized === "manager_input" || normalized === "employee_input" || normalized === "calibration"
      ? "warning"
      : normalized === "prepared" || normalized === "draft" || normalized === "not_started" || normalized === "planned" || normalized === "open" || normalized === "sent_to_manager"
        ? "info"
        : normalized === "rejected" || normalized === "blocked" || normalized === "delayed" || normalized === "late" || normalized === "non_compliant"
          ? "danger"
          : "neutral";
  const tone=semanticEntry(normalized)?.tone??fallbackTone;
  return <P6SemanticBadge label={label || hrStatusLabel(status)} semanticValue={normalized} tone={tone as P6Tone} />;
}

export function HrActionMenu({
  labels,
  onView,
  onEdit,
  onArchive,
  onRestore,
  canRestore = false,
}: {
  labels: { view: string; edit: string; archive: string; restore: string };
  onView?: () => void;
  onEdit?: () => void;
  onArchive?: () => void | Promise<void>;
  onRestore?: () => void | Promise<void>;
  canRestore?: boolean;
}) {
  return <P6ActionMenu
    label="Actions de la fiche"
    archived={canRestore}
    onView={onView}
    onEdit={onEdit}
    onArchive={onArchive ? () => void onArchive() : undefined}
    onReactivate={onRestore ? () => void onRestore() : undefined}
    archiveLabel={labels.archive === "Suspendre" ? "Suspendre" : "Archiver"}
  />;
}

/** Deprecated import names; all chart rendering is owned by P6. */
export { P6ChartCard as HrChartCard } from "@/components/p6/P6ChartCard";
export type { P6ChartType as HrChartType, P6ChartSeries as HrChartSeries, P6ChartExportConfig as HrChartExportConfig } from "@/components/p6/P6ChartCard";

/** Same Golden selector; exclusive views in the same select control, no RH tabs. */
export function ResourceWorkflowSelector<T extends string>(props:Parameters<typeof P6WorkflowSelector<T>>[0]){
 return <P6WorkflowSelector {...props} presentation="select"/>;
}
