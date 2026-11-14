"use client";

import { P6Button } from "@/components/p6/P6Primitives";
import { formatP6Metric } from "@/lib/p6-ui/formatters";
import { goldenSectionTitleClassName } from "@/components/golden/GoldenPage";

import { useEffect, useId, useMemo, useRef } from "react";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Columns3,
  FolderKanban,
  ListChecks,
} from "lucide-react";

import { HrStatusBadge } from "@/components/hr/HrReferenceUi";
import { goldenSecondaryButtonClassName, goldenSelectedButtonClassName, goldenPanelClassName } from "@/components/golden/GoldenPage";
import ActionMenu from "@/components/ui/ActionMenu";
import DataExportMenu, {
  type ExportColumn,
} from "@/components/ui/DataExportMenu";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import {groupProjectPlanningRows,isProjectPlanningSummary,projectPlanningDependencyMessage,projectPlanningNetworks,projectPlanningSummaryGroups} from "@/lib/projects/projectCriticalPath";
import {canonicalDuration} from "@/lib/business/projectPlanning";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Dynamic Project rows bridge legacy and canonical schemas.
type DynamicValue = any;
type AnyRow = Record<string, DynamicValue>;
type Scale = "day" | "week" | "month" | "quarter" | "year";
type View = "projects" | "tasks";

export type ProjectGanttBoardProps = {
  tasks: AnyRow[];
  authorizedTasks: AnyRow[];
  dependencies: AnyRow[]|null;
  projectScope?: Readonly<{organizationId:string;projectId:string;label:string}>;
  onRetryDependencies:()=>void;
  canExport: boolean;
  employeeMap?: Map<string, AnyRow | string> | Record<string, AnyRow | string>;
  onViewTask?: (task: AnyRow) => void;
  onEditTask?: (task: AnyRow) => void;
  onArchiveTask?: (task: AnyRow) => void;
  onRestoreTask?: (task: AnyRow) => void;
};

type Item = {
  source: AnyRow;
  id: string;
  project: string;
  code: string;
  name: string;
  employee: string;
  start: Date;
  end: Date;
  duration: number | null;
  workload: number;
  progress: number;
  float: number;
  critical: boolean;
  milestone: boolean;
  overdue: boolean;
  risk: boolean;
  status: string;
};

const DAY = 86_400_000;
const ROW_HEIGHT = 56;
const detailedColumns =
  "132px 190px 128px 88px 88px 62px 70px 92px 108px 58px 76px 70px 92px 54px";
const compactColumns = "132px 190px 128px";

const text = (value: unknown) => (value == null ? "" : String(value));
const number = (value: unknown) =>
  Number.isFinite(Number(value)) ? Number(value) : 0;
const bool = (value: unknown) =>
  value === true || value === "true" || value === 1 || value === "1";
