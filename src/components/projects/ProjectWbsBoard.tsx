"use client";

import { formatP6Date } from "@/lib/p6-ui/formatters";
import { goldenPanelClassName, goldenPanelHeaderClassName, goldenSectionTitleClassName } from "@/components/golden/GoldenPage";
import { P6Button, P6EmptyState } from "@/components/p6/P6Primitives";
import { useProjectPdfScope } from "./ProjectPdfScope";
import {expandedWbsRows, filteredWbsRows, layoutWbsGraph, orderedWbs, wbsGraphCard, type WbsNode} from "@/lib/business/wbsStructure";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {readWorkspaceSelections} from '@/lib/p6-ui/workspaceQuery';
import { ChevronDown, ChevronRight, ChevronUp, List, ListTree, Minus, Plus, Workflow } from "lucide-react";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import ActionMenu from "@/components/ui/ActionMenu";
import { ProjectProgress } from "@/components/projects/ProjectReferenceUi";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import DataExportMenu, {
  type ExportColumn,
} from "@/components/ui/DataExportMenu";
import type { GoldenColumn } from "@/components/golden/GoldenTable";
import { P6DataTable } from "@/components/p6/P6DataTable";
import {withEssentialColumns} from "@/lib/p6-ui/tableColumnPolicy";
import { P6ViewSwitcher } from "@/components/p6/P6ViewSwitcher";
import {GoldenColumnFilter,filterTableRows} from "@/components/golden/GoldenColumnFilter";
import {GoldenDrawer} from "@/components/golden/GoldenPage";
import {ProjectNumberCell,PrimaryLabelCell,PersonCell,ProgressCell,StatusCell} from "@/components/golden/GoldenCells";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Dynamic Project rows bridge legacy and canonical schemas.
type DynamicValue = any;
type AnyRow = Record<string, DynamicValue>;
type ProjectGroup = {
  key: string;
  code: string;
  name: string;
  nodes: WbsNode<AnyRow>[];
};

function date(value?: string | null) { return formatP6Date(value, {fallback:"—"}); }
function label(value?: string | null) {
  return (
    (
      {
        open: "Ouvert",
        todo: "Ouvert",
        planned: "Ouvert",
        active: "En cours",
        in_progress: "En cours",
        pending: "En attente",
        blocked: "Bloqué",
        done: "Clos",
        completed: "Clos",
        closed: "Clos",
        cancelled: "Annulé",
        archived: "Archivé",
      } as Record<string, string>
    )[String(value || "").toLowerCase()] || "Ouvert"
  );
}
const exportColumns: ExportColumn<AnyRow>[] = [
  { key: "reference", label: "N° tâche", value: (row) => row.code },
  { key: "name", label: "Intitulé", value: (row) => row.name },
  {
    key: "project",
    label: "N° projet",
    value: (row) => row.project_code || row.project_id,
  },
  { key: "wbs", label: "Code WBS", value: (row) => row.wbs_code || "—" },
  { key: "level", label: "Niveau", value: row=>row.wbsLevel ?? "—" },
  { key: "remaining", label: "Reste à faire (h)", value: row=>row.remaining_hours },
  { key: "float", label: "Marge totale (j)", value: row=>row.total_float_days },
  {
    key: "lot",
    label: "Lot ou livrable",
    value: (row) => row.deliverable_reference || row.work_package_name,
  },
  { key: "owner", label: "Responsable", value: (row) => row.owner_name },
  { key: "start", label: "Début", value: (row) => date(row.start_date) },
  { key: "end", label: "Fin", value: (row) => date(row.due_date) },
  {
    key: "planned",
    label: "Charge prévue (h)",
    value: (row) => row.planned_hours,
  },
  {
    key: "actual",
    label: "Temps historiques (h)",
    value: (row) => row.actual_hours,
  },
  {
    key: "progress",
    label: "Avancement (%)",
    value: (row) => row.progress_percent,
  },
  {
    key: "critical",
    label: "Chemin critique",
    value: (row) => (row.is_critical ? "Oui" : "Non"),
  },
  { key: "status", label: "Statut", value: (row) => label(row.status) },
];

