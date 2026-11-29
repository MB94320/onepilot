"use client";

import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {getP6SurfaceCopy} from "@/lib/p6-ui/surfaceCopy";
import "./golden.css";
import {P6ListViewport} from "@/components/p6/P6ListViewport";
import {namedGoldenFilters} from '@/lib/p6-ui/namedFilterNodes';

import { createPortal } from "react-dom";
import { Children, createContext, useContext, useCallback, useEffect, useId, useRef, useState, type ComponentType, type HTMLAttributes, type ReactNode, type RefObject } from "react";
import {P6PageFilterProvider,useP6PageFilterContext} from "@/components/p6/P6PageFilterContext";
import Modal from '@/components/ui/Modal';
import { P6ViewSwitcher } from "@/components/p6/P6ViewSwitcher";
import { p6Typography } from "@/lib/p6-ui/typography";
import {p6TopDrawer,p6OverlayPortalRoot} from '@/lib/p6-ui/overlayStack';
import {P6DrawerFooterContext} from '@/components/p6/P6DrawerLayout';
import { BarChart3, BellRing, ChevronDown, Filter, FolderKanban, Maximize2, Minimize2, RotateCcw, X, type LucideIcon } from "lucide-react";

export const goldenButtonClassName = `inline-flex h-9 items-center justify-center gap-2 rounded-xl px-3 ${p6Typography.control} transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950`;
export const goldenSecondaryButtonClassName = `${goldenButtonClassName} p6-golden-button-secondary border border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-200`;
export const goldenPrimaryButtonClassName = `${goldenButtonClassName} p6-golden-button-primary border border-indigo-200 bg-indigo-50 text-indigo-800 shadow-sm hover:border-indigo-300 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/55 dark:text-indigo-200 dark:hover:bg-indigo-900/60`;
export const goldenSelectedButtonClassName = `${goldenButtonClassName} border border-indigo-200 bg-indigo-50 text-indigo-800 shadow-sm ring-1 ring-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/65 dark:text-indigo-200 dark:ring-indigo-900/70`;
// Founder strict cutover: one compact green Exporter across all dataset surfaces.
export const goldenExcelButtonClassName = `${goldenButtonClassName} border border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-300 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/50`;
export const goldenPdfButtonClassName = goldenSecondaryButtonClassName;
export const goldenPanelClassName = "overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-700/60 dark:bg-slate-900";
export const goldenSectionTitleClassName = p6Typography.sectionTitle;
export const goldenPanelHeaderClassName = "border-b border-slate-200/70 px-4 py-3 dark:border-slate-700/50";
export const goldenInputClassName = "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-indigo-500 dark:focus:ring-indigo-950";
export const goldenDatasetSelectClassName = "h-9 rounded-xl border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";

export function GoldenPanel({ as: Tag = "section", children, className = "", ...props }: HTMLAttributes<HTMLElement> & { as?: "section" | "article" | "div" }) {
  return <Tag {...props} data-p6-panel className={`${goldenPanelClassName} ${className}`}>{children}</Tag>;
}

export type GoldenBlockSemantic = "analysis-scope" | "operational" | "priority-shortcuts" | "decision-summary" | "recent-activity" | "chart" | "alert-summary" | "alert" | "recommendation" | "information" | "finance" | "quality" | "risk";
type GoldenHeaderTone = "primary" | "attention" | "danger" | "information" | "neutral";
const headerTones: Record<GoldenHeaderTone, string> = {
  primary: "bg-indigo-50/40 dark:bg-indigo-950/15",
  attention: "bg-amber-50/40 dark:bg-amber-950/15",
  danger: "bg-rose-50/40 dark:bg-rose-950/15",
  information: "bg-sky-50/40 dark:bg-sky-950/15",
  neutral: "bg-slate-50/40 dark:bg-slate-800/15",
};
const headerIconTones: Record<GoldenHeaderTone, string> = {
  primary: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
  attention: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  danger: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  information: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  neutral: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};
