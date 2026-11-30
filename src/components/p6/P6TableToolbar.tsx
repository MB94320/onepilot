"use client";
import { p6Typography } from "@/lib/p6-ui/typography";
import type { ReactNode } from "react";
import { formatGoldenResultCount, GoldenControlRow, GoldenFilterPanel } from "@/components/golden/GoldenPage";
import { P6Button } from "./P6Primitives";
import { P6ViewSwitcher } from "./P6ViewSwitcher";
import { useP6SelectorLanguage } from "./p6SelectorLanguage";
import { getP6SurfaceCopy } from "@/lib/p6-ui/surfaceCopy";

export function P6ViewToggle({value,onChange}: {value:"cards"|"table";onChange:(value:"cards"|"table")=>void}) {
  return <P6ViewSwitcher value={value} onChange={onChange} items={[{key:"table",label:"Tableau"},{key:"cards",label:"Cartes"}]}/>;
}
export function P6TableToolbar({ title, summary, controls, actions, search, filters, filtersActive=false, onResetFilters, showFilters=true }: { title: string; summary?: ReactNode; controls?: ReactNode; actions?: ReactNode; search?: ReactNode; filters?: ReactNode; filtersActive?:boolean;onResetFilters?:()=>void;showFilters?:boolean }) {
  const copy = getP6SurfaceCopy(useP6SelectorLanguage());
  return <div data-p6-table-toolbar className="mb-3 shrink-0 space-y-3"><GoldenControlRow left={<><div className="min-w-0"><h2 className={p6Typography.sectionTitle + " [overflow-wrap:anywhere]"}>{title}</h2>{summary && <p className="text-xs text-slate-500 dark:text-slate-400">{summary}</p>}</div>{controls}</>} right={actions} />{showFilters && (search || filters) && <GoldenFilterPanel embedded title={copy.searchFilters} active={filtersActive} onReset={onResetFilters}>
    <div className="flex flex-wrap items-center gap-3">{search && <div className="min-w-0 basis-64 grow">{search}</div>}{filters}</div></GoldenFilterPanel>}</div>;
}
export function P6Pagination({ count, page, pages, onPage }: { count: number; page: number; pages: number; onPage: (page: number) => void }) {
  const language = useP6SelectorLanguage();
  const copy = getP6SurfaceCopy(language);
  if (pages <= 1) return null;
  return <footer data-p6-pagination aria-label={`Pagination · ${formatGoldenResultCount(count, undefined, language === "EN" ? "en" : "fr")}`} className="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-2 text-xs"><span aria-live="polite">Page {page + 1} / {pages}</span><div className="flex gap-2"><P6Button disabled={page === 0} disabledReason={copy.firstPage} onClick={() => onPage(page - 1)}>{copy.previous}</P6Button><P6Button disabled={page >= pages - 1} disabledReason={copy.lastPage} onClick={() => onPage(page + 1)}>{copy.next}</P6Button></div></footer>;
}