function WbsProject({
  project,
  rows,
  canExport,
  graphic,
  onOpenTask,
}: {
  project: ProjectGroup;
  rows: AnyRow[];
  canExport: boolean;
  graphic: boolean;
  onOpenTask: (task: AnyRow) => void;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const tableId = useId();
  const representation = graphic ? "graph" : "wbs";
  const [openByView, setOpenByView] = useState({ wbs: false, graph: true });
  const open = openByView[representation];
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const english = useP6SelectorLanguage() === "EN";
  const words = english
    ? { tree: "Work breakdown structure", reference: "WBS code", name: "Node", level: "Level", owner: "Owner", start: "Start", end: "Finish", progress: "Progress", status: "Status", project: "Project", invalid: "Check hierarchy", open: "Expand", close: "Collapse" }
    : { tree: "Structure de décomposition", reference: "Code WBS", name: "Nœud", level: "Niveau", owner: "Responsable", start: "Début", end: "Fin", progress: "Avancement", status: "Statut", project: "Projet", invalid: "Structure à vérifier", open: "Développer", close: "Replier" };
  const columns = [words.reference, words.name, words.level, words.owner, words.start, words.end, words.progress, words.status];
  const tableIds = new Set(rows.map(row => row.wbsNodeKey));
  const visible = expandedWbsRows(filteredWbsRows(project.nodes, node => tableIds.has(node.key)), collapsed);

  function toggleBranch(key: string) {
    setCollapsed(current => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <section ref={ref} className={goldenPanelClassName + " fullscreen:overflow-auto"}>
      <div className={goldenPanelHeaderClassName + " flex flex-wrap items-center justify-between gap-3"}>
        <h3 className={goldenSectionTitleClassName}>WBS · {project.code} · {project.name}</h3>
        <div className="flex items-center gap-2">
          {canExport && <DataExportMenu
            data={rows}
            columns={exportColumns}
            fileName={"onepilot_wbs_" + project.code}
            sheetName="WBS"
          />}
          {open && <ProjectVisualActions
            targetRef={ref}
            fileName={"onepilot-wbs-" + project.code}
            label={"WBS " + project.code}
            copyScope={(graphic ? "graph:" : "hierarchy:") + visible.map(node => node.key).join(",")}
          />}
          <P6Button
            type="button"
            onClick={() => setOpenByView(current => ({ ...current, [representation]: !current[representation] }))}
            aria-controls={tableId}
            aria-expanded={open}
            aria-label={(open ? words.close : words.open) + " WBS " + project.code}
            variant="icon"
          >
            {open ? <ChevronUp aria-hidden className="h-4 w-4" /> : <ChevronDown aria-hidden className="h-4 w-4" />}
          </P6Button>
        </div>
      </div>
      {open && (graphic ? (
        <WbsGraph id={tableId} project={project} visible={visible} collapsed={collapsed}
          toggleBranch={toggleBranch} onOpenTask={onOpenTask} english={english} />
      ) : (
        <div
          id={tableId}
          data-visual-scroll
          data-visual-kind="wbs"
          className="overflow-x-auto"
        >
          <table className="w-full min-w-[960px] table-auto text-left text-sm">
            <caption className="sr-only">{words.tree} · {project.code}</caption>
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              <tr>{columns.map((column, index) => <th key={column} data-wbs-column scope="col"
                className={"px-3 py-2 " + (index === 1 ? "min-w-64" : "whitespace-nowrap")}>{column}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr data-wbs-row data-wbs-depth={0} className="bg-indigo-50 text-indigo-950 dark:bg-indigo-950/50 dark:text-indigo-100">
                <td className="px-3 py-2 font-semibold">{project.code}</td>
                <th scope="row" className="px-3 py-2 font-semibold">{project.name}</th>
                <td className="px-3 py-2">{words.project} · 1</td>
                <td /><td /><td /><td /><td />
              </tr>
              {visible.map(({task, key, depth, level, hasChildren}) => {
                const expanded = !collapsed.has(key);
                const title = String(task.name || task.code || "—");
                const owner = task.owner_name || task.assignee_name || "—";
                return (
                  <tr key={key} data-wbs-row data-wbs-task data-wbs-depth={depth + 1}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <td className="whitespace-nowrap px-3 py-2">{task.wbs_code || "—"}</td>
                    <th scope="row" className="px-3 py-2 font-medium">
                      <div className="flex items-center gap-1" style={{paddingInlineStart: Math.min(depth + 1, 10) * 16}}>
                        {hasChildren ? <P6Button
                          variant="icon"
                          className="shrink-0"
                          aria-expanded={expanded}
                          aria-label={(expanded ? words.close : words.open) + " " + title}
                          onClick={() => toggleBranch(key)}
                        >
                          {expanded ? <ChevronDown aria-hidden className="h-4 w-4" /> : <ChevronRight aria-hidden className="h-4 w-4" />}
                        </P6Button> : <span aria-hidden className="inline-block w-8 shrink-0" />}
                        <button type="button" onClick={()=>onOpenTask(task)}
                          className="min-w-0 rounded text-left text-indigo-700 hover:underline focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-indigo-300">
                          {title}
                        </button>
                      </div>
                    </th>
                    <td className="whitespace-nowrap px-3 py-2">{level ?? <span title={words.invalid}>—</span>}</td>
                    <td className="px-3 py-2">{owner}</td>
                    <td className="whitespace-nowrap px-3 py-2">{date(task.start_date)}</td>
                    <td className="whitespace-nowrap px-3 py-2">{date(task.due_date)}</td>
                    <td className="min-w-24 px-3 py-2">{task.progress_percent == null ? "—" : <ProjectProgress value={Number(task.progress_percent)} />}</td>
                    <td className="whitespace-nowrap px-3 py-2"><StatusCell value={task.archived_at ? "archived" : task.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}

function WbsGraph({
  id, project, visible, collapsed, toggleBranch, onOpenTask, english,
}: {
  id: string;
  project: ProjectGroup;
  visible: WbsNode<AnyRow>[];
  collapsed: ReadonlySet<string>;
  toggleBranch: (key: string) => void;
  onOpenTask: (task: AnyRow) => void;
  english: boolean;
}) {
  const [zoom, setZoom] = useState(100);
  const viewport = useRef<HTMLDivElement>(null);
  const centered = useRef(false);
  const zoomAnchor = useRef<{ x: number; y: number } | null>(null);
  const layout = useMemo(() => layoutWbsGraph(visible), [visible]);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    if (!centered.current) {
      element.scrollLeft = (layout.root.x + wbsGraphCard.width / 2) * zoom / 100 - element.clientWidth / 2;
      centered.current = true;
    }
    if (zoomAnchor.current) {
      element.scrollLeft = zoomAnchor.current.x * zoom / 100 - element.clientWidth / 2;
      element.scrollTop = zoomAnchor.current.y * zoom / 100 - element.clientHeight / 2;
      zoomAnchor.current = null;
    }
  }, [layout.root.x, zoom]);
  function changeZoom(value: number) {
    if (value === zoom) return;
    const element = viewport.current;
    if (element) {
      zoomAnchor.current = {
        x: (element.scrollLeft + element.clientWidth / 2) * 100 / zoom,
        y: (element.scrollTop + element.clientHeight / 2) * 100 / zoom,
      };
    }
    setZoom(value);
  }
  const words = english
    ? { chart: "WBS diagram", zoomIn: "Zoom in", zoomOut: "Zoom out", reset: "Reset zoom", level: "Level", expand: "Expand", collapse: "Collapse", project: "Project", missing: "Check hierarchy", filtered: "Parent filtered out" }
    : { chart: "Organigramme WBS", zoomIn: "Agrandir le zoom", zoomOut: "Réduire le zoom", reset: "Réinitialiser le zoom", level: "Niveau", expand: "Développer", collapse: "Replier", project: "Projet", missing: "Structure à vérifier", filtered: "Parent masqué par les filtres" };
  const zoomLabel = new Intl.NumberFormat(english ? "en-GB" : "fr-FR", { style: "percent" }).format(zoom / 100);
  const cardClass = "absolute z-10 flex flex-col justify-center rounded-lg border px-3 shadow-sm";

  return (
    <div id={id}>
      <div className="flex justify-end gap-1 border-b border-slate-200 p-2 dark:border-slate-700">
        <P6Button variant="icon" aria-label={words.zoomOut} disabled={zoom === 50} onClick={() => changeZoom(zoom - 10)}>
          <Minus aria-hidden className="h-4 w-4" />
        </P6Button>
        <P6Button variant="ghost" aria-label={words.reset + " (" + zoomLabel + ")"} onClick={() => changeZoom(100)}>{zoomLabel}</P6Button>
        <P6Button variant="icon" aria-label={words.zoomIn} disabled={zoom === 150} onClick={() => changeZoom(zoom + 10)}>
          <Plus aria-hidden className="h-4 w-4" />
        </P6Button>
      </div>
      <div ref={viewport} data-visual-scroll data-visual-kind="wbs-graph" tabIndex={0}
        role="region" aria-label={words.chart + " · " + project.code}
        className="max-h-[70vh] overflow-auto rounded-b-lg bg-slate-50 dark:bg-slate-950">
        <div className="relative mx-auto" style={{ width: layout.width, height: layout.height, zoom: zoom / 100 }}
          data-wbs-graph-width={layout.width} data-wbs-graph-height={layout.height}>
          {layout.lines.map((line, index) => <div key={index} aria-hidden data-wbs-connector
            className="pointer-events-none absolute bg-indigo-400 dark:bg-indigo-500"
            style={{ left: line.x, top: line.y, width: line.width, height: line.height }} />)}
          <div data-wbs-card data-wbs-root className={cardClass + " border-indigo-300 bg-indigo-50 text-indigo-950 dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-100"}
            style={{ left: layout.root.x, top: layout.root.y, ...wbsGraphCard }}>
            <span data-wbs-card-text className="truncate text-xs">{words.project} · {project.code}</span>
            <strong data-wbs-card-text className="truncate text-sm" title={project.name}>{project.name}</strong>
            <span data-wbs-card-text className="text-xs">{words.level} 1</span>
          </div>
          {layout.cards.map(({node, x, y}) => {
            const { task, key, hasChildren, level, parentKey, sourceParentKey } = node;
            const expanded = !collapsed.has(key);
            const title = String(task.name || task.code || "—");
            return (
              <div key={key} data-wbs-card className={cardClass + " border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"}
                style={{ left: x, top: y, ...wbsGraphCard }}>
                <span data-wbs-card-text className="truncate pr-6 text-xs text-indigo-700 dark:text-indigo-300">{task.wbs_code || task.code || "—"}</span>
                <button type="button" data-wbs-card-text onClick={()=>onOpenTask(task)} title={title}
                  className="truncate rounded text-left text-sm font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-indigo-500">{title}</button>
                <span data-wbs-card-text className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                  {level == null ? words.missing : words.level + " " + level + (parentKey !== sourceParentKey ? " · " + words.filtered : "")}
                </span>
                {hasChildren && <P6Button variant="icon" aria-expanded={expanded}
                  aria-label={(expanded ? words.collapse : words.expand) + " " + title}
                  className="absolute right-1 top-1" onClick={() => toggleBranch(key)}>
                  {expanded ? <ChevronDown aria-hidden className="h-4 w-4" /> : <ChevronRight aria-hidden className="h-4 w-4" />}
                </P6Button>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function ProjectWbsBoard({
  tasks,
  hierarchyTasks = tasks,
  canExport = false,
  onView,
  onEdit,
  onArchive,
  onRestore,
}: {
  tasks: AnyRow[];
  hierarchyTasks?: AnyRow[];
  canExport?: boolean;
  onView?: (task: AnyRow) => void;
  onEdit?: (task: AnyRow) => void;
  onArchive?: (task: AnyRow) => void;
  onRestore?: (task: AnyRow) => void;
}) {
  const [context,updateContext]=useWorkspaceQuery({wbsView:'wbs',wbsFilters:''});
  const english = useP6SelectorLanguage() === "EN";
  const view=context.wbsView==='table'||context.wbsView==='graph'?context.wbsView:'wbs';
  const setView=(value:'wbs'|'table'|'graph')=>updateContext({wbsView:value});
  const filters=readWorkspaceSelections(context.wbsFilters,exportColumns.map(column=>column.key));
  const setFilters=(value:Record<string,string[]>|((current:Record<string,string[]>)=>Record<string,string[]>))=>{
    const next=typeof value==='function'?value(filters):value;
    updateContext({wbsFilters:Object.values(next).some(values=>values.length)?JSON.stringify(next):''});
  };
  const [viewed,setViewed]=useState<AnyRow|null>(null);
  const viewTask=onView??setViewed;
  const projects = useMemo(() => {
    const groups = new Map<string, AnyRow[]>();
    const visible = new Set(tasks);
    hierarchyTasks.forEach((task, index) => {
      const key = task.project_id
        ? JSON.stringify([task.organization_id ?? null, task.project_id])
        : `missing-project:${index}`;
      const group = groups.get(key);
      if (group) group.push(task);
      else groups.set(key, [task]);
    });
    const order = new Intl.Collator("fr", { numeric: true });
    return [...groups.entries()].map(([key, projectTasks]): ProjectGroup => {
      const first = projectTasks[0];
      return {
        key,
        code: String(first.project_code || "—"),
        name: String(first.project_name || "—"),
        nodes: filteredWbsRows(orderedWbs(projectTasks), node => visible.has(node.task)),
      };
    }).filter(group => group.nodes.length).sort((a, b) => order.compare(a.code, b.code) || order.compare(a.key, b.key));
  }, [hierarchyTasks, tasks]);
  const rows = projects.flatMap(project => project.nodes.map(node => ({
    ...node.task, wbsLevel: node.level, wbsProjectKey: project.key, wbsNodeKey: node.key,
  } as AnyRow)));
  const visibleRows=filterTableRows(rows,exportColumns,filters);
  const visibleByProject = new Map<string, AnyRow[]>();
  for (const row of visibleRows) {
    const group = visibleByProject.get(row.wbsProjectKey);
    if (group) group.push(row);
    else visibleByProject.set(row.wbsProjectKey, [row]);
  }
  useProjectPdfScope("WBS",{table:{title:"WBS",columns:exportColumns.map(c=>c.label),rows:visibleRows.map(row=>exportColumns.map(c=>c.value(row)))},ids:visibleRows.map(row=>String(row.id)),filters});
  const columns:GoldenColumn<AnyRow>[]=exportColumns.map(column=>({...column,value:row=>column.value(row) == null ? null : String(column.value(row)),render:row=>column.key==="project"?<ProjectNumberCell value={String(column.value(row) || "")}/>:column.key==="name"?<PrimaryLabelCell value={row.name}/>:column.key==="owner"?<PersonCell value={row.owner_name || row.assignee_name}/>:column.key==="progress"?<ProgressCell value={row.progress_percent}/>:column.key==="status"?<StatusCell value={row.status}/>:String(column.value(row) ?? "Non renseigné"),headerAddon:<GoldenColumnFilter label={column.label} values={rows.map(row=>String(column.value(row) ?? "Non renseigné"))} selected={filters[column.key] || []} onChange={values=>setFilters(current=>({...current,[column.key]:values}))}/>}));
  const switcher = <P6ViewSwitcher label={english ? "WBS view" : "Représentation WBS"} value={view} onChange={setView} items={[
    {key:"wbs",label:english ? "Hierarchy" : "Hiérarchie",icon:ListTree},
    {key:"graph",label:english ? "Diagram" : "Graphique",icon:Workflow},
    {key:"table",label:english ? "Table" : "Tableau",icon:List},
  ]} />;
  return (
    <div className="space-y-4">
      <div className="flex justify-end">{switcher}</div>
      {view !== "table" ? (
        <div className="space-y-5">
          {projects.filter(project => visibleByProject.has(project.key)).map((project) => (
            <WbsProject key={project.key} project={project} rows={visibleByProject.get(project.key) ?? []}
              canExport={canExport} graphic={view === "graph"} onOpenTask={onView??onEdit??setViewed} />
          ))}
          {!visibleRows.length && (
            <P6EmptyState title="Aucune tâche à décomposer." />
          )}
        </div>
      ) : (
        <P6DataTable
          label="Tableau WBS multi-projets"
          rows={visibleRows}
          columns={withEssentialColumns(columns,['N° tâche','Intitulé','N° projet','Code WBS','Niveau','Responsable','Début','Fin','Avancement (%)','Statut'])}
          canExport={canExport}
          exportConfig={{
            fileName: "onepilot_wbs_multi_projets",
            sheetName: "WBS",
          }}
          filtersActive={Object.values(filters).some((values) => values.length > 0)}
          onResetFilters={() => setFilters({})}
          minWidthClassName="min-w-[1100px]"
          onSelect={viewTask}
          actions={(row) => (
            <ActionMenu
              label={String(row.name)}
              archived={Boolean(row.archived_at) || row.status === "archived"}
              onView={() => viewTask(row)}
              onEdit={onEdit ? () => onEdit(row) : undefined}
              onArchive={onArchive ? () => onArchive(row) : undefined}
              onReactivate={onRestore ? () => onRestore(row) : undefined}
            />
          )}
        />
      )}
      {viewed&&<GoldenDrawer title={String(viewed.name)} onClose={()=>setViewed(null)}>{exportColumns.map(column=><p key={column.key}><strong>{column.label} : </strong>{String(column.value(viewed) ?? "Non renseigné")}</p>)}</GoldenDrawer>}
    </div>
  );
}