const blockSemantics: Record<GoldenBlockSemantic, { header: string; icon: string; counter: string }> = {
  "analysis-scope": { header: "from-indigo-50/90 via-white to-sky-50/70 dark:from-indigo-950/45 dark:via-slate-900 dark:to-sky-950/30", icon: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300", counter: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200" },
  operational: { header: "from-emerald-50/90 via-white to-teal-50/60 dark:from-emerald-950/40 dark:via-slate-900 dark:to-teal-950/25", icon: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", counter: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" },
  "priority-shortcuts": { header: "from-amber-50/90 via-white to-yellow-50/60 dark:from-amber-950/40 dark:via-slate-900 dark:to-yellow-950/25", icon: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300", counter: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" },
  "decision-summary": { header: "from-violet-50/90 via-white to-indigo-50/70 dark:from-violet-950/40 dark:via-slate-900 dark:to-indigo-950/30", icon: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300", counter: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200" },
  "recent-activity": { header: "from-rose-50/90 via-white to-violet-50/60 dark:from-rose-950/35 dark:via-slate-900 dark:to-violet-950/30", icon: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300", counter: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200" },
  chart: { header: "from-indigo-50/80 via-white to-sky-50/60 dark:from-indigo-950/35 dark:via-slate-900 dark:to-sky-950/25", icon: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300", counter: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200" },
  "alert-summary": { header: "from-sky-50/90 via-white to-blue-50/60 dark:from-sky-950/40 dark:via-slate-900 dark:to-blue-950/25", icon: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300", counter: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200" },
  alert: { header: "from-rose-50/90 via-white to-amber-50/50 dark:from-rose-950/40 dark:via-slate-900 dark:to-amber-950/20", icon: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300", counter: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200" },
  recommendation: { header: "from-emerald-50/90 via-white to-teal-50/60 dark:from-emerald-950/40 dark:via-slate-900 dark:to-teal-950/25", icon: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", counter: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" },
  information: { header: "from-sky-50/90 via-white to-slate-50/60 dark:from-sky-950/40 dark:via-slate-900 dark:to-slate-800/60", icon: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300", counter: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200" },
  finance: { header: "from-emerald-50/90 via-white to-green-50/60 dark:from-emerald-950/40 dark:via-slate-900 dark:to-green-950/25", icon: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", counter: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" },
  quality: { header: "from-amber-50/90 via-white to-yellow-50/60 dark:from-amber-950/40 dark:via-slate-900 dark:to-yellow-950/25", icon: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300", counter: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" },
  risk: { header: "from-rose-50/90 via-white to-red-50/60 dark:from-rose-950/40 dark:via-slate-900 dark:to-red-950/25", icon: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300", counter: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200" },
};

export const GoldenHeaderHelpOutletContext = createContext<HTMLDivElement | null | undefined>(undefined);

export function GoldenHeader({ title, subtitle, helpAction, actions, primaryAction, guidance }: Readonly<{ title: string; subtitle?: string; helpAction?: ReactNode; actions?: ReactNode; primaryAction?: ReactNode; guidance?: ReactNode }>) {
  const [helpOutlet, setHelpOutlet] = useState<HTMLDivElement | null>(null);
  return <header className="flex min-h-12 min-w-0 max-w-full flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
    <div className="min-w-0 lg:flex-1"><h1 className={`[overflow-wrap:anywhere] ${p6Typography.pageTitle}`}>{title}</h1>{subtitle && <p className="mt-1 max-w-3xl [overflow-wrap:anywhere] text-sm leading-5 text-slate-600 dark:text-slate-300">{subtitle}</p>}</div>
    {(helpAction||actions||primaryAction) && <div data-p6-header-actions className="flex min-w-0 max-w-full flex-wrap items-center gap-2 lg:justify-end">
      {helpAction && <GoldenHeaderHelpOutletContext.Provider value={helpOutlet}>
        <span data-p6-header-slot="help" className="contents">{helpAction}</span>
      </GoldenHeaderHelpOutletContext.Provider>}
      {actions&&<span data-p6-header-slot="secondary" className="contents">{actions}</span>}
      {primaryAction&&<span data-p6-header-slot="primary" className="contents">{primaryAction}</span>}
    </div>}
    {guidance && <div data-p6-header-guidance className="w-full min-w-0 basis-full">{guidance}</div>}
    {helpAction && <div ref={setHelpOutlet} data-p6-header-help-outlet className="contents" />}
  </header>;
}

