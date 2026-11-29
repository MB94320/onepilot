"use client";

import type { GoldenColumn } from "@/components/golden/GoldenTable";
import { projectPerformanceSurveyHistory, type PerformanceSource } from "@/lib/projects/projectPerformanceSources";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { P6Button, P6PropertyGrid } from "@/components/p6/P6Primitives";
import { formatP6Currency, formatP6Percent, formatP6Date, formatP6Number, p6MeasuredNumber } from "@/lib/p6-ui/formatters";
import {projectHealthProjection,measuredIndex,forecastCostProjection,assessedReportingReliability} from '@/lib/projects/projectHealthProjection';
import {projectStatusSemantic} from '@/lib/projects/projectSemantics';
import { goldenDatasetSelectClassName, goldenSectionTitleClassName } from "@/components/golden/GoldenPage";

import { GoldenPanel } from "@/components/golden/GoldenPage";

import { goldenInputClassName } from "@/components/golden/GoldenPage";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import {
  HrInfo,
  HrStatusBadge,
  hrInputClassName,
  hrSelectClassName,
} from "@/components/hr/HrReferenceUi";
import ActionMenu from "@/components/ui/ActionMenu";
import { createClient } from "@/lib/supabase/client";
import { GoldenSpecializedGrid } from "@/components/golden/GoldenSpecializedGrid";
import { GoldenDrawer } from "@/components/golden/GoldenPage";
import { P6ViewSwitcher } from "@/components/p6/P6ViewSwitcher";
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {actionEffectiveness} from '@/lib/projects/actionEffectiveness';
import { GoldenFormActions } from "@/components/golden/GoldenForms";
import { mutateProjectRecord } from "@/lib/projects/projectMutations";
import { P6DateInput } from "@/components/p6/P6DateInput";
import {useP6CanonicalDirtyGuard} from '@/components/p6/useP6DirtyGuard';
import {projectFieldOptions} from '@/lib/projects/projectFieldReferences';
import {qualitySelectOptions} from '@/lib/business/taxonomies';
import {qualityActionDueDate,qualityActionIsOpen} from '@/lib/business/qualityRecords';
import {qualityNcLabel} from '@/components/quality/qualityNcCopy';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Dynamic Supabase rows bridge legacy and canonical schemas.
type DynamicValue = any;
type AnyRow = Record<string, DynamicValue>;

const supabase = createClient();

const statusLabels: Record<string, string> = {
  draft: "Brouillon",
  open: "Ouvert",
  todo: "Ouverte",
  planned: "Ouvert",
  active: "En cours",
  in_progress: "En cours",
  pending: "En attente",
  on_hold: "En attente",
  blocked: "Bloqué",
  review: "En revue",
  done: "Clôturé",
  completed: "Clos",
  closed: "Clos",
  cancelled: "Annulé",
  archived: "Archivé",
  green: "Sain",
  amber: "À surveiller",
  red: "Critique",
};

const priorityLabels: Record<string, string> = {
  low: "Faible",
  normal: "Moyenne",
  medium: "Moyenne",
  high: "Haute",
  critical: "Critique",
};

