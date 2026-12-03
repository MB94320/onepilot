"use client";

import {P6Progress} from './P6Progress';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {getP6SurfaceCopy} from '@/lib/p6-ui/surfaceCopy';
import {p6CalendarDisplay,p6ProgressValue} from '@/lib/p6-ui/cellPresentation';
import { Children, createContext, useContext, useId, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { BarChart3, ChevronDown, CircleHelp, LoaderCircle, Layers, Clock3, CheckCircle2, ListChecks, RefreshCw, FileQuestion, AlertTriangle, FolderKanban, Info, CircleAlert, type LucideIcon } from "lucide-react";
import { goldenPanelClassName, GoldenDrawer, GoldenFilterBlock, GoldenHeader, GoldenHeaderHelpOutletContext, GoldenKpi, GoldenSectionCard, GoldenTabs, goldenButtonClassName, goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import ActionMenu from "@/components/ui/ActionMenu";
import Modal from "@/components/ui/Modal";
import { HelpRegistry, StatusRegistry, type HelpEntry } from "@/lib/v18-core";
import { p6Typography } from "@/lib/p6-ui/typography";
import { formState } from "@/lib/p6-ui/contracts";
import { ColorRegistry,businessBadgeMetadata } from "@/lib/business/semantics";
import {P6SemanticBadge} from "./P6SemanticBadge";
import {P6ListViewport} from "./P6ListViewport";
export {P6SemanticBadge} from "./P6SemanticBadge";
import { formatP6Metric, type P6MetricFormat } from "@/lib/p6-ui/formatters";
import {kpiSemantics,type KpiMeaning} from '@/lib/p6-ui/kpiSemantics';

export type P6Tone = "neutral" | "success" | "warning" | "danger" | "info";
const tones: Record<P6Tone, string> = ColorRegistry;
export function P6StatusBadge({ status, detail }: { status: keyof typeof StatusRegistry; detail?: string }) {
  const language = useP6SelectorLanguage();
  const entry = Object.hasOwn(StatusRegistry,status) ? StatusRegistry[status] : undefined;
  if(!entry)return <P6SemanticBadge label={language==='EN'?'Unknown status':'Statut inconnu'} semanticValue="unknown" tone="neutral" detail={detail}/>;
  return <P6SemanticBadge label={language === 'EN' ? entry.en : entry.fr} semanticValue={status} tone={entry.color} detail={detail} />;
}
export function P6Button({ variant = "secondary", loading = false, disabledReason, disabled, children, className = "", type = "button", ...props }: ComponentProps<"button"> & { variant?: "primary" | "secondary" | "success" | "warning" | "danger" | "ghost" | "icon"; loading?: boolean; disabledReason?: string }) {
  const classes = variant === "primary" ? goldenPrimaryButtonClassName : variant === "secondary" ? goldenSecondaryButtonClassName : ["success", "warning", "danger"].includes(variant) ? `${goldenButtonClassName} border ${tones[variant as P6Tone]}` : `${goldenButtonClassName} text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 ${variant === "icon" ? "w-9 p-0" : ""}`;
  return <button {...props} type={type} disabled={disabled || loading} aria-busy={loading || undefined} title={(disabled || loading) && disabledReason ? disabledReason : props.title} className={`${classes} disabled:cursor-not-allowed disabled:opacity-60 ${className}`}>{loading && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />}{children}</button>;
}
export function P6PageHeader({ title, description, subtitle, context, metadata, actions, primaryAction, help, helpAction, guidance }: { title: string; description?: string; subtitle?: string; context?: string; metadata?: ReactNode; actions?: ReactNode; primaryAction?: ReactNode; help?: HelpEntry; helpAction?: ReactNode; guidance?: ReactNode }) {
  const setActionTarget = useContext(PageActionsOutletContext);
  return <div data-p6-page-header className="space-y-2">{context && <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">{context}</p>}<GoldenHeader title={title} subtitle={description ?? subtitle} helpAction={helpAction??(help&&<P6Help entry={help} presentation="header"/>)} actions={actions} primaryAction={setActionTarget || primaryAction ? <>{primaryAction}{setActionTarget && <span ref={setActionTarget} data-p6-page-actions className="contents"/>}</> : undefined} guidance={guidance} />{metadata}</div>;
}
const PageActionsContext = createContext<HTMLSpanElement | null>(null);
const PageActionsOutletContext = createContext<((target: HTMLSpanElement | null) => void) | null>(null);
type P6PageComposition = {
  navigation?: ReactNode;
  header: ReactNode;
  form?: ReactNode;
  kpis?: ReactNode;
  scope?: ReactNode;
  selector?: ReactNode;
};

const pageSlots = ["navigation", "header", "form", "kpis", "scope", "selector"] as const;

export function P6PageShell({ children, className = "", composition }: {
  children: ReactNode;
  className?: string;
  composition?: P6PageComposition;
}) {
  const [target, setTarget] = useState<HTMLSpanElement | null>(null);
  return (
    <PageActionsContext.Provider value={target}>
      <PageActionsOutletContext.Provider value={setTarget}>
      <div data-p6-page-shell data-p6-page-composition={composition?"structured":"legacy"} className={`mx-auto w-full min-w-0 max-w-full space-y-4 ${className}`}>
        {composition ? <>
          {pageSlots.map(slot=>composition[slot]&&<div key={slot} data-p6-page-slot={slot} className="min-w-0">{composition[slot]}</div>)}
          {children&&<div data-p6-page-slot="content" className="min-w-0 space-y-4">{children}</div>}
        </> : children}
      </div>
      </PageActionsOutletContext.Provider>
    </PageActionsContext.Provider>
  );
}
/** Explicit operational layout: two thirds primary, one third secondary; stacked on mobile. */
export function P6WorkspaceColumns({ primary, secondary, footer }: { primary: ReactNode; secondary: ReactNode; footer?: ReactNode }) {
  const copy = getP6SurfaceCopy(useP6SelectorLanguage());
  return <div data-p6-workspace-columns className="space-y-4"><div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"><div className="min-w-0 space-y-4">{primary}</div><aside className="min-w-0 space-y-4" aria-label={copy.context}>{secondary}</aside></div>{footer}</div>;
}

/** Keeps a nested editor's state local while placing its primary action in the page header. */
export function P6PageActions({children}: {children: ReactNode}) {
  const target = useContext(PageActionsContext);
  const hasShell = useContext(PageActionsOutletContext) !== null;
  return target ? createPortal(children, target) : hasShell ? null : <>{children}</>;
}
export function P6PropertyGrid({items, columns = 4}: {items: readonly {label: string; value: ReactNode}[]; columns?: 2 | 4}) {
  const language=useP6SelectorLanguage();
  const locale=language==='EN'?'en':'fr';
  const missing=getP6SurfaceCopy(language).missing;
  return <dl data-p6-property-grid className={`grid gap-x-6 gap-y-4 ${items.length > 1 ? "sm:grid-cols-2" : ""} ${columns === 4 && items.length > 1 ? "xl:grid-cols-4" : ""}`}>
    {items.map(({label,value})=>{
      const field={key:label,label};
      const scalar=typeof value==='string'||typeof value==='number';
      const progress=scalar?p6ProgressValue(field,value):undefined;
      const date=scalar?p6CalendarDisplay(value,locale):null;
      const badge=scalar?businessBadgeMetadata(field):undefined;
      const content=progress!==undefined?<P6Progress value={progress} label={label}/>:date
        ??(badge?<P6SemanticBadge label={String(value)} category={badge.kind==='category'?badge.namespace??label:undefined}/>:value??missing);
      return <div key={label} className="min-w-0"><dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
        <dd className={`mt-1 break-words [overflow-wrap:anywhere] ${p6Typography.body}`}>{content}</dd></div>;
    })}
  </dl>;
}
export function P6Info({label,value}: {label: string; value: ReactNode; accent?: string}) {return <P6PropertyGrid columns={2} items={[{label,value}]}/>;}
export function P6EntityCard({title, reference, description, badges, actions, children, onView, density = 'standard'}: {title: string; reference?: string; description?: string; badges?: ReactNode; actions?: ReactNode; children?: ReactNode; onView?: () => void; density?: 'standard' | 'compact'}) {
  const compact = density === 'compact';
  return <article data-p6-entity-card data-density={density} className={`${goldenPanelClassName} ${compact ? 'p-3' : 'p-4'} transition-colors hover:border-indigo-300 dark:hover:border-indigo-500`}><header className="flex items-start justify-between gap-3"><div className="min-w-0">{reference && <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{reference}</p>}<h3 className={`${p6Typography.cardTitle} ${compact ? 'line-clamp-2' : ''}`}>{onView ? <button type="button" onClick={onView} className="text-left hover:text-indigo-600 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:text-indigo-300">{title}</button> : title}</h3>{description && <p className={`mt-1 ${compact ? 'line-clamp-1' : 'line-clamp-2'} text-xs text-slate-600 dark:text-slate-300`}>{description}</p>}</div>{actions}</header>{badges && <div className={`${compact ? 'mt-2' : 'mt-3'} flex flex-wrap gap-2`}>{badges}</div>}{children && <P6ListViewport label={title} className={`${compact ? 'mt-2 pt-2' : 'mt-4 pt-3'} border-t border-slate-100 dark:border-slate-800`}>{children}</P6ListViewport>}</article>;
}
export function P6KpiCard({ tone, accent, meaning, ...props }: Omit<ComponentProps<typeof GoldenKpi>, "tone" | "accent" | "icon"> & { tone?: P6Tone; meaning?:KpiMeaning; accent?: ComponentProps<typeof GoldenKpi>["accent"]; icon?: ComponentProps<typeof GoldenKpi>["icon"] }) {
  const semantic=meaning?kpiSemantics[meaning]:undefined;
  const canonicalTone = tone ?? semantic?.tone ?? ({ indigo: "neutral", slate: "neutral", sky: "info", emerald: "success", amber: "warning", rose: "danger" } as Record<string, P6Tone>)[accent ?? ""] ?? "neutral";
  const color = tone||semantic ? ({ neutral: "slate", success: "emerald", warning: "amber", danger: "rose", info: "sky" } as const)[canonicalTone] : accent;
  const icons={volume:Layers,progress:Clock3,complete:CheckCircle2,actions:ListChecks,review:RefreshCw,missing:FileQuestion,alert:AlertTriangle,context:FolderKanban,unknown:CircleHelp};
  const Icon=semantic?icons[semantic.icon]:BarChart3;
  return <div data-p6-kpi-tone={canonicalTone} data-p6-kpi-meaning={meaning} className="min-w-0"><GoldenKpi {...props} icon={props.icon ?? Icon} accent={color} /></div>;
}
export function P6SectionCard(props: ComponentProps<typeof GoldenSectionCard>) { return <GoldenSectionCard {...props} />; }
export function P6MetricValue({ value, format, className = "" }: { value: number | null | undefined; format: P6MetricFormat; className?: string }) {
  return <span data-p6-metric-unit={format.unit} className={className}>{formatP6Metric(value, format)}</span>;
}
export function P6KpiGroup({ children }: { children: ReactNode }) {
  const english = useP6SelectorLanguage() === 'EN';
  if (Children.count(children) > 4) throw new Error("Maximum quatre KPI primaires par page.");
  return <section data-p6-kpi-grid aria-label={english ? 'Key indicators' : 'Indicateurs principaux'} className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</section>;
}
export const P6KpiGrid = P6KpiGroup;
export function P6CardGrid({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section data-p6-card-grid className={`grid gap-3 sm:grid-cols-2 xl:grid-cols-3 ${className}`}>{children}</section>;
}
/** Same executable engine, never a second menu implementation. */
const P6RowActionMenuContext=createContext(false);
/** Explicit workspace presentation policy; it never adds executable actions. */
export function P6RowActionMenuProvider({menuOnly,children}:{menuOnly:boolean;children:ReactNode}){return <P6RowActionMenuContext.Provider value={menuOnly}>{children}</P6RowActionMenuContext.Provider>;}
export function P6ActionMenu(props: ComponentProps<typeof ActionMenu>) { const menuOnly=useContext(P6RowActionMenuContext);return <ActionMenu {...props} menuLayer={600} singleActionDirect={!menuOnly} showUnavailableStandardActions={false} />; }
export const P6Drawer = GoldenDrawer;
export function P6Modal({ title, open, onClose, onConfirm, confirmLabel, loading, destructive, children }: { title: string; open: boolean; onClose: () => void; onConfirm?: () => void | Promise<void>; confirmLabel?: string; loading?: boolean; destructive?: boolean; children: ReactNode }) {
  const copy = getP6SurfaceCopy(useP6SelectorLanguage());
  return <Modal title={title} open={open} onClose={() => { if (!loading) onClose(); }}><div className="space-y-4">{destructive && <p role="note" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950 dark:text-rose-200">{copy.confirmationRequired}</p>}{children}<footer className="sticky bottom-0 flex justify-end gap-2 bg-white pt-4 dark:bg-slate-900"><P6Button disabled={loading} onClick={onClose}>{copy.cancel}</P6Button>{onConfirm && <P6Button variant={destructive ? "danger" : "primary"} loading={loading} onClick={() => void onConfirm()}>{confirmLabel ?? copy.confirm}</P6Button>}</footer></div></Modal>;
}
export function P6Form({ dirty, valid, onSave, children, submitLabel }: { dirty: boolean; valid: boolean; onSave: () => Promise<void>; children: ReactNode; submitLabel?: string }) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const id = useId();
  const language = useP6SelectorLanguage();
  const copy = getP6SurfaceCopy(language);
  const state = formState(dirty, valid, submitting, language);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state.canSave) return;
    setSubmitting(true); setError(""); setSuccess(false);
    try { await onSave(); setSuccess(true); } catch { setError("save_failed"); } finally { setSubmitting(false); }
  }
  return <form onSubmit={submit} className="space-y-4" aria-busy={submitting}>{children}{error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{copy.saveError}</p>}{success && !dirty && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{copy.saved}</p>}<div className="flex flex-wrap items-center justify-end gap-3"><p id={id} className="text-xs text-slate-600 dark:text-slate-300">{state.reason}</p><P6Button type="submit" variant="primary" loading={submitting} disabled={!state.canSave} disabledReason={state.reason} aria-describedby={id}>{submitLabel ?? copy.save}</P6Button></div></form>;
}
const coverageTones = {
  info: {icon: Info, style: "border-sky-200 border-s-sky-500 bg-sky-50/40 text-sky-900 dark:border-sky-900 dark:border-s-sky-400 dark:bg-sky-950/25 dark:text-sky-100"},
  warning: {icon: AlertTriangle, style: "border-amber-200 border-s-amber-500 bg-white text-amber-900 dark:border-amber-900 dark:border-s-amber-400 dark:bg-slate-900 dark:text-amber-100"},
  danger: {icon: CircleAlert, style: "border-rose-200 border-s-rose-500 bg-rose-50/40 text-rose-900 dark:border-rose-900 dark:border-s-rose-400 dark:bg-rose-950/25 dark:text-rose-100"},
} as const;

/** Inline coverage or source status, with an optional recovery action. */
export function P6CoverageNotice({title, children, tone = "info", action}: {title: string; children: ReactNode; tone?: keyof typeof coverageTones; action?: ReactNode}) {
  const {icon: Icon, style} = coverageTones[tone];
  return <div data-p6-coverage-notice={tone} className={`flex min-w-0 flex-wrap items-start gap-x-3 gap-y-2 rounded-xl border border-s-4 px-3 py-2.5 ${style}`}>
    <Icon aria-hidden className="mt-0.5 size-4 shrink-0"/>
    <div role={tone === "danger" ? "alert" : "status"} className="min-w-0 flex-1 basis-40">
      <p className="text-xs font-semibold leading-5">{title}</p>
      <div className="break-words text-xs leading-5 text-slate-700 dark:text-slate-200">{children}</div>
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>;
}

export function P6EmptyState({ title, description, action }: { title: ReactNode; description?: string; action?: ReactNode }) {
  return <div data-p6-empty-state className="px-4 py-4 text-center"><h3 className={p6Typography.cardTitle}>{title}</h3>{description && <p className={`mt-2 ${p6Typography.metadata}`}>{description}</p>}{action && <div className="mt-3">{action}</div>}</div>;
}
export function P6Accordion({ title, children, defaultOpen = false,open,onOpenChange,id,icon:Icon }: { title: string; children: ReactNode; defaultOpen?: boolean;open?:boolean;onOpenChange?:(open:boolean)=>void;id?:string;icon?:LucideIcon }) {
  return <details id={id} data-p6-accordion open={open??defaultOpen} onToggle={onOpenChange?event=>onOpenChange(event.currentTarget.open):undefined} className="group rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"><summary className="cursor-pointer list-none rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-900 marker:hidden focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-slate-100"><span className="flex min-w-0 items-center gap-2">{Icon && <Icon aria-hidden className="size-4 shrink-0 text-indigo-600 dark:text-indigo-300"/>}<span className="min-w-0 flex-1">{title}</span><ChevronDown aria-hidden className="size-4 shrink-0 text-slate-500 motion-safe:transition-transform group-open:rotate-180 dark:text-slate-400"/></span></summary><div className="border-t border-slate-200 p-4 dark:border-slate-700">{children}</div></details>;
}
export function P6Loading({ label: customLabel, rows = 5 }: { label?: string; rows?: number }) {
  const copy = getP6SurfaceCopy(useP6SelectorLanguage());
  const label = customLabel ?? copy.loading;
  return <div data-p6-loading className="space-y-3 p-4">
    <p role="status" className={`flex items-center gap-2 ${p6Typography.metadata}`}>
      <LoaderCircle aria-hidden className="size-4 shrink-0 motion-safe:animate-spin" />
      {label}
    </p>
    {Array.from({ length: rows }, (_, index) => <div key={index} aria-hidden className="h-9 rounded-lg bg-slate-200 motion-safe:animate-pulse dark:bg-slate-700" />)}
  </div>;
}
/** Short business guidance in normal page flow; full details never open a drawer. */
export function P6InlineGuidance({title,summary,children}:{title:string;summary:string;children?:ReactNode}){
 const english = useP6SelectorLanguage() === "EN";
 return <aside data-p6-inline-guidance aria-label={title} className={`min-w-0 space-y-1 ${p6Typography.metadata}`}><p>{summary}</p>{children&&<details className="group"><summary className="w-fit cursor-pointer rounded-sm text-xs font-medium text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-indigo-300">{english ? "Business guidance" : "Repères métier"}</summary><P6ListViewport label={title} className="mt-2 space-y-3">{children}</P6ListViewport></details>}</aside>;
}
export function P6HeaderHelp({ title, children, defaultOpen = false }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const english = useP6SelectorLanguage() === "EN";
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const outlet = useContext(GoldenHeaderHelpOutletContext);
  const closeHelp = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const panel = (
    <section
      id={panelId}
      aria-labelledby={panelId + "-title"}
      hidden={!open}
      data-p6-header-help
      className={goldenPanelClassName + " w-full min-w-0 basis-full space-y-3 p-4 text-sm"}
      onKeyDown={event => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        closeHelp();
      }}
    >
      {open && <>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <h2 id={panelId + "-title"} className={p6Typography.sectionTitle}>{title}</h2>
          <P6Button onClick={closeHelp}>{english ? "Close help" : "Fermer l’aide"}</P6Button>
        </div>
        {children}
      </>}
    </section>
  );
  return <>
    <P6Button
      ref={trigger}
      data-p6-help-action
      aria-controls={panelId}
      aria-expanded={open}
      onClick={() => setOpen(value => !value)}
      onKeyDown={event => {
        if (!open || event.key !== "Escape") return;
        event.stopPropagation();
        closeHelp();
      }}
    >
      <CircleHelp aria-hidden size={16} />
      {english ? "Help" : "Aide"}
    </P6Button>
    {outlet === undefined ? panel : outlet && createPortal(panel, outlet)}
  </>;
}
export function P6Help({ entry, page, presentation="inline" }: { entry?: HelpEntry; page?: string; presentation?:"inline"|"header" }) {
 const content=entry??(page?HelpRegistry.get(page):undefined);
 if(!content)return null;
 const details=<dl className="grid gap-3 sm:grid-cols-2">{[["Contenu",content.contains],["Pour qui",content.audience],["Utilisation",content.actions],["Liens entre modules",content.relations]].map(([label,text])=><div key={label}><dt className="text-xs font-semibold text-slate-700 dark:text-slate-200">{label}</dt><dd className="mt-1">{text}</dd></div>)}</dl>;
 return presentation==="header" ? <P6HeaderHelp title="Aide de la page"><p>{content.why}</p>{details}</P6HeaderHelp> : <P6InlineGuidance title="Repères de la page" summary={content.why}>{details}</P6InlineGuidance>;
}
export function P6SearchField({ value, onChange, label: customLabel, placeholder: customPlaceholder, showLabel=false }: { value: string; onChange: (value: string) => void; label?: string; placeholder?: string; showLabel?:boolean }) {
  const english = useP6SelectorLanguage() === 'EN';
  const searchPrompt = english ? 'Search results' : 'Rechercher dans les résultats';
  const label = customLabel ?? (showLabel ? (english ? 'Search' : 'Recherche') : searchPrompt);
  const placeholder = customPlaceholder ?? `${searchPrompt}…`;
  return <label className="block text-xs font-medium text-slate-700 dark:text-slate-200"><span className={showLabel?"mb-1 block":"sr-only"}>{label}</span><input type="search" aria-label={label} value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} className={goldenInputClassName} /></label>;
}
export function P6FilterBar({ search, onSearch, children, ...props }: Omit<ComponentProps<typeof GoldenFilterBlock>, "children"> & { search: string; onSearch: (value: string) => void; children?: ReactNode }) {
  return <GoldenFilterBlock {...props}><P6SearchField value={search} onChange={onSearch} showLabel />{children}</GoldenFilterBlock>;
}
export function P6Tabs<T extends string>(props: ComponentProps<typeof GoldenTabs<T>>) {
  return <div onKeyDown={event => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="tab"]:not([disabled])'));
    const index = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    tabs[next]?.focus(); tabs[next]?.click();
  }}><GoldenTabs {...props} /></div>;
}
