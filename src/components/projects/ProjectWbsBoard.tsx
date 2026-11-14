"use client";

import { formatP6Date } from "@/lib/p6-ui/formatters";
import { goldenPanelClassName, goldenPanelHeaderClassName, goldenSectionTitleClassName } from "@/components/golden/GoldenPage";
import { P6Button, P6EmptyState } from "@/components/p6/P6Primitives";
import { useProjectPdfScope } from "./ProjectPdfScope";
import {orderedWbs} from "@/lib/business/wbsStructure";

import { useMemo, useRef, useState, type CSSProperties } from "react";
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {readWorkspaceSelections} from '@/lib/p6-ui/workspaceQuery';
import { ChevronDown, ChevronUp, List, ListTree } from "lucide-react";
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
  code: string;
  name: string;
  tasks: AnyRow[];
  lots: Array<[string, AnyRow[]]>;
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
  { key: "level", label: "Niveau", value: row=>row.task_kind === "milestone" ? "Jalon" : "Niveau 3" },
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
  onOpenTask,
}: {
  project: ProjectGroup;
  onOpenTask: (task: AnyRow) => void;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <section
      ref={ref}
      className={`${goldenPanelClassName} fullscreen:overflow-auto`}
    >
      <div className={goldenPanelHeaderClassName + " flex flex-wrap items-center justify-between gap-3"}>
        <div>
          <h3 className={goldenSectionTitleClassName + " "}>
            WBS · {project.code}
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">
            Décomposition indépendante du projet, de ses lots et de ses tâches.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <DataExportMenu
            data={project.tasks}
            columns={exportColumns}
            fileName={`onepilot_wbs_${project.code}`}
            sheetName="WBS"
          />
          {open && (
            <ProjectVisualActions
              targetRef={ref}
              fileName={`onepilot-wbs-${project.code}`}
              label={`le WBS ${project.code}`}
            />
          )}
          <P6Button
            type="button"
            onClick={() => setOpen((current) => !current)}
            title={open ? "Fermer le WBS" : "Ouvrir le WBS"}
            aria-expanded={open}
            variant="icon"
          >
            {open ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </P6Button>
        </div>
      </div>
      {open && (
        <div
          data-visual-scroll
          data-visual-kind="wbs"
          data-wbs-project={project.code}
          data-wbs-project-name={project.name}
          className="overflow-x-auto p-4 pb-6"
        >
          <div className="mx-auto min-w-[980px] max-w-[1600px]">
            <div className="flex justify-center">
              <div
                className={`${goldenPanelClassName} relative z-10 min-w-72 px-4 py-3 text-center text-slate-900 dark:text-slate-100`}
              >
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Niveau 1 · Projet
                </span>
                <strong className="mt-1 block text-sm">
                  {project.code} · {project.name}
                </strong>
              </div>
            </div>
            <div className="mx-auto h-8 w-px bg-indigo-300" />
            <div
              className="relative grid gap-6"
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, project.lots.length)}, minmax(260px,1fr))`,
              }}
            >
              <span
                className="absolute left-[calc(50%/var(--lots,1))] right-[calc(50%/var(--lots,1))] top-0 h-px bg-indigo-300"
                style={
                  {
                    "--lots": Math.max(1, project.lots.length),
                  } as CSSProperties
                }
              />
              {project.lots.map(([lot, tasks]) => (
                <div key={lot} data-wbs-lot={lot} className="relative pt-8">
                  <span className="absolute left-1/2 top-0 h-8 w-px -translate-x-1/2 bg-indigo-300" />
                  <div className={`${goldenPanelClassName} px-4 py-3 text-center text-slate-900 dark:text-slate-100`}>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Niveau 2 · Lot ou livrable
                    </span>
                    <strong className="mt-1 block truncate text-sm" title={lot}>
                      {lot}
                    </strong>
                  </div>
                  <div className="mx-auto h-6 w-px bg-sky-300" />
                  <div className="space-y-3">
                    {orderedWbs(tasks).map(({task,depth,orphan,cycle}) => {
                      return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={()=>onOpenTask(task)}
                        data-wbs-task
                        data-wbs-depth={depth}
                        style={{marginLeft:depth*16,width:`calc(100% - ${depth*16}px)`}}
                        data-wbs-code={task.wbs_code || task.code}
                        data-wbs-name={task.name}
                        data-wbs-owner={task.owner_name || "Non affecté"}
                        data-wbs-dates={`${date(task.start_date)} → ${date(task.due_date)}`}
                        data-wbs-progress={Number(task.progress_percent || 0)}
                        className={`${goldenPanelClassName} w-full p-3 text-left transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-slate-800`}
                      >
                        <span className="text-[9px] font-semibold uppercase tracking-wide text-indigo-500">
                          {`Niveau ${depth+3} · ${task.task_kind==="milestone"?"Jalon":"Activité"}`}{orphan||cycle?" · Structure à vérifier":""}
                        </span>
                        <span className="mt-1 block truncate text-xs font-semibold text-slate-950 dark:text-white">
                          {task.wbs_code || task.code} · {task.name}
                        </span>
                        <span className="mt-1 block truncate text-[10px] text-slate-500 dark:text-slate-300">
                          {task.owner_name || "Non affecté"} ·{" "}
                          {date(task.start_date)} → {date(task.due_date)}
                        </span>
                        <span className="mt-2 block">
                          <ProjectProgress
                            value={Number(task.progress_percent || 0)}
                          />
                        </span>
                      </button>
                    );})}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default function ProjectWbsBoard({
  tasks,
  canExport = false,
  onView,
  onEdit,
  onArchive,
  onRestore,
}: {
  tasks: AnyRow[];
  canExport?: boolean;
  onView?: (task: AnyRow) => void;
  onEdit?: (task: AnyRow) => void;
  onArchive?: (task: AnyRow) => void;
  onRestore?: (task: AnyRow) => void;
}) {
  const [context,updateContext]=useWorkspaceQuery({wbsView:'wbs',wbsFilters:''});
  const view=context.wbsView==='table'?'table':'wbs';
  const setView=(value:'wbs'|'table')=>updateContext({wbsView:value});
  const filters=readWorkspaceSelections(context.wbsFilters,exportColumns.map(column=>column.key));
  const setFilters=(value:Record<string,string[]>|((current:Record<string,string[]>)=>Record<string,string[]>))=>{
    const next=typeof value==='function'?value(filters):value;
    updateContext({wbsFilters:Object.values(next).some(values=>values.length)?JSON.stringify(next):''});
  };
  const [viewed,setViewed]=useState<AnyRow|null>(null);
  const viewTask=onView??setViewed;
  const rows = useMemo(
    () =>
      tasks
        .slice()
        .sort(
          (a, b) =>
            String(a.project_code || "").localeCompare(
              String(b.project_code || ""),
              "fr",
              { numeric: true },
            ) ||
            String(a.wbs_code || a.code || "").localeCompare(
              String(b.wbs_code || b.code || ""),
              "fr",
              { numeric: true },
            ),
        ),
    [tasks],
  );
  const projects = useMemo(() => {
    const groups = new Map<string, AnyRow[]>();
    rows.forEach((task) => {
      const key = String(task.project_code || task.project_id || "Projet");
      groups.set(key, [...(groups.get(key) || []), task]);
    });
    return [...groups.entries()].map(([code, projectTasks]) => {
      const lots = new Map<string, AnyRow[]>();
      projectTasks.forEach((task) => {
        const key = String(
          task.deliverable_reference ||
            task.work_package_name ||
            "Structure des tâches",
        );
        lots.set(key, [...(lots.get(key) || []), task]);
      });
      return {
        code,
        name: projectTasks[0]?.project_name || code,
        tasks: projectTasks,
        lots: [...lots.entries()],
      };
    });
  }, [rows]);
  const visibleRows=filterTableRows(rows,exportColumns,filters);
  useProjectPdfScope("WBS",{table:{title:"WBS",columns:exportColumns.map(c=>c.label),rows:visibleRows.map(row=>exportColumns.map(c=>c.value(row)))},ids:visibleRows.map(row=>String(row.id)),filters});
  const columns:GoldenColumn<AnyRow>[]=exportColumns.map(column=>({...column,value:row=>column.value(row) == null ? null : String(column.value(row)),render:row=>column.key==="project"?<ProjectNumberCell value={String(column.value(row) || "")}/>:column.key==="name"?<PrimaryLabelCell value={row.name}/>:column.key==="owner"?<PersonCell value={row.owner_name || row.assignee_name}/>:column.key==="progress"?<ProgressCell value={row.progress_percent}/>:column.key==="status"?<StatusCell value={row.status}/>:String(column.value(row) ?? "Non renseigné"),headerAddon:<GoldenColumnFilter label={column.label} values={rows.map(row=>String(column.value(row) ?? "Non renseigné"))} selected={filters[column.key] || []} onChange={values=>setFilters(current=>({...current,[column.key]:values}))}/>}));
  const switcher = <P6ViewSwitcher label="Représentation WBS" value={view} onChange={setView} items={[{key:"wbs",label:"WBS",icon:ListTree},{key:"table",label:"Tableau",icon:List}]} />;
  return (
    <div className="space-y-4">
      <div className="flex justify-end">{switcher}</div>
      {view === "wbs" ? (
        <div className="space-y-5">
          {projects.map((project) => (
            <WbsProject key={project.code} project={project} onOpenTask={onView??onEdit??setViewed} />
          ))}
          {!projects.length && (
            <P6EmptyState title="Aucune tâche à décomposer." />
          )}
        </div>
      ) : (
        <P6DataTable
          label="Tableau WBS multi-projets"
          rows={visibleRows}
          columns={withEssentialColumns(columns,['N° tâche','Intitulé','N° projet','Code WBS','Responsable','Début','Fin','Avancement (%)','Statut'])}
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