function number(value: unknown) {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function percent(value: unknown) { return formatP6Percent(p6MeasuredNumber(value), {precision:1}); }

function formatDate(value?: string | null) { return formatP6Date(value, {fallback:"—"}); }

function person(row?: AnyRow | null) {
  return (
    row?.full_name ||
    [row?.first_name, row?.last_name].filter(Boolean).join(" ") ||
    row?.name ||
    "Non renseigné"
  );
}

function healthTone(score: number|null, critical = false) {
  if(score===null)return {status:'unassessed',label:'Non évaluée'};
  if (critical || score < 55) return { status: "blocked", label: "Critique" };
  if (score < 75) return { status: "in_progress", label: "À surveiller" };
  return { status: "completed", label: "Sain" };
}

export function calculateProjectHealth(project: AnyRow) {
  const health=projectHealthProjection(project);
  const scores={coût:health.budget,délai:health.schedule,qualité:health.quality,satisfaction:health.satisfaction,risques:health.risks,charge:health.resources};
  return {score:health.overall,scores,critical:Object.values(scores).some(value=>value!==null&&value<40)};
}

export function ActionPortfolioSummary({
  actions,
  projects,
  canExport = false,
}: {
  actions: AnyRow[];
  projects: AnyRow[];
  canExport?: boolean;
}) {
  const english=useP6SelectorLanguage()==='EN';
  const localized=(fr:string,en:string)=>english?en:fr;
  const projectStatus=(value:unknown)=>english?qualityNcLabel('action_status',value,true):projectStatusSemantic(String(value??'')).label;
  const [context,updateContext]=useWorkspaceQuery({actionSummaryView:'cards'});
  const view=context.actionSummaryView==='table'?'table':'cards';
  const setView=(value:'cards'|'table')=>updateContext({actionSummaryView:value});
  const summaries = useMemo<AnyRow[]>(() => {
    const projectMap = new Map(
      projects.map((project) => [project.id, project]),
    );
    const groups = new Map<string, AnyRow[]>();
    actions
      .filter((action) => !action.archived_at)
      .forEach((action) => {
        const key = action.project_id || "NA";
        groups.set(key, [...(groups.get(key) || []), action]);
      });
    return [...groups.entries()]
      .map(([key, rows]): AnyRow => {
        const project = projectMap.get(key) || {
          code: "NA",
          name: english ? "Generic actions" : "Actions génériques",
          status: "open",
        };
        const today = new Date().toISOString().slice(0, 10);
        const open = rows.filter(qualityActionIsOpen);
        const dueDates = open.map(qualityActionDueDate).filter((date):date is string=>date!==null).sort();
        const late = dueDates.filter(date=>date<today).length;
        const closed = rows.filter((row) =>
          ["done", "closed", "completed"].includes(row.status),
        ).length;
        const effectiveness=actionEffectiveness(rows);
        return {
          ...project,
          id: key,
          total_actions: rows.length,
          open_actions: rows.filter((row) =>
            ["open", "todo", "planned"].includes(row.status),
          ).length,
          in_progress_actions: rows.filter((row) =>
            ["active", "in_progress", "pending", "review"].includes(row.status),
          ).length,
          closed_actions: closed,
          late_actions: late,
          high_actions: open.filter((row) =>
            ["high", "critical"].includes(row.priority),
          ).length,
          next_due_date: dueDates[0] || null,
          effectiveness_rate: effectiveness.rate,
          effectiveness_verified: effectiveness.verified,
          effectiveness_unverified: effectiveness.unverified,
        };
      })
      .sort(
        (a, b) =>
          b.late_actions - a.late_actions || b.high_actions - a.high_actions,
      );
  }, [actions, projects, english]);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <P6ViewSwitcher value={view} onChange={setView} items={[{key:"table",label:"Tableau"},{key:"cards",label:"Cartes"}]} />
      </div>
      {view === "cards" ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {summaries.map((row) => (
            <GoldenPanel as="article"
              key={row.id || row.code}
              className="p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className={goldenSectionTitleClassName + " "}>
                    {row.code} · {row.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">
                    {localized("Synthèse du stock, des échéances, priorités et contrôles d’efficacité.","Review the backlog, due dates, priorities and effectiveness.")}
                  </p>
                </div>
                <HrStatusBadge
                  status={row.status}
                  label={projectStatus(row.status)}
                />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <HrInfo
                  label="Actions"
                  value={row.total_actions}
                  accent="indigo"
                />
                <HrInfo
                  label={localized("En retard","Overdue")}
                  value={row.late_actions}
                  accent={row.late_actions ? "rose" : "emerald"}
                />
                <HrInfo
                  label={localized("Priorité haute","High priority")}
                  value={row.high_actions}
                  accent={row.high_actions ? "amber" : "sky"}
                />
                <HrInfo
                  label={localized("Efficacité parmi les évaluées","Effectiveness of assessed actions")}
                  value={row.effectiveness_rate==null?localized('Non évaluée','Not assessed'):percent(row.effectiveness_rate)}
                  accent={row.effectiveness_rate==null||row.effectiveness_unverified>0?'slate':row.effectiveness_rate===100?'emerald':'amber'}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{localized('Efficacité :','Effectiveness:')} {row.effectiveness_verified} {localized('vérification(s)','verified')} · {row.effectiveness_unverified} {localized('clôturée(s) non évaluée(s).','closed without assessment.')}</p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <HrInfo
                  label={localized("Ouvertes","To start")}
                  value={row.open_actions}
                  accent="sky"
                />
                <HrInfo
                  label={localized("En cours","In progress")}
                  value={row.in_progress_actions}
                  accent="amber"
                />
                <HrInfo
                  label={localized("Clôturées","Closed")}
                  value={row.closed_actions}
                  accent="emerald"
                />
                <HrInfo
                  label={localized("Prochaine échéance","Next due date")}
                  value={formatP6Date(row.next_due_date,{locale:english?"en":"fr"})}
                  accent="rose"
                />
              </div>
            </GoldenPanel>
          ))}
        </div>
      ) : (
        <P6DataTable
          label={localized("Synthèse des actions","Action summary")}
          rows={summaries}
          canExport={canExport}
          exportConfig={{fileName:'p6one-actions-par-projet'}}
          minWidthClassName="min-w-[1280px]"
          columns={[
            {key:'project_code',label:localized("N° projet","Project no."),value:row=>row.code,filter:{kind:'text'}},
            {key:'project_name',label:localized("Intitulé projet","Project name"),value:row=>row.name,filter:{kind:'text'}},
            {key:'status',label:localized("Statut projet","Project status"),value:row=>projectStatus(row.status),render:row=><HrStatusBadge status={row.status} label={projectStatus(row.status)}/>},
            {key:'total',label:'Total',value:row=>row.total_actions},
            {key:'open',label:localized("Ouvertes","To start"),value:row=>row.open_actions},
            {key:'progress',label:localized("En cours","In progress"),value:row=>row.in_progress_actions},
            {key:'closed',label:localized("Clôturées","Closed"),value:row=>row.closed_actions},
            {key:'late',label:localized("En retard","Overdue"),value:row=>row.late_actions},
            {key:'high',label:localized("Priorité haute","High priority"),value:row=>row.high_actions},
            {key:'due',label:localized("Prochaine échéance","Next due date"),value:row=>row.next_due_date||null,filter:{kind:'date'},render:row=>formatP6Date(row.next_due_date,{locale:english?"en":"fr"})},
            {key:'effectiveness',label:localized("Efficacité parmi les évaluées","Effectiveness of assessed actions"),value:row=>row.effectiveness_rate==null?localized('Non évaluée','Not assessed'):percent(row.effectiveness_rate)},
            {key:'verified',label:localized("Vérifications","Assessments"),value:row=>row.effectiveness_verified},
            {key:'unverified',label:localized("Clôturées non évaluées","Closed without assessment"),value:row=>row.effectiveness_unverified},
          ]}
        />
      )}
    </div>
  );
}

const performanceTaceLabel = (raw: unknown, locale: "en" | "fr") => {
  const value = p6MeasuredNumber(raw);
  return value === null ? (locale === "en" ? "Not calculable" : "Non calculable") : formatP6Percent(value, { locale, precision: 1 });
};

