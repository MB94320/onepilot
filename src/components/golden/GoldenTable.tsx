"use client";
import {P6Progress} from "@/components/p6/P6Progress";
import {p6CalendarDisplay,p6ProgressValue} from "@/lib/p6-ui/cellPresentation";
import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import {P6SemanticBadge} from "@/components/p6/P6SemanticBadge";
import {businessBadgeMetadata,type BusinessBadgeMetadata} from "@/lib/business/semantics";
import ActionMenu from "@/components/ui/ActionMenu";
import { sortGoldenRows, type SortDirection } from "@/lib/projects/goldenModel";
import "./golden.css";
import { nextColumnSort, type ColumnFilter } from "@/lib/p6-ui/columnFilters";
import {tableFocusScrollDelta} from '@/lib/p6-ui/tableFocus';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {getP6SurfaceCopy} from '@/lib/p6-ui/surfaceCopy';

export type GoldenColumn<T> = { key: string; label: string; value: (row: T) => string | number | null | undefined; displayValue?: (row: T) => string | number | null | undefined; render?: (row: T) => ReactNode; headerAddon?: ReactNode; cellClassName?: string; headerClassName?: string; sortable?: boolean; sticky?: boolean; secondary?: boolean; badge?: BusinessBadgeMetadata | false; filter?:ColumnFilter };
// Historical contract marker: className="golden-table remains the scoped engine selector below.
export function GoldenTable<T extends { id?: string }>({ rows, columns, label, selectedId, onSelect, actions, onSortChange, sortState, allowSortReset = false, stickyActions = false, rowsAlreadySorted = false, minWidthClassName = "min-w-[1020px]", emptyMessage }: Readonly<{ rows: T[]; columns: GoldenColumn<T>[]; label: string; selectedId?: string; onSelect?: (row: T) => void; actions?: (row: T) => ReactNode; onSortChange?: (sort: { key: string; direction: SortDirection }) => void; sortState?: {key:string;direction:SortDirection}; allowSortReset?: boolean; stickyActions?: boolean; rowsAlreadySorted?: boolean; minWidthClassName?: string; emptyMessage?: string }>) {
  const language=useP6SelectorLanguage();
  const locale=language==="EN"?"en":"fr";
  const copy=getP6SurfaceCopy(language);
  const firstSortable = columns.find(item => item.sortable !== false);
  const [internalSort, setSort] = useState<{ key: string; direction: SortDirection }>({ key: allowSortReset ? "" : firstSortable?.key || "", direction: "asc" });
  const requestedSort = sortState ?? internalSort;
  const column = columns.find(item => item.sortable !== false && item.key === requestedSort.key);
  const sort = column ? requestedSort : { key: '', direction: 'asc' as const };
  const sorted = column && !rowsAlreadySorted ? sortGoldenRows(rows, column.value, sort.direction, locale) : rows;
  function changeSort(next: typeof sort) { setSort(next); onSortChange?.(next); }
  return <div data-golden-table-viewport style={{ scrollPaddingInlineStart: 160, scrollPaddingInlineEnd: stickyActions ? 96 : 0 }} className="max-h-[316px] overflow-auto" onFocusCapture={event=>{
    const viewport=event.currentTarget,target=event.target;
    if(!(target instanceof HTMLElement)||!viewport.contains(target)||!target.closest('td,th,tr'))return;
    requestAnimationFrame(()=>{
      if(document.activeElement!==target||!target.isConnected)return;
      const bounds=viewport.getBoundingClientRect();
      const row=target.closest<HTMLTableRowElement>('tbody tr');
      const table=row?.closest('table');
      if(table?.parentElement===viewport&&row){
        const header=table.tHead?.getBoundingClientRect();
        const focusedBounds=target===row?row.getBoundingClientRect():target.getBoundingClientRect();
        viewport.scrollTop+=tableFocusScrollDelta(focusedBounds.top,focusedBounds.bottom,Math.max(bounds.top,header?.bottom??bounds.top)+4,bounds.bottom-4);
      }
      const cell=target.closest<HTMLElement>('td,th');
      if(!cell)return;
      const pinnedCell=cell.dataset.stickyColumn==='true'||cell.dataset.stickyActions==='true';
      if(pinnedCell&&getComputedStyle(cell).position==='sticky')return;
      const pinned=cell.parentElement?.querySelector<HTMLElement>('[data-sticky-column="true"]');
      const actions=cell.parentElement?.querySelector<HTMLElement>('[data-sticky-actions="true"]');
      const left=pinned&&getComputedStyle(pinned).position==='sticky'?pinned.getBoundingClientRect().right:bounds.left;
      const right=actions&&getComputedStyle(actions).position==='sticky'?actions.getBoundingClientRect().left:bounds.right;
      const cellBounds=cell.getBoundingClientRect();
      const rect=cell.tagName==='TH'&&cellBounds.width<=right-left-8?cellBounds:target.getBoundingClientRect();
      viewport.scrollLeft+=tableFocusScrollDelta(rect.left,rect.right,left+4,right-4);
    });
  }}>
    <table aria-label={label} className={`golden-table w-full ${minWidthClassName} border-separate border-spacing-0 text-left text-xs`}>
      <thead className="sticky top-0 z-20 bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><tr>{columns.map((item, index) => {
        const Icon = sort.key === item.key ? sort.direction === "asc" ? ArrowUp : ArrowDown : ArrowUpDown;
        const sticky = item.sticky ?? index === 0;
        return <th key={item.key} scope="col" data-p6-secondary-column={item.secondary||undefined} data-sticky-column={sticky} aria-sort={item.sortable === false ? undefined : sort.key === item.key ? sort.direction === "asc" ? "ascending" : "descending" : "none"} className={`whitespace-nowrap border-b border-slate-200 px-3 py-3 font-semibold dark:border-slate-700 ${item.headerClassName || ""} ${sticky ? "sticky left-0 z-30 bg-slate-100 dark:bg-slate-800" : ""}`}><div className="flex items-center gap-2">{item.sortable === false ? <span>{item.label}</span> : <button type="button" className="flex items-center gap-2 rounded text-left focus-visible:outline-2 focus-visible:outline-indigo-500" onClick={() => changeSort(allowSortReset ? nextColumnSort(sort, item.key) : { key: item.key, direction: sort.key === item.key && sort.direction === "asc" ? "desc" : "asc" })}>{item.label}<Icon aria-hidden className="h-3.5 w-3.5 opacity-70" /></button>}{item.headerAddon}</div></th>;
      })}{actions && <th data-golden-actions data-sticky-actions={stickyActions} scope="col" className="border-b px-3 py-3 text-right">{copy.tableActions}</th>}</tr></thead>
      <tbody>{sorted.map((row, rowIndex) => <tr key={row.id || `golden-row-${rowIndex}`} tabIndex={onSelect ? 0 : undefined} aria-selected={selectedId !== undefined && selectedId === row.id ? true : undefined} onClick={event => {
        const target=event.target;
        if(event.defaultPrevented||!(target instanceof Element)||!event.currentTarget.contains(target))return;
        if(target.closest('a[href],button,input,select,textarea,label,summary,[contenteditable="true"],[role="button"],[role="link"],[role="checkbox"]'))return;
        onSelect?.(row);
      }} onKeyDown={event => {
        if (!onSelect || event.defaultPrevented || event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(row); }
        const sibling = event.key === "ArrowDown" ? event.currentTarget.nextElementSibling : event.key === "ArrowUp" ? event.currentTarget.previousElementSibling : event.key === "Home" ? event.currentTarget.parentElement?.firstElementChild : event.key === "End" ? event.currentTarget.parentElement?.lastElementChild : null;
        if (sibling instanceof HTMLElement) { event.preventDefault(); sibling.focus({ preventScroll: true }); }
      }} className={`group bg-white text-slate-700 outline-none dark:bg-slate-900 dark:text-slate-200 ${onSelect ? "cursor-pointer" : ""}`}>{columns.map((item, index) => {
        const sticky = item.sticky ?? index === 0; const value = item.value(row); const displayValue = item.displayValue ? item.displayValue(row) : value;
        const rendered=item.render?item.render(row):displayValue??'—',metadata=businessBadgeMetadata(item);
        const scalar=typeof rendered==='string'||typeof rendered==='number';
        const progress=p6ProgressValue(item,value);
        const date=scalar?p6CalendarDisplay(rendered,locale):null;
        const content=scalar&&progress!==undefined?<P6Progress value={progress} label={item.label}/>:date??(metadata&&scalar?<P6SemanticBadge label={String(rendered)} category={metadata.kind==='category'?metadata.namespace??item.key:undefined} categoryValue={String(value??'')}/>:rendered);
        return <td key={item.key} data-p6-secondary-column={item.secondary||undefined} data-sticky-column={sticky} className={`border-b border-slate-100 px-3 py-3 dark:border-slate-800 ${sticky ? "sticky left-0 z-10 bg-inherit font-bold" : ""} ${item.cellClassName || ""}`} title={typeof displayValue === "string" ? displayValue : undefined}>{typeof content==='string'||typeof content==='number'?<span data-golden-cell-text>{content}</span>:content}</td>;
      })}{actions && <td data-golden-actions data-sticky-actions={stickyActions} className="border-b px-3 py-2 text-right" onClick={event => event.stopPropagation()} onKeyDown={event => { if (["Enter", " "].includes(event.key) && event.currentTarget.contains(event.target as Node)) event.stopPropagation(); }}>{actions(row)}</td>}</tr>)}{!rows.length && <tr><td colSpan={columns.length + Number(Boolean(actions))} className="p-8 text-left text-slate-500 dark:text-slate-400"><span className="sticky left-8 inline-block max-w-60 whitespace-normal">{emptyMessage ?? copy.noResults}</span></td></tr>}</tbody>
    </table>
  </div>;
}
export function GoldenActionsMenu(props: Readonly<{ label: string; archived?: boolean; onView: () => void; onEdit?: () => void; onArchive?: () => void; onReactivate?: () => void; onDelete?: () => void }>) { return <ActionMenu {...props} />; }
