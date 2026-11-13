/** Admin measured 2026-10-09: Arial; 20/28 title, 14/20 section, 12/16 control.
 * Primary record identities use 700 per user decision29Oct; body and other data stay regular.
 * Consumers use roles, never module-specific typography variants.
 */
export const p6Typography = {
  pageTitle: "text-xl font-semibold leading-7 tracking-tight text-slate-950 dark:text-white",
  sectionTitle: "text-sm font-semibold leading-5 text-slate-900 dark:text-slate-100",
  cardTitle: "text-sm font-bold leading-5 text-slate-900 dark:text-slate-100",
  body: "text-sm font-normal leading-5 text-slate-700 dark:text-slate-200",
  metadata: "text-xs font-normal leading-4 text-slate-500 dark:text-slate-400",
  label: "text-xs font-medium leading-4 text-slate-700 dark:text-slate-200",
  helper: "text-[11px] font-normal text-slate-500 dark:text-slate-400",
  control: "text-xs font-semibold leading-4",
  kpiValue: "break-words text-xl font-semibold leading-tight tracking-tight tabular-nums text-slate-950 dark:text-white",
  kpiLabel: "text-xs font-semibold leading-4 text-slate-800 dark:text-slate-100",
  data: "font-normal",
  diagramValue: "text-xs font-normal",
  diagramLabel: "text-xs font-medium",
} as const;