export function PerformancePilotage({
  projects,
  canExport,
  onOpen,
  onEdit,
  onArchive,
  onRestore,
}: {
  projects: AnyRow[];
  canExport: boolean;
  onOpen: (row: AnyRow) => void;
  onEdit?: (row: AnyRow) => void;
  onArchive?: (row: AnyRow) => void;
  onRestore?: (row: AnyRow) => void;
}) {
  const [context, updateContext] = useWorkspaceQuery({ performanceView: "cards", performanceColumns: "summary" });
  const view = context.performanceView === "table" ? "table" : "cards";
  const locale = useP6SelectorLanguage() === "EN" ? "en" : "fr";
  const t = (fr: string, en: string) => locale === "en" ? en : fr;
  const title = t("Matrice de performance portefeuille", "Portfolio performance matrix");
  const missing = t("Non renseigné", "Not provided");
  const projectStatusEnglish: Record<string, string> = {
    draft: "Draft", planned: "Planned", open: "Open", active: "Active",
    in_progress: "In progress", pending: "Pending", review: "In review",
    on_hold: "On hold", blocked: "Blocked", completed: "Completed", done: "Completed",
    closed: "Closed", cancelled: "Cancelled", archived: "Archived",
  };
  const statusCode = (row: AnyRow) => String(row.status ?? "");
  const statusLabel = (code: string) => code
    ? locale === "fr" ? projectStatusSemantic(code).label : projectStatusEnglish[code] ?? code.replaceAll("_", " ")
    : missing;
  const health = (row: AnyRow) => calculateProjectHealth(row).score;
  const cpi = (row: AnyRow) => measuredIndex(row.cpi, row.actual_cost_total ?? row.ac ?? row.actual_cost);
  const spi = (row: AnyRow) => measuredIndex(row.spi, row.pv ?? row.planned_value);
  const summary = (row: AnyRow) => forecastCostProjection(row);
  const margin = (row: AnyRow) => p6MeasuredNumber(row.actual_margin_percent);
  const satisfaction = (row: AnyRow) => {
    const score = projectHealthProjection(row).satisfaction;
    return score === null ? null : Math.round(score);
  };
  const formatAmount = (amount: number | null, row: AnyRow) =>
    formatP6Currency(amount, { locale, currency: row.currency || undefined });
  const formatPercent = (value: number | null) => formatP6Percent(value, { locale, precision: 1 });
  const formatNumber = (value: number | null, precision = 0) => formatP6Number(value, { locale, precision });
  const scoreLabel = (value: number | null) => value === null ? missing : `${formatNumber(value)}/100`;
  const satisfactionLabel = (value: number | null, row: AnyRow) => {
    if (row.satisfaction_measure_state === "denied") return t("Accès refusé", "Access denied");
    if (row.satisfaction_measure_state === "unavailable") return t("Source indisponible", "Source unavailable");
    if (value === null) return t("Non évaluée", "Not assessed");
    if (!row.satisfaction_month) return scoreLabel(value);
    const month = new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" })
      .format(new Date(`${row.satisfaction_month}-01T00:00:00Z`));
    return `${scoreLabel(value)} · ${month}`;
  };
  const actions = (row: AnyRow) => (
    <ActionMenu
      label={String(row.name || row.code || title)}
      archived={Boolean(row.archived_at) || row.status === "archived"}
      onView={() => onOpen(row)}
      onEdit={onEdit ? () => onEdit(row) : undefined}
      onArchive={onArchive ? () => onArchive(row) : undefined}
      onReactivate={onRestore ? () => onRestore(row) : undefined}
    />
  );
  const healthBadge = (row: AnyRow) => {
    const assessment = calculateProjectHealth(row);
    return <HrStatusBadge status={healthTone(assessment.score, assessment.critical).status} label={scoreLabel(assessment.score)} />;
  };
  const textColumn = (key: string, label: string): GoldenColumn<AnyRow> => ({
    key, label, value: row => row[key] ?? null, filter: { kind: "text" },
    render: row => <span className="block max-w-56 min-w-24 whitespace-normal break-words" title={row[key] ?? undefined}>{row[key] || missing}</span>,
  });
  const metric = (
    key: string,
    label: string,
    value: (row: AnyRow) => number | null = row => p6MeasuredNumber(row[key]),
    format: (value: number | null, row: AnyRow) => string = value => formatNumber(value),
  ): GoldenColumn<AnyRow> => ({
    key, label, value, displayValue: row => format(value(row), row),
    filter: { kind: "number" }, cellClassName: "whitespace-nowrap tabular-nums",
  });
  const countLabel = (row: AnyRow, key: string, source: PerformanceSource) => {
    const state = row.performance_unavailable_sources?.[source];
    if (state === "denied") return t("Accès refusé", "Access denied");
    if (state === "unavailable") return t("Source indisponible", "Source unavailable");
    return formatNumber(p6MeasuredNumber(row[key]));
  };
  const countColumn = (key: string, label: string, source: PerformanceSource) =>
    metric(key, label, undefined, (_, row) => countLabel(row, key, source));
  const dateColumn = (key: string, label: string, value: (row: AnyRow) => string | null): GoldenColumn<AnyRow> => ({
    key, label, value, displayValue: row => formatP6Date(value(row), { locale }),
    filter: { kind: "date" }, cellClassName: "whitespace-nowrap",
  });
  const columns: GoldenColumn<AnyRow>[] = [
    { ...textColumn("code", t("Référence", "Reference")), cellClassName: "whitespace-nowrap font-semibold" },
    {
      ...textColumn("name", t("Intitulé du projet", "Project name")),
      render: row => <button type="button" onClick={() => onOpen(row)} title={row.name} className="block max-w-64 min-w-40 whitespace-normal break-words rounded text-left font-semibold text-indigo-700 hover:underline focus-visible:outline-2 dark:text-indigo-300">{row.name || missing}</button>,
    },
    textColumn("client_name", t("Client", "Client")),
    textColumn("manager_name", t("Responsable", "Project manager")),
    textColumn("reporting_period", t("Période", "Reporting period")),
    dateColumn("start_date", t("Début", "Start"), row => row.start_date ?? null),
    dateColumn("end_date", t("Fin", "End"), row => row.end_date ?? null),
    {
      key: "status", label: t("Statut", "Status"), value: statusCode, displayValue: row => statusLabel(statusCode(row)),
      filter: { kind: "status", options: [...new Set(projects.map(statusCode))].filter(Boolean).map(value => ({ value, label: statusLabel(value) })) },
      render: row => <HrStatusBadge status={row.status} label={statusLabel(statusCode(row))} />,
    },
    { ...metric("health", t("Santé", "Health"), health, scoreLabel), render: healthBadge },
    metric("progress_percent", t("Avancement physique", "Physical progress"), undefined, formatPercent),
    metric("planned_value", t("VP", "PV"), undefined, formatAmount),
    metric("earned_value", t("VA", "EV"), undefined, formatAmount),
    metric("actual_cost", t("Coûts réels (CR)", "Actual cost (AC)"), row => summary(row).ac, formatAmount),
    metric("budget_amount", t("Budget", "Budget"), undefined, formatAmount),
    metric("bac", "BAC", row => summary(row).bac, formatAmount),
    metric("eac", "EAC", row => summary(row).eac, formatAmount),
    metric("etc", t("RAF (EAC − CR)", "ETC (EAC − AC)"), row => summary(row).etc, formatAmount),
    metric("vac", "VAC", row => summary(row).vac, formatAmount),
    metric("cpi", "CPI", cpi, value => formatNumber(value, 2)),
    metric("spi", "SPI", spi, value => formatNumber(value, 2)),
    metric("tace", "TACE", undefined, value => performanceTaceLabel(value, locale)),
    countColumn("deliverable_count", t("Livrables", "Deliverables"), "deliverables"),
    countColumn("late_deliverables", t("Livrables en retard", "Overdue deliverables"), "deliverables"),
    metric("otd", "OTD", undefined, formatPercent),
    metric("dod", "DoD", undefined, value => value === null ? missing : `${formatNumber(value)} ${t("j", "d")}`),
    metric("oqd", "OQD", undefined, formatPercent),
    metric("satisfaction_score", t("Satisfaction client", "Customer satisfaction"), satisfaction, satisfactionLabel),
    countColumn("milestone_count", t("Jalons", "Milestones"), "milestones"),
    countColumn("overdue_milestone_count", t("Jalons en retard", "Overdue milestones"), "milestones"),
    countColumn("critical_risks", t("Risques critiques", "Critical risks"), "risks"),
    countColumn("nonconformities", t("Non-conformités", "Nonconformities"), "nonconformities"),
    countColumn("action_count", t("Actions projet", "Project actions"), "actions"),
    countColumn("overdue_action_count", t("Actions en retard", "Overdue actions"), "actions"),
    metric("planned_hours", t("Charge prévue (h)", "Planned hours")),
    metric("actual_hours", t("Charge réelle (h)", "Actual hours")),
    metric("production_amount", "Production", undefined, formatAmount),
    metric("margin_rate", t("Marge", "Margin"), margin, formatPercent),
    metric("reporting_reliability_percent", t("Fiabilité", "Reporting reliability"), assessedReportingReliability, formatPercent),
    dateColumn("last_reporting_at", t("Dernière mise à jour", "Last updated"), row => row.last_reporting_at ?? row.updated_at ?? null),
  ];
  const identity = ["code", "name", "client_name", "manager_name", "status", "health"];
  const columnGroups = {
    summary: [...identity, "reporting_period", "progress_percent", "tace", "satisfaction_score", "budget_amount", "eac", "margin_rate", "critical_risks"],
    financial: [...identity, "reporting_period", "planned_value", "earned_value", "actual_cost", "budget_amount", "bac", "eac", "etc", "vac", "cpi", "spi", "production_amount", "margin_rate"],
    delivery: [...identity, "start_date", "end_date", "progress_percent", "tace", "milestone_count", "overdue_milestone_count", "deliverable_count", "late_deliverables", "otd", "dod", "oqd", "satisfaction_score", "critical_risks", "nonconformities", "action_count", "overdue_action_count", "planned_hours", "actual_hours", "reporting_reliability_percent", "last_reporting_at"],
  };
  const group = context.performanceColumns;
  const selectedColumns = group === "all" ? columns : columns.filter(({key}) =>
    (group === "financial" ? columnGroups.financial : group === "delivery" ? columnGroups.delivery : columnGroups.summary).includes(key));
  const sorted = [...projects].sort((first, second) =>
    String(first.code ?? "").localeCompare(String(second.code ?? ""), locale, { numeric: true }),
  );

  return (
    <P6DataTable
      label={title}
      rows={sorted}
      columns={selectedColumns}
      actions={actions}
      canExport={canExport}
      toolbarActions={view === "table" ? <select className={goldenDatasetSelectClassName}
        aria-label={t("Colonnes Performance", "Performance columns")} value={["financial","delivery","all"].includes(group)?group:"summary"}
        onChange={event=>updateContext({performanceColumns:event.target.value})}>
        <option value="summary">{t("Synthèse", "Summary")}</option>
        <option value="financial">{t("Finance et valeur acquise", "Finance and earned value")}</option>
        <option value="delivery">{t("Exécution et qualité", "Delivery and quality")}</option>
        <option value="all">{t("Toutes les colonnes", "All columns")}</option>
      </select> : undefined}
      exportConfig={{ fileName: "p6one-project-performance", sheetName: t("Performance projets", "Project performance") }}
      copyMode="data"
      contextKey={group === "all" || group === "financial" || group === "delivery" ? `performance-${group}` : "performance"}
      selectablePageSize
      stickyActions
      cardGridClassName="grid min-w-0 gap-4 xl:grid-cols-2"
      minWidthClassName={group === "all" ? "min-w-[2400px]" : "min-w-[1280px]"}
      emptyTitle={t("Aucun projet dans ce périmètre", "No projects in this scope")}
      viewControl={{
        value: view,
        onChange: next => updateContext({ performanceView: next === "table" ? "table" : "cards" }),
      }}
      renderCard={project => (
        <GoldenPanel as="article" className="min-w-0 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-48">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{project.code || missing}</p>
              <h3 className={goldenSectionTitleClassName}>
                <button type="button" onClick={() => onOpen(project)} title={project.name} className="block w-full whitespace-normal break-words rounded text-left hover:underline focus-visible:outline-2">{project.name || missing}</button>
              </h3>
              <p className="mt-1 whitespace-normal break-words text-sm text-slate-600 dark:text-slate-300" title={[project.client_name, project.manager_name].filter(Boolean).join(" · ")}>
                {[project.client_name, project.manager_name].filter(Boolean).join(" · ") || missing}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <HrStatusBadge status={project.status} label={statusLabel(statusCode(project))} />
              {healthBadge(project)}
              {actions(project)}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <HrInfo label={t("Avancement", "Progress")} value={formatPercent(p6MeasuredNumber(project.progress_percent))} accent="indigo" />
            <HrInfo label="TACE" value={performanceTaceLabel(project.tace, locale)} accent="indigo" />
            <HrInfo label={t("Satisfaction client", "Customer satisfaction")} value={satisfactionLabel(satisfaction(project), project)} accent={satisfaction(project) === null ? "slate" : "emerald"} />
            <HrInfo label="CPI / SPI" value={`${formatNumber(cpi(project), 2)} / ${formatNumber(spi(project), 2)}`} accent="amber" />
            <HrInfo label="EAC" value={formatAmount(summary(project).eac, project)} accent="slate" />
            <HrInfo label={t("Marge", "Margin")} value={formatPercent(margin(project))} accent="slate" />
          </div>
          <section className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-700">
            <h4 className="mb-3 text-sm font-semibold">{t("Suivi opérationnel", "Operational follow-up")}</h4>
            <P6PropertyGrid items={[
              { label: t("Jalons en retard", "Overdue milestones"), value: countLabel(project, "overdue_milestone_count", "milestones") },
              { label: t("Livrables en retard", "Overdue deliverables"), value: countLabel(project, "late_deliverables", "deliverables") },
              { label: t("Risques critiques", "Critical risks"), value: countLabel(project, "critical_risks", "risks") },
              { label: t("Actions en retard", "Overdue actions"), value: countLabel(project, "overdue_action_count", "actions") },
            ]} />
          </section>
        </GoldenPanel>
      )}
    />
  );
}

