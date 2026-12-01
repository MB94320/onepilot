"use client";
import {useP6PageFilterContext} from "./P6PageFilterContext";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { GoldenTable, type GoldenColumn } from "@/components/golden/GoldenTable";
import { formatGoldenResultCount, goldenPanelClassName, goldenDatasetSelectClassName } from '@/components/golden/GoldenPage';
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import DataExportMenu, { type ExportColumn } from "@/components/ui/DataExportMenu";
import { P6FullscreenSurface } from "./P6FullscreenSurface";
import { P6Pagination, P6TableToolbar, P6ViewToggle } from "./P6TableToolbar";
import { sortGoldenRows, type SortDirection } from "@/lib/projects/goldenModel";
import { P6Button, P6EmptyState, P6SearchField, P6Loading } from "./P6Primitives";
import { P6ViewSwitcher } from "./P6ViewSwitcher";
import { P6ColumnFilter } from "./P6ColumnFilter";
import { isColumnFilterActive, matchesColumnFilter, type ColumnFilter, type ColumnFilterValue } from "@/lib/p6-ui/columnFilters";
import { p6PaginationWindow, p6RequestedPage, type P6ServerPagination } from "@/lib/p6-ui/dataPagination";
import { p6ExportDisplayValue } from '@/lib/p6-ui/exportDisplay';
import {p6CopyDataText} from '@/lib/p6-ui/copyData';
import {p6TableMatchesSearch} from '@/lib/p6-ui/tableSearch';
import {useWorkspaceQuery} from './useWorkspaceQuery';
import {readWorkspaceColumnFilters} from '@/lib/p6-ui/workspaceQuery';
import {getP6AnalyticsCopy,p6ExportFailure} from '@/lib/p6-ui/analyticsCopy';
import {authorizeP6Export} from '@/lib/p6-ui/exportAuthorization';
import {useP6ExportPolicy} from './P6ExportPolicy';
import {formatP6Number} from '@/lib/p6-ui/formatters';
import {getP6SurfaceCopy} from '@/lib/p6-ui/surfaceCopy';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
const tableContextDefaults={search:'',view:'table',filters:'',sort:'',direction:'asc',page:'',density:'',pageSize:''};
const clientPageSizes=[5,10,15] as const;