export function GoldenKpi({ icon: Icon, label, value, description, tone, accent }: Readonly<{ icon: ComponentType<{ className?: string; strokeWidth?: number }>; label: string; value: ReactNode; description?: string; tone?: GoldenAccent; accent?: string }>) {
  const tones = { indigo: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300", sky: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300", emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300", amber: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300", rose: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300", slate: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" };
  const selectedTone = (tone || accent || "slate") as keyof typeof tones;
  return <article data-golden-kpi data-golden-kpi-accent={tones[selectedTone] ? selectedTone : "slate"} className={`flex min-h-20 min-w-0 items-start gap-2.5 p-3 ${goldenPanelClassName}`}><span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-current/10 ${tones[selectedTone] || tones.slate}`}><Icon aria-hidden className="size-[1.125rem]" /></span><div className="min-w-0 flex-1"><p className={p6Typography.kpiValue}>{value}</p><p title={label} className={`mt-1 break-words ${p6Typography.kpiLabel}`}>{label}</p>{description && <p title={description} className={`mt-1 break-words [overflow-wrap:anywhere] leading-4 ${p6Typography.helper}`}>{description}</p>}</div></article>;
}

export type GoldenAccent="indigo"|"emerald"|"amber"|"rose"|"sky"|"slate";
export function GoldenInfo({label,value,accent="slate"}:Readonly<{label:string;value:ReactNode;accent?:GoldenAccent}>){
  const tones:Record<GoldenAccent,string>={
    indigo:"text-indigo-800 dark:text-indigo-200",
    emerald:"text-emerald-800 dark:text-emerald-200",
    amber:"text-amber-900 dark:text-amber-200",
    rose:"text-rose-800 dark:text-rose-200",
    sky:"text-sky-800 dark:text-sky-200",
    slate:"text-slate-800 dark:text-slate-200",
  };
  const valueTitle=typeof value==="string"||typeof value==="number"?String(value):undefined;
  return <div data-golden-info className="min-w-0 rounded-xl bg-slate-50/60 px-3 py-2 dark:bg-slate-800/30"><p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p><div className={`mt-1 min-w-0 truncate font-semibold ${tones[accent]} ${label==="Note globale"?"flex min-h-16 items-center justify-center text-2xl":"text-sm"}`} title={valueTitle}>{value}</div></div>;
}

export function GoldenBlock({ icon: Icon, title, subtitle, right, counter, semantic = "information", headerTone, children, className = "" }: Readonly<{ icon?: LucideIcon; title: string; subtitle?: string; right?: ReactNode; counter?: ReactNode; semantic?: GoldenBlockSemantic; headerTone?: GoldenHeaderTone; children: ReactNode; className?: string }>) {
  const style = blockSemantics[semantic];
  return <section data-block-semantic={semantic} className={`${goldenPanelClassName} ${className}`}><header className={`flex min-h-16 flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700/50 ${headerTone ? headerTones[headerTone] : ""}`}><div className="flex min-w-0 items-start gap-3">{Icon && <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${headerTone ? headerIconTones[headerTone] : style.icon}`}><Icon className="h-4 w-4" /></span>}<div className="min-w-0"><h2 className={p6Typography.sectionTitle}>{title}</h2>{subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}</div></div><div className="flex max-w-full flex-wrap items-center gap-2">{counter !== undefined && <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${style.counter}`}>{counter}</span>}{right}</div></header>{semantic==='analysis-scope'||semantic==='chart'?<div className="p-4">{children}</div>:<P6ListViewport label={title} className="p-4">{children}</P6ListViewport>}</section>;
}

export function GoldenSectionCard({ icon, title, description, right, children, headerTone }: Readonly<{ icon?: LucideIcon; title: string; description?: string; right?: ReactNode; children: ReactNode; headerTone?: GoldenHeaderTone }>) {
  return <GoldenBlock semantic="information" icon={icon} title={title} subtitle={description} right={right} headerTone={headerTone}>{children}</GoldenBlock>;
}

export function GoldenControlRow({ left, right }: Readonly<{ left: ReactNode; right?: ReactNode }>) {
  return <div data-p6-data-toolbar className="flex min-h-11 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 max-w-full flex-1 flex-wrap items-center gap-2">{left}</div>{right && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{right}</div>}</div>;
}

export type GoldenTabItem<T extends string> = Readonly<{ key: T; label: string; icon: LucideIcon }>;

export const goldenProjectTabs = [
  { key: "pilotage", label: "Pilotage", icon: FolderKanban },
  { key: "analyse", label: "Analyse", icon: BarChart3 },
  { key: "alertes", label: "Alertes", icon: BellRing },
] as const;

export function GoldenTabs<T extends string>({ items, value, onChange, ariaLabel, panelPrefix, wrap = false }: Readonly<{ items: readonly GoldenTabItem<T>[]; value: T; onChange: (value: T) => void; ariaLabel: string; panelPrefix?: string; wrap?: boolean }>) {
  return <div role="tablist" aria-label={ariaLabel} className={`flex max-w-full items-center gap-1 ${wrap ? "flex-wrap" : "overflow-x-auto"}`} onKeyDown={event => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="tab"]'));
    const index = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    event.preventDefault(); event.stopPropagation();
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    tabs[next]?.focus(); tabs[next]?.click();
  }}>{items.map(({ key, label, icon: Icon }) => <button key={key} type="button" role="tab" tabIndex={value === key ? 0 : -1} aria-selected={value === key} aria-controls={panelPrefix ? `${panelPrefix}-${key}` : undefined} title={label} onClick={() => onChange(key)} className={`${value === key ? goldenSelectedButtonClassName : goldenSecondaryButtonClassName} whitespace-nowrap`}><Icon className="h-4 w-4" />{label}</button>)}</div>;
}

/** Compatibility adapter: one visual and interaction engine for dataset representations. */
export function GoldenViewSwitch({ value, onChange }: Readonly<{ value: "cards" | "table"; onChange: (value: "cards" | "table") => void }>) {
  return <P6ViewSwitcher value={value} onChange={onChange} items={[{key:"table",label:"Tableau"},{key:"cards",label:"Cartes"}]} />;
}

export function formatGoldenResultCount(count: number, total?: number, locale: "fr" | "en" = "fr") {
  const format = new Intl.NumberFormat(locale);
  const noun = locale === "en" ? "result" : "résultat";
  const label = `${format.format(count)} ${noun}${count === 1 ? "" : "s"}`;
  return total === undefined ? label : `${label} ${locale === "en" ? "of" : "sur"} ${format.format(total)}`;
}

/** Shared, keyboard-accessible abandon confirmation. No native confirm variant. */
export function useGoldenDiscardChanges({title,description,confirmLabel}:Readonly<{title?:string;description?:string;confirmLabel?:string}>={}) {
  const [open,setOpen]=useState(false);
  const copy = getP6SurfaceCopy(useP6SelectorLanguage());
  const pending=useRef<((allowed:boolean)=>void)|null>(null);
  const settle=useCallback((allowed:boolean)=>{const resolve=pending.current;pending.current=null;setOpen(false);resolve?.(allowed);},[]);
  const request=useCallback(()=>new Promise<boolean>(resolve=>{
    // Repeated Escape/clicks may never bypass a pending decision.
    if(pending.current){resolve(false);return;}
    pending.current=resolve;setOpen(true);
  }),[]);
  useEffect(()=>()=>{pending.current?.(false);pending.current=null;},[]);
  const confirmation=<Modal open={open} title={title ?? copy.discardTitle} onClose={()=>settle(false)} size="sm"><div data-p6-discard-confirmation className="space-y-4"><p className="text-sm text-slate-700 dark:text-slate-200">{description ?? copy.discardDescription}</p><footer className="flex flex-wrap justify-end gap-2"><button type="button" className={goldenSecondaryButtonClassName} onClick={()=>settle(false)}>{copy.keepEditing}</button><button type="button" className={goldenPrimaryButtonClassName} onClick={()=>settle(true)}>{confirmLabel ?? copy.discard}</button></footer></div></Modal>;
  return {request,confirmation};
}

const GoldenDrawerDepth=createContext(0);
export function GoldenDrawer({ title, subtitle, status, onClose, actions, footer, children, maxWidthClassName, bodyClassName = "",size='standard',expandable=false,id,initialFocus }: Readonly<{ id?:string; initialFocus?:RefObject<HTMLElement|null>; title: string; subtitle?: string; status?: ReactNode; onClose: () => void; actions?: ReactNode; footer?: ReactNode; children: ReactNode; maxWidthClassName?: string; bodyClassName?: string;size?:'small'|'standard'|'large'|'xl';expandable?:boolean }>) {
  const copy = getP6SurfaceCopy(useP6SelectorLanguage());
  const depth=useContext(GoldenDrawerDepth)+1;
  // Keep the portal parent stable: an editable table expanded inside this
  // drawer must never become the parent of its own drawer on the next edit.
  // A newly opened nested drawer still chooses the expanded surface.
  const [portalRoot,setPortalRoot]=useState<Element|null>(null);
  useEffect(()=>{
    // Server HTML and the first hydrating render both omit the portal.
    const frame=requestAnimationFrame(()=>{
      const root=p6OverlayPortalRoot(document);
      setPortalRoot(current=>current??root);
    });
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const [expanded,setExpanded]=useState(false),[footerOutlet,setFooterOutlet]=useState<HTMLElement|null>(null);
  const width=expanded?'max-w-none':maxWidthClassName??({small:'max-w-md',standard:'max-w-2xl',large:'max-w-4xl',xl:'max-w-6xl'} as const)[size];
  const {request,confirmation}=useGoldenDiscardChanges();
  const panel = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  const requestClose = useCallback(async () => {
    const forms = Array.from(panel.current?.querySelectorAll<HTMLFormElement>("[data-p6-form]") ?? []);
    if (forms.some(form=>form.getAttribute("aria-busy")==="true")) return;
    if (forms.some(form=>form.dataset.p6FormDirty==="true") && !await request()) return;
    close.current();
  }, [request]);
  useEffect(() => {
    if(!portalRoot)return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if(p6TopDrawer(Array.from(document.querySelectorAll<HTMLElement>('[data-p6-drawer]')))===panel.current){
      const target=initialFocus?.current;
      if(target&&panel.current?.contains(target))target.focus();
      if(!panel.current?.contains(document.activeElement))panel.current?.focus();
    }
    const keydown = (event: KeyboardEvent) => {
      // A nested selector owns keyboard input; do not close its parent editor as well.
      const drawers = Array.from(document.querySelectorAll<HTMLElement>("[data-p6-drawer]"));
      if (p6TopDrawer(drawers) !== panel.current) return;
      const activeDialog=document.activeElement?.closest('[role="dialog"]');
      if(activeDialog&&activeDialog!==panel.current)return;
      const fullscreen=document.fullscreenElement||document.querySelector('.project-visual-expanded');
      if(fullscreen&&!fullscreen.contains(panel.current))return;
      if (document.querySelector('[data-p6-discard-confirmation]')) return;
      if (event.key === "Escape") { event.preventDefault(); void requestClose(); }
      if (event.key !== "Tab") return;
      const items = Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]') || []).filter((element) => element.getClientRects().length);
      const first = items[0]; const last = items[items.length - 1];
      if (!first) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panel.current)) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", keydown);
    return () => { document.removeEventListener("keydown", keydown); document.body.style.overflow = overflow; previous?.focus(); };
  }, [portalRoot,requestClose,initialFocus]);
  return !portalRoot ? null : <GoldenDrawerDepth.Provider value={depth}><P6PageFilterProvider>{createPortal(<div style={{zIndex:500+depth}} className="fixed inset-0 flex justify-end bg-slate-950/20" role="presentation" onClick={event=>event.stopPropagation()} onMouseDown={(event) => { if (event.currentTarget === event.target) void requestClose(); }}><aside id={id} data-p6-drawer data-p6-drawer-depth={depth} data-p6-drawer-size={size} data-p6-drawer-expanded={expanded} ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`flex h-full w-full ${width} flex-col overflow-hidden border-l border-slate-200 bg-white shadow-2xl outline-none dark:border-slate-700 dark:bg-slate-900`}><header className="z-20 flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 bg-white p-5 dark:border-slate-700/50 dark:bg-slate-900"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-semibold text-slate-950 dark:text-white">{title}</h2>{status}</div>{subtitle && <p className="mt-1 break-words text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}{actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}</div><div className="flex shrink-0 gap-2">{expandable&&<button type="button" aria-label={expanded ? copy.collapseForm : copy.expandForm} aria-pressed={expanded} onClick={()=>setExpanded(value=>!value)} className={goldenSecondaryButtonClassName}>{expanded?<Minimize2 className="h-4 w-4"/>:<Maximize2 className="h-4 w-4"/>}</button>}<button type="button" aria-label={copy.close} onClick={()=>void requestClose()} className={goldenSecondaryButtonClassName}><X className="h-4 w-4" /><span className="hidden sm:inline">{copy.close}</span></button></div></header><P6DrawerFooterContext.Provider value={footerOutlet}><div className={`min-h-0 flex-1 space-y-4 overflow-y-auto p-5 ${bodyClassName}`}>{children}</div></P6DrawerFooterContext.Provider><div ref={setFooterOutlet} className="z-20 shrink-0 px-5 empty:hidden"/>{footer && <div className="z-20 shrink-0 border-t border-slate-200 bg-white p-5 dark:border-slate-700/50 dark:bg-slate-900">{footer}</div>}</aside></div>, portalRoot)}{confirmation}</P6PageFilterProvider></GoldenDrawerDepth.Provider>;
}

/** Collapsing is presentation only: mounted controls retain their values and active filtering. */
export function GoldenFilterPanel({ title: customTitle, subtitle, summary, active = false, onReset, embedded = false, responsiveInline = false, defaultOpen = false, children }: Readonly<{ title?: string; subtitle?: string; summary?: ReactNode; active?: boolean; onReset?: () => void; embedded?: boolean; responsiveInline?:boolean; defaultOpen?:boolean; children: ReactNode }>) {
  const locale = useP6SelectorLanguage() === "EN" ? "en" : "fr";
  const title = customTitle ?? (locale === "en" ? "Scope and filters" : "Périmètre et filtres");
  const pageScope=useP6PageFilterContext(),scopeId=useId(),register=pageScope?.register;
  useEffect(()=>{if(!embedded&&register)return register(scopeId);},[embedded,register,scopeId]);
  const [open, setOpen] = useState(defaultOpen);
  // Reset owns a fresh filter editing context, including invalid local drafts.
  const [resetEpoch,setResetEpoch]=useState(0);
  const id = useId();

  function resetFilters(panel: HTMLElement | null) {
    onReset?.();
    setResetEpoch(epoch => epoch + 1);
    requestAnimationFrame(() => {
      if (!panel?.isConnected) return;
      const fields = panel.querySelectorAll<HTMLElement>(
        'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled)',
      );
      const visibleFields = Array.from(fields).filter(field => field.getClientRects().length > 0);
      const search = visibleFields.find(field => field.matches('input[type="search"]'));
      const toggle = panel.querySelector<HTMLElement>('button[aria-controls]');
      (search ?? visibleFields[0] ?? toggle)?.focus();
    });
  }

  return <section aria-label={title} data-p6-filter-panel className={(embedded ? "border-y border-slate-200/70 dark:border-slate-700/50" : goldenPanelClassName)+(responsiveInline?' xl:border-0':'')}>
    <header className={'flex min-h-11 flex-wrap items-center justify-between gap-2 px-3 py-2'+(responsiveInline?' xl:hidden':'')}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)} className={`${goldenButtonClassName} min-w-0 text-slate-700 dark:text-slate-200`}><Filter aria-hidden className="h-4 w-4" /><span>{title}</span><ChevronDown aria-hidden className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} /></button>
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400"><span className="min-w-0 [overflow-wrap:anywhere]" aria-live="polite">{summary}{active && <span className="ml-2 text-indigo-700 dark:text-indigo-300">{locale === "en" ? "Filters active" : "Filtres actifs"}</span>}</span>{onReset && <button type="button" className={goldenSecondaryButtonClassName} onClick={event=>resetFilters(event.currentTarget.closest<HTMLElement>('[data-p6-filter-panel]'))}><RotateCcw aria-hidden className="h-4 w-4" />{locale === "en" ? "Reset" : "Réinitialiser"}</button>}</div>
    </header>
    <div key={resetEpoch} id={id} hidden={!responsiveInline&&!open} className={'space-y-3 border-t border-slate-200/70 p-4 dark:border-slate-700/50'+(responsiveInline?' xl:border-0 xl:p-0'+(!open?' hidden xl:block':''):'')}>{subtitle && <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}{children}</div>
  </section>;
}

export function GoldenFilterBlock({ title: customTitle, subtitle, resultCount, totalCount = resultCount, active, onReset, children }: Readonly<{ title?: string; subtitle?: string; resultCount: number; totalCount?: number; active: boolean; onReset: () => void; children: ReactNode }>) {
  const locale = useP6SelectorLanguage() === "EN" ? "en" : "fr";
  const title = customTitle ?? (locale === "en" ? "Analysis scope" : "Périmètre d’analyse");
  const [search, ...filters] = Children.toArray(children);
  return <GoldenFilterPanel title={title} subtitle={subtitle} summary={formatGoldenResultCount(resultCount, totalCount, locale)} active={active} onReset={onReset}><div>{search}</div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{namedGoldenFilters(filters)}</div></GoldenFilterPanel>;
}

export function GoldenFormSection({ title, description, children }: Readonly<{ title: string; description?: string; children: ReactNode }>) {
  return <fieldset className="min-w-0 space-y-3 border-t border-slate-200/70 pt-4 dark:border-slate-700/50"><legend className={goldenSectionTitleClassName}>{title}</legend>{description && <p className="text-xs text-slate-500 dark:text-slate-400">{description}</p>}<div className="grid gap-4 md:grid-cols-2">{children}</div></fieldset>;
}


export function GoldenResetFilters({onReset,label="Réinitialiser les filtres"}:Readonly<{onReset:()=>void;label?:string}>){
  return <div className="flex justify-end"><button type="button" onClick={onReset} className={goldenSecondaryButtonClassName}><RotateCcw className="h-4 w-4" />{label}</button></div>;
}