export function PerformanceDetailsDrawer({
  project, surveys, onClose,
}: {
  project: AnyRow;
  surveys: AnyRow[];
  onClose: () => void;
}) {
  const locale = useP6SelectorLanguage() === "EN" ? "en" : "fr";
  const t = (fr: string, en: string) => locale === "en" ? en : fr;
  const health = calculateProjectHealth(project);
  const history = projectPerformanceSurveyHistory(surveys, project.id);
  const monthlyDate = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const indexes = [
    { label: t("CPI — efficacité coûts", "CPI — cost efficiency"), value: measuredIndex(project.cpi, project.actual_cost_total ?? project.ac ?? project.actual_cost) },
    { label: t("SPI — efficacité délais", "SPI — schedule efficiency"), value: measuredIndex(project.spi, project.pv ?? project.planned_value) },
  ];
  const definitions = [
    [t("VP — valeur planifiée", "PV — planned value"), t("Budget du travail prévu à date", "Budget for work scheduled to date")],
    [t("VA — valeur acquise", "EV — earned value"), t("Budget du travail réellement achevé", "Budget for work completed to date")],
    [t("CR — coût réel", "AC — actual cost"), t("Coût engagé pour le travail réalisé", "Cost incurred for work performed")],
    [t("EAC — coût à terminaison", "EAC — estimate at completion"), t("Prévision du coût final du projet", "Forecast final cost of the project")],
    [t("CPI = VA ÷ CR", "CPI = EV ÷ AC"), t("Sous 1 : dérive des coûts", "Below 1: cost overrun")],
    [t("SPI = VA ÷ VP", "SPI = EV ÷ PV"), t("Sous 1 : retard", "Below 1: behind schedule")],
    ["TACE", t("Heures productives approuvées ÷ capacité nette attribuée au projet sur la même période", "Approved productive hours ÷ net capacity assigned to the project for the same period")],
    [t("Couverture du TACE", "TACE coverage"), t("Le calcul exige les temps de production approuvés, les affectations datées et la capacité contractuelle nette des absences sur la même période.", "Calculation requires approved productive time, dated assignments and contracted capacity net of absences for the same period.")],
    ["VAC = BAC − EAC", t("Sous 0 : dépassement prévisionnel", "Below 0: forecast overrun")],
  ];
  const scoreLabel = (value: unknown, overall = false) => {
    const score = p6MeasuredNumber(value);
    if (score === null || score < 0 || score > 5) return t("Non évalué", "Not assessed");
    return overall ? `${Math.round(score * 20)}/100` : `${formatP6Number(score, { locale, precision: 1 })}/5`;
  };
  return (
    <GoldenDrawer
      title={`${project.code} · ${t("Performance détaillée", "Performance details")}`}
      subtitle={project.name || undefined}
      onClose={onClose}
      maxWidthClassName="max-w-5xl"
    >
      <div className="space-y-5 p-5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <HrInfo
            label={t("Score santé", "Health score")}
            value={health.score === null ? t("Non évalué", "Not assessed") : `${health.score}/100`}
            accent={health.score === null ? "slate" : health.critical ? "rose" : health.score < 75 ? "amber" : "emerald"}
          />
          {indexes.map(({ label, value }) => <HrInfo key={label} label={label}
            value={value === null ? t("Non calculable", "Not calculable") : formatP6Number(value, { locale, precision: 2 })}
            accent={value === null ? "slate" : value < 1 ? "rose" : "emerald"} />)}
          <HrInfo label="TACE" value={performanceTaceLabel(project.tace, locale)} accent="indigo" />
        </div>
        <section className="rounded-2xl border border-slate-200 p-4 dark:border-slate-600">
          <h3 className={goldenSectionTitleClassName}>{t("Définition des indicateurs", "Metric definitions")}</h3>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {definitions.map(([label, description]) => <div key={label} className="min-w-0 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <dt className="text-xs font-semibold text-slate-500 dark:text-slate-300">{label}</dt>
              <dd className="mt-1 break-words text-sm">{description}</dd>
            </div>)}
          </dl>
        </section>
        {history.length ? <GoldenSpecializedGrid
          label={t("Historique mensuel de satisfaction", "Monthly satisfaction history")}
          resultCount={history.length}
          minWidthClassName="min-w-[960px]"
        >
          <thead className="sticky top-0 z-20 bg-slate-50 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-200">
            <tr>
              {[t("Mois", "Month"), t("Écoute client", "Customer listening"), t("Planification", "Planning"),
                t("Compétences", "Skills"), t("Indicateurs", "Monitoring"), t("Risques", "Risks"),
                t("Note globale", "Overall score"), t("Commentaire", "Comment")].map(label =>
                <th key={label} scope="col" className="px-3 py-3 text-left">{label}</th>
              )}
            </tr>
          </thead>
          <tbody>
            {history.map(({ survey, month }) => (
              <tr key={String(survey.id)}>
                <td className="whitespace-nowrap px-3 py-3 font-semibold">{monthlyDate.format(new Date(`${month}T00:00:00Z`))}</td>
                <td className="px-3 py-3">{scoreLabel(survey.customer_listening_score)}</td>
                <td className="px-3 py-3">{scoreLabel(survey.planning_score)}</td>
                <td className="px-3 py-3">{scoreLabel(survey.technical_skills_score)}</td>
                <td className="px-3 py-3">{scoreLabel(survey.monitoring_score)}</td>
                <td className="px-3 py-3">{scoreLabel(survey.risk_management_score)}</td>
                <td className="px-3 py-3 font-semibold">{scoreLabel(survey.overall_score, true)}</td>
                <td className="max-w-72 whitespace-normal break-words px-3 py-3">{typeof survey.verbatim === "string" && survey.verbatim ? survey.verbatim : "—"}</td>
              </tr>
            ))}
          </tbody>
        </GoldenSpecializedGrid> : <p className="text-sm text-slate-600 dark:text-slate-300">{
          project.satisfaction_measure_state === "denied" ? t("Accès aux enquêtes refusé.", "Access to surveys denied.")
            : project.satisfaction_measure_state === "unavailable" ? t("Source des enquêtes indisponible.", "Survey source unavailable.")
              : t("Aucune enquête pour ce projet.", "No surveys for this project.")
        }</p>}
      </div>
    </GoldenDrawer>
  );
}