function parseDate(value: unknown) {
  if (!value) return null;
  const result = new Date(`${text(value).slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(result.getTime()) ? null : result;
}
function addDays(value: Date, days: number) {
  return new Date(value.getTime() + days * DAY);
}
function diffDays(start: Date, end: Date) {
  return Math.round((end.getTime() - start.getTime()) / DAY);
}
function formatDate(value: Date) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(value);
}
function isoWeek(date: Date) {
  const work = new Date(date);
  const day = work.getUTCDay() || 7;
  work.setUTCDate(work.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(work.getUTCFullYear(), 0, 1));
  return Math.ceil(((work.getTime() - yearStart.getTime()) / DAY + 1) / 7);
}
function isFrenchHoliday(date: Date) {
  const key = `${date.getUTCMonth() + 1}-${date.getUTCDate()}`;
  return [
    "1-1",
    "5-1",
    "5-8",
    "7-14",
    "8-15",
    "11-1",
    "11-11",
    "12-25",
  ].includes(key);
}
function employee(id: string, map?: ProjectGanttBoardProps["employeeMap"]) {
  if (!id || !map) return "Non affecté";
  const row = map instanceof Map ? map.get(id) : map[id];
  if (!row) return "Non affecté";
  if (typeof row === "string") return row;
  return (
    row.full_name ||
    [row.first_name, row.last_name].filter(Boolean).join(" ") ||
    row.name ||
    "Non affecté"
  );
}
const englishStatuses:Readonly<Record<string,string>>={
 open:'Open',todo:'To do',planned:'Planned',active:'In progress',in_progress:'In progress',
 pending:'Pending',blocked:'Blocked',done:'Closed',completed:'Closed',closed:'Closed',
 cancelled:'Cancelled',archived:'Archived',
};
function statusLabel(value: string,english=false) {
  if(english)return Object.hasOwn(englishStatuses,value)?englishStatuses[value]:'Unavailable';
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
    )[value] || "Ouvert"
  );
}
function statusTone(value: string) {
  if (["done", "completed", "closed"].includes(value)) return "completed";
  if (["active", "in_progress", "pending"].includes(value))
    return "in_progress";
  if (value === "blocked") return "blocked";
  if (["cancelled", "archived"].includes(value)) return "archived";
  return "planned";
}
function scaleConfig(scale: Scale) {
  if (scale === "day") return { width: 46, before: 7, after: 21 };
  if (scale === "week") return { width: 15, before: 21, after: 70 };
  if (scale === "month") return { width: 7, before: 31, after: 150 };
  if (scale === "quarter") return { width: 3.1, before: 60, after: 365 };
  return { width: 1.55, before: 120, after: 730 };
}
function axisLabel(date: Date, scale: Scale, index: number) {
  if (scale === "day")
    return new Intl.DateTimeFormat("fr-FR", {
      weekday: "short",
      day: "2-digit",
      timeZone: "UTC",
    }).format(date);
  if (scale === "week")
    return date.getUTCDay() === 1 || index === 0 ? `S${isoWeek(date)}` : "";
  if (scale === "month")
    return date.getUTCDate() === 1 || index === 0
      ? new Intl.DateTimeFormat("fr-FR", {
          month: "short",
          year: "2-digit",
          timeZone: "UTC",
        }).format(date)
      : "";
  if (scale === "quarter")
    return (date.getUTCDate() === 1 &&
      [0, 3, 6, 9].includes(date.getUTCMonth())) ||
      index === 0
      ? `T${Math.floor(date.getUTCMonth() / 3) + 1} ${date.getUTCFullYear()}`
      : "";
  return (date.getUTCMonth() === 0 && date.getUTCDate() === 1) || index === 0
    ? String(date.getUTCFullYear())
    : "";
}

type GanttExportRow = {
 project:string;code:string;name:string;start:string;end:string;duration:number|null;
 workload:number;progress:number;critical:boolean|null;status:string;
};

function normalize(
  task: AnyRow,
  map?: ProjectGanttBoardProps["employeeMap"],
): Item | null {
  const start = parseDate(task.start_date || task.planned_start_date);
  const rawEnd = parseDate(
    task.due_date || task.end_date || task.planned_end_date,
  );
  if (!start && !rawEnd) return null;
  const safeStart = start || rawEnd!;
  const end = rawEnd && rawEnd >= safeStart ? rawEnd : safeStart;
  const progress = Math.max(0, Math.min(100, number(task.progress_percent)));
  const status = text(task.status).toLowerCase();
  return {
    source: task,
    id: text(task.id),
    project:
      text(task.project_code || task.project_name || task.project_id).slice(
        0,
        80,
      ) || "Projet",
    code: text(task.code || task.wbs_code),
    name: text(task.name || task.title) || "Tâche",
    employee: employee(
      text(task.assignee_employee_id || task.owner_employee_id),
      map,
    ),
    start: safeStart,
    end,
    duration: canonicalDuration(task),
    workload: number(task.planned_hours),
    progress,
    float: number(task.total_float_days),
    critical: bool(task.is_critical),
    milestone:
      text(task.task_kind).toLowerCase() === "milestone" ||
      bool(task.is_milestone),
    overdue:
      end < new Date() &&
      progress < 100 &&
      !["closed", "completed", "done", "cancelled"].includes(status),
    risk:
      ["high", "critical"].includes(text(task.priority).toLowerCase()) ||
      bool(task.has_risk),
    status,
  };
}

function Control({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={active ? goldenSelectedButtonClassName : goldenSecondaryButtonClassName}
    >
      {children}
    </button>
  );
}

export default function ProjectGanttBoard({
  tasks: visibleTasks,
  authorizedTasks: readableTasks,
  dependencies: readableDependencies,
  projectScope,
  onRetryDependencies,
  canExport,
  employeeMap,
  onViewTask,
  onEditTask,
  onArchiveTask,
  onRestoreTask,
}: ProjectGanttBoardProps) {
  const [context,updateContext]=useWorkspaceQuery({ganttScale:'week',ganttView:'tasks',ganttDetails:'yes',ganttCritical:'no'});
  const openTask=onViewTask??onEditTask;
  const english = useP6SelectorLanguage() === "EN";
  const fixedScope=Boolean(projectScope);
  const scopeTenant=projectScope?.organizationId;
  const scopeProject=projectScope?.projectId;
  const {tasks,authorizedTasks,dependencies}=useMemo(()=>{
    if(!fixedScope)return {tasks:visibleTasks,authorizedTasks:readableTasks,dependencies:readableDependencies};
    const inScope=(row:AnyRow)=>Boolean(scopeTenant&&scopeProject)&&row.organization_id===scopeTenant&&row.project_id===scopeProject;
    return {tasks:visibleTasks.filter(inScope),authorizedTasks:readableTasks.filter(inScope),dependencies:readableDependencies?.filter(inScope)??null};
  },[visibleTasks,readableTasks,readableDependencies,fixedScope,scopeTenant,scopeProject]);
  const scale:Scale=(['day','week','month','quarter','year'] as const).find(value=>value===context.ganttScale)??'week';
  const view:View=context.ganttView==='projects'?'projects':'tasks';
  const details=context.ganttDetails!=='no',criticalMode=context.ganttCritical==='yes';
  const setScale=(value:Scale)=>updateContext({ganttScale:value});
  const setView=(value:View)=>updateContext({ganttView:value});
  const setDetails=(value:boolean|((current:boolean)=>boolean))=>updateContext({ganttDetails:(typeof value==='function'?value(details):value)?'yes':'no'});
  const setCriticalMode=(value:boolean)=>updateContext({ganttCritical:value?'yes':'no'});
  const sectionRef = useRef<HTMLElement | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  const markerId = `gantt-${useId().replace(/:/g, "")}`;
  const networks=useMemo(()=>projectPlanningNetworks(tasks,dependencies,authorizedTasks),[tasks,dependencies,authorizedTasks]);
  const filteredNetwork=networks.some(item=>item.hiddenActivities>0);
  const canExtract=canExport&&networks.length>0&&networks.every(item=>!item.network.error);
  const calculated=useMemo(()=>new Map(networks.map(({key,network})=>[key,new Map(network.nodes.map(node=>[node.id,node]))])),[networks]);
  const scopedDependencies=useMemo(()=>networks.flatMap(({key,network})=>network.links.map(link=>({...link,projectId:key}))),[networks]);
  const normalized = useMemo(
    () =>
      tasks
        .map(task=>{const node=calculated.get(String(task.project_id))?.get(String(task.id));return {...task,is_critical:node?.critical??null,total_float_days:node?.float??null};})
        .map((task) => normalize(task, employeeMap))
        .filter((task): task is Item => Boolean(task))
        .sort(
          (a, b) =>
            a.project.localeCompare(b.project, "fr", { numeric: true }) ||
            a.start.getTime() - b.start.getTime(),
        ),
    [calculated, employeeMap, tasks],
  );
  const undated = useMemo(() => {
    const plotted = new Set(normalized.map(task => task.id));
    return tasks.filter(task => text(task.id) && !plotted.has(text(task.id)));
  }, [normalized, tasks]);
  const items = useMemo(() => {
    if (view === "tasks") return normalized;
    const summaries=projectPlanningSummaryGroups(authorizedTasks);
    const scoped=normalized.filter(item=>!isProjectPlanningSummary(item.source,summaries));
    const groups=groupProjectPlanningRows(scoped.map(item=>({id:item.id,project_id:item.source.project_id,item})));
    return [...groups.entries()].map(([projectKey, entries])=>{
      const rows=entries.map(entry=>entry.item);
      const project=rows[0].project;
      return {
        ...rows[0],
        id: `project-${projectKey}`,
        source: { ...rows[0].source, aggregate: true, is_critical:rows.every(r=>r.source.is_critical!=null)?rows.some(r=>r.critical):null, total_float_days:rows.every(r=>r.source.total_float_days!=null)?Math.min(...rows.map(r=>r.float)):null } as AnyRow,
        project,
        code: project,
        name: rows[0].source.project_name || project,
        employee: `${new Set(rows.map((row) => row.employee).filter((name) => name !== "Non affecté")).size} ressource(s)`,
        start: new Date(Math.min(...rows.map((row) => row.start.getTime()))),
        end: new Date(Math.max(...rows.map((row) => row.end.getTime()))),
        duration: networks.find(n=>n.key===projectKey)?.network.projectDuration??null,
        workload: rows.reduce((sum, row) => sum + row.workload, 0),
        progress: rows.length
          ? rows.reduce(
              (sum, row) => sum + row.progress * Math.max(row.workload, 1),
              0,
            ) / rows.reduce((sum, row) => sum + Math.max(row.workload, 1), 0)
          : 0,
        float: Math.min(...rows.map((row) => row.float)),
        critical: rows.some((row) => row.critical),
        milestone: false,
        overdue: rows.some((row) => row.overdue),
        risk: rows.some((row) => row.risk),
        status: rows.some((row) => row.status === "blocked")
          ? "blocked"
          : rows.every((row) =>
                ["closed", "completed", "done"].includes(row.status),
              )
            ? "closed"
            : "in_progress",
      };
    });
  }, [normalized, networks, authorizedTasks, view]);
  const range = useMemo(() => {
    const config = scaleConfig(scale);
    const now = new Date();
    now.setUTCHours(12, 0, 0, 0);
    const first = items.length
      ? new Date(Math.min(...items.map((item) => item.start.getTime())))
      : now;
    const last = items.length
      ? new Date(Math.max(...items.map((item) => item.end.getTime())))
      : addDays(now, 30);
    const start = addDays(first < now ? first : now, -config.before);
    const end = addDays(last > now ? last : now, config.after);
    const count = Math.max(1, diffDays(start, end) + 1);
    return {
      start,
      end,
      dates: Array.from({ length: count }, (_, index) => addDays(start, index)),
      dayWidth: config.width,
      width: count * config.width,
    };
  }, [items, scale]);
  const leftWidth = details ? 1230 : 450;
  const gridWidth = leftWidth + range.width;
  const todayOffset = diffDays(range.start, new Date()) * range.dayWidth;
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (scroller.current)
        scroller.current.scrollLeft = Math.max(
          0,
          leftWidth + todayOffset - scroller.current.clientWidth / 2,
        );
    });
    return () => window.cancelAnimationFrame(frame);
  }, [leftWidth, scale, todayOffset, view]);
  const itemMap = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );
  const rowIndex = useMemo(
    () => new Map(items.map((item, index) => [item.id, index])),
    [items],
  );
  const links = useMemo(
    () =>
      view === "projects"
        ? []
        : scopedDependencies.flatMap((link) => {
            const {from,to}=link;
            const predecessor = itemMap.get(from);
            const successor = itemMap.get(to);
            const fromRow = rowIndex.get(from);
            const toRow = rowIndex.get(to);
            if (!predecessor || !successor || fromRow == null || toRow == null||predecessor.source.project_id!==link.projectId||successor.source.project_id!==link.projectId)
              return [];
            const predecessorStarts=link.type==='SS'||link.type==='SF';
            const successorFinishes=link.type==='FF'||link.type==='SF';
            const x1=(diffDays(range.start,predecessorStarts?predecessor.start:predecessor.end)+(predecessorStarts?0:1))*range.dayWidth;
            const x2=(diffDays(range.start,successorFinishes?successor.end:successor.start)+(successorFinishes?1:0))*range.dayWidth;
            const y1 = fromRow * ROW_HEIGHT + ROW_HEIGHT / 2;
            const y2 = toRow * ROW_HEIGHT + ROW_HEIGHT / 2;
            const bend = Math.max(x1 + 8, (x1 + x2) / 2);
            return [
              {
                id: `${link.projectId}:${from}:${to}:${link.type}`,
                path: `M ${x1} ${y1} H ${bend} V ${y2} H ${x2}`,
                critical: link.critical,
              },
            ];
          }),
    [scopedDependencies, itemMap, range.dayWidth, range.start, rowIndex, view],
  );
  const predecessorCodes = (item: Item) =>
    scopedDependencies
      .filter(({to,projectId}) => to===item.id&&projectId===item.source.project_id)
      .map(({from})=>itemMap.get(from)?.code)
      .filter(Boolean)
      .join(", ") || "—";
  const projectCount=groupProjectPlanningRows(tasks).size;
  const projectLabel=projectScope?.label||(projectScope?projectScope.projectId:projectCount===1
    ? text(tasks[0].project_code||tasks[0].project_name||tasks[0].project_id)||(english?"Project":"Projet")
    : english?"All projects":"Tous les projets");
  const exportRows:GanttExportRow[]=items.map(item=>({
    project:item.project,code:item.code,name:item.name,
    start:item.start.toISOString().slice(0,10),end:item.end.toISOString().slice(0,10),
    duration:item.duration,workload:item.workload,progress:item.progress,
    critical:item.source.is_critical==null?null:item.critical,status:item.status,
  }));
  const exportColumns: ExportColumn<GanttExportRow>[] = [
    {
      key: "project",
      label: english?"Project":"Projet",
      value: row=>row.project,
    },
    {
      key: "code",
      label: view==="tasks"?(english?"Task code":"Code tâche"):(english?"Project code":"Code projet"),
      value: row=>row.code,
    },
    {key:'name',label:english?'Name':'Désignation',value:row=>row.name},
    {
      key: "start",
      label: english?'Start':'Début',
      value: row=>row.start,
    },
    {
      key: "end",
      label: english?'End':'Fin',
      value: row=>row.end,
    },
    {key:'duration',label:view==='tasks'?(english?'Duration (working days)':'Durée (jours ouvrés)'):(english?'Project network duration (working days)':'Durée du réseau projet (jours ouvrés)'),value:row=>row.duration},
    {
      key: "hours",
      label: english?'Planned workload (h)':'Charge prévue (h)',
      value: row=>row.workload,
    },
    {
      key: "progress",
      label: english?'Progress (%)':'Avancement (%)',
      value: row=>row.progress,
    },
    {
      key: "critical",
      label: english?'Critical path':'Chemin critique',
      value: row=>row.critical===null?null:row.critical?(english?'Yes':'Oui'):(english?'No':'Non'),
    },
    {
      key: "status",
      label: english?'Status':'Statut',
      value: row=>statusLabel(row.status,english),
    },
  ];
  return (
    <section
      ref={sectionRef}
      data-project-planning
      data-visual-kind="gantt"
      data-project-scope={scopeProject}
      className={`${goldenPanelClassName} fullscreen:overflow-auto`}
    >
      {dependencies===null&&<div role="status" className="flex flex-wrap items-center gap-3 border-b border-amber-300 px-4 py-3 text-sm dark:border-amber-800">
        <p>{projectPlanningDependencyMessage(english)}</p><P6Button onClick={onRetryDependencies}>{english?'Retry':'Réessayer'}</P6Button>
      </div>}
      {dependencies!==null&&networks.filter(n=>n.network.error).map(n=><p key={n.key} role="alert" className="border-b border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">{english?'Critical path unavailable in the current scope.':`Chemin critique indisponible : ${n.network.error}`}</p>)}
      <div className="border-b border-slate-200/70 px-4 py-3 dark:border-slate-700/50">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-indigo-600" />
              <h3 className={goldenSectionTitleClassName + " "}>
                {english?'Detailed schedule':'Planification détaillée'} · {projectLabel}
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">
              {view==='projects'
                ?(english?'Figures reflect visible activities in the current scope. WBS summaries are excluded.':'Les agrégats portent sur les activités visibles du périmètre courant. Les lots récapitulatifs WBS sont exclus.')
                :projectScope
                  ?(english?'Tasks, resources, dependencies, progress and critical path for this project.':'Tâches, ressources, dépendances, avancement et chemin critique de ce projet.')
                  :(english?'Projects, tasks, resources, dependencies, progress, milestones, risks and critical path.':'Projets, tâches, ressources, dépendances, avancement, jalons, risques et chemin critique.')}
            </p>
            {filteredNetwork&&<p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{english?'Criticality, float and network duration use the authorized project network before display filters. Some activities are hidden.':'La criticité, la marge et la durée du réseau sont calculées sur le réseau projet autorisé avant les filtres d’affichage. Certaines activités sont masquées.'}</p>}
          </div>
          <div className="flex items-center gap-2">
            <ProjectVisualActions
              targetRef={sectionRef}
              fileName={`onepilot-gantt-${projectLabel}`}
              label="le Gantt"
              canCopy={canExtract}
              betweenActions={canExtract&&<DataExportMenu
              data={exportRows}
              columns={exportColumns}
              fileName={`onepilot_gantt_${projectLabel}`}
              sheetName={english?'Planning':'Planification'}
              disabled={!exportRows.length}
            />}/>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Control
            active={!criticalMode}
            onClick={() => setCriticalMode(false)}
          >
            {english?'Schedule':'Planning'}
          </Control>
          <Control
            active={criticalMode}
            onClick={() => {
              setView("tasks");
              setCriticalMode(true);
            }}
          >
            {english?'Schedule with critical path':'Planning avec chemin critique'}
          </Control>
          <Control
            active={view === "projects"}
            onClick={() => {
              setView("projects");
              setCriticalMode(false);
            }}
          >
            <FolderKanban className="h-3.5 w-3.5" />
            {projectScope?(english?'Project summary':'Synthèse du projet'):(english?'Projects':'Projets')}
          </Control>
          <Control active={view === "tasks"} onClick={() => setView("tasks")}>
            <ListChecks className="h-3.5 w-3.5" />
            {english?'Tasks':'Tâches'}
          </Control>
          <Control
            active={details}
            onClick={() => setDetails((value) => !value)}
          >
            <Columns3 className="h-3.5 w-3.5" />
            {details?(english?'Hide columns':'Masquer les colonnes'):(english?'Show columns':'Afficher les colonnes')}
          </Control>
          <span className="h-5 w-px bg-slate-200" />
          {(["day", "week", "month", "quarter", "year"] as Scale[]).map(
            (value) => (
              <Control
                key={value}
                active={scale === value}
                onClick={() => setScale(value)}
              >
                {{day:english?'Days':'Jours',week:english?'Weeks':'Semaines',month:english?'Months':'Mois',quarter:english?'Quarters':'Trimestres',year:english?'Years':'Années'}[value]}
              </Control>
            ),
          )}
          <P6Button
            type="button"
            onClick={() =>
              scroller.current?.scrollBy({ left: -600, behavior: "smooth" })
            }
            variant="icon"
            aria-label={english?'Scroll the schedule left':'Défiler le planning vers la gauche'}
          >
            <ChevronLeft className="h-4 w-4" />
          </P6Button>
          <P6Button
            type="button"
            onClick={() =>
              scroller.current?.scrollTo({
                left: Math.max(
                  0,
                  leftWidth + todayOffset - scroller.current.clientWidth / 2,
                ),
                behavior: "smooth",
              })
            }
            variant="secondary"
          >
            {english?'Today':'Aujourd’hui'}
          </P6Button>
          <P6Button
            type="button"
            onClick={() =>
              scroller.current?.scrollBy({ left: 600, behavior: "smooth" })
            }
            variant="icon"
            aria-label={english?'Scroll the schedule right':'Défiler le planning vers la droite'}
          >
            <ChevronRight className="h-4 w-4" />
          </P6Button>
        </div>
      </div>
      <div
        ref={scroller}
        className="max-h-[470px] overflow-auto overscroll-contain"
      >
        <div style={{ minWidth: gridWidth }}>
          <div
            data-project-planning-header
            className="sticky top-0 z-40 grid h-14 border-b border-[var(--p6-table-border)] bg-[var(--p6-table-header)] text-xs font-semibold text-[var(--p6-table-header-text)]"
            style={{ gridTemplateColumns: `${leftWidth}px ${range.width}px` }}
          >
            <div
              className="sticky left-0 z-50 grid items-center border-r border-[var(--p6-table-border)] bg-[var(--p6-table-header)]"
              style={{
                gridTemplateColumns: details ? detailedColumns : compactColumns,
              }}
            >
              {(details
                ? [
                    "Projet",
                    "Tâche",
                    "Ressource",
                    "Début",
                    "Fin",
                    "Durée",
                    "Charge",
                    "Avancement",
                    "Prédécesseurs",
                    "Marge",
                    "Critique",
                    "Risque",
                    "Statut",
                    "Actions",
                  ]
                : ["Projet", "Tâche", "Ressource"]
              ).map((label) => (
                <span key={label} className="truncate px-2">
                  {label}
                </span>
              ))}
            </div>
            <div className="relative flex overflow-hidden">
              {range.dates.map((date, index) => {
                const unavailable =
                  [0, 6].includes(date.getUTCDay()) || isFrenchHoliday(date);
                return (
                  <span
                    key={date.toISOString()}
                    title={`${unavailable ? "Non travaillé · " : ""}${formatDate(date)}`}
                    className="flex shrink-0 items-center justify-center whitespace-nowrap border-r border-slate-200/70 px-0.5 text-center normal-case tracking-normal text-slate-500 dark:text-slate-200"
                    style={{ width: range.dayWidth }}
                  >
                    {axisLabel(date, scale, index)}
                  </span>
                );
              })}
            </div>
          </div>
          <div
            className="relative"
            style={{ height: Math.max(110, items.length * ROW_HEIGHT) }}
          >
            {items.map((item, index) => {
              const left = diffDays(range.start, item.start) * range.dayWidth;
              const width = Math.max(
                18,
                (diffDays(item.start, item.end) + 1) * range.dayWidth,
              );
              const archived =
                Boolean(item.source.archived_at) || item.status === "archived";
              return (
                <div
                  key={item.id}
                  onDoubleClick={() =>
                    view === "tasks" && openTask?.(item.source)
                  }
                  className="absolute left-0 grid border-b border-slate-100 text-sm text-slate-700 hover:bg-indigo-50/30 dark:border-slate-700 dark:text-slate-200"
                  style={{
                    top: index * ROW_HEIGHT,
                    width: gridWidth,
                    height: ROW_HEIGHT,
                    gridTemplateColumns: `${leftWidth}px ${range.width}px`,
                  }}
                >
                  <div
                    data-project-planning-sticky
                    className="sticky left-0 z-30 grid items-center border-r border-[var(--p6-table-border)] bg-[var(--p6-table-background)] text-[var(--p6-table-text)]"
                    style={{
                      gridTemplateColumns: details
                        ? detailedColumns
                        : compactColumns,
                    }}
                  >
                    <span className="truncate px-2 font-semibold text-indigo-700 dark:text-indigo-300">
                      {item.project}
                    </span>
                    {view === "tasks" && openTask ? <P6Button
                      type="button"
                      onClick={() => openTask(item.source)}
                      variant="ghost" className="truncate text-left"
                      title={`${item.code} · ${item.name}`}
                    >
                      {item.code} · {item.name}
                    </P6Button> : <span className="truncate px-2" title={`${item.code} · ${item.name}`}>{item.code} · {item.name}</span>}
                    <span className="truncate px-2 text-xs">
                      {item.employee}
                    </span>
                    {details && (
                      <>
                        <span className="px-2 text-xs tabular-nums">
                          {formatDate(item.start)}
                        </span>
                        <span className="px-2 text-xs tabular-nums">
                          {formatDate(item.end)}
                        </span>
                        <span className="px-2 text-right text-xs font-semibold">
                          {item.duration===null?(english?'Unavailable':'Indisponible'):formatP6Metric(item.duration,{unit:'days',locale:english?'en':'fr'})}
                        </span>
                        <span className="px-2 text-right text-xs font-semibold">
                          {formatP6Metric(item.workload, {unit: "hours", precision: 1})}
                        </span>
                        <span className="px-2">
                          <span className="block h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <i
                              className="block h-full rounded-full bg-emerald-400"
                              style={{ width: `${item.progress}%` }}
                            />
                          </span>
                          <small className="mt-0.5 block text-right text-[10px] font-semibold">
                            {Math.round(item.progress)} %
                          </small>
                        </span>
                        <span
                          className="truncate px-2 text-xs"
                          title={predecessorCodes(item)}
                        >
                          {predecessorCodes(item)}
                        </span>
                        <span className="px-2 text-right text-xs font-semibold">
                          {item.source.total_float_days==null?"—":`${item.float} j`}
                        </span>
                        <span className="px-2">
                          <HrStatusBadge
                            status={item.critical ? "blocked" : "archived"}
                            label={item.source.is_critical==null?"Non disponible":item.critical ? "Oui" : "Non"}
                          />
                        </span>
                        <span className="px-2">
                          <HrStatusBadge
                            status={item.risk ? "blocked" : "archived"}
                            label={item.risk ? "Oui" : "Non"}
                          />
                        </span>
                        <span className="px-2">
                          <HrStatusBadge
                            status={statusTone(item.status)}
                            label={statusLabel(item.status)}
                          />
                        </span>
                        <span
                          className="px-2"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {view === "tasks" &&
                            (openTask || onArchiveTask || onRestoreTask) && (
                              <ActionMenu
                                label={String(
                                  item.name || item.code || "la tâche",
                                )}
                                archived={archived}
                                onView={
                                  openTask
                                    ? () => openTask(item.source)
                                    : undefined
                                }
                                onEdit={
                                  onEditTask
                                    ? () => onEditTask(item.source)
                                    : undefined
                                }
                                onArchive={
                                  onArchiveTask
                                    ? () => onArchiveTask(item.source)
                                    : undefined
                                }
                                onReactivate={
                                  onRestoreTask
                                    ? () => onRestoreTask(item.source)
                                    : undefined
                                }
                              />
                            )}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="relative">
                    {range.dates.map((date) => {
                      const unavailable =
                        [0, 6].includes(date.getUTCDay()) ||
                        isFrenchHoliday(date);
                      return (
                        <span
                          key={date.toISOString()}
                          className={`absolute inset-y-0 border-r border-slate-100 dark:border-slate-700 ${unavailable ? "bg-slate-100/80 dark:bg-slate-700/60" : ""}`}
                          style={{
                            left: diffDays(range.start, date) * range.dayWidth,
                            width: range.dayWidth,
                          }}
                        />
                      );
                    })}
                    {item.milestone ? (
                      <span
                        className="absolute top-1/2 z-20 h-4 w-4 -translate-y-1/2 rotate-45 rounded-[2px] border-2 border-white bg-emerald-500 shadow"
                        style={{ left: left + range.dayWidth / 2 - 8 }}
                      />
                    ) : (
                      <span
                        className={`absolute top-1/2 z-20 h-7 -translate-y-1/2 overflow-hidden rounded-lg shadow-sm ring-1 ring-white/70 ${criticalMode && item.critical ? "bg-rose-400" : item.overdue ? "bg-amber-300" : "bg-indigo-200"}`}
                        style={{ left, width }}
                      >
                        <i
                          className="block h-full bg-indigo-600/70"
                          style={{ width: `${item.progress}%` }}
                        />
                        <b className="absolute inset-0 flex items-center justify-center px-1 text-[10px] font-semibold text-slate-950">
                          {Math.round(item.progress)} %
                        </b>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
            {view === "tasks" && (
              <svg
                aria-hidden
                className="pointer-events-none absolute top-0 z-20 overflow-visible"
                style={{
                  left: leftWidth,
                  width: range.width,
                  height: items.length * ROW_HEIGHT,
                }}
                viewBox={`0 0 ${range.width} ${items.length * ROW_HEIGHT}`}
                preserveAspectRatio="none"
              >
                <defs>
                  <marker
                    id={markerId}
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="5"
                    markerHeight="5"
                    orient="auto"
                  >
                    <path d="M0 0L10 5L0 10z" fill="#475569" />
                  </marker>
                </defs>
                {links.map((link) => (
                  <path
                    key={link.id}
                    d={link.path}
                    fill="none"
                    stroke={
                      criticalMode && link.critical ? "#e11d48" : "#475569"
                    }
                    strokeWidth={criticalMode && link.critical ? 2.2 : 1.4}
                    markerEnd={`url(#${markerId})`}
                    opacity=".82"
                  />
                ))}
              </svg>
            )}
            {todayOffset >= 0 && todayOffset <= range.width && (
              <span
                className="pointer-events-none absolute top-0 z-20 border-l-2 border-dashed border-rose-500"
                style={{
                  left: leftWidth + todayOffset,
                  height: Math.max(110, items.length * ROW_HEIGHT),
                }}
              >
                <b className="absolute left-1 top-1 rounded bg-rose-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-rose-700">
                  {english?'Today':'Aujourd’hui'}
                </b>
              </span>
            )}
            {!items.length && (
              <p className="p-10 text-center text-sm font-semibold text-slate-500">
                {english ? "No dated task to display." : "Aucune tâche datée à afficher."}
              </p>
            )}
          </div>
        </div>
      </div>
      {view === "tasks" && undated.length > 0 && (
        <details className="border-t border-[var(--p6-table-border)] px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold">
            {english ? "Tasks without a schedule" : "Tâches sans dates"} · {undated.length}
          </summary>
          <ul className="mt-2 max-h-64 divide-y divide-[var(--p6-table-border)] overflow-y-auto">
            {undated.map(task => {
              const label = [task.code || task.wbs_code, task.name || task.title].filter(Boolean).join(" · ")
                || (english ? "Unnamed task" : "Tâche sans intitulé");
              return <li key={text(task.id)} className="py-1 text-sm">
                {openTask ? <P6Button variant="ghost" onClick={() => openTask(task)}>{label}</P6Button> : label}
              </li>;
            })}
          </ul>
        </details>
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--p6-table-border)] px-4 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-5 rounded bg-indigo-200" />
          Travail restant
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-5 rounded bg-indigo-600/70" />
          Avancement
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-5 rounded bg-amber-300" />
          Retard
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-5 rounded bg-rose-400" />
          Chemin critique
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-3 w-3 rotate-45 bg-emerald-500" />
          Jalon
        </span>
        {openTask && view === "tasks" && <span className="ml-auto">
          {onViewTask
            ? (english ? "Select a task to view its details" : "Sélectionnez une tâche pour consulter sa fiche")
            : (english ? "Select a task to edit it" : "Sélectionnez une tâche pour la modifier")}
        </span>}
      </div>
    </section>
  );
}
