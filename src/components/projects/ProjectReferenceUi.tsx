"use client";

import { goldenPanelClassName, goldenSectionTitleClassName } from "@/components/golden/GoldenPage";
import { ProjectNumberCell, PrimaryLabelCell } from "@/components/golden/GoldenCells";
import { BellRing } from "lucide-react";
import { useProjectPdfScope } from "./ProjectPdfScope";

import { useState, type ReactNode } from "react";
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {readWorkspaceSelections} from '@/lib/p6-ui/workspaceQuery';
import {
  AlertTriangle,
  CheckCircle2,
  Lightbulb,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";

import {
  HrStatusBadge,
  type HrAccent,
} from "@/components/hr/HrReferenceUi";
import { GoldenColumnFilter, filterTableRows } from "@/components/golden/GoldenColumnFilter";
import ActionMenu from "@/components/ui/ActionMenu";
import { projectPrioritySemantic } from "@/lib/projects/projectSemantics";
import { projectHealthProjection } from "@/lib/projects/projectHealthProjection";
import {progressPresentation} from '@/lib/projects/progressPresentation';
import {P6GovernedBadge} from '@/components/p6/P6BusinessBadge';
import { GoldenAlertsShell } from "@/components/golden/GoldenAlertsShell";
import {
  GoldenBlock,
  GoldenDrawer,
} from "@/components/golden/GoldenPage";
import { P6SectionCard as HrSectionCard, P6SemanticBadge } from "@/components/p6/P6Primitives";
import type { GoldenColumn } from "@/components/golden/GoldenTable";
import { P6DataTable } from "@/components/p6/P6DataTable";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { planningOverdueTaskCount, type PlanningTask } from "@/lib/business/projectPlanning";

type DynamicValue = ReturnType<typeof JSON.parse>;
type AnyRow = Record<string, DynamicValue>;

export type ProjectAlertItem = {
  label: string;
  count: number;
  impact: string;
  action: string;
  owner?: string;
  due?: string;
  accent?: HrAccent;
};

export function ProjectProgress({
  value,
  tone = "indigo",
}: {
  value?: number | null;
  tone?: "indigo" | "emerald" | "amber" | "rose" | "sky";
}) {
  const progress=progressPresentation(value);
  if(!progress)return <span className="text-xs text-slate-500 dark:text-slate-400">Non renseigné</span>;
  const safe=progress.value;
  const colors = {
    indigo: "bg-indigo-500",
    emerald: "bg-emerald-500",
    amber: "bg-amber-400",
    rose: "bg-rose-500",
    sky: "bg-sky-500",
  };
  return (
    <div className="min-w-32">
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
        <span>
            {progress.label}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-600">
        <div
          className={`h-full rounded-full ${colors[tone]}`}
          style={{ width: `${safe}%` }}
        />
      </div>
    </div>
  );
}

export function ProjectPriorityBadge({
  priority,
}: {
  priority?: string | null;
}) {
  const semantic = projectPrioritySemantic(priority);
  const tone = ({sky:"info",amber:"warning",emerald:"success",rose:"danger",slate:"neutral"} as const)[semantic.tone];
  return <P6SemanticBadge label={semantic.label} tone={tone} />;
}

export function ProjectOriginBadge({ origin }: { origin?: string | null }) {
  return <P6GovernedBadge reference="action_origin" value={origin}/>;
}

function AlertColumn({
  icon: Icon,
  title,
  subtitle,
  iconClassName,
  children,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  iconClassName: string;
  children: ReactNode;
}) {
  const semantic =
    title === "Synthèse"
      ? "alert-summary"
      : title === "Alertes"
        ? "alert"
        : "recommendation";
  return (
    <div className="h-full" data-alert-adapter-tone={iconClassName}>
      <GoldenBlock
        className="h-full [&>div:last-child]:h-72 [&>div:last-child]:overflow-y-auto"
        semantic={semantic}
        icon={Icon}
        title={title}
        subtitle={subtitle}
      >
        {children}
      </GoldenBlock>
    </div>
  );
}

export function ProjectPlanningAlerts({tasks,asOf}:{tasks:readonly PlanningTask[];asOf:string}) {
  const english=useP6SelectorLanguage()==="EN";
  return <ProjectAlertsPanel title={english?"Planning alerts":"Alertes de planification"}
    description={english?"Due dates of tasks in the authorized planning scope.":"Échéances des tâches du périmètre de planification autorisé."}
    items={[{
      label:english?"Overdue tasks":"Tâches en retard",
      count:planningOverdueTaskCount(tasks,asOf),
      impact:english?"Delays may affect the schedule, workload and commitments.":"Les retards peuvent affecter le planning, la charge et les engagements.",
      action:english?"Review the critical path and the remaining work.":"Revoir le chemin critique et le reste à faire.",
    }]}/>;
}

export function ProjectAlertsPanel({
  items,
  title,
  description,
}: {
  items: ProjectAlertItem[];
  title?: string;
  description?: string;
}) {
  const english=useP6SelectorLanguage()==="EN";
  const active = items.filter((item) => item.count > 0);
  const critical = items.reduce((total, item) => total + item.count, 0);
  const controlled = items.length - active.length;
  return (
    <HrSectionCard icon={ShieldAlert}
      title={title??(english?"Quality alerts":"Alertes qualité")}
      description={description??(english?"Data checks, deviations, risks and decisions requiring action.":"Contrôle des données, dérives, risques et décisions nécessitant une action.")}>
      <GoldenAlertsShell>
        <AlertColumn
          icon={BellRing}
          title={english?"Summary":"Synthèse"}
          subtitle={english?"Overview of health and priorities.":"Lecture rapide de la santé et des priorités."}
          iconClassName="bg-indigo-100 text-indigo-700 dark:bg-indigo-900/45 dark:text-indigo-200"
        >
          <dl className="space-y-3 text-sm">
            {[
              [english?"Items requiring action":"Points nécessitant une action",critical,critical?"text-rose-700 dark:text-rose-300":"text-emerald-700 dark:text-emerald-300"],
              [english?"Checks under control":"Contrôles maîtrisés",`${controlled}/${items.length}`,"text-emerald-700 dark:text-emerald-300"],
              [english?"Attention level":"Niveau de vigilance",critical>8?(english?"Critical":"Critique"):critical>0?(english?"Watch":"À surveiller"):(english?"Under control":"Maîtrisé"),critical>8?"text-rose-700 dark:text-rose-300":critical>0?"text-amber-700 dark:text-amber-300":"text-emerald-700 dark:text-emerald-300"]
            ].map(([label,value,tone])=><div key={String(label)} className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-slate-400">{label}</dt><dd className={`font-semibold ${tone}`}>{value}</dd></div>)}
          </dl>
        </AlertColumn>
        <AlertColumn
          icon={AlertTriangle}
          title={english?"Alerts":"Alertes"}
          subtitle={english?"Items requiring a check or action.":"Points nécessitant une vérification ou une action."}
          iconClassName="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/45 dark:text-emerald-200"
        >
          {active.length ? (
            active.slice(0, 5).map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-sky-100 bg-sky-50/55 p-4 dark:border-sky-800/45 dark:bg-sky-900/20"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className={goldenSectionTitleClassName + " "}>
                    {item.label}
                  </p>
                  <span className="rounded-full bg-sky-100 px-2.5 py-1 text-[10px] font-semibold text-sky-700 dark:bg-sky-900/55 dark:text-sky-200">
                    {english?"FOLLOW-UP":"À SUIVRE"}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                  {item.count} {english?(item.count===1?"item":"items"):(item.count===1?"élément":"éléments")}. {item.impact}
                </p>
              </div>
            ))
          ) : (
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 text-sm font-semibold text-emerald-700 dark:border-emerald-800/45 dark:bg-emerald-900/20 dark:text-emerald-200">
              {english?"No active alerts in this scope.":"Aucune alerte active sur ce périmètre."}
            </div>
          )}
        </AlertColumn>
        <AlertColumn
          icon={Lightbulb}
          title={english?"Recommendations":"Recommandations"}
          subtitle={english?"Suggested actions to improve oversight.":"Actions suggérées pour améliorer le pilotage."}
          iconClassName="bg-amber-100 text-amber-700 dark:bg-amber-900/45 dark:text-amber-200"
        >
          {(active.length ? active : items.slice(0, 2))
            .slice(0, 5)
            .map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-emerald-100 bg-emerald-50/55 p-4 dark:border-emerald-800/45 dark:bg-emerald-900/20"
              >
                <div className="flex gap-3">
                  <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-200">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                  <div>
                    <p className={goldenSectionTitleClassName + " "}>
                      {item.label}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                      {item.action}
                    </p>
                  </div>
                </div>
              </div>
            ))}
        </AlertColumn>
      </GoldenAlertsShell>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((item) => {
          const accent = item.accent || (item.count ? "rose" : "emerald");
          return (
            <article
              key={item.label}
              className={goldenPanelClassName + " p-4"}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${item.count ? "bg-rose-100 text-rose-700 dark:bg-rose-900/45 dark:text-rose-200" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/45 dark:text-emerald-200"}`}
                  >
                    <ShieldAlert className="h-4 w-4" />
                  </span>
                  <p className={goldenSectionTitleClassName + " truncate"}>
                    {item.label}
                  </p>
                </div>
                <HrStatusBadge
                  status={item.count ? "blocked" : "completed"}
                  label={item.count ? "ACTION" : "OK"}
                />
              </div>
              <div className="mt-3 flex items-end justify-between gap-4">
                <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">
                  {item.impact} {english?"Action:":"Action :"} {item.action}
                </p>
                <span
                  className={`text-2xl font-semibold ${accent === "rose" ? "text-rose-700 dark:text-rose-200" : accent === "amber" ? "text-amber-700 dark:text-amber-200" : "text-emerald-700 dark:text-emerald-200"}`}
                >
                  {item.count}
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </HrSectionCard>
  );
}

export function ProjectHealthTable({
  projects,
  canExport = false, onView, onEdit, onArchive, onReactivate,
  title = "Santé du portefeuille projets",
  description = "Planning, ressources, budget, risques, qualité et satisfaction consolidés sur une même échelle.",
}: {
  projects: AnyRow[];
  canExport?: boolean;
  onView?: (row: AnyRow) => void;
  onEdit?: (row: AnyRow) => void;
  onArchive?: (row: AnyRow) => void;
  onReactivate?: (row: AnyRow) => void;
  title?: string;
  description?: string;
}) {
  const [context,updateContext]=useWorkspaceQuery({healthColumnFilters:''});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rows = projects.map((project) => {
    return {project,...projectHealthProjection(project)};
  });
  const canonicalRows = rows.map((row) => ({ ...row, id: String(row.project.id || row.project.code) }));
  const selected = canonicalRows.find(row => row.id === selectedId);
  const scoreCell = (score: number|null) => score===null ? <span>Non évalué</span> : <div className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${score >= 75 ? "bg-emerald-400" : score >= 55 ? "bg-amber-400" : "bg-rose-500"}`} /><span>{Math.round(score)}/100</span></div>;
  const columns: GoldenColumn<(typeof canonicalRows)[number]>[] = [
    { key: "project_number", label: "N° Projet", value: (row) => row.project.code, render: (row) => <ProjectNumberCell value={row.project.code} /> },
    { key: "project", label: "Projet", value: (row) => row.project.name, render: (row) => <PrimaryLabelCell value={row.project.name} />, sticky: false },
    { key: "schedule", label: "Planning", value: (row) => row.schedule, render: (row) => scoreCell(row.schedule) },
    { key: "resources", label: "Ressources", value: (row) => row.resources, render: (row) => scoreCell(row.resources) },
    { key: "budget", label: "Budget", value: (row) => row.budget, render: (row) => scoreCell(row.budget) },
    { key: "risks", label: "Risques", value: (row) => row.risks, render: (row) => scoreCell(row.risks) },
    { key: "quality", label: "Qualité", value: (row) => row.quality, render: (row) => scoreCell(row.quality) },
    { key: "satisfaction", label: "Satisfaction", value: (row) => row.satisfaction, render: (row) => scoreCell(row.satisfaction) },
    { key: "overall", label: "Santé globale", value: (row) => row.overall, render: (row) => row.overall===null ? <HrStatusBadge status="pending" label="Non évaluée"/> : <HrStatusBadge status={row.overall >= 75 ? "completed" : row.overall >= 55 ? "in_progress" : "blocked"} label={`${row.overall}/100`} /> },
    { key: "decision", label: "Lecture managériale", value: (row) => row.overall===null ? "Évaluation incomplète : consulter les réserves et les données sources." : row.overall >= 75 ? "Projet maîtrisé : préserver la trajectoire." : row.overall >= 55 ? "Projet à surveiller : arbitrer les axes dégradés." : "Projet critique : plan de redressement et escalade requis." },
  ];
  const filters=readWorkspaceSelections(context.healthColumnFilters,columns.map(column=>column.key));
  const setFilters=(value:Record<string,string[]>|((current:Record<string,string[]>)=>Record<string,string[]>))=>{
    const next=typeof value==='function'?value(filters):value;
    updateContext({healthColumnFilters:Object.values(next).some(values=>values.length)?JSON.stringify(next):''});
  };
  const visibleRows = filterTableRows(canonicalRows, columns, filters);
  useProjectPdfScope(title,{table:{title,columns:columns.map(c=>c.label),rows:visibleRows.map(row=>columns.map(c=>c.value(row)))},ids:visibleRows.map(row=>row.id),filters});
  const filteredColumns = columns.map(column=>({...column,headerAddon:<GoldenColumnFilter label={column.label} values={canonicalRows.map(row=>String(column.value(row) ?? "Non renseigné"))} selected={filters[column.key] || []} onChange={values=>setFilters(current=>({...current,[column.key]:values}))} />}));
  return (
    <>
      <P6DataTable contextKey="project-health" label="Santé du portefeuille projets" rows={visibleRows} columns={filteredColumns} canExport={canExport} emptyDescription={description} exportConfig={{fileName:"onepilot_sante_portefeuille",sheetName:"Santé portefeuille"}} filtersActive={Object.values(filters).some(values=>values.length>0)} onResetFilters={()=>setFilters({})} actions={(row) => <ActionMenu label={String(row.project.name || row.project.code || "le projet")} archived={Boolean(row.project.archived_at)} onEdit={onEdit ? ()=>onEdit(row.project) : undefined} onArchive={onArchive ? ()=>onArchive(row.project) : undefined} onReactivate={onReactivate ? ()=>onReactivate(row.project) : undefined} onView={() => { if(onView){onView(row.project);return;} setSelectedId(row.id); }} />} />
      {selected && <GoldenDrawer title={title} onClose={()=>setSelectedId(null)}><dl className="grid gap-3 sm:grid-cols-2">{columns.map(column=><div key={column.key}><dt className="text-xs font-semibold text-slate-500">{column.label}</dt><dd className="mt-1 text-sm text-slate-800 dark:text-slate-100">{String(column.value(selected) ?? "Non renseigné")}</dd></div>)}</dl></GoldenDrawer>}
    </>
  );
}