export function SatisfactionForm({
  organizationId,
  projects,
  row,
  onClose,
  onSaved,
}: {
  organizationId: string;
  projects: AnyRow[];
  row?: AnyRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const english = useP6SelectorLanguage() === "EN";
  const t = (fr: string, en: string) => english ? en : fr;
  const scoreLabels: Record<string, string> = {
    écoute: t("Écoute client", "Customer listening"),
    planification: t("Planification", "Planning"),
    compétences: t("Compétences techniques", "Technical skills"),
    indicateurs: t("Qualité des indicateurs de suivi", "Monitoring quality"),
    risques: t("Gestion des risques", "Risk management"),
  };
  const [projectId, setProjectId] = useState(
    row?.project_id || projects[0]?.id || "",
  );
  const [month, setMonth] = useState(
    String(row?.survey_month || new Date().toISOString().slice(0, 7)).slice(
      0,
      7,
    ),
  );
  const [scores, setScores] = useState<Record<string,number|null>>({
    écoute: p6MeasuredNumber(row?.customer_listening_score),
    planification: p6MeasuredNumber(row?.planning_score),
    compétences: p6MeasuredNumber(row?.technical_skills_score),
    indicateurs: p6MeasuredNumber(row?.monitoring_score),
    risques: p6MeasuredNumber(row?.risk_management_score),
  });
  const [comment, setComment] = useState(row?.verbatim || "");
  const [saving, setSaving] = useState(false);
  const assessed = Object.values(scores).every(value => value !== null && Number.isInteger(value) && value >= 0 && value <= 5);
  const canSave = Boolean(projectId) && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && assessed;
  const global=assessed?Math.round(Object.values(scores).reduce<number>((sum,value)=>sum+Number(value),0)/25*100):null;
  async function save() {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      const payload = {
        organization_id: organizationId,
        project_id: projectId,
        survey_month: `${month}-01`,
        customer_listening_score: scores.écoute,
        planning_score: scores.planification,
        technical_skills_score: scores.compétences,
        monitoring_score: scores.indicateurs,
        risk_management_score: scores.risques,
        verbatim: comment || null,
        updated_at: new Date().toISOString(),
      };
      if (row?.id) {
        await mutateProjectRecord({
          orgId: organizationId,
          projectId,
          recordId: String(row.id),
          table: "project_satisfaction_surveys",
          operation: "modify",
          patch: {
            survey_month: payload.survey_month,
            customer_listening_score: payload.customer_listening_score,
            planning_score: payload.planning_score,
            technical_skills_score: payload.technical_skills_score,
            monitoring_score: payload.monitoring_score,
            risk_management_score: payload.risk_management_score,
            verbatim: payload.verbatim,
          },
        });
      } else {
        const result = await (
          supabase.from("project_satisfaction_surveys" as never) as DynamicValue
        ).insert(payload);
        if (result.error) throw result.error;
      }
      onSaved();
      onClose();
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : null;
      window.alert(code === "23505"
        ? t("Une enquête existe déjà pour ce projet et ce mois.", "A survey already exists for this project and month.")
        : code === "42501" ? t("Accès refusé pour cette enquête.", "Access denied for this survey.")
        : t("Impossible d’enregistrer l’enquête.", "Unable to save the survey."));
    } finally {
      setSaving(false);
    }
  }
  return (
    <GoldenDrawer
      title={t("Satisfaction client mensuelle", "Monthly customer satisfaction")}
      subtitle={t("Évaluer cinq dimensions et historiser la note sur 100.", "Assess five dimensions and record the score out of 100.")}
      onClose={onClose}
      maxWidthClassName="max-w-5xl"
      footer={
        <GoldenFormActions
          onCancel={onClose}
          onSave={() => void save()}
          saving={saving}
          disabled={!canSave}
        />
      }
    >
      <div className="space-y-5 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t("Projet", "Project")}
            </span>
            <select
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
              className={`${hrSelectClassName} mt-1 w-full`}
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.code} · {project.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t("Mois et année", "Month and year")}
            </span>
            <input
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              className={`${hrInputClassName} mt-1 w-full`}
            />
          </label>
        </div>
        <div className="space-y-3">
          {Object.entries(scores).map(([key, value]) => (
            <label
              key={key}
              className="grid items-center gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[220px_1fr_72px] dark:border-slate-600"
            >
              <span className="text-xs font-semibold capitalize text-slate-700 dark:text-slate-200">
                {scoreLabels[key]}
              </span>
              <select
                value={value===null?'':String(value)}
                aria-label={`${scoreLabels[key]} · ${t("note sur 5", "score out of 5")}`}
                onChange={(event) =>
                  setScores((current) => ({
                    ...current,
                    [key]: event.target.value===''?null:Number(event.target.value),
                  }))
                }
                className={hrSelectClassName}
              ><option value="">{t("Sélectionner une note", "Select a score")}</option>{[0,1,2,3,4,5].map(note=><option key={note} value={note}>{note}/5</option>)}</select>
              <span className="rounded-xl bg-indigo-50 px-3 py-2 text-center text-sm font-semibold text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-200">
                {value===null ? t("Non évalué", "Not assessed") : `${value}/5`}
              </span>
            </label>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
          <HrInfo
            label={t("Note globale", "Overall score")}
            value={global===null ? t("Non évaluée", "Not assessed") : `${global}/100`}
            accent={global===null?'slate':global < 60 ? "rose" : global < 75 ? "amber" : "emerald"}
          />
          <label>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t("Commentaire client ou management", "Customer or management comment")}
            </span>
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              className={goldenInputClassName + " mt-1 min-h-24"}
            />
          </label>
        </div>
        {!assessed&&<p className="text-xs">{t("Renseignez les cinq notes avant d’enregistrer.", "Enter all five scores before saving.")}</p>}
      </div>
    </GoldenDrawer>
  );
}

type TaskDraft = {
  id: string;
  name: string;
  description: string;
  wbs: string;
  lot: string;
  owner: string;
  start: string;
  end: string;
  hours: string;
  progress: string;
  predecessor: string;
  successor: string;
  milestone: boolean;
  task_type: string;
  priority: string;
  status: string;
  critical: boolean;
  comments: string;
};
const emptyTask = (id: string = crypto.randomUUID()): TaskDraft => ({
  id,
  name: "",
  description: "",
  wbs: "",
  lot: "",
  owner: "",
  start: "",
  end: "",
  hours: "",
  progress: "0",
  predecessor: "",
  successor: "",
  milestone: false,
  task_type: 'delivery',
  priority: 'normal',
  status: "open",
  critical: false,
  comments: "",
});

export function BulkTaskForm({
  organizationId,
  projects,
  employees,
  tasks = [],
  onClose,
  onSaved,
}: {
  organizationId: string;
  projects: AnyRow[];
  employees: AnyRow[];
  tasks?: AnyRow[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [projectId, setProjectId] = useState(projects[0]?.id || "");
  const [rows, setRows] = useState<TaskDraft[]>(()=>[emptyTask(),emptyTask(),emptyTask()]);
  const [saving, setSaving] = useState(false);
  const project = projects.find((item) => item.id === projectId);
  const dirty=projectId!==(projects[0]?.id||'')||JSON.stringify(rows.map(row=>({...row,id:''})))!==JSON.stringify([emptyTask(''),emptyTask(''),emptyTask('')]);
  const {canDiscard,confirmation}=useP6CanonicalDirtyGuard(dirty,saving);
  const cancel=()=>{void canDiscard().then(allowed=>{if(allowed)onClose();});};
  const update = (
    index: number,
    key: keyof TaskDraft,
    value: string | boolean,
  ) =>
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [key]: value } : row,
      ),
    );
  async function save() {
    const valid = rows.filter(row => row.name.trim());
    if (!projectId || !valid.length || saving) return;
    setSaving(true);
    try {
      const payload = valid.map(row => {
        const hours = Number(row.hours);
        const progress = Number(row.progress);
        if (!Number.isFinite(hours) || hours < 0 || !Number.isFinite(progress) || progress < 0 || progress > 100)
          throw Error('La charge doit être positive ou nulle et l’avancement compris entre 0 et 100 %.');
        return {id:row.id,name:row.name.trim(),description:row.description||row.comments||null,wbs_code:row.wbs||null,
          deliverable_reference:row.lot||null,assignee_employee_id:row.owner||null,start_date:row.start||null,due_date:row.end||null,
          planned_hours:hours,remaining_hours:Math.round(hours*(1-progress/100)*100)/100,progress_percent:progress,
          task_kind:row.milestone?'milestone':'task',task_type:row.task_type,status:row.status,is_critical:row.critical,
          priority:row.priority,acceptance_criteria:row.comments||null};
      });
      const links = valid.flatMap(row=>[
        ...(row.predecessor?[{predecessor_task_id:row.predecessor,successor_task_id:row.id,is_critical:row.critical}]:[]),
        ...(row.successor?[{predecessor_task_id:row.id,successor_task_id:row.successor,is_critical:row.critical}]:[]),
      ]);
      const result = await (supabase.rpc as DynamicValue)('p6_planning_create_tasks', {
        p_tenant:organizationId,p_project:projectId,p_tasks:payload,p_links:links,
      });
      if (result.error) throw Error(result.error.message);
      if (!Array.isArray(result.data)||result.data.length!==payload.length||payload.some(row=>!result.data.some(
        (item: {id:string;code:string})=>item.id===row.id&&/^T-\d{4}-\d{3}$/.test(item.code)))) throw Error('Enregistrement des tâches non confirmé.');
      onSaved();
      onClose();
    } catch (error) {
      window.alert(error instanceof Error?error.message:'Impossible d’enregistrer les tâches.');
    } finally {
      setSaving(false);
    }
  }
  const availableTasks = [
    ...tasks.filter(task=>task.project_id===projectId&&!task.archived_at).map(task=>({id:task.id,label:`${task.code} · ${task.name}`})),
    ...rows.filter(row=>row.name.trim()).map(row=>({id:row.id,label:row.name.trim()})),
  ];
  return (
    <><GoldenDrawer
      title="Nouvelles tâches"
      subtitle="Créer en série la WBS, les tâches, jalons, charges et dépendances d’un projet."
      onClose={cancel}
      maxWidthClassName="max-w-[96vw]"
      footer={
        <GoldenFormActions
          onCancel={cancel}
          onSave={() => void save()}
          saving={saving}
          disabled={!projectId || !rows.some((row) => row.name.trim())}
          saveLabel="Enregistrer les tâches"
        />
      }
    >
      <div data-p6-form data-p6-form-dirty={dirty} aria-busy={saving} className="min-w-0 space-y-4">
        <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
          <label>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Projet
            </span>
            <select
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
              className={`${hrSelectClassName} mt-1 w-full`}
            >
              {projects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} · {item.name}
                </option>
              ))}
            </select>
          </label>
          <HrInfo
            label="Statut projet"
            value={
              projectStatusSemantic(String(project?.status??'')).label ||
              project?.status ||
              "Non renseigné"
            }
            accent="sky"
          />
        </div>
        <GoldenSpecializedGrid
          label="Grille de création WBS en série"
          variant="editable-grid"
          minWidthClassName="min-w-[2600px]"
        >
          <thead className="sticky top-0 z-20 bg-sky-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-600 dark:text-slate-200">
            <tr>
              {[
                "Code automatique",
                "Nom de la tâche",
                "Description",
                "Niveau WBS",
                "Lot / livrable",
                "Responsable",
                "Début",
                "Fin",
                "Charge (h)",
                "Avancement",
                "Prédécesseur",
                "Successeur",
                "Jalon",
                "Type de tâche",
                "Priorité",
                "Statut",
                "Critique",
                "Commentaires",
                "Actions",
              ].map((label, index) => (
                <th
                  key={label}
                  className={`px-3 py-3 text-left ${index === 0 ? "sticky left-0 z-30 bg-sky-50 dark:bg-slate-600" : ""}`}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.id}>
                <td className="sticky left-0 z-10 bg-white p-1.5 dark:bg-slate-700">
                  <span className="inline-flex h-10 min-w-36 items-center rounded-xl border border-indigo-100 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-900/25 dark:text-indigo-200">
                    Attribuée à l’enregistrement
                  </span>
                </td>
                {(["name", "description", "wbs", "lot"] as const).map((key) => (
                  <td key={key} className="p-1.5">
                    <input
                      aria-label={`Ligne ${index+1} — ${{name:'Nom de la tâche',description:'Description',wbs:'Code WBS',lot:'Lot / livrable'}[key]}`}
                      value={row[key]}
                      onChange={(event) =>
                        update(index, key, event.target.value)
                      }
                      className={`${hrInputClassName} min-w-[150px]`}
                    />
                  </td>
                ))}
                <td className="p-1.5">
                  <select
                    aria-label={`Ligne ${index+1} — Responsable`}
                    value={row.owner}
                    onChange={(event) =>
                      update(index, "owner", event.target.value)
                    }
                    className={`${hrSelectClassName} min-w-[180px]`}
                  >
                    <option value="">Non affecté</option>
                    {employees.map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {person(employee)}
                      </option>
                    ))}
                  </select>
                </td>
                {(["start", "end"] as const).map((key) => (
                  <td key={key} className="p-1.5">
                    <P6DateInput
                      aria-label={`${row.wbs || index + 1} — ${key === "start" ? "Date de début" : "Date de fin"}`}
                      value={row[key]}
                      onValueChange={(value) => update(index, key, value)}
                      className={hrInputClassName}
                    />
                  </td>
                ))}
                {(["hours", "progress"] as const).map((key) => (
                  <td key={key} className="p-1.5">
                    <input
                      aria-label={`Ligne ${index+1} — ${key==='hours'?'Charge (h)':'Avancement (%)'}`}
                      type="number"
                      min="0"
                      max={key === "progress" ? 100 : undefined}
                      value={row[key]}
                      onChange={(event) =>
                        update(index, key, event.target.value)
                      }
                      className={`${hrInputClassName} w-24`}
                    />
                  </td>
                ))}
                {(["predecessor", "successor"] as const).map((key) => (
                  <td key={key} className="p-1.5">
                    <select
                      aria-label={`Ligne ${index+1} — ${key==='predecessor'?'Prédécesseur':'Successeur'}`}
                      value={row[key]}
                      onChange={(event) =>
                        update(index, key, event.target.value)
                      }
                      className={`${hrSelectClassName} min-w-[160px]`}
                    >
                      <option value="">Aucun</option>
                      {availableTasks.filter(task=>task.id!==row.id).map(task=>(
                        <option key={task.id} value={task.id}>{task.label}</option>
                      ))}
                    </select>
                  </td>
                ))}
                {(["milestone"] as const).map((key) => (
                  <td key={key} className="p-1.5 text-center">
                    <input
                      aria-label={`Ligne ${index+1} — Jalon`}
                      type="checkbox"
                      checked={row[key]}
                      onChange={(event) =>
                        update(index, key, event.target.checked)
                      }
                    />
                  </td>
                ))}
                <td className="p-1.5"><select aria-label={`Ligne ${index+1} — Type de tâche`} value={row.task_type} onChange={event=>update(index,'task_type',event.target.value)} className={`${hrSelectClassName} min-w-[150px]`}>{projectFieldOptions('project_tasks','task_type',row.task_type)?.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></td>
                <td className="p-1.5"><select aria-label={`Ligne ${index+1} — Priorité`} value={row.priority} onChange={event=>update(index,'priority',event.target.value)} className={`${hrSelectClassName} min-w-[130px]`}>{qualitySelectOptions('action_priority',row.priority).filter(option=>option.value!=='medium').map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></td>
                <td className="p-1.5">
                  <select
                    aria-label={`Ligne ${index+1} — Statut`}
                    value={row.status}
                    onChange={(event) =>
                      update(index, "status", event.target.value)
                    }
                    className={`${hrSelectClassName} min-w-[130px]`}
                  >
                    {projectFieldOptions('project_tasks','status',row.status)?.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </td>
                <td className="p-1.5 text-center">
                  <input
                    aria-label={`Ligne ${index+1} — Chemin critique`}
                    type="checkbox"
                    checked={row.critical}
                    onChange={(event) =>
                      update(index, "critical", event.target.checked)
                    }
                  />
                </td>
                <td className="p-1.5">
                  <input
                    aria-label={`Ligne ${index+1} — Commentaires`}
                    value={row.comments}
                    onChange={(event) =>
                      update(index, "comments", event.target.value)
                    }
                    className={`${hrInputClassName} min-w-[180px]`}
                  />
                </td>
                <td className="p-1.5">
                  <P6Button
                    aria-label={`Retirer la ligne ${index+1}`}
                    type="button"
                    onClick={() =>
                      setRows((current) =>
                        current.filter((_, rowIndex) => rowIndex !== index),
                      )
                    }
                    variant="danger"
                  >
                    <Trash2 className="h-4 w-4" />
                  </P6Button>
                </td>
              </tr>
            ))}
          </tbody>
        </GoldenSpecializedGrid>
        <P6Button
          type="button"
          disabled={rows.length>=50}
          onClick={()=>setRows(current=>[...current,emptyTask()])}
          variant="secondary"
        >
          <Plus className="h-4 w-4" />
          Ajouter une ligne
        </P6Button>
      </div>
    </GoldenDrawer>{confirmation}</>
  );
}