export function P6DataTable<T extends { id?: string }>({ label, rows, columns, actions, onSelect, selectedId, loading, error, onRetry, onExport, exportConfig, canExport = true, canCopy = true, copyMode = 'data', initialDensity = 'comfortable', cardGridClassName = 'grid gap-4 md:grid-cols-2 xl:grid-cols-3', legend, toolbarActions, renderCard, renderBoard, emptyTitle, emptyDescription, filters, filtersActive = false, onResetFilters, pageSize = 10, selectablePageSize = false, serverPagination, stickyFirst = true, stickyActions = true, minWidthClassName, heightMode = 'bounded', searchControl, viewControl, contextKey }: {
  /** Explicit stable namespace for page tables whose context must survive F5. */
  contextKey?:string;
  /** Allow 5, 10 or 15 rows when the complete client dataset and a URL namespace are available. */
  selectablePageSize?:boolean;
  /** Optional controlled search; non-opted-in tables retain their local behavior. */
  searchControl?: {value:string;onChange:(value:string)=>void;rowsAlreadyFiltered?:boolean};
  /** Controlled view for routes that already define the layout in their URL. */
  viewControl?: {value:"cards"|"table"|"kanban";onChange:(value:"cards"|"table"|"kanban")=>void};
  label: string; rows: T[]; columns: (GoldenColumn<T> & {filter?:ColumnFilter})[]; actions?: (row: T) => ReactNode; onSelect?: (row: T) => void; selectedId?: string; loading?: boolean; error?: string; onRetry?: () => void; onExport?: () => void | Promise<void>; exportConfig?: {fileName: string; sheetName?: string; columns?: ExportColumn<T>[]}; canExport?: boolean; canCopy?:boolean; copyMode?:'visual'|'data'; initialDensity?:'comfortable'|'compact'; cardGridClassName?:string; legend?:ReactNode; toolbarActions?: ReactNode; renderCard?: (row: T) => ReactNode; renderBoard?: (rows: T[]) => ReactNode; emptyTitle?: string; emptyDescription?: string; filters?: ReactNode; filtersActive?: boolean; onResetFilters?: () => void; pageSize?: number; serverPagination?: P6ServerPagination; stickyFirst?: boolean; stickyActions?: boolean; minWidthClassName?: string; heightMode?: 'bounded'|'content';
}) {
  const language = useP6SelectorLanguage() === 'EN' ? 'EN' : 'FR';
  const locale = language === 'EN' ? 'en' : 'fr';
  const copy = getP6SurfaceCopy(language);
  const analyticsCopy = getP6AnalyticsCopy(language);
  const target = useRef<HTMLElement>(null);
  const exportPolicy=useP6ExportPolicy();
  const [customExportFailure,setCustomExportFailure]=useState<string|null>(null);
  const customExportInFlight=useRef(false);
  const [customExportPending,setCustomExportPending]=useState(false);
  const aliases=useMemo(()=>Object.fromEntries(Object.keys(tableContextDefaults).map(key=>[key,`table.${contextKey??'local'}.${key}`])),[contextKey]);
  const [context,updateContext]=useWorkspaceQuery(tableContextDefaults,aliases);
  const [localSearch, setLocalSearch] = useState("");
  const search = searchControl?.value ?? (contextKey?context.search:localSearch);
  const setSearch = (value: string) => searchControl ? searchControl.onChange(value) : contextKey?updateContext({search:value}):setLocalSearch(value);
  const [localPage, setLocalPage] = useState(0);
  const persistPage = Boolean(contextKey && !serverPagination);
  const page = persistPage ? p6RequestedPage(context.page) : localPage;
  const setPage = (value: number) => persistPage ? updateContext({page:value > 0 ? String(value) : ""}) : setLocalPage(value);
  const [localDensity, setLocalDensity] = useState(initialDensity);
  const density = contextKey ? context.density==='compact'||context.density==='comfortable'?context.density:initialDensity : localDensity;
  function setDensity(value:string) {
    if(value!=='compact'&&value!=='comfortable')return;
    if(contextKey)updateContext({density:value===initialDensity?'':value});
    else setLocalDensity(value);
  }
  const canSelectPageSize=selectablePageSize&&persistPage;
  const selectedPageSize=clientPageSizes.find(size=>String(size)===context.pageSize);
  const defaultPageSize=clientPageSizes.find(size=>size===pageSize)??10;
  const effectivePageSize=canSelectPageSize?selectedPageSize??defaultPageSize:pageSize;
  function setPageSize(value:string) {
    const size=clientPageSizes.find(option=>String(option)===value);
    if(canSelectPageSize&&size)updateContext({pageSize:size===defaultPageSize?'':String(size),page:''});
  }
  const [localView, setLocalView] = useState<"cards" | "table" | "kanban">("table");
  const requestedView=viewControl?.value??(contextKey?context.view:localView);
  const view=requestedView==='cards'&&renderCard?'cards':requestedView==='kanban'&&renderBoard?'kanban':'table';
  const setView=(value:'cards'|'table'|'kanban')=>viewControl?viewControl.onChange(value):contextKey?updateContext({view:value}):setLocalView(value);
  const [localSort, setLocalSort] = useState({ key: "", direction: "asc" as SortDirection });
  const requestedSort=contextKey?{key:context.sort,direction:context.direction==='desc'?'desc' as const:'asc' as const}:localSort;
  const sortColumn = columns.find(column => column.sortable !== false && column.key === requestedSort.key);
  const sort = sortColumn ? requestedSort : {key:'',direction:'asc' as const};
  const setSort=(value:{key:string;direction:SortDirection})=>contextKey?updateContext({sort:value.key,direction:value.direction}):setLocalSort(value);
  const pageScope=useP6PageFilterContext();
  const scopeManaged=Boolean(pageScope?.active&&!filters);
  const [localColumnFilters,setLocalColumnFilters] = useState<Record<string,ColumnFilterValue>>({});
  const columnFilters=contextKey?readWorkspaceColumnFilters(context.filters,columns.filter(column=>column.filter).map(column=>column.key)):localColumnFilters;
  const setColumnFilters=(value:Record<string,ColumnFilterValue>|((current:Record<string,ColumnFilterValue>)=>Record<string,ColumnFilterValue>))=>{
    const next=typeof value==='function'?value(columnFilters):value;
    if(contextKey)updateContext({filters:Object.values(next).some(isColumnFilterActive)?JSON.stringify(next):''});
    else setLocalColumnFilters(next);
  };
  const activeHeaderFilters=Object.values(columnFilters).some(isColumnFilterActive);
  const activeTableFilters=Boolean(search.trim() || filtersActive || activeHeaderFilters);
  function resetTableFilters() {
    setSearch("");
    setColumnFilters({});
    setPage(0);
    onResetFilters?.();
  }
  const displayColumns=columns.map(column=>({...column,displayValue:column.displayValue??((row:T)=>p6ExportDisplayValue(column.value(row),column.filter,locale))}));
  const rowSearch = searchControl?.rowsAlreadyFiltered ? "" : search;
  const filtered = rows.filter(row => p6TableMatchesSearch(row,displayColumns,rowSearch) && columns.every(c=>!c.filter || matchesColumnFilter(c.value(row),c.filter,columnFilters[c.key] ?? {})));
  const visible = sortColumn ? sortGoldenRows(filtered, sortColumn.value, sort.direction, locale) : filtered;
  const { total, pages, currentPage, start, end } = p6PaginationWindow(visible.length, page, effectivePageSize, serverPagination);
  const pageRows = visible.slice(start, end);
  const serverPageOutOfRange = serverPagination !== undefined && serverPagination.page !== currentPage;
  const ready = !loading && !error && !serverPageOutOfRange;
  const canCopyRows = ready && canCopy && visible.length > 0;
  const pendingActionsReason = ready ? undefined : copy.actionsPending;
  const customExportAllowed=ready&&canExport&&(!exportPolicy||exportPolicy.allowed);
  async function runCustomExport(){
    if(!onExport||!customExportAllowed||customExportInFlight.current)return;
    customExportInFlight.current=true;
    setCustomExportPending(true);
    setCustomExportFailure(null);
    try{
      await authorizeP6Export(exportPolicy);
      await onExport();
    }catch(cause){
      setCustomExportFailure(p6ExportFailure(cause,language));
    }finally{
      customExportInFlight.current=false;
      setCustomExportPending(false);
    }
  }
  const resultCount = serverPagination
    ? formatGoldenResultCount(total, undefined, locale) + " " + (serverPagination.totalScopeLabel ?? copy.paginatedScope)
    : formatGoldenResultCount(visible.length, visible.length === rows.length ? undefined : rows.length, locale);
  const hasPageCount = pages > 1 || Boolean(serverPagination && pageRows.length !== total);
  const displayedCount = [formatP6Number(pageRows.length, {locale}), pageRows.length === 1 ? copy.displayedRow : copy.displayedRows, copy.displayedHere].join(" ");
  const summary = ready ? (hasPageCount ? resultCount + " · " + displayedCount : resultCount) : undefined;
  const otherPagesAvailable = Boolean(serverPagination && pages > 1);
  const pageSearchActive = Boolean(rowSearch.trim());
  const pageSortActive = Boolean(sortColumn);
  // Keep the declared extraction projection, or use the same localized values as the table.
  const exportColumns = exportConfig?.columns ?? displayColumns.map(({key,label,displayValue})=>({key,label,value:displayValue}));
  const copyScope=canCopyRows&&copyMode==='visual'?JSON.stringify([view,currentPage,density,
    displayColumns.map(column=>[column.key,column.label]),
    pageRows.map(row=>displayColumns.map(column=>column.displayValue(row))),
  ]):undefined;
  const defaultExportConfig={fileName:`p6one-${label.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80)||'donnees'}`,sheetName:label};
  return <P6FullscreenSurface surfaceRef={target} data-p6-table data-density={density} data-height-mode={heightMode} className={`p6-data-table p-4 ${goldenPanelClassName}`}>

    <P6TableToolbar showFilters={!scopeManaged} filtersActive={activeTableFilters} onResetFilters={activeTableFilters?resetTableFilters:undefined} title={label} summary={summary} controls={<>
      <label><span className="sr-only">{copy.density}</span><select aria-label={copy.density} value={density} onChange={e => setDensity(e.target.value)} className={goldenDatasetSelectClassName}><option value="comfortable">{copy.comfortable}</option><option value="compact">{copy.compact}</option></select></label>
      {canSelectPageSize&&<label><span className="sr-only">{copy.rowsPerPage}</span><select aria-label={copy.rowsPerPage} value={effectivePageSize} onChange={event=>setPageSize(event.target.value)} className={goldenDatasetSelectClassName}>
        {clientPageSizes.map(size=><option key={size} value={size}>{copy.pageSizeOption(formatP6Number(size,{locale}))}</option>)}
      </select></label>}
      {scopeManaged&&!searchControl&&search&&<P6Button onClick={()=>{setSearch('');setPage(0);}} title={search}>{copy.clearSearch}</P6Button>}{scopeManaged&&activeHeaderFilters&&<P6Button onClick={()=>{setColumnFilters({});setPage(0);}}>{copy.clearColumns}</P6Button>}</>} search={<P6SearchField value={search} onChange={value => {setSearch(value);setPage(0);}} />} filters={filters} actions={<><ProjectVisualActions canCopy={canCopyRows} showUnavailableCopy copyScope={copyScope} copyDisabledReason={pendingActionsReason??(!visible.length ? analyticsCopy.noCopyData : analyticsCopy.copyDenied)} copyData={copyMode==='data'&&canCopyRows?p6CopyDataText(visible,exportColumns):undefined} targetRef={target} label={label} fileName={exportConfig?.fileName ?? "p6-table"} betweenActions={!exportConfig&&onExport?<P6Button disabled={!customExportAllowed} loading={customExportPending} disabledReason={pendingActionsReason??analyticsCopy.exportDenied} onClick={runCustomExport}>{analyticsCopy.export}</P6Button>:<DataExportMenu data={visible} columns={exportColumns} fileName={exportConfig?.fileName??defaultExportConfig.fileName} sheetName={exportConfig?.sheetName??defaultExportConfig.sheetName} disabled={!ready||!canExport||!visible.length} disabledReason={pendingActionsReason??analyticsCopy.exportDenied}/>} />{toolbarActions}{renderBoard ? <P6ViewSwitcher value={view} onChange={setView} label={copy.datasetView} items={[{key:"table",label:copy.datasetTable},...(renderCard?[{key:"cards" as const,label:copy.datasetCards}]:[]),{key:"kanban",label:copy.datasetKanban}]} /> : renderCard && <P6ViewToggle value={view==="cards"?"cards":"table"} onChange={setView} />}</>} />
    {customExportFailure&&<p role="alert" className="mb-2 text-xs text-rose-700 dark:text-rose-300">{customExportFailure}</p>}
    {ready && serverPagination && serverPagination.total > serverPagination.pageSize && canExport && visible.length > 0 && (!onExport || exportConfig) &&
      <p className="mb-2 text-xs text-slate-600 dark:text-slate-300">{copy.pageExport}</p>}
    {ready && otherPagesAvailable && (pageSearchActive || activeHeaderFilters || pageSortActive) && <p role="status" className="mb-2 text-xs text-slate-600 dark:text-slate-300">
      {pageSearchActive && <>{copy.pageSearch}{' '}</>}
      {activeHeaderFilters && <>{copy.pageFilters}{' '}</>}
      {pageSortActive && copy.pageSort}
    </p>}
    {legend&&<p data-p6-table-caption className="mb-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{legend}</p>}
    {loading ? <P6Loading /> : error ? <P6EmptyState title={copy.unavailable} description={error} action={onRetry ? <P6Button onClick={onRetry}>{copy.retry}</P6Button> : undefined} /> : serverPageOutOfRange ? <P6EmptyState title={copy.invalidPage}
      description={copy.invalidPageDescription}
      action={<P6Button onClick={() => serverPagination.onPageChange(currentPage)}>{copy.returnToPage} {currentPage + 1}</P6Button>} /> : !visible.length ? <P6EmptyState title={otherPagesAvailable ? copy.emptyPage : rows.length ? copy.noResults : emptyTitle ?? copy.noData} description={otherPagesAvailable ? copy.emptyPageDescription : rows.length ? copy.noResultsDescription : emptyDescription ?? copy.noDataDescription} /> : view === "kanban" && renderBoard ? <div data-p6-table-body className="max-h-[316px] min-h-0 overflow-auto">{renderBoard(pageRows)}</div> : view === "cards" && renderCard ? <div data-p6-table-body className={`${heightMode === "bounded" ? "max-h-[316px] overflow-auto" : "min-h-0"} ${cardGridClassName}`}>{pageRows.map((row, index) => <div key={row.id ?? index}>{renderCard(row)}</div>)}</div> : <GoldenTable label={label} allowSortReset rowsAlreadySorted sortState={sort} minWidthClassName={minWidthClassName ?? (displayColumns.length <= 3 ? "min-w-[28rem]" : undefined)} columns={displayColumns.map((column, index) => ({...column,sticky:index === 0 ? stickyFirst : column.sticky,headerAddon:column.filter ? <P6ColumnFilter label={column.label} filter={{...column.filter,options:column.filter.options ?? [...new Set(rows.map(row=>String(column.value(row) ?? "")))].filter(Boolean).sort().map(value=>({value,label:value}))}} value={columnFilters[column.key] ?? {}} onChange={value=>{setColumnFilters(previous=>({...previous,[column.key]:value}));setPage(0);}}/> : column.headerAddon}))} rows={pageRows} selectedId={selectedId} stickyActions={stickyActions} onSortChange={next => { setSort(next); setPage(0); }} onSelect={onSelect} actions={actions} />}
    {ready && <P6Pagination count={total} page={currentPage} pages={pages} onPage={serverPagination?.onPageChange ?? setPage} />}
  </P6FullscreenSurface>;
}