export function WbsTable({ tasks }: { tasks: AnyRow[] }) {
  const rows = tasks
    .slice()
    .sort(
      (a, b) =>
        String(a.project_code || "").localeCompare(
          String(b.project_code || ""),
        ) ||
        String(a.wbs_code || a.code).localeCompare(
          String(b.wbs_code || b.code),
          "fr",
          { numeric: true },
        ),
    );
  return (
    <GoldenSpecializedGrid
      label="Analyse WBS multi-projets"
      resultCount={rows.length}
      minWidthClassName="min-w-[1800px]"
    >
      <thead className="sticky top-0 z-20 bg-slate-50 text-[10px] font-semibold uppercase text-slate-500 dark:bg-slate-600 dark:text-slate-200">
        <tr>
          {[
            "Projet",
            "WBS",
            "Tâche / jalon",
            "Type",
            "Responsable",
            "Début",
            "Fin",
            "Durée",
            "Charge prévue",
            "Charge consommée",
            "Reste à faire",
            "Avancement",
            "Marge totale",
            "Chemin critique",
            "Statut",
          ].map((label, index) => (
            <th
              key={label}
              className={`px-3 py-3 text-left ${index === 0 ? "sticky left-0 z-30 bg-slate-50 dark:bg-slate-600" : ""}`}
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const start = row.start_date
            ? new Date(`${row.start_date}T12:00:00`)
            : null;
          const end = row.due_date
            ? new Date(`${row.due_date}T12:00:00`)
            : null;
          const duration =
            start && end
              ? Math.max(
                  0,
                  Math.round((end.getTime() - start.getTime()) / 86400000) + 1,
                )
              : 0;
          return (
            <tr
              key={row.id}
              className="hover:bg-indigo-50/30 dark:hover:bg-indigo-900/20"
            >
              <td className="sticky left-0 bg-white px-3 py-3 font-semibold text-indigo-700 dark:bg-slate-700 dark:text-indigo-200">
                {row.project_code}
              </td>
              <td className="px-3 py-3">{row.wbs_code || row.code}</td>
              <td className="px-3 py-3 font-semibold">{row.name}</td>
              <td className="px-3 py-3">
                {row.task_kind === "milestone" ? "Jalon" : "Tâche"}
              </td>
              <td className="px-3 py-3">{row.owner_name}</td>
              <td className="px-3 py-3">{formatDate(row.start_date)}</td>
              <td className="px-3 py-3">{formatDate(row.due_date)}</td>
              <td className="px-3 py-3">{duration} j</td>
              <td className="px-3 py-3">{number(row.planned_hours)} h</td>
              <td className="px-3 py-3">{number(row.actual_hours)} h</td>
              <td className="px-3 py-3">{number(row.remaining_hours)} h</td>
              <td className="px-3 py-3">{percent(row.progress_percent)}</td>
              <td className="px-3 py-3">{number(row.total_float_days)} j</td>
              <td className="px-3 py-3">
                <HrStatusBadge
                  status={row.is_critical ? "blocked" : "completed"}
                  label={row.is_critical ? "Oui" : "Non"}
                />
              </td>
              <td className="px-3 py-3">
                <HrStatusBadge
                  status={row.status}
                  label={projectStatusSemantic(String(row.status??'')).label}
                />
              </td>
            </tr>
          );
        })}
      </tbody>
    </GoldenSpecializedGrid>
  );
}

export { priorityLabels, statusLabels };
