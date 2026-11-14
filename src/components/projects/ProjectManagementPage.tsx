"use client";
import {auditSummaryColumns,projectEventColumns} from '@/lib/projects/auditPublicReadModel';
import {readCompatibleAuditSummary,legacyAuditSummaryNotice} from '@/lib/projects/auditSummaryCompatibility';

import { GoldenPanel } from "@/components/golden/GoldenPage";

import { goldenInputClassName } from "@/components/golden/GoldenPage";

import { isValidElement, use, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {readWorkspaceColumnFilters,readWorkspaceSelections} from '@/lib/p6-ui/workspaceQuery';
import {matchesColumnFilter} from '@/lib/p6-ui/columnFilters';
import {p6ExportDisplayValue} from '@/lib/p6-ui/exportDisplay';
import {p6TableMatchesSearch} from '@/lib/p6-ui/tableSearch';
import {sortGoldenRows} from '@/lib/projects/goldenModel';
import { P6WorkflowSelector } from "@/components/p6/P6LocalSectionSelect";
import {readPlanningWorkspace,planningWorkspaceQuery,readProjectRecordSelection,readProjectRecordDependencyFrom,projectRecordSelectionQuery,resolveProjectRecordSelection,projectRecordDependencies,timelineMilestoneMatches,timelineProjectMatches,timelineProjectSearchText,type PlanningWorkspaceView,type PlanningFilterKey} from '@/lib/projects/planningWorkspaceNavigation';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import { P6Info as HrInfo, P6EntityCard, P6PropertyGrid, P6ActionMenu, P6KpiCard as HrMetricCard, P6KpiGroup, P6PageHeader, P6PageShell, P6SectionCard as HrSectionCard, P6SemanticBadge, P6Button, P6EmptyState } from "@/components/p6/P6Primitives";
import { P6RecordStatusBadge as HrStatusBadge } from "@/components/p6/P6BusinessBadge";
import { P6DataTable } from "@/components/p6/P6DataTable";
import {withEssentialColumns,projectEssentialColumns} from "@/lib/p6-ui/tableColumnPolicy";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {deliveryMetricReport,type DeliveryMetricContext} from '@/lib/projects/deliveryMetricSeries';
import {useDeliveryMetricSources} from './useDeliveryMetricSources';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  FolderKanban,
  Gauge,
  GitBranch,
  Lightbulb,
  ListChecks,
  Network,
  Plus,
  Route,
  Search,
  ShieldAlert,
  Target,
  type LucideIcon,
} from "lucide-react";

import {
  hrInputClassName,
  hrSelectClassName,
} from "@/components/hr/HrReferenceUi";
import { GoldenColumnFilter as HrColumnFilterMenu } from "@/components/golden/GoldenColumnFilter";
import { planningProgress } from "@/lib/projects/planningProgress";
import { ProjectNumberCell, PrimaryLabelCell, SecondaryLabelCell, PersonCell, ProgressCell, PriorityCell, StatusCell, MoneyCell, CountSignalCell, AuditScoreCell } from "@/components/golden/GoldenCells";
import {GoldenProjectCard} from "@/components/golden/GoldenProjectCard";
import { ProjectPdfScopeContext, useProjectPdfScope, type ProjectPdfScopes } from "./ProjectPdfScope";
import OnepilotPdfButton from "@/components/projects/OnepilotPdfButton";
import PageHelp from "@/components/ui/PageHelp";
import PageTutorial from "@/components/ui/PageTutorial";
import { GoldenCollapseButton, GoldenSummaryValues } from "@/components/golden/GoldenSummary";
import ActionMenu from "@/components/ui/ActionMenu";
import {
  GoldenBlock,
  GoldenControlRow,
  GoldenDrawer,
  GoldenFilterBlock,
  goldenSecondaryButtonClassName,
} from "@/components/golden/GoldenPage";
import type { GoldenColumn } from "@/components/golden/GoldenTable";
import { GoldenFormActions } from "@/components/golden/GoldenForms";
import { useP6CanonicalDirtyGuard } from "@/components/p6/useP6DirtyGuard";
import { P6DateInput } from "@/components/p6/P6DateInput";
import {CanonicalQualityContextForm} from '@/components/quality/CanonicalQualityRecordForm';
import {P6GovernedBadge} from '@/components/p6/P6BusinessBadge';
import {qualityReferenceLabel,qualitySelectOptions,type QualityReference} from '@/lib/business/taxonomies';
import {actionFilterMatches} from '@/lib/projects/actionPresentation';
import {qualityActionIsOpen,qualityActionDueDate} from '@/lib/business/qualityRecords';
import {assessedHealthStatus,assessedReportingReliability,measuredIndex} from '@/lib/projects/projectHealthProjection';
import { createPlanningRecord,parsePlanningRecord } from "@/lib/projects/planningRecord";
import { createClient } from "@/lib/supabase/client";
import { projectPrioritySemantic, projectStatusSemantic, projectValueLabel } from "@/lib/projects/projectSemantics";
import { formatP6Number, formatP6Currency, formatP6Date, formatP6Percent, p6MeasuredNumber,p6SumMeasuredNumbers } from "@/lib/p6-ui/formatters";
import { mutateProjectRecord } from "@/lib/projects/projectMutations";
import {projectDetailFromPortfolioHref} from '@/lib/projects/projectPortfolioNavigation';
import {managementAmountDefault,portfolioEditPatch} from "@/lib/projects/portfolioEditPatch";
import {projectClientResolver,projectClientFilterKey,projectClientFilterOptions} from '@/lib/projects/projectClientReference';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {healthAssessmentFields,healthAssessmentScores} from '@/lib/projects/projectHealthProjection';
import {projectCreationChoices} from "@/lib/projects/creationChoices";
import type { ProjectMutationTable } from "@/lib/projects/projectMutationContract";
import ProjectAnalyticsPanel from "@/components/projects/ProjectAnalyticsPanel";
import ProjectGanttBoard from "@/components/projects/ProjectGanttBoard";
import ProjectPertGroup from "@/components/projects/ProjectPertGroup";
import {ProjectPlanningTaskDrawer} from "@/components/projects/ProjectPlanningTaskDrawer";
import {projectPlanningDependencyMessage,projectPlanningNetworks,ProjectPlanningTasksUnavailable,readProjectPlanningCollection} from "@/lib/projects/projectCriticalPath";
import ProjectTaskEditDrawer from "@/components/projects/ProjectTaskEditDrawer";
import ProjectTimelineBoard from "@/components/projects/ProjectTimelineBoard";
import ProjectEntityForm from './ProjectEntityForm';
import {ProjectTimelineMilestoneDrawer} from "@/components/projects/ProjectTimelineMilestoneDrawer";
import ProjectWbsBoard from "@/components/projects/ProjectWbsBoard";
import {
  ProjectAlertsPanel,
  ProjectOriginBadge,
  ProjectPriorityBadge,
  ProjectProgress,
} from "@/components/projects/ProjectReferenceUi";
import {
  ActionPortfolioSummary,
  BulkTaskForm,
  PerformanceDetailsDrawer,
  PerformancePilotage,
  SatisfactionForm,
} from "@/components/projects/ProjectSpecializedUi";

const supabase = createClient();

type DynamicValue = ReturnType<typeof JSON.parse>;
type AnyRow = Record<string, DynamicValue>;
type PageParams = { orgId: string };
export type ProjectPageMode =
  | "portfolio"
  | "timeline"
  | "gantt"
  | "actions"
  | "performance";
type TabKey =
  | "pilotage"
  | "projectSummary"
  | "analyses"
  | "alerts"
  | "wbs"
  | "gantt"
  | "critical";
const actionContextAliases={search:'q',project:'projectId',client:'clientId',manager:'managerId'};

type ProjectData = {
  organization: AnyRow;
  projects: AnyRow[];
  portfolios: AnyRow[];
  programs: AnyRow[];
  clients: AnyRow[];
  canonicalClients: {id:string;legal_name:string;status:string}[];
  canonicalClientsError: string|null;
  employees: AnyRow[];
  workPackages: AnyRow[];
  tasks: AnyRow[];
  staffingAssignments: AnyRow[];
  taskAssignments: AnyRow[];
  milestones: AnyRow[];
  dependencies: AnyRow[];
  dependenciesAvailable:boolean;
  actions: AnyRow[];
  health: AnyRow[];
  deliverables: AnyRow[];
  risks: AnyRow[];
  nonconformities: AnyRow[];
  skillRequirements: AnyRow[];
  financials: AnyRow[];
  satisfaction: AnyRow[];
  commerceLinks: AnyRow[];
  audit: AnyRow[];
  qualityAudits: AnyRow[];
  qualityAuditError: string | null;
  opportunities: AnyRow[];
};

const config: Record<
  ProjectPageMode,
  {
    title: string;
    subtitle: string;
    guide: string;
    entity: string;
    icon: LucideIcon;
  }
> = {
  portfolio: {
    title: "Portefeuille projets",
    subtitle:
      "Arbitrer les projets, budgets, ressources, marges, risques et engagements depuis une vue de direction unique.",
    guide:
      "Piloter projets et programmes avec une lecture consolidée du réalisé, du reste à faire et des engagements client.\nRelier Commerce, Ressources, staffing, qualité et finance pour décider sur des données réelles, explicables et traçables.",
    entity: "projet",
    icon: FolderKanban,
  },
  timeline: {
    title: "Timeline globale",
    subtitle:
      "Synchroniser projets, jalons, échéances et dépendances critiques sur une chronologie transverse et navigable.",
    guide:
      "Visualiser les jalons contractuels, opérationnels, qualité et financiers de tout le portefeuille dans le temps.\nDétecter collisions, retards et arbitrages nécessaires grâce aux vues semaine, mois, trimestre et au repère Aujourd’hui.",
    entity: "jalon",
    icon: Route,
  },
  gantt: {
    title: "Planification & Gantt",
    subtitle:
      "Planifier WBS, tâches, jalons, ressources, charges, dépendances, baselines et chemin critique sans complexité inutile.",
    guide:
      "Construire une planification multi-projet reliée aux ressources, capacités, compétences, coûts et livrables attendus.\nComparer baseline, prévision et réalisé pour sécuriser délais, charge, qualité et engagements avec une traçabilité complète.",
    entity: "tâche",
    icon: CalendarDays,
  },
  actions: {
    title: "Actions transversales",
    subtitle:
      "Piloter dans Qualité les actions issues des projets, risques, audits, non-conformités, CAPA, Commerce, AVV et décisions, jusqu’au contrôle d’efficacité.",
    guide:
      "Piloter chaque action avec origine, responsable, priorité, échéance, résultat attendu, preuve et efficacité contrôlée.\nRéunir les actions de tous les modules pour réduire les retards, traiter les causes et satisfaire les exigences ISO 9001.",
    entity: "action",
    icon: ListChecks,
  },
  performance: {
    title: "Performance projets",
    subtitle:
      "Mesurer santé, avancement physique, valeur acquise, TACE, satisfaction, qualité, risques et prévision à terminaison.",
    guide:
      "Comparer performance réelle, baseline et prévision avec EVM, charge, occupation, marge, satisfaction et santé projet.\nTransformer chaque dérive coût-délai-qualité en alerte, recommandation et décision exécutive explicable et auditée.",
    entity: "revue de performance",
    icon: Gauge,
  },
};

const today = () => new Date().toISOString().slice(0, 10);
const number = (value: unknown) => Number(value || 0);
const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );

function formatDate(value?: string | null) {
  return formatP6Date(value, { fallback: "—" });
}

function money(value?: unknown) {
  return formatP6Currency(p6MeasuredNumber(value));
}

function percent(value?: unknown) {
  return formatP6Percent(p6MeasuredNumber(value), { precision: 1 });
}

function person(row?: AnyRow | null) {
  return (
    row?.full_name ||
    [row?.first_name, row?.last_name].filter(Boolean).join(" ") ||
    row?.name ||
    "Non renseigné"
  );
}

function statusLabel(value?: unknown) {
  return projectStatusSemantic(String(value??'')).label;
}

function originLabel(value?: unknown) {
  return qualityReferenceLabel('action_origin',value);
}

function projectTypeLabel(value?: unknown) {
  const key = String(value || "").toLowerCase();
  return (
    (
      {
        delivery: "Projet client",
        internal: "Projet interne",
        transformation: "Transformation",
        research: "Recherche et développement",
        support: "Support",
        fixed_price: "Forfait",
        time_and_materials: "Régie",
      } as Record<string, string>
    )[key] || String(value || "Non renseigné")
  );
}

function badgeStatus(value?: unknown) {
  const key = String(value || "").toLowerCase();
  if (["open", "todo", "planned"].includes(key)) return "planned";
  if (
    [
      "active",
      "in_progress",
      "pending",
      "review",
      "amber",
      "partially_compliant",
    ].includes(key)
  )
    return "in_progress";
  if (
    ["completed", "done", "closed", "approved", "green", "compliant"].includes(
      key,
    )
  )
    return "completed";
  if (["blocked", "red", "non_compliant"].includes(key)) return "blocked";
  return key;
}

async function resolveOrganization(slugOrId: string) {
  const request = (
    supabase.from("organizations" as never) as unknown as DynamicValue
  ).select("id, name, slug");
  const result = isUuid(slugOrId)
    ? await request.eq("id", slugOrId).limit(1).maybeSingle()
    : await request.eq("slug", slugOrId).limit(1).maybeSingle();
  if (result.error) throw new Error(result.error.message);
  if (!result.data?.id) throw new Error("Organisation introuvable.");
  return result.data;
}

async function loadProjectData(slugOrId: string): Promise<ProjectData> {
  const organization = await resolveOrganization(slugOrId);
  const table = (name: string, columns?:string) =>
    (supabase.from(name as never) as unknown as DynamicValue)
      .select(columns??(name==='project_audits'?auditSummaryColumns:name==='project_audit_events'?projectEventColumns:'*'))
      .eq("organization_id", organization.id)
      .limit(5000);
  const names = [
    "project_projects",
    "project_portfolios",
    "project_programs",
    "project_clients",
    "hr_employee_overview",
    "project_work_packages",
    "project_tasks",
    "project_staffing_assignments",
    "project_task_assignments",
    "project_milestones",
    "project_dependencies",
    "project_actions",
    "project_health_snapshots",
    "project_deliverables",
    "project_risks",
    "project_nonconformities",
    "project_skill_requirements",
    "project_financial_metrics",
    "project_satisfaction_surveys",
    "project_commerce_links",
    "project_audit_events",
  ];
  const [results,canonicalClients,opportunityResult,qualityAuditResult] = await Promise.all([
    Promise.all(names.map(name=>name==='project_tasks'||name==='project_dependencies'
      ?readProjectPlanningCollection((from,to)=>supabase.from(name).select('*',{count:'exact'})
        .eq('organization_id',organization.id).order('id').range(from,to)
        .overrideTypes<(AnyRow&{id:string})[],{merge:false}>())
        .then(data=>({data,error:null,dependenciesAvailable:true}))
        .catch(error=>{
          if(name==='project_tasks')throw new ProjectPlanningTasksUnavailable(error);
          return {data:[],error:null,dependenciesAvailable:false};
        })
      :table(name))),
    supabase.from('external_organizations').select('id,legal_name,status',{count:'exact'}).eq('organization_id',organization.id).order('legal_name').range(0,4999),
    table('prospects'),
    readCompatibleAuditSummary<AnyRow>(columns=>table('project_audits',columns).is('archived_at',null).order('audit_date',{ascending:false})),
  ]);
  const failure = results.find((result) => result.error)?.error;
  if (failure) throw new Error(failure.message);
  const value = (index: number) => results[index].data || [];
  return {
    organization,
    projects: value(0),
    portfolios: value(1),
    programs: value(2),
    clients: value(3),
    canonicalClients: canonicalClients.data??[],
    canonicalClientsError:canonicalClients.error?'Le référentiel Commerce n’est pas accessible sous les droits courants. Aucun client historique n’est remappé.':canonicalClients.count!=null&&canonicalClients.count>(canonicalClients.data?.length??0)?'Le référentiel Commerce chargé est incomplet. Aucun choix de client n’est autorisé depuis cette liste partielle.':null,
    employees: value(4),
    workPackages: value(5),
    tasks: value(6),
    staffingAssignments: value(7),
    taskAssignments: value(8),
    milestones: value(9),
    dependencies: value(10),
    dependenciesAvailable:results[10].dependenciesAvailable!==false,
    actions: value(11),
    health: value(12),
    deliverables: value(13),
    risks: value(14),
    nonconformities: value(15),
    skillRequirements: value(16),
    financials: value(17),
    satisfaction: value(18),
    commerceLinks: value(19),
    audit: value(20),
    qualityAudits: qualityAuditResult.error ? [] : qualityAuditResult.data || [],
    qualityAuditError: qualityAuditResult.error ? "Audits qualité non disponibles" : qualityAuditResult.readModel==='legacy'?legacyAuditSummaryNotice:null,
    opportunities: opportunityResult.error ? [] : opportunityResult.data || [],
  };
}

function enrich(data: ProjectData,deliveryContext:DeliveryMetricContext) {
  const clientLabel=projectClientResolver(data.canonicalClients,data.clients.map(row=>({id:String(row.id),name:String(row.name)})));
  const portfolioMap = new Map<string, AnyRow>(
    data.portfolios.map((row) => [String(row.id), row]),
  );
  const programMap = new Map<string, AnyRow>(
    data.programs.map((row) => [String(row.id), row]),
  );
  const employeeMap = new Map<string, AnyRow>(
    data.employees.map((row) => [String(row.id), row]),
  );
  const projectMap = new Map<string, AnyRow>(
    data.projects.map((row) => [String(row.id), row]),
  );
  const latest = (rows: AnyRow[], key: string, dateKey: string) =>
    new Map(
      rows
        .slice()
        .sort((a, b) =>
          String(b[dateKey] || "").localeCompare(String(a[dateKey] || "")),
        )
        .map((row) => [row[key], row] as const)
        .reverse(),
    );
  const financeMap = latest(data.financials, "project_id", "period_start");
  const healthMap = latest(data.health, "project_id", "snapshot_date");
  const satisfactionMap = latest(
    data.satisfaction,
    "project_id",
    "survey_month",
  );
  const commerceMap = latest(data.commerceLinks, "project_id", "created_at");
  const projects: AnyRow[] = data.projects.map((row) => {
    const finance = financeMap.get(row.id) || {};
    const projectFinance=data.financials.filter(item=>item.project_id===row.id);
    const forecastRevenue=p6SumMeasuredNumbers(projectFinance.map(item=>item.forecast_production_amount));
    const forecastCosts=p6SumMeasuredNumbers(projectFinance.map(item=>item.forecast_cost_amount));
    const health = healthMap.get(row.id) || {};
    const satisfaction = satisfactionMap.get(row.id) || {};
    const ordered = number(
      row.ordered_budget ||
        row.sold_amount ||
        row.budget_amount ||
        commerceMap.get(row.id)?.ordered_amount,
    );
    // Prefer the same-period canonical metric. The project master total is the
    // only valid fallback and keeps an explicit zero; budget approximations are
    // never substituted for an actual cost.
    const periodActualCost = p6MeasuredNumber(finance.ac);
    const consumed = periodActualCost ?? p6MeasuredNumber(row.actual_cost_total);
    const plannedHours = data.tasks.filter(item=>item.project_id===row.id&&!item.archived_at).reduce(
      (sum, item) => sum + number(item.planned_hours),
      0,
    );
    // Legacy assignment.actual_hours is not the approved time register of Resources.
    // Only the selected canonical Resource projection can supply realized time/rates.
    const actualHours=null;
    const deliveries = data.deliverables.filter(
      (item) => item.project_id === row.id && !item.archived_at,
    );
    const delivery=deliveryMetricReport(deliveries,deliveryContext).summary;
    const nonconformities = data.nonconformities.filter(
      (item) => item.project_id === row.id && !item.archived_at,
    );
    const productionAmount=p6MeasuredNumber(finance.production_amount);
    const marginRate = productionAmount!==null&&productionAmount>0&&periodActualCost!==null
      ? p6MeasuredNumber(finance.margin_rate) ?? (productionAmount-periodActualCost)/productionAmount
      : null;
    const signal = (items: AnyRow[]) => {
      const scoped=items.filter(item=>item.project_id === row.id && !item.archived_at);
      return {active:scoped.filter(item=>!["done","closed","completed","accepted","cancelled","resolved"].includes(item.status)).length,total:scoped.length};
    };
    const latestAudit=data.qualityAudits.filter(item=>item.project_id === row.id && !item.archived_at).sort((a,b)=>String(b.audit_date).localeCompare(String(a.audit_date)))[0];
    return {
      ...row,
      risk_signal:signal(data.risks),action_signal:signal(data.actions),deliverable_signal:signal(data.deliverables),nc_signal:signal(data.nonconformities),latest_audit:latestAudit,
      client_name:clientLabel({...row,client_name:row.client_name||commerceMap.get(row.id)?.client_name}),
      portfolio_name:
        portfolioMap.get(row.portfolio_id)?.name || "Hors portefeuille",
      program_name: programMap.get(row.program_id)?.name || "Hors programme",
      manager_name:
        row.project_manager_name ||
        person(employeeMap.get(row.project_manager_employee_id)),
      opportunity_number:
        row.opportunity_number ||
        row.source_reference ||
        commerceMap.get(row.id)?.opportunity_number ||
        commerceMap.get(row.id)?.source_reference ||
        "Création autonome",
      commerce_reference:
        row.opportunity_number ||
        row.source_reference ||
        commerceMap.get(row.id)?.opportunity_number ||
        commerceMap.get(row.id)?.source_reference ||
        "Création autonome",
      ordered_budget: ordered,
      target_margin_rate:forecastRevenue!==null&&forecastRevenue>0&&forecastCosts!==null?(forecastRevenue-forecastCosts)/forecastRevenue*100:row.target_margin_rate,
      consumed_budget: consumed,
      remaining_budget: consumed!==null?ordered-consumed:null,
      progress_percent: number(
        row.physical_progress_percent ?? row.progress_percent,
      ),
      health_status: assessedHealthStatus(health),
      reporting_reliability_percent:assessedReportingReliability(row),
      spi: finance.spi ?? health.spi,
      cpi: finance.cpi ?? health.cpi,
      eac: finance.estimate_at_completion ?? health.estimate_at_completion,
      bac: finance.bac ?? row.baseline_budget ?? ordered,
      planned_value: finance.pv ?? row.planned_value,
      earned_value: finance.ev ?? row.earned_value,
      actual_cost_total: consumed,
      production_amount: finance.production_amount,
      invoiced_amount: finance.invoiced_amount,
      collected_amount: finance.collected_amount,
      fae: finance.fae,
      pca: finance.pca,
      margin_rate: marginRate,
      satisfaction_score: satisfaction.overall_score,
      tace:null,
      planned_hours: plannedHours,
      actual_hours: actualHours,
      deliverable_count: deliveries.length,
      otd: delivery?.OTD.value??null,
      oqd: delivery?.OQD.value??null,
      dod: delivery?.DoD.value??null,
      nonconformities: nonconformities.length,
      critical_risks: data.risks.filter(
        (risk) =>
          risk.project_id === row.id &&
          !risk.archived_at &&
          number(
            risk.inherent_score ||
              number(risk.probability) * number(risk.impact),
          ) >= 8 && !['closed','accepted','cancelled'].includes(risk.status),
      ).length,
      late_deliverables: data.deliverables.filter(
        (delivery) =>
          delivery.project_id === row.id &&
          !delivery.archived_at &&
          !["accepted", "cancelled"].includes(delivery.status) &&
          String(delivery.replanned_date || delivery.planned_date || "") <
            today(),
      ).length,
      action_count: data.actions.filter(
        (action) => action.project_id === row.id && !action.archived_at,
      ).length,
      risk_count: data.risks.filter(
        (risk) => risk.project_id === row.id && !risk.archived_at,
      ).length,
    };
  });
  const attach = (rows: AnyRow[]): AnyRow[] =>
    rows.map((row) => ({
      ...row,
      project_code: projectMap.get(row.project_id)?.code || "—",
      project_name: projectMap.get(row.project_id)?.name || "Projet inconnu",
      owner_name:
        row.owner_name ||
        person(
          employeeMap.get(row.owner_employee_id || row.assignee_employee_id),
        ),
    }));
  return {
    projects,
    milestones: attach(data.milestones),
    tasks: attach(data.tasks),
    actions: attach(data.actions),
    employeeMap,
  };
}

function rowsForMode(
  mode: ProjectPageMode,
  data: ReturnType<typeof enrich>,
): AnyRow[] {
  if (mode === "timeline") return data.milestones;
  if (mode === "gantt") return data.tasks;
  if (mode === "actions") return data.actions;
  return data.projects;
}

function rowTitle(mode: ProjectPageMode, row: AnyRow) {
  if (["portfolio", "performance"].includes(mode))
    return `${row.code} · ${row.name}`;
  if (mode === "actions") return `${row.code} · ${row.title || row.name}`;
  return `${row.project_code} · ${row.name || row.title}`;
}

function RowStatus({ row, mode }: { row: AnyRow; mode: ProjectPageMode }) {
  const status = row.archived_at
    ? "archived"
    : mode === "performance"
      ? row.health_status
      : row.status;
  const semantic = projectStatusSemantic(String(status || ""));
  const tone = semantic.className.includes("rose") ? "danger" : semantic.className.includes("amber") ? "warning" : semantic.className.includes("emerald") ? "success" : semantic.className.includes("indigo") || semantic.className.includes("sky") ? "info" : "neutral";
  return <P6SemanticBadge label={semantic.label} tone={tone} />;
}

function Filters({
  mode,
  data,
  values,
  onChange,
  count,
  total,
  title,
}: {
  mode: ProjectPageMode;
  data: ProjectData;
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  count: number;
  total: number;
  title?: string;
}) {
  const english=useP6SelectorLanguage()==='EN';
  const active = Object.values(values).some(
    (value) => value !== "" && value !== "all",
  );
  const reset = () =>
    Object.keys(values).forEach((key) =>
      onChange(key, ["search", "start", "end"].includes(key) ? "" : "all"),
    );
  return (
    <GoldenFilterBlock
      title={title}
      resultCount={count}
      totalCount={total}
      active={active}
      onReset={reset}
    >
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" />
        <input
          aria-label="Rechercher dans le périmètre Projet"
          value={values.search}
          onChange={(event) => onChange("search", event.target.value)}
          placeholder="Rechercher un projet, client, programme, responsable, tâche, jalon ou action…"
          className={`${hrInputClassName} w-full pl-10`}
        />
      </div>
      <select
        aria-label="Statut"
        value={values.status}
        onChange={(event) => onChange("status", event.target.value)}
        className={hrSelectClassName}
      >
        <option value="all">Tous les statuts</option>
        {mode==='actions'?qualitySelectOptions('action_status',values.status).map(item=><option key={item.value} value={item.value}>{item.label}</option>):[
          "draft",
          "planned",
          "active",
          "in_progress",
          "on_hold",
          "blocked",
          "completed",
          "cancelled",
          "archived",
        ].map((item) => (
          <option key={item} value={item}>
            {statusLabel(item)}
          </option>
        ))}
      </select>
      <select
        aria-label="Projet"
        value={values.project}
        onChange={(event) => onChange("project", event.target.value)}
        className={hrSelectClassName}
      >
        <option value="all">Tous les projets</option>
        {data.projects.map((row) => (
          <option key={row.id} value={row.id}>
            {row.code} · {row.name}
          </option>
        ))}
      </select>
      {mode === "actions" ? (
        <>
          <select
            aria-label="Priorité"
            value={values.priority}
            onChange={(event) => onChange("priority", event.target.value)}
            className={hrSelectClassName}
          >
            <option value="all">Toutes les priorités</option>
            {qualitySelectOptions('action_priority',values.priority).map(item=><option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <select
            aria-label="Origine"
            value={values.origin}
            onChange={(event) => onChange("origin", event.target.value)}
            className={hrSelectClassName}
          >
            <option value="all">Toutes les origines</option>
            {qualitySelectOptions('action_origin',values.origin).map(item=><option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <select
            aria-label="Efficacité"
            value={values.effectiveness}
            onChange={(event) => onChange("effectiveness", event.target.value)}
            className={hrSelectClassName}
          >
            <option value="all">Toutes les efficacités</option>
            {qualitySelectOptions('effectiveness',values.effectiveness).map(item=><option key={item.value} value={item.value}>{item.label}</option>)}
            <option value="not_reviewed">Non évaluée</option>
          </select>
          <select
            aria-label="Responsable"
            value={values.manager}
            onChange={(event) => onChange("manager", event.target.value)}
            className={hrSelectClassName}
          >
            <option value="all">Toutes les ressources</option>
            {data.employees.map((row) => (
              <option key={row.id} value={row.id}>
                {person(row)}
              </option>
            ))}
          </select>
        </>
      ) : (
        <>
          <select
            aria-label="Client"
            value={values.client}
            onChange={(event) => onChange("client", event.target.value)}
            className={hrSelectClassName}
          >
            <option value="all">Tous les clients</option>
            {projectClientFilterOptions(data.canonicalClients,data.clients.map(row=>({id:String(row.id),name:String(row.name)}))).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Responsable"
            value={values.manager}
            onChange={(event) => onChange("manager", event.target.value)}
            className={hrSelectClassName}
          >
            <option value="all">Tous les responsables</option>
            {data.employees.map((row) => (
              <option key={row.id} value={row.id}>
                {person(row)}
              </option>
            ))}
          </select>
        </>
      )}
      {mode === "gantt" && (
        <select
          aria-label="Présence de risque"
          value={values.risk}
          onChange={(event) => onChange("risk", event.target.value)}
          className={hrSelectClassName}
        >
          <option value="all">Toutes les tâches</option>
          <option value="yes">Avec risque</option>
          <option value="no">Sans risque</option>
        </select>
      )}
      {mode==='timeline'&&<>
        <label className="text-xs">{english?'Milestone scheduled from':'Jalons prévus à partir du'}
          <P6DateInput aria-label={english?'Milestone scheduled from':'Jalons prévus à partir du'} value={values.start} onValueChange={value=>onChange('start',value)}/>
        </label>
        <label className="text-xs">{english?'Milestone scheduled until':'Jalons prévus jusqu’au'}
          <P6DateInput aria-label={english?'Milestone scheduled until':'Jalons prévus jusqu’au'} value={values.end} onValueChange={value=>onChange('end',value)}/>
        </label>
        <label className="text-xs">{english?'Milestone criticality':'Criticité du jalon'}
          <select value={values.critical} onChange={event=>onChange('critical',event.target.value)} className={`${hrSelectClassName} w-full`}>
            <option value="all">{english?'All milestones':'Tous les jalons'}</option>
            <option value="yes">{english?'Critical':'Critiques'}</option>
            <option value="no">{english?'Non-critical':'Non critiques'}</option>
          </select>
        </label>
      </>}
      {(mode === "actions" || mode === "gantt") && (
        <>
          <label>
            <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
              Début de période
            </span>
            <input
              type="date"
              value={values.start}
              onChange={(event) => onChange("start", event.target.value)}
              className={`${hrInputClassName} w-full`}
            />
          </label>
          <label>
            <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
              Fin de période
            </span>
            <input
              type="date"
              value={values.end}
              onChange={(event) => onChange("end", event.target.value)}
              className={`${hrInputClassName} w-full`}
            />
          </label>
        </>
      )}
    </GoldenFilterBlock>
  );
}

function ProjectCard({
  mode,
  row,
  data,
  canManage,
  canArchive,
  onView,
  onEdit,
  onArchive,
  onRestore,
}: {
  mode: ProjectPageMode;
  row: AnyRow;
  data?: ProjectData;
  canManage: boolean;
  canArchive: boolean;
  onView: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
}) {
  const archived = Boolean(row.archived_at) || row.status === "archived";
  if(mode === "portfolio" && data) {
    const signal=(items:AnyRow[])=>{const scoped=items.filter(item=>item.project_id===row.id);return {total:scoped.length,active:scoped.filter(item=>!item.archived_at&&!item.closed_at&&["open","active","planned","todo","in_progress","pending","review","blocked"].includes(item.status)).length};};
    const audit=data.qualityAudits.find(item=>item.project_id===row.id);
    return <GoldenProjectCard row={{code:row.code,name:row.name,client_label:row.client_name,manager_name:row.manager_name,status:row.status,health_status:row.health_status,start_date:row.start_date,priority:row.priority,archived_at:row.archived_at ? String(row.archived_at) : null,currency:row.currency || "EUR",ordered_budget:row.ordered_budget,consumed_budget:row.consumed_budget,progress_percent:row.progress_percent,end_date:row.end_date}} onView={onView} actions={<P6ActionMenu label={rowTitle(mode,row)} archived={archived} onView={onView} onEdit={canManage?onEdit:undefined} onArchive={canArchive&&!archived?onArchive:undefined} onReactivate={canArchive&&archived?onRestore:undefined}/>} signals={{risks:signal(data.risks),actions:signal(data.actions),deliverables:signal(data.deliverables),nonconformities:signal(data.nonconformities),audit:audit?{audit_date:audit.audit_date,overall_score:audit.overall_score}:undefined}} />;
  }
  const info: Array<[string, ReactNode, DynamicValue]> =
    mode === "portfolio"
      ? [
          ["Client", row.client_name, "sky"],
          ["Chef de projet", row.manager_name, "indigo"],
          ["Début", formatDate(row.start_date), "sky"],
          ["Fin", formatDate(row.end_date), "amber"],
          [
            "Avancement",
            <ProjectProgress key="progress" value={row.progress_percent} />,
            "amber",
          ],
          [
            "Risques critiques",
            row.critical_risks,
            row.critical_risks ? "rose" : "emerald",
          ],
          [
            "Budget restant",
            money(row.remaining_budget),
            row.remaining_budget===null?'slate':row.remaining_budget < 0 ? "rose" : "emerald",
          ],
        ]
      : mode === "actions"
        ? [
            [
              "Projet rattaché",
              `${row.project_code || "NA"} · ${row.project_name || "Action transverse"}`,
              "sky",
            ],
            ["Origine", originLabel(row.origin_type || row.action_type), "sky"],
            ["Responsable", row.owner_name, "indigo"],
            [
              "Échéance",
              formatDate(row.replanned_due_date || row.due_date),
              "amber",
            ],
            ["Avancement", percent(row.progress_percent), "emerald"],
          ]
        : mode === "performance"
          ? [
              [
                "Satisfaction",
                row.satisfaction_score == null
                  ? "—"
                  : `${formatP6Number(number(row.satisfaction_score), {precision:1})}/5`,
                "sky",
              ],
              ["TACE", percent(row.tace), "indigo"],
              [
                "SPI / CPI",
                `${measuredIndex(row.spi,row.pv??row.planned_value)===null?'Non calculable':formatP6Number(Number(row.spi),{precision:2})} / ${measuredIndex(row.cpi,row.ac??row.actual_cost)===null?'Non calculable':formatP6Number(Number(row.cpi),{precision:2})}`,
                "amber",
              ],
              [
                "Santé",
                statusLabel(row.health_status),
                row.health_status === "red"
                  ? "rose"
                  : row.health_status === "amber"
                    ? "amber"
                    : row.health_status==='green'?"emerald":"slate",
              ],
            ]
          : [
              ["Responsable", row.owner_name, "indigo"],
              ["Début", formatDate(row.start_date || row.planned_date), "sky"],
              ["Fin", formatDate(row.due_date || row.forecast_date), "amber"],
              ["Avancement", percent(row.progress_percent), "emerald"],
            ];
  return <P6EntityCard title={rowTitle(mode,row)} reference={row.code || row.reference} description={row.description || row.client_name || row.expected_result || "Informations métier à compléter"} onView={onView} actions={<P6ActionMenu label={rowTitle(mode,row)} archived={archived} onView={onView} onEdit={canManage?onEdit:undefined} onArchive={canArchive&&!archived?onArchive:undefined} onReactivate={canArchive&&archived?onRestore:undefined}/>} badges={<><RowStatus row={row} mode={mode}/>{row.priority && <PriorityCell value={row.priority}/>}</>}><P6PropertyGrid columns={2} items={info.map(([label,value])=>({label,value}))}/></P6EntityCard>;
}

type Column = {
  label: string;
  value: (row: AnyRow) => ReactNode;
  raw?: (row: AnyRow) => string | number | null;
  kind?: 'date' | 'number' | 'text';
  className?: string;
};

function columnsFor(
  mode: ProjectPageMode,
  onCommerce: (row: AnyRow) => void,
): Column[] {
  if (mode === "portfolio")
    return [
      { label: "N° projet", value: (row) => <ProjectNumberCell value={row.code} /> },
      { label: "Désignation du projet", value: (row) => <PrimaryLabelCell value={row.name} /> },
      { label: "Client", value: (row) => <SecondaryLabelCell value={row.client_name} /> },
      {
        label: "Secteur d’activité",
        value: (row) => row.sector_name || "Non renseigné",
      },
      {
        label: "Entité / unité d’affaires",
        value: (row) => row.business_unit_name || "Non renseignée",
      },
      { label: "Chef de projet", value: (row) => <PersonCell value={row.manager_name} /> },
      {
        label: "N° Opportunité",
        value: (row) => row.source_id ? (
          <P6Button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onCommerce(row);
            }}
            variant="ghost"
          >
            {row.opportunity_number || row.commerce_reference}
          </P6Button>
        ) : <span>{row.opportunity_number || row.commerce_reference}</span>,
      },
      {
        label: "Type de projet",
        value: (row) => projectTypeLabel(row.project_type),
      },
      {
        label: "Priorité",
        value: (row) => <ProjectPriorityBadge priority={row.priority} />,
      },
      { label: "Date de début", value: (row) => formatDate(row.start_date) },
      { label: "Date de fin", value: (row) => formatDate(row.end_date) },
      {
        label: "Avancement planning",
        value: (row) => (
          planningProgress(row.start_date, row.end_date, row.status) == null ? "Non renseigné" : <ProgressCell value={planningProgress(row.start_date, row.end_date, row.status)} />
        ),
      },
      {
        label: "Avancement physique",
        value: (row) => (
          <ProgressCell value={row.progress_percent} />
        ),
      },
      { label: "Statut", value: (row) => <StatusCell value={row.archived_at ? "archived" : row.status} /> },
      { label: "Budget commandé", value: (row) => <MoneyCell value={row.ordered_budget} currency={row.currency || "EUR"} /> },
      {
        label: "Budget consommé",
        value: (row) => <MoneyCell value={row.consumed_budget} currency={row.currency || "EUR"} />,
      },
      {
        label: "Budget restant",
        value: (row) => <MoneyCell value={row.remaining_budget} currency={row.currency || "EUR"} risk={row.remaining_budget < 0} />,
      },
      {
        label: "Marge prévisionnelle",
        value: (row) =>
          percent(
            p6MeasuredNumber(row.target_margin_rate)===null?null:number(row.target_margin_rate) *
              (Math.abs(number(row.target_margin_rate)) <= 1 ? 100 : 1),
          ),
      },
      {
        label: "Marge réelle",
        value: (row) =>
          percent(
            p6MeasuredNumber(row.margin_rate)===null?null:number(row.margin_rate) *
              (Math.abs(number(row.margin_rate)) <= 1 ? 100 : 1),
          ),
      },
      { label: "Risques", value: (row) => <CountSignalCell {...row.risk_signal} tone="risks" /> },
      { label: "Risques critiques", value: (row) => row.critical_risks },
      { label: "Actions ouvertes / total", value: (row) => <CountSignalCell {...row.action_signal} tone="actions" /> },
      { label: "Livrables", value: (row) => <CountSignalCell {...row.deliverable_signal} tone="deliverables" /> },
      { label: "Livrables en retard", value: (row) => row.late_deliverables },
      { label: "Non-conformités", value: (row) => <CountSignalCell {...row.nc_signal} tone="nonconformities" /> },
      { label: "Date du dernier audit", raw:row=>row.latest_audit?.audit_date||null, kind:'date', value: (row) => formatDate(row.latest_audit?.audit_date) },
      { label: "Score du dernier audit (%)", raw:row=>row.latest_audit?.overall_score??null, kind:'number', value: (row) => row.latest_audit?.overall_score ?? 'Non évalué' },
      {
        label: "Satisfaction client",
        value: (row) =>
          row.satisfaction_score == null
            ? "—"
            : `${Math.round(number(row.satisfaction_score) * 20)}/100`,
      },
      {
        label: "Charge prévue",
        value: (row) => `${number(row.planned_hours)} h`,
      },
      {
        label: "Charge consommée",
        value: (row) => p6MeasuredNumber(row.actual_hours)===null?'Non renseignés':`${Number(row.actual_hours)} h`,
      },
      { label: "CPI", value: (row) => measuredIndex(row.cpi,row.actual_cost_total)===null?'Non calculable':formatP6Number(Number(row.cpi), {precision:2}) },
      { label: "SPI", value: (row) => measuredIndex(row.spi,row.planned_value)===null?'Non calculable':formatP6Number(Number(row.spi), {precision:2}) },
      {
        label: "Fiabilité du reporting",
        value: (row) => row.reporting_reliability_percent == null ? "Non renseigné" : percent(row.reporting_reliability_percent),
      },
      {
        label: "Dernière mise à jour",
        value: (row) => formatDate(row.last_reporting_at || row.updated_at),
      },
      {
        label: "Commentaires",
        value: (row) => row.executive_comment || row.description || "—",
      },
    ];
  if (mode === "actions")
    return [
      { label: "N° action", value: (row) => row.code },
      { label: "Intitulé", value: (row) => row.title },
      { label: "N° projet", value: (row) => row.project_code },
      { label: "Désignation projet", value: (row) => row.project_name },
      {
        label: "Origine",
        value: (row) => (
          <ProjectOriginBadge origin={row.origin_type || row.action_type} />
        ),
      },
      {
        label: "Référence origine",
        value: (row) => row.origin_reference || "—",
      },
      { label: "Description", value: (row) => row.description || "—" },
      { label: "Responsable", value: (row) => row.owner_name },
      {
        label: "Priorité",
        value: (row) => <ProjectPriorityBadge priority={row.priority} />,
      },
      { label: "Fin prévisionnelle", value: (row) => formatDate(row.due_date) },
      {
        label: "Date replanifiée",
        value: (row) => formatDate(row.replanned_due_date),
      },
      { label: "Résultat attendu", value: (row) => row.expected_result || "—" },
      { label: "Impact métier", value: (row) => row.impact || "—" },
      { label: "Cause racine", value: (row) => row.root_cause || "—" },
      { label: "Avancement", value: (row) => percent(row.progress_percent) },
      { label: "Statut", value: (row) => <P6GovernedBadge reference="action_status" value={row.status}/> },
      {
        label: "Fin réelle",
        value: (row) => formatDate(row.actual_completion_date || row.closed_at),
      },
      {
        label: "Efficacité",
        value: (row) => <P6GovernedBadge reference="effectiveness" value={row.effectiveness_status}/>,
      },
      {
        label: "Preuve",
        value: (row) => (
          <HrStatusBadge
            status={
              row.proof_reference || row.evidence_url ? "completed" : "blocked"
            }
            label={
              row.proof_reference || row.evidence_url
                ? "Disponible"
                : "Manquante"
            }
          />
        ),
      },
      {
        label: "Commentaires",
        value: (row) => row.comments || row.effectiveness_comment || "—",
      },
    ];
  if (mode === "performance")
    return [
      { label: "N° projet", value: (row) => row.code },
      { label: "Intitulé", value: (row) => row.name },
      { label: "Santé", value: (row) => <RowStatus row={row} mode={mode} /> },
      {
        label: "Avancement physique",
        value: (row) => percent(row.progress_percent),
      },
      {
        label: "Satisfaction",
        value: (row) =>
          row.satisfaction_score == null
            ? "—"
            : `${formatP6Number(number(row.satisfaction_score), {precision:1})}/5`,
      },
      { label: "TACE", value: (row) => percent(row.tace) },
      { label: "VP", value: (row) => money(row.planned_value) },
      { label: "VA", value: (row) => money(row.earned_value) },
      {
        label: "CR",
        value: (row) => money(row.actual_cost_total),
      },
      { label: "SPI", value: (row) => measuredIndex(row.spi,row.planned_value)===null?'Non calculable':formatP6Number(Number(row.spi), {precision:2}) },
      { label: "CPI", value: (row) => measuredIndex(row.cpi,row.actual_cost_total)===null?'Non calculable':formatP6Number(Number(row.cpi), {precision:2}) },
      { label: "EAC", value: (row) => money(row.eac) },
      { label: "Risques critiques", value: (row) => row.critical_risks },
      { label: "Livrables en retard", value: (row) => row.late_deliverables },
    ];
  if (mode === "timeline")
    return [
      { label: "N° jalon", value: (row) => row.code },
      { label: "Intitulé", value: (row) => row.name },
      { label: "N° projet", value: (row) => row.project_code },
      { label: "Type", value: (row) => row.milestone_type },
      { label: "Date initiale", value: (row) => formatDate(row.planned_date) },
      {
        label: "Prévision",
        value: (row) => formatDate(row.forecast_date || row.planned_date),
      },
      { label: "Date réelle", value: (row) => formatDate(row.actual_date) },
      { label: "Responsable", value: (row) => row.owner_name },
      { label: "Critique", value: (row) => (row.critical ? "Oui" : "Non") },
      { label: "Statut", value: (row) => <RowStatus row={row} mode={mode} /> },
    ];
  return [
    { label: "Projet", value: (row) => row.project_code },
    { label: "N° tâche", value: (row) => row.code },
    { label: "Code WBS", value: (row) => row.wbs_code || "—" },
    { label: "Tâche", value: (row) => row.name },
    { label: "Ressource", value: (row) => row.owner_name },
    { label: "Début", value: (row) => formatDate(row.start_date) },
    { label: "Fin", value: (row) => formatDate(row.due_date) },
    { label: "Durée", value: (row) => `${number(row.duration_days)} j` },
    { label: "Charge", value: (row) => `${number(row.planned_hours)} h` },
    { label: "Avancement", value: (row) => percent(row.progress_percent) },
    { label: "Float", value: (row) => `${number(row.total_float_days)} j` },
    {
      label: "Chemin critique",
      value: (row) => (row.is_critical ? "Oui" : "Non"),
    },
    { label: "Statut", value: (row) => <RowStatus row={row} mode={mode} /> },
  ];
}

function columnText(value: ReactNode): string {
  if (value == null || typeof value === "boolean")
    return value == null ? "—" : value ? "Oui" : "Non";
  if (typeof value === "string" || typeof value === "number")
    return String(value);
  if (Array.isArray(value)) return value.map(columnText).join(" ");
  if (isValidElement(value)) {
    const props = value.props as {
      active?: number; total?: number; date?: string; score?: number;
      label?: unknown;
      status?: unknown;
      priority?: unknown;
      reference?: QualityReference;
      origin?: string | null;
      row?: AnyRow;
      value?: unknown;
      children?: ReactNode;
    };
    if (value.type === CountSignalCell) return `${props.active}/${props.total}`;
    if (value.type === AuditScoreCell) return props.date ? `${formatDate(props.date)} · ${props.score == null ? "Score non renseigné" : percent(props.score)}` : "Non disponible";
    if (value.type === StatusCell) return projectStatusSemantic(String(props.value || "")).label;
    if (value.type === PriorityCell) return projectPrioritySemantic(String(props.value || "")).label;
    if (value.type === P6GovernedBadge && props.reference) return qualityReferenceLabel(props.reference, props.value);
    if (value.type === ProjectOriginBadge) return originLabel(props.origin);
    return columnText(
      (props.label ?? (props.priority ? projectPrioritySemantic(String(props.priority)).label : undefined) ?? (props.row ? projectStatusSemantic(String((props.row as AnyRow).archived_at ? "archived" : (props.row as AnyRow).status)).label : undefined) ?? props.status ?? props.value ?? props.children ?? "—") as ReactNode,
    );
  }
  return "—";
}


function DataTable({
  mode,
  rows,
  columns,
  canManage,
  canArchive,
  canExport,
  onView,
  onEdit,
  onArchive,
  onRestore,
  renderCard,
}: {
  mode: ProjectPageMode;
  rows: AnyRow[];
  columns: Column[];
  canManage: boolean;
  canArchive: boolean;
  canExport: boolean;
  onView: (row: AnyRow) => void;
  onEdit: (row: AnyRow) => void;
  onArchive: (row: AnyRow) => void;
  onRestore: (row: AnyRow) => void;
  renderCard?: (row: AnyRow) => ReactNode;
}) {
  const contextKey = `project-${mode}`;
  const [tableContext,updateTableContext]=useWorkspaceQuery({projectColumnFilters:'',search:'',filters:'',sort:'',direction:'asc'}, {
    search:`table.${contextKey}.search`,filters:`table.${contextKey}.filters`,sort:`table.${contextKey}.sort`,direction:`table.${contextKey}.direction`,
  });
  const filters=readWorkspaceSelections(tableContext.projectColumnFilters,columns.map((_,index)=>String(index)));
  const setFilters=(value:Record<string,string[]>|((current:Record<string,string[]>)=>Record<string,string[]>))=>{
    const next=typeof value==='function'?value(filters):value;
    updateTableContext({projectColumnFilters:Object.values(next).some(values=>values.length)?JSON.stringify(next):''});
  };
  const resolved = useMemo(
    () =>
      rows.map((row) => ({
        row,
        values: columns.map((column) => columnText(column.value(row))),
      })),
    [columns, rows],
  );
  const visible = resolved.filter(({ values }) =>
    values.every(
      (value, index) =>
        !filters[index]?.length || filters[index].includes(value),
    ),
  );
  const active = Object.values(filters).some((values) => values.length);
  const canonicalColumns: GoldenColumn<AnyRow>[] = columns.map(
    (column, index) => ({
      key: `${index}-${column.label}`,
      label: column.label,
      value: (row) => column.raw ? column.raw(row) : typeof column.value(row)==='number' ? column.value(row) as number : columnText(column.value(row)),
      filter: column.kind ? {kind:column.kind} : undefined,
      render: (row) => column.value(row),
      cellClassName: `max-w-[240px] truncate ${column.className || ""}`,
      headerAddon: (
        <HrColumnFilterMenu
          compact
          label={column.label}
          values={resolved.map((item) => item.values[index])}
          selected={filters[index] || []}
          onChange={(values) =>
            setFilters((current) => ({ ...current, [index]: values }))
          }
        />
      ),
    }),
  );
  const canonicalRows: Array<AnyRow & { id: string }> = visible.map(
    ({ row }, index) => ({ ...row, id: String(row.id || `${mode}-${index}`) }),
  );
  const tableFilters = readWorkspaceColumnFilters(tableContext.filters, canonicalColumns.filter(column => column.filter).map(column => column.key));
  const searchableColumns = canonicalColumns.map(column => ({ ...column, displayValue: (row: AnyRow) => p6ExportDisplayValue(column.value(row), column.filter) }));
  const matchingRows = canonicalRows.filter(row => p6TableMatchesSearch(row, searchableColumns, tableContext.search)
    && canonicalColumns.every(column => !column.filter || matchesColumnFilter(column.value(row), column.filter, tableFilters[column.key] ?? {})));
  const sortColumn = canonicalColumns.find(column => column.key === tableContext.sort);
  const pdfRows = sortColumn ? sortGoldenRows(matchingRows, sortColumn.value, tableContext.direction === 'desc' ? 'desc' : 'asc') : matchingRows;
  const pdfFilters = Object.fromEntries(canonicalColumns.map((column,index) => {
    const selected = tableFilters[column.key];
    const values = [...(filters[index] ?? []), ...(selected?.values ?? []), selected?.text,
      selected?.min ? `≥ ${selected.min}` : undefined, selected?.max ? `≤ ${selected.max}` : undefined];
    return [column.label, values.filter((value): value is string => Boolean(value))];
  }));
  if (tableContext.search.trim()) pdfFilters["Recherche du tableau"] = [tableContext.search.trim()];
  useProjectPdfScope("main", {
    table:{title:config[mode].title,columns:searchableColumns.map(column=>column.label),rows:pdfRows.map(row=>searchableColumns.map(column=>column.displayValue(row)))},
    ids:pdfRows.map(row=>row.id),filters:pdfFilters,
  }, mode === "portfolio");
  return <P6DataTable
    contextKey={contextKey}
    label={config[mode].title}
    rows={canonicalRows}
    columns={withEssentialColumns(canonicalColumns,projectEssentialColumns[mode]??canonicalColumns.map(column=>column.label))}
    renderCard={renderCard}
    canExport={canExport}
    exportConfig={{ fileName: `onepilot_${mode}_table`, sheetName: config[mode].title }}
    filtersActive={active}
    onResetFilters={() => setFilters({})}
    onSelect={onView}
    actions={(row) => {
      const archived = Boolean(row.archived_at) || row.status === "archived";
      return <ActionMenu label={rowTitle(mode, row)} archived={archived} onView={() => onView(row)} onEdit={canManage ? () => onEdit(row) : undefined} onArchive={canArchive && !archived ? () => onArchive(row) : undefined} onReactivate={canArchive && archived ? () => onRestore(row) : undefined} />;
    }}
  />;
}

function Drawer({
  mode,
  row,
  onClose,
  onEdit,
}: {
  mode: ProjectPageMode;
  row: AnyRow;
  onClose: () => void;
  onEdit?: () => void;
}) {
  return (
    <GoldenDrawer
      title={rowTitle(mode, row)}
      status={<RowStatus row={row} mode={mode} />}
      onClose={onClose}
      actions={
        onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            className={goldenSecondaryButtonClassName}
          >
            Modifier {config[mode].entity}
          </button>
        ) : undefined
      }
    >
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Fiche détaillée, décisions, indicateurs, responsabilités et traçabilité.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <HrInfo
          label="Statut"
          value={<RowStatus row={row} mode={mode} />}
          accent="sky"
        />
        <HrInfo
          label="Responsable"
          value={row.manager_name || row.owner_name || "Non renseigné"}
          accent="indigo"
        />
        <HrInfo
          label="Début"
          value={formatDate(
            row.start_date ||
              row.opened_at ||
              row.planned_date ||
              row.snapshot_date,
          )}
          accent="emerald"
        />
        <HrInfo
          label="Fin / échéance"
          value={formatDate(
            row.end_date ||
              row.replanned_due_date ||
              row.due_date ||
              row.forecast_date,
          )}
          accent="amber"
        />
      </div>
      <GoldenBlock
        semantic="decision-summary"
        icon={Target}
        title="Contexte et décision"
        subtitle="Données métier, impacts, résultats, preuves et éléments d’arbitrage."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <HrInfo
            label="Description"
            value={
              row.description ||
              row.executive_comment ||
              row.title ||
              "À compléter"
            }
          />
          <HrInfo
            label="Résultat attendu"
            value={row.expected_result || "À formaliser"}
            accent="emerald"
          />
          <HrInfo
            label="Impact / risque"
            value={row.impact || row.risk_level || "À qualifier"}
            accent="rose"
          />
          <HrInfo
            label="Commentaire"
            value={
              row.comments ||
              row.effectiveness_comment ||
              row.recommendation ||
              "À compléter"
            }
            accent="amber"
          />
        </div>
      </GoldenBlock>
    </GoldenDrawer>
  );
}

function ActionComplementFields({
  values,
  set,
}: {
  values: Record<string, string>;
  set: (key: string, value: string) => void;
}) {
  return (
    <>
      <label>
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Priorité
        </span>
        <select
          value={values.priority}
          onChange={(event) => set("priority", event.target.value)}
          className={`${hrSelectClassName} mt-1 w-full`}
        >
          <option value="low">Faible</option>
          <option value="normal">Moyenne</option>
          <option value="high">Haute</option>
          <option value="critical">Critique</option>
        </select>
      </label>
      <label>
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Type d’action
        </span>
        <select
          value={values.action_category}
          onChange={(event) => set("action_category", event.target.value)}
          className={`${hrSelectClassName} mt-1 w-full`}
        >
          <option value="corrective">Corrective</option>
          <option value="preventive">Préventive</option>
          <option value="improvement">Amélioration</option>
          <option value="decision">Décision</option>
        </select>
      </label>
      <label className="sm:col-span-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Contributeurs
        </span>
        <input
          value={values.contributors_text}
          onChange={(event) => set("contributors_text", event.target.value)}
          placeholder="Noms des contributeurs"
          className={`${hrInputClassName} mt-1 w-full`}
        />
      </label>
      <label>
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Date de fin réelle
        </span>
        <P6DateInput
          value={values.actual_completion_date}
          onValueChange={(value) => set("actual_completion_date", value)}
          className={`${hrInputClassName} mt-1 w-full`}
        />
      </label>
      <label>
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Efficacité
        </span>
        <select
          value={values.effectiveness_status}
          onChange={(event) => set("effectiveness_status", event.target.value)}
          className={`${hrSelectClassName} mt-1 w-full`}
        >
          <option value="">Non évaluée</option>
          <option value="compliant">Conforme</option>
          <option value="partially_compliant">Partiellement conforme</option>
          <option value="non_compliant">Non conforme</option>
        </select>
      </label>
      <label className="sm:col-span-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Résultat réel
        </span>
        <input
          value={values.actual_result}
          onChange={(event) => set("actual_result", event.target.value)}
          className={`${hrInputClassName} mt-1 w-full`}
        />
      </label>
      <label className="sm:col-span-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Commentaire d’efficacité
        </span>
        <input
          value={values.effectiveness_comment}
          onChange={(event) => set("effectiveness_comment", event.target.value)}
          className={`${hrInputClassName} mt-1 w-full`}
        />
      </label>
      <label className="sm:col-span-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Commentaire de clôture
        </span>
        <input
          value={values.closure_comment}
          onChange={(event) => set("closure_comment", event.target.value)}
          className={`${hrInputClassName} mt-1 w-full`}
        />
      </label>
    </>
  );
}

export function Form({
  canSave = false,
  mode,
  data,
  row,
  initialProjectId,
  onClose,
  onSaved,
}: {
  canSave?: boolean;
  mode: ProjectPageMode;
  data: ProjectData;
  row?: AnyRow | null;
  initialProjectId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({
    project_id:
      row?.project_id ||
      (mode === "portfolio" || mode === "performance" ? row?.id : "") ||
      (mode === "actions" ? (data.projects.some(project=>project.id===initialProjectId)?initialProjectId||"":"") : data.projects[0]?.id || ""),
    code: row?.code || "",
    name: row?.name || row?.title || "",
    description: row?.description || row?.executive_comment || "",
    status:
      (mode === "performance"
        ? ''
        : mode === "portfolio" || mode === "timeline"
          ? row?.status || "planned"
          : row?.status || "todo"),
    start_date:
      (mode === "performance" ? today() : row?.start_date ||
      row?.planned_date ||
      row?.opened_at ||
      row?.snapshot_date ||
      (row ? "" : today())),
    end_date: row?.end_date || row?.due_date || row?.forecast_date || "",
    client_id: row?.client_id || "",
    client_organization_id:row?.client_organization_id||'',
    manager_id:
      row?.project_manager_employee_id ||
      row?.owner_employee_id ||
      row?.assignee_employee_id ||
      "",
    amount: managementAmountDefault(mode,row),
    priority: row?.priority || "normal",
    origin: row?.origin_type || row?.action_type || "project",
    origin_reference: row?.origin_reference || row?.opportunity_number || row?.source_reference || "",
    source_id: row?.source_id || row?.opportunity_id || "",
    expected_result: row?.expected_result || "",
    replanned_due_date: row?.replanned_due_date || "",
    effectiveness_status: row?.effectiveness_status || "",
    sector_name: row?.sector_name || "",
    business_unit_name: row?.business_unit_name || "",
    ptf_reference: row?.ptf_reference || "",
    project_type: row?.project_type || "delivery",
    impact: row?.impact || "",
    root_cause: row?.root_cause || "",
    proof_reference: row?.proof_reference || row?.evidence_url || "",
    effectiveness_review_date: row?.effectiveness_review_date || "",
    action_category: row?.action_category || row?.action_type || "corrective",
    contributors_text: row?.contributors_text || "",
    actual_completion_date: row?.actual_completion_date || "",
    actual_result: row?.actual_result || "",
    effectiveness_comment: row?.effectiveness_comment || "",
    closure_comment: row?.closure_comment || "",
    ...Object.fromEntries(healthAssessmentFields.map(([key])=>[key,''])),
  });
  const [saving, setSaving] = useState(false);
  const [initialValues] = useState(values);
  const [creationId] = useState(() => crypto.randomUUID());
  const [generatedReference,setGeneratedReference] = useState<string|null>(null);
  const dirty = JSON.stringify(values) !== JSON.stringify(initialValues);
  const { canDiscard, confirmation } = useP6CanonicalDirtyGuard(dirty, saving);
  const cancel = () => { void canDiscard().then(allowed => { if (allowed) onClose(); }); };
  const set = (key: string, value: string) =>
    setValues((current) => ({ ...current, [key]: value }));
  async function generatedCode(prefix: string) {
    if (values.code.trim()) return values.code.trim();
    if (generatedReference) return generatedReference;
    const result = await (supabase.rpc as unknown as DynamicValue)(
      "next_project_code",
      {
        target_organization_id: data.organization.id,
        target_year: new Date().getFullYear(),
        code_prefix: prefix,
      },
    );
    if (result.error) throw result.error;
    if (typeof result.data !== "string" || !result.data.trim()) throw Error("Référence de création indisponible.");
    setGeneratedReference(result.data);
    return result.data;
  }
  async function save() {
    if (!canSave) return;
    if (!values.name.trim() && mode !== "performance") return;
    if(mode==='performance'&&!['green','amber','red'].includes(values.status))return;
    setSaving(true);
    try {
      let table = "project_projects";
      let payload: AnyRow;
      if (mode === "portfolio")
        payload = {
          organization_id: data.organization.id,
          code: await generatedCode("P"),
          name: values.name.trim(),
          description: values.description || null,
          status: values.status,
          start_date: values.start_date || null,
          end_date: values.end_date || null,
          client_id: values.client_id || null,
          client_organization_id:values.client_organization_id||null,
          project_manager_employee_id: values.manager_id || null,
          ordered_budget: number(values.amount),
          budget_amount: number(values.amount),
          priority: values.priority,
          project_type: values.project_type,
          sector_name: values.sector_name || null,
          business_unit_name: values.business_unit_name || null,
          source_id: values.source_id || null,
          opportunity_id: values.source_id || null,
          opportunity_number: values.origin_reference || null,
          source_type: values.source_id ? "opportunity" : "manual",
          source_reference: values.origin_reference || null,
          updated_at: new Date().toISOString(),
        };
      else if (mode === "timeline") {
        table = "project_milestones";
        payload = {
          organization_id: data.organization.id,
          project_id: values.project_id,
          code: await generatedCode("J"),
          name: values.name.trim(),
          description: values.description || null,
          status: values.status,
          planned_date: values.start_date,
          forecast_date: values.end_date || null,
          owner_employee_id: values.manager_id || null,
          milestone_type: "delivery",
          updated_at: new Date().toISOString(),
        };
      } else if (mode === "gantt") {
        table = "project_tasks";
        payload = {
          organization_id: data.organization.id,
          project_id: values.project_id,
          code: await generatedCode("T"),
          name: values.name.trim(),
          description: values.description || null,
          status: values.status,
          start_date: values.start_date || null,
          due_date: values.end_date || null,
          assignee_employee_id: values.manager_id || null,
          planned_hours: number(values.amount),
          remaining_hours: row
            ? number(row.remaining_hours)
            : number(values.amount),
          progress_percent: number(row?.progress_percent),
          priority: values.priority,
          task_type: "delivery",
          task_kind: "task",
          updated_at: new Date().toISOString(),
        };
      } else if (mode === "actions") {
        table = "project_actions";
        payload = {
          organization_id: data.organization.id,
          project_id: values.project_id || null,
          code: await generatedCode("ACT"),
          title: values.name.trim(),
          description: values.description || null,
          status: values.status,
          opened_at: values.start_date,
          due_date: values.end_date || null,
          replanned_due_date: values.replanned_due_date || null,
          actual_completion_date: values.actual_completion_date || null,
          owner_employee_id: values.manager_id || null,
          owner_name: person(
            data.employees.find((item) => item.id === values.manager_id),
          ),
          priority: values.priority,
          action_category: values.action_category,
          contributors_text: values.contributors_text || null,
          origin_type: values.origin,
          origin_reference: values.origin_reference || null,
          expected_result: values.expected_result || null,
          actual_result: values.actual_result || null,
          impact: values.impact || null,
          root_cause: values.root_cause || null,
          proof_reference: values.proof_reference || null,
          effectiveness_status: values.effectiveness_status || null,
          effectiveness_comment: values.effectiveness_comment || null,
          effectiveness_review_date: values.effectiveness_review_date || null,
          closure_comment: values.closure_comment || null,
          progress_percent: number(values.amount),
          comments: values.description || null,
          generic_reason: values.project_id
            ? null
            : values.description || "Action transverse",
          updated_at: new Date().toISOString(),
        };
      } else {
        table = "project_health_snapshots";
        payload = {
          organization_id: data.organization.id,
          project_id: values.project_id,
          snapshot_date: values.start_date,
          progress_percent: number(values.amount),
          health_status: values.status,
          ...healthAssessmentScores(values),
          executive_comment: values.description || null,
          updated_at: new Date().toISOString(),
        };
      }
      const query = supabase.from(table as never) as unknown as DynamicValue;
      if (row && mode === 'timeline') return; // Existing milestones use ProjectEntityForm.
      if (row && mode !== "performance") {
        const patch = mode === "portfolio" ? portfolioEditPatch(payload,initialValues,values) : { ...payload };
        if(mode==='gantt') {
          const edited:Record<string,string>={name:'name',description:'description',status:'status',start_date:'start_date',due_date:'end_date',assignee_employee_id:'manager_id',planned_hours:'amount',priority:'priority',code:'code'};
          for(const key of Object.keys(patch))if(!edited[key]||values[edited[key]]===initialValues[edited[key]])delete patch[key];
          if(!Object.keys(patch).length){onClose();return;}
        }
        delete patch.organization_id;
        delete patch.project_id;
        delete patch.code;
        delete patch.updated_at;
        await mutateProjectRecord({
          orgId: String(data.organization.id),
          projectId: String(mode === "portfolio" ? row.id : row.project_id),
          recordId: String(row.id),
          table: table as ProjectMutationTable,
          operation: "modify",
          patch,
        });
      } else if (mode === "timeline") {
        const {code,name,description,planned_date,forecast_date,owner_employee_id,milestone_type}=payload;
        await createPlanningRecord(String(data.organization.id),values.project_id,parsePlanningRecord({table:"project_milestones",recordId:creationId,patch:{code,name,description,planned_date,forecast_date,owner_employee_id,milestone_type}}));
      } else {
        const result = await query.insert(payload);
        if (result.error) throw result.error;
      }
      onSaved();
      onClose();
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : `Impossible d’enregistrer ${config[mode].entity}.`,
      );
    } finally {
      setSaving(false);
    }
  }
  const statuses =
    mode === "timeline" && !row ? ["planned"] : mode === "performance"
      ? ["green", "amber", "red"]
      : mode === "portfolio" || mode === "timeline"
        ? ["planned", "active", "on_hold", "blocked", "completed", "cancelled"]
        : [
            "todo",
            "in_progress",
            "pending",
            "blocked",
            "review",
            "done",
            "cancelled",
          ];
  return (
    <GoldenDrawer
      title={`${row ? "Modifier" : "Nouveau"} ${config[mode].entity}`}
      size="large" expandable
      subtitle="Formulaire métier relié aux projets, clients, ressources, budgets et objets transverses."
      onClose={cancel}
      footer={
        <GoldenFormActions
          onCancel={cancel}
          onSave={() => void save()}
          saving={saving}
          disabled={!canSave || !dirty || (mode !== "performance" && !values.name.trim()) || (mode==='performance'&&(!['green','amber','red'].includes(values.status)||healthAssessmentFields.some(([key])=>p6MeasuredNumber(values[key])===null||Number(values[key])<0||Number(values[key])>100)))}
        />
      }
    >
      {!canSave && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">Vous pouvez consulter ce formulaire, mais votre accès actuel ne permet pas d’enregistrer des modifications. Contactez un administrateur de votre organisation si cet accès est nécessaire.</p>}
      <fieldset data-golden-form-grid disabled={!canSave || saving} className="grid min-w-0 gap-4 sm:grid-cols-2">
        {mode !== "portfolio" && (
          <label className="sm:col-span-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Projet
            </span>
            <select
              value={values.project_id}
              onChange={(event) => set("project_id", event.target.value)}
              className={`${hrSelectClassName} mt-1 w-full`}
            >
              {mode === "actions" && (
                <option value="">NA — Action générique non rattachée</option>
              )}
              {data.projects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} · {item.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {mode !== "performance" && (
          <>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Code
              </span>
              <input
                value={values.code}
                readOnly={Boolean(row)||mode==='portfolio'}
                onChange={(event) => set("code", event.target.value)}
                placeholder="Généré automatiquement"
                className={`${hrInputClassName} mt-1 w-full read-only:bg-slate-50 read-only:text-slate-600 dark:read-only:bg-slate-950/40 dark:read-only:text-slate-300`}
              />
              {row&&<p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Référence attribuée — immuable. Les autres champs restent modifiables selon vos droits.</p>}
              {mode==='portfolio'&&!row&&<p className="mt-1 text-xs text-slate-500">Référence attribuée par la numérotation serveur à l’enregistrement.</p>}
            </label>
            <label className="sm:col-span-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Nom / titre
              </span>
              <input
                value={values.name}
                onChange={(event) => set("name", event.target.value)}
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
          </>
        )}
        <label>
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Statut / santé
          </span>
          <select
            value={values.status}
            onChange={(event) => set("status", event.target.value)}
            className={`${hrSelectClassName} mt-1 w-full`}
          >
            {mode==='performance'&&<option value="">Choisir une santé évaluée</option>}
            {values.status && !statuses.includes(values.status) && <option value={values.status}>{statusLabel(values.status)}</option>}
            {statuses.map((item) => (
              <option key={item} value={item}>
                {statusLabel(item)}
              </option>
            ))}
          </select>
        </label>
        {mode==='performance'&&<><p className="text-xs text-slate-500 dark:text-slate-400 sm:col-span-2">Évaluation datée et déclarée. Renseignez chaque axe ; aucune valeur de 100 ni santé verte n’est préremplie. Décrivez la source et le contexte dans le commentaire.</p>{healthAssessmentFields.map(([key,label])=><label key={key} className="text-sm">{label} — score (%)<input type="number" min={0} max={100} required value={values[key]} onChange={event=>set(key,event.target.value)} className={`${hrInputClassName} mt-1 w-full`}/></label>)}</>}
        {mode === "portfolio" && (
          <label className="sm:col-span-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Opportunité gagnée source
            </span>
            <select
              value={values.source_id}
              disabled={Boolean(row?.opportunity_id && row?.source_type === "opportunity")}
              onChange={(event) => {
                const opportunity = data.opportunities.find(
                  (item) => item.id === event.target.value,
                );
                const year = String(
                  opportunity?.created_at || values.start_date || today(),
                ).slice(0, 4);
                const opportunityNumber = opportunity?.opp_number
                  ? `OPP-${year}-${String(opportunity.opp_number).padStart(4, "0")}`
                  : "";
                setValues((current) => ({
                  ...current,
                  source_id: event.target.value,
                  origin_reference: opportunityNumber,
                  name: opportunity?.titre || current.name,
                  client_id: opportunity?.client_id || current.client_id,
                  amount: String(
                    opportunity?.["ca_estime_k€"]
                      ? Number(opportunity["ca_estime_k€"]) * 1000
                      : opportunity?.ca_estime || current.amount,
                  ),
                }));
              }}
              className={`${hrSelectClassName} mt-1 w-full`}
            >
              <option value="">Création autonome</option>
              {row?.opportunity_id && row?.source_type === "opportunity" && <option value={values.source_id}>{row.opportunity_number || row.source_reference} · Source canonique transmise</option>}
              {data.opportunities
                .filter((item) =>
                  ["gagné", "gagne", "won"].includes(
                    String(item.statut || item.status).toLowerCase(),
                  ),
                )
                .map((item) => {
                  const year = String(
                    item.created_at || values.start_date || today(),
                  ).slice(0, 4);
                  return (
                    <option key={item.id} value={item.id}>
                      OPP-{year}-{String(item.opp_number || 0).padStart(4, "0")}{" "}
                      · {item.titre}
                    </option>
                  );
                })}
            </select>
          </label>
        )}
        {mode === "portfolio" && <div>
          <P6SearchableSelect label="Client Commerce" value={values.client_organization_id}
            disabled={!canSave||saving||Boolean(data.canonicalClientsError)||Boolean(row?.opportunity_id&&row?.source_type==='opportunity')}
            options={[{value:'',label:row?.client_id||row?.client_name?'Conserver la référence historique / transmise':'Projet interne / autonome'},...data.canonicalClients.filter(item=>item.status==='ACTIVE'||item.id===values.client_organization_id).map(item=>({value:item.id,label:item.legal_name+(item.status==='ACTIVE'?'':' · inactif, référence conservée')}))]}
            onChange={value=>set('client_organization_id',value)}/>
          {(row?.client_id||row?.client_name)&&!row?.client_organization_id&&<p className="mt-1 text-xs text-slate-500">Client conservé : {row.client_name||'référence historique du projet'}. Aucun rapprochement automatique par nom.</p>}
          {row?.opportunity_id&&row?.source_type==='opportunity'&&<p className="mt-1 text-xs text-slate-500">Le client du dossier commercial approuvé est figé. Utilisez une révision commerciale gouvernée, pas ce formulaire.</p>}
          {data.canonicalClientsError&&<p role="alert" className="mt-1 text-xs">{data.canonicalClientsError}</p>}
        </div>}
        {mode === "portfolio" && (
          <>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Secteur d’activité
              </span>
              <input
                value={values.sector_name}
                onChange={(event) => set("sector_name", event.target.value)}
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Entité / unité d’affaires
              </span>
              <input
                value={values.business_unit_name}
                onChange={(event) =>
                  set("business_unit_name", event.target.value)
                }
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                N° Opportunité
              </span>
              <input
                value={values.origin_reference}
                readOnly={Boolean(row?.opportunity_id && row?.source_type === "opportunity")}
                onChange={(event) =>
                  set("origin_reference", event.target.value)
                }
                className={`${hrInputClassName} mt-1 w-full`}
                placeholder="OPP-AAAA-0001"
              />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Type de projet
              </span>
              <select
                value={values.project_type}
                onChange={(event) => set("project_type", event.target.value)}
                className={`${hrSelectClassName} mt-1 w-full`}
              >
                <option value="delivery">Projet client</option>
                <option value="internal">Projet interne</option>
                <option value="transformation">Transformation</option>
                <option value="research">Recherche et développement</option>
                <option value="support">Support</option>
              </select>
            </label>
          </>
        )}
        {mode !== "performance" && (
          <label>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Responsable
            </span>
            <select
              value={values.manager_id}
              onChange={(event) => set("manager_id", event.target.value)}
              className={`${hrSelectClassName} mt-1 w-full`}
            >
              <option value="">Non renseigné</option>
              {data.employees.map((item) => (
                <option key={item.id} value={item.id}>
                  {person(item)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Date / début
          </span>
          <P6DateInput
            value={values.start_date}
            onValueChange={(value) => set("start_date", value)}
            className={`${hrInputClassName} mt-1 w-full`}
          />
        </label>
        {mode !== "performance" && (
          <label>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Fin / échéance
            </span>
            <P6DateInput
              value={values.end_date}
              onValueChange={(value) => set("end_date", value)}
              className={`${hrInputClassName} mt-1 w-full`}
            />
          </label>
        )}
        {mode !== "timeline" && <label>
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {mode === "portfolio"
              ? "Budget commandé (€)"
              : mode === "gantt"
                ? "Charge planifiée (h)"
                : "Avancement (%)"}
          </span>
          <input
            type="number"
            min={0}
            max={mode==='actions'||mode==='performance'?100:undefined}
            step="any"
            value={values.amount}
            readOnly={Boolean(mode === "portfolio" && row?.opportunity_id && row?.source_type === "opportunity")}
            onChange={(event) => set("amount", event.target.value)}
            className={`${hrInputClassName} mt-1 w-full`}
          />
        </label>}
        {mode === "actions" && (
          <>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Origine
              </span>
              <select
                value={values.origin}
                onChange={(event) => set("origin", event.target.value)}
                className={`${hrSelectClassName} mt-1 w-full`}
              >
                {[
                  "project",
                  "risk",
                  "nonconformity",
                  "audit",
                  "quality",
                  "customer",
                  "finance",
                  "management",
                  "generic",
                ].map((item) => (
                  <option key={item} value={item}>
                    {originLabel(item)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Référence origine
              </span>
              <input
                value={values.origin_reference}
                onChange={(event) =>
                  set("origin_reference", event.target.value)
                }
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Date replanifiée
              </span>
              <P6DateInput
                value={values.replanned_due_date}
                onValueChange={(value) => set("replanned_due_date", value)}
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Revue d’efficacité
              </span>
              <P6DateInput
                value={values.effectiveness_review_date}
                onValueChange={(value) => set("effectiveness_review_date", value)}
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label className="sm:col-span-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Résultat attendu
              </span>
              <input
                value={values.expected_result}
                onChange={(event) => set("expected_result", event.target.value)}
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label className="sm:col-span-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Impact métier
              </span>
              <input
                value={values.impact}
                onChange={(event) => set("impact", event.target.value)}
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label className="sm:col-span-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Cause racine
              </span>
              <input
                value={values.root_cause}
                onChange={(event) => set("root_cause", event.target.value)}
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
            <label className="sm:col-span-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Preuve de réalisation
              </span>
              <input
                value={values.proof_reference}
                onChange={(event) => set("proof_reference", event.target.value)}
                className={`${hrInputClassName} mt-1 w-full`}
              />
            </label>
          </>
        )}
        {mode === "actions" && (
          <ActionComplementFields values={values} set={set} />
        )}
        <label className="sm:col-span-2">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Description / commentaire exécutif
          </span>
          <textarea
            value={values.description}
            onChange={(event) => set("description", event.target.value)}
            className={goldenInputClassName + " mt-1 min-h-28"}
          />
        </label>
      </fieldset>
    {confirmation}</GoldenDrawer>
  );
}

function Alerts({ data, mode }: { data: ProjectData; mode: ProjectPageMode }) {
  const now = today();
  const [staleBefore] = useState(() =>
    new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10),
  );
  const lateTasks = data.tasks.filter(
    (row) =>
      !row.archived_at &&
      row.due_date &&
      row.due_date < now &&
      !["done", "cancelled", "archived"].includes(row.status),
  );
  const criticalRisks = data.risks.filter(
    (row) =>
      !row.archived_at &&
      number(
        row.inherent_score || number(row.probability) * number(row.impact),
      ) >= 12,
  );
  const lateActions = data.actions.filter(
    (row) =>
      !row.archived_at &&
      (row.replanned_due_date || row.due_date) < now &&
      !["done", "closed", "cancelled", "archived"].includes(row.status),
  );
  const lateDeliverables = data.deliverables.filter(
    (row) =>
      !row.archived_at &&
      (row.replanned_date || row.planned_date) < now &&
      !["accepted", "cancelled"].includes(row.status),
  );
  const baseItems = [
    {
      label: "Tâches en retard",
      count: lateTasks.length,
      impact: "Dérive délai, charge et engagements client.",
      action: "Recalculer le chemin critique et le reste à faire.",
    },
    {
      label: "Risques critiques",
      count: criticalRisks.length,
      impact: "Exposition forte sur CA, coût, délai ou qualité.",
      action: "Arbitrer la réponse, le responsable et le plan de réduction.",
    },
    {
      label: "Actions échues",
      count: lateActions.length,
      impact: "Décisions non exécutées et causes non traitées.",
      action: "Relancer, replanifier avec justification ou escalader.",
    },
    {
      label: "Livrables en retard",
      count: lateDeliverables.length,
      impact: "Dégradation OTD, facturation et satisfaction.",
      action: "Sécuriser acceptation, preuve et nouvelle prévision.",
    },
  ];
  const items =
    mode === "actions"
      ? [
          {
            label: "Actions en retard",
            count: lateActions.length,
            impact: "Stock ancien, décision non exécutée et cause non traitée.",
            action:
              "Relancer le responsable, justifier toute replanification et escalader les priorités hautes.",
          },
          {
            label: "Sans responsable",
            count: data.actions.filter(
              (row) =>
                !row.archived_at && !row.owner_employee_id && !row.owner_name,
            ).length,
            impact:
              "Aucune responsabilité opposable ni délai de traitement fiable.",
            action:
              "Affecter un responsable et un suppléant avant validation de l’action.",
          },
          {
            label: "Efficacité non évaluée",
            count: data.actions.filter(
              (row) =>
                ["done", "closed", "completed"].includes(row.status) &&
                !row.effectiveness_status,
            ).length,
            impact: "Clôture administrative sans preuve de résolution durable.",
            action:
              "Planifier une revue différée et documenter preuve, résultat et récidive.",
          },
          {
            label: "Clôtures sans preuve",
            count: data.actions.filter(
              (row) =>
                ["done", "closed", "completed"].includes(row.status) &&
                !row.evidence_url &&
                !row.proof_reference,
            ).length,
            impact:
              "Traçabilité ISO 9001 et robustesse de clôture insuffisantes.",
            action:
              "Exiger une preuve et la validation de clôture avant passage au statut clos.",
          },
        ]
      : mode === "performance"
        ? [
            {
              label: "CPI inférieur à 1",
              count: data.financials.filter(
                (row) => number(row.cpi) > 0 && number(row.cpi) < 1,
              ).length,
              impact: "Le coût réel dépasse la valeur du travail acquis.",
              action:
                "Réestimer le reste à faire, analyser les causes et sécuriser la marge à terminaison.",
            },
            {
              label: "SPI inférieur à 1",
              count: data.financials.filter(
                (row) => number(row.spi) > 0 && number(row.spi) < 1,
              ).length,
              impact: "Retard de production par rapport à la valeur planifiée.",
              action:
                "Recalculer le chemin critique et arbitrer charge, périmètre ou échéance.",
            },
            {
              label: "Satisfaction faible",
              count: data.satisfaction.filter(
                (row) => number(row.overall_score) * 20 < 60,
              ).length,
              impact:
                "Risque de réclamation, non-renouvellement ou dégradation de la relation client.",
              action:
                "Analyser le critère dégradé et convenir d’un plan d’amélioration avec le client.",
            },
            {
              label: "Reporting peu fiable",
              count: data.health.filter(
                (row) =>
                  number(
                    row.data_reliability_score ||
                      row.reporting_reliability_percent,
                  ) > 0 &&
                  number(
                    row.data_reliability_score ||
                      row.reporting_reliability_percent,
                  ) < 70,
              ).length,
              impact:
                "Décision managériale prise sur une donnée incomplète ou obsolète.",
              action:
                "Compléter les sources, justifier les écarts et faire valider le snapshot mensuel.",
            },
          ]
        : mode === "timeline" || mode === "gantt"
          ? [
              {
                label: "Échéances en retard",
                count: lateTasks.length,
                impact:
                  "Dérive de la trajectoire portefeuille et conflits de jalons.",
                action:
                  "Recalculer dépendances, marge totale et date de fin prévisionnelle.",
              },
              {
                label: "Jalons critiques dépassés",
                count: data.milestones.filter(
                  (row) =>
                    !row.archived_at &&
                    row.critical &&
                    (row.forecast_date || row.planned_date) < now &&
                    !row.actual_date,
                ).length,
                impact: "Engagement contractuel ou décisionnel non tenu.",
                action:
                  "Escalader au chef de projet et tracer une nouvelle date avec justification.",
              },
              {
                label: "Projets bloqués",
                count: data.projects.filter(
                  (row) => !row.archived_at && row.status === "blocked",
                ).length,
                impact:
                  "Absence de progression malgré la consommation de capacité.",
                action:
                  "Identifier le verrou, son propriétaire et la décision d’arbitrage attendue.",
              },
              {
                label: "Planning non actualisé",
                count: data.projects.filter(
                  (row) =>
                    !row.archived_at &&
                    row.updated_at &&
                    String(row.updated_at).slice(0, 10) < staleBefore,
                ).length,
                impact:
                  "Dates et avancement insuffisamment fiables pour une revue portefeuille.",
                action:
                  "Mettre à jour tâches, reste à faire, dépendances et prévision de fin.",
              },
            ]
          : baseItems;
  return (
    <ProjectAlertsPanel
      items={items}
      title="Alertes qualité"
      description="Synthèse, alertes, recommandations et contrôles opérationnels issus des données réelles du portefeuille."
    />
  );
}

export function Summary({ projects }: { projects: AnyRow[] }) {
  const columns: Column[] = [
    { label: "N° projet", value: (row) => row.code },
    { label: "Intitulé", value: (row) => row.name },
    { label: "Client", value: (row) => row.client_name },
    { label: "Chef de projet", value: (row) => row.manager_name },
    { label: "Avancement", value: (row) => percent(row.progress_percent) },
    {
      label: "Santé",
      value: (row) => (
        <HrStatusBadge
          status={badgeStatus(row.health_status)}
          label={statusLabel(row.health_status)}
        />
      ),
    },
    { label: "Budget commandé", value: (row) => money(row.ordered_budget) },
    { label: "Consommé", value: (row) => money(row.consumed_budget) },
    { label: "Restant", value: (row) => money(row.remaining_budget) },
    { label: "SPI", value: (row) => measuredIndex(row.spi,row.planned_value)===null?'Non calculable':formatP6Number(Number(row.spi), {precision:2}) },
    { label: "CPI", value: (row) => measuredIndex(row.cpi,row.actual_cost_total)===null?'Non calculable':formatP6Number(Number(row.cpi), {precision:2}) },
    {
      label: "Satisfaction",
      value: (row) =>
        row.satisfaction_score == null
          ? "—"
          : `${formatP6Number(number(row.satisfaction_score), {precision:1})}/5`,
    },
    { label: "TACE", value: (row) => percent(row.tace) },
    { label: "Risques critiques", value: (row) => row.critical_risks },
    { label: "Livrables en retard", value: (row) => row.late_deliverables },
  ];
  const tableColumns: GoldenColumn<AnyRow>[] = columns.map((item, index) => ({
    key: `summary-${index}`,
    label: item.label,
    value: (row) => String(item.value(row) ?? ""),
    render: item.value,
    sortable: item.label !== "Santé",
  }));
  return (
    <P6DataTable
      label="Synthèse exécutive"
      rows={projects}
      columns={tableColumns}
      canExport={false}
      minWidthClassName="min-w-max"
      emptyDescription="Aucun projet disponible pour la synthèse exécutive."
    />
  );
}

export function Audit({ rows }: { rows: AnyRow[] }) {
  const columns: GoldenColumn<AnyRow>[] = [
    {
      key: "date",
      label: "Date",
      value: (row) => row.created_at || "",
      render: (row) =>
        row.created_at
          ? new Intl.DateTimeFormat("fr-FR", {
              dateStyle: "short",
              timeStyle: "short",
            }).format(new Date(row.created_at))
          : "—",
    },
    {
      key: "project",
      label: "Projet",
      value: (row) => row.project_id || "Transverse",
    },
    { key: "entity", label: "Objet", value: (row) => projectValueLabel(row.entity_table) },
    { key: "action", label: "Action", value: (row) => row.action },
    {
      key: "actor",
      label: "Utilisateur",
      value: (row) => row.actor_user_id || "Système",
    },
    {
      key: "context",
      label: "Contexte",
      value: (row) => row.business_context || "—",
    },
  ];
  return (
    <P6DataTable
      label="Historique et audit"
      rows={rows}
      columns={columns}
      canExport={false}
      minWidthClassName="min-w-full"
      emptyDescription="Aucun événement d’audit disponible."
    />
  );
}


export default function ProjectManagementPage({
  params,
  mode,
  initialProjectId,
  canExport = false,
  canManage = false,
  canArchive = false,
  qualityContext = false,
  qualityCreateAuthority = "denied",
}: {
  params: Promise<PageParams>;
  mode: ProjectPageMode;
  initialProjectId?: string;
  canExport?: boolean;
  canManage?: boolean;
  canArchive?: boolean;
  qualityContext?: boolean;
  qualityCreateAuthority?: "allowed"|"denied"|"unavailable";
}) {
  const { orgId } = use(params);
  const tenant=useP6Tenant();
  const english=useP6SelectorLanguage()==='EN';
  const qualityActions=qualityContext&&mode==="actions";
  const canCreate=qualityActions?qualityCreateAuthority==="allowed":canManage||mode==="portfolio";
  const [pdfScopes, setPdfScopes] = useState<ProjectPdfScopes>({});
  const [activityOpen, setActivityOpen] = useState(true);
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const page = mode === "timeline" && english ? {...config.timeline,title:"Project timeline",
    subtitle:"Track projects, milestones and key dates together, then open the authorized source.",entity:"milestone"} : config[mode];
  const planningWorkspace = readPlanningWorkspace(searchParams,initialProjectId);
  const actionDefaults=useMemo(()=>({view:'pilotage',...readPlanningWorkspace(new URLSearchParams(),initialProjectId).filters}),[initialProjectId]);
  const [actionContext,updateActionContext]=useWorkspaceQuery(actionDefaults,actionContextAliases);
  const {view:actionView,...actionFilters}=actionContext;
  const actionTab:TabKey=(['pilotage','projectSummary','analyses','alerts'] as const).find(view=>view===actionView&&(view!=='projectSummary'||mode==='actions'))??'pilotage';
  const tab:TabKey = mode === 'gantt' ? planningWorkspace.view : actionTab;
  const filters = mode === 'gantt' ? planningWorkspace.filters : actionFilters;
  function replacePlanningContext(change:Parameters<typeof planningWorkspaceQuery>[1]){
    // This dataset is already loaded: native History synchronizes useSearchParams
    // without a server round trip, and reads the latest URL for rapid edits/reset.
    const current = new URLSearchParams(window.location.search);
    window.history.replaceState(null,'',`${pathname}?${planningWorkspaceQuery(current,change)}${window.location.hash}`);
  }
  function setTab(next:TabKey){
    if(mode==='gantt')replacePlanningContext({view:next as PlanningWorkspaceView});
    else updateActionContext({view:next});
  }
  function changeFilter(key:string,value:string){
    if(mode==='gantt')replacePlanningContext({filter:{key:key as PlanningFilterKey,value}});
    else updateActionContext({[key]:value});
  }
  const selectedRecordId=readProjectRecordSelection(searchParams);
  function setSelected(row:AnyRow|null,dependencyFrom=''){
    const current=new URLSearchParams(window.location.search);
    const query=projectRecordSelectionQuery(current,row?String(row.id):'',dependencyFrom);
    window.history.replaceState(null,'',`${pathname}${query?`?${query}`:''}${window.location.hash}`);
  }
  const [performanceDetails, setPerformanceDetails] = useState<AnyRow | null>(
    null,
  );
  const [editing, setEditing] = useState<AnyRow | null | undefined>(
    mode === "portfolio" &&
      searchParams.get("create") === "project"
      ? null
      : undefined,
  );
  const [taskEditing, setTaskEditing] = useState<AnyRow | null>(null);
  const query = useQuery({
    queryKey: ["project-management-v2", orgId],
    queryFn: () => loadProjectData(orgId),
  });
  const deliverySources=useDeliveryMetricSources(orgId,query.data?.deliverables??[],mode==='portfolio'||mode==='performance');
  const editIntent = mode === "portfolio" ? searchParams.get("edit") : null;
  const [consumedEditIntent, setConsumedEditIntent] = useState<string | null>(
    null,
  );
  if (
    canManage &&
    editIntent &&
    query.data &&
    consumedEditIntent !== editIntent
  ) {
    setConsumedEditIntent(editIntent);
    const target = query.data.projects.find(
      (row: AnyRow) => row.id === editIntent,
    );
    if (target) setEditing(target);
  }
  const refresh = () =>
    void queryClient.invalidateQueries({
      queryKey: ["project-management-v2", orgId],
    });
  const archive = useMutation({
    mutationFn: async ({ row, restore }: { row: AnyRow; restore: boolean }) => {
      if (!canArchive) throw new Error("Action non autorisée.");
      const table =
        mode === "portfolio"
          ? "project_projects"
          : mode === "timeline"
            ? "project_milestones"
            : mode === "gantt"
              ? "project_tasks"
              : mode === "actions"
                ? "project_actions"
                : "project_health_snapshots";
      await mutateProjectRecord({
        orgId: String(row.organization_id),
        projectId: String(mode === "portfolio" ? row.id : row.project_id),
        recordId: String(row.id),
        table,
        operation: restore ? "reactivate" : "archive",
        statusMode: "management",
      });
    },
    onSuccess: refresh,
  });
  if (query.isLoading||deliverySources.isFetching&&!deliverySources.data)
    return (
      <GoldenPanel as="div" className="p-6 text-sm font-semibold text-slate-500">
        Chargement du module Projets…
      </GoldenPanel>
    );
  if(query.error instanceof ProjectPlanningTasksUnavailable)
    return <P6EmptyState title={english?'Project tasks unavailable':'Tâches projet indisponibles'}
      description={english?'The task register could not be read completely. Reload it before reviewing schedules or workload totals.':'Le registre des tâches n’a pas pu être lu intégralement. Rechargez-le avant de consulter le planning ou les totaux de charge.'}
      action={<P6Button onClick={()=>void query.refetch()} disabled={query.isFetching}>{english?'Retry':'Réessayer'}</P6Button>}/>;
  if (query.error || !query.data)
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-semibold text-rose-700">
        Impossible de charger {page.title} :{" "}
        {query.error instanceof Error ? query.error.message : "erreur inconnue"}
      </div>
    );
  const data = query.data;
  const enriched = enrich(data,{asOf:today(),sources:deliverySources.isError?[]:deliverySources.data?.sources??[]});
  const rawRows = rowsForMode(mode, enriched)
    .slice()
    .sort((a, b) => {
      if (mode === "timeline")
        return String(a.forecast_date || a.planned_date || "").localeCompare(
          String(b.forecast_date || b.planned_date || ""),
        );
      return String(a.code || a.project_code || "").localeCompare(
        String(b.code || b.project_code || ""),
        "fr",
        { numeric: true },
      );
    });
  const projectMap = new Map<string, AnyRow>(
    enriched.projects.map((row) => [String(row.id), row]),
  );
  const rows = rawRows.filter((row) => {
    const parent =
      mode === "portfolio" || mode === "performance"
        ? row
        : projectMap.get(row.project_id) || {};
    const haystack = [
      rowTitle(mode, row),
      row.description,
      row.title,
      row.owner_name,
      parent.client_name,
      parent.manager_name,
      parent.program_name,
      mode==='timeline'?timelineProjectSearchText(parent):'',
    ]
      .join(" ")
      .toLowerCase();
    const rowStatus = row.archived_at
      ? "archived"
      : mode === "performance"
        ? row.health_status
        : row.status;
    return (
      (!filters.search.trim() ||
        haystack.includes(filters.search.trim().toLowerCase())) &&
      (mode==='actions'?actionFilterMatches('action_status',rowStatus,filters.status):(filters.status === "all" || rowStatus === filters.status)) &&
      (filters.project === "all" ||
        row.id === filters.project ||
        row.project_id === filters.project) &&
      (filters.client === "all" || projectClientFilterKey(parent) === filters.client) &&
      (filters.manager === "all" ||
        parent.project_manager_employee_id === filters.manager ||
        row.owner_employee_id === filters.manager ||
        row.assignee_employee_id === filters.manager) &&
      (mode==='actions'?actionFilterMatches('action_priority',row.priority,filters.priority):(filters.priority === "all" || row.priority === filters.priority)) &&
      (filters.origin === "all" || mode==='actions'&&actionFilterMatches('action_origin',row.origin_type,filters.origin) ||
        row.origin_type === filters.origin ||
        row.action_type === filters.origin) &&
      (filters.effectiveness === "all" ||
        (filters.effectiveness === "not_reviewed"
          ? !row.effectiveness_status
          : row.effectiveness_status === filters.effectiveness)) &&
      (mode==='timeline'?timelineMilestoneMatches(row,filters):(
        (!filters.start||String(row.end_date||row.replanned_due_date||row.due_date||row.forecast_date||'')>=filters.start) &&
        (!filters.end||String(row.start_date||row.opened_at||row.planned_date||row.snapshot_date||'')<=filters.end) &&
        (filters.critical==='all'||Boolean(row.is_critical)===(filters.critical==='yes'))
      )) &&
      (filters.risk === "all" ||
        (filters.risk === "yes"
          ? ["high", "critical"].includes(row.priority)
          : !["high", "critical"].includes(row.priority)))
    );
  });
  const selected=resolveProjectRecordSelection(rows,selectedRecordId);
  const timelineEditingAllowed=Boolean(canManage&&!tenant.loading&&!tenant.switching&&!tenant.error&&
    tenant.active?.id===data.organization.id&&(tenant.active?.id===orgId||tenant.active?.slug===orgId)&&tenant.allowedModules.includes('projects'));
  const timelineEditProject=mode==='timeline'&&editing&&editing.organization_id===data.organization.id&&editing.archived_at===null
    ?projectMap.get(String(editing.project_id)):undefined;
  const acceptVerifiedTimelineMilestone=(stored:Record<string,unknown>)=>{
    if(!timelineEditingAllowed||!editing||stored.id!==editing.id||stored.project_id!==editing.project_id||
     stored.organization_id!==data.organization.id||stored.archived_at!==null)return;
    queryClient.setQueryData<ProjectData>(['project-management-v2',orgId],current=>current&&({
      ...current,milestones:current.milestones.map(item=>item.id===stored.id&&item.project_id===stored.project_id?stored:item),
    }));
    setSelected(stored);
  };
  const canEditTask=canManage&&data.dependenciesAvailable;
  const planningDependencies=data.dependenciesAvailable?data.dependencies:null;
  const planningNetworks=tab==='critical'?projectPlanningNetworks(rows,planningDependencies,rawRows):[];
  const planningNetworkByProject=new Map(planningNetworks.map(item=>[item.key,item]));
  const selectedPlanningNetwork=selected?planningNetworkByProject.get(String(selected.project_id))?.network:undefined;
  const dependencyTargets=projectRecordDependencies(selected,rows,selectedPlanningNetwork,data.organization.id);
  const dependencyReturn=dependencyTargets.get(readProjectRecordDependencyFrom(searchParams));
  const visibleProjectIds = new Set(
    rows.map((row) =>
      String(mode === "portfolio" || mode === "performance" ? row.id : row.project_id),
    ),
  );
  const projectScope = mode === "timeline"
    ? enriched.projects.filter(row=>timelineProjectMatches(row,filters,projectClientFilterKey(row),visibleProjectIds))
    : enriched.projects.filter((row) =>
        visibleProjectIds.has(String(row.id)),
      );
  const totalBudget = projectScope.reduce(
    (sum, row) => sum + number(row.ordered_budget),
    0,
  );
  const consumed = projectScope.length&&projectScope.every(row=>p6MeasuredNumber(row.consumed_budget)!==null)
    ? p6SumMeasuredNumbers(projectScope.map(row=>row.consumed_budget))
    : null;
  const late = data.tasks.filter(
    (row) =>
      !row.archived_at &&
      row.due_date < today() &&
      !["done", "cancelled", "archived"].includes(row.status),
  ).length;
  const critical = data.risks.filter(
    (row) =>
      !row.archived_at &&
      number(
        row.inherent_score || number(row.probability) * number(row.impact),
      ) >= 12,
  ).length;
  const columns = columnsFor(mode, (row) =>
    row.source_id
      ? router.push(
          `/${encodeURIComponent(orgId)}/avant-vente/${row.source_id}`,
        )
      : router.push(`/${encodeURIComponent(orgId)}/avant-vente`),
  );
  const openRow = (row: AnyRow) => {
    if(mode!=='portfolio'){setSelected(row);return;}
    const href=projectDetailFromPortfolioHref(orgId,String(row.id),searchParams);
    if(href)router.push(href);
  };
  const analyticsData = {
    projects: projectScope,
    tasks: data.tasks,
    milestones: data.milestones,
    actions: data.actions,
    health: data.health,
    deliverables: data.deliverables,
    risks: data.risks,
    nonconformities: data.nonconformities,
    financials: data.financials,
    satisfaction: data.satisfaction,
    assignments: [...data.staffingAssignments, ...data.taskAssignments],
    employees: data.employees,
  };
  const tabs: Array<{
    key: TabKey;
    label: string;
    icon: LucideIcon;
    active: string;
  }> =
    mode === "gantt"
      ? [
          {
            key: "wbs",
            label: "WBS",
            icon: Network,
            active:
              "border border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/55 dark:text-indigo-200",
          },
          {
            key: "gantt",
            label: "Gantt",
            icon: CalendarDays,
            active:
              "border border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/55 dark:text-indigo-200",
          },
          {
            key: "critical",
            label: english?"Critical path":"Chemin critique",
            icon: GitBranch,
            active:
              "border border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/55 dark:text-indigo-200",
          },
          {
            key: "alerts",
            label: english?"Alerts":"Alertes",
            icon: AlertTriangle,
            active:
              "border border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/55 dark:text-indigo-200",
          },
        ]
      : mode === "actions"
        ? [
            {
              key: "pilotage",
              label: "Pilotage",
              icon: ListChecks,
              active:
                "border border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/55 dark:text-indigo-200",
            },
            {
              key: "projectSummary",
              label: "Synthèse par projet",
              icon: FolderKanban,
              active:
                "border border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/55 dark:text-indigo-200",
            },
            {
              key: "analyses",
              label: "Analyse",
              icon: BarChart3,
              active:
                "border border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/55 dark:text-indigo-200",
            },
            {
              key: "alerts",
              label: "Alertes",
              icon: AlertTriangle,
              active:
                "border border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/55 dark:text-indigo-200",
            },
          ]
        : [
            {
              key: "pilotage",
              label: "Pilotage",
              icon: page.icon,
              active:
                "border border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/55 dark:text-indigo-200",
            },
            {
              key: "analyses",
              label: "Analyse",
              icon: BarChart3,
              active:
                "border border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/55 dark:text-indigo-200",
            },
            {
              key: "alerts",
              label: "Alertes",
              icon: AlertTriangle,
              active:
                "border border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/55 dark:text-indigo-200",
            },
          ];
  const portfolioPdf = mode === "portfolio" && tab === "pilotage" && pdfScopes.main?.table.rows.length
    ? {
        title: page.title,
        subtitle: "Rapport du périmètre et des filtres du portefeuille",
        context: String(data.organization.name || orgId),
        filters: { ...filters, ...Object.fromEntries(Object.entries(pdfScopes.main.filters).filter(([, values]) => values.length)) },
        kpis: [{ label: "Projets du périmètre", value: pdfScopes.main.table.rows.length }],
        tables: [pdfScopes.main.table],
      }
    : null;
  return (
    <ProjectPdfScopeContext.Provider value={setPdfScopes}><P6PageShell className="project-module" composition={{
      header: <P6PageHeader
        title={page.title}
        subtitle={qualityContext ? "Suivre les actions Qualité, leurs échéances et leur efficacité." : page.subtitle}
          helpAction={<> {qualityContext ? null : mode === "actions" ? (<PageHelp
                title="Actions transversales"
                content={{
                  objective:
                    "Piloter une action unique en conservant son origine métier, son responsable, son échéance et sa preuve.",
                  audience: [
                    "Managers",
                    "Qualité et risques",
                    "Chefs de projet",
                    "Direction",
                  ],
                  whenToUse: [
                    "Après une décision, un risque, un audit ou une non-conformité",
                    "Pour suivre une action sans la dupliquer dans plusieurs modules",
                    "Pour contrôler retard, preuve et efficacité",
                  ],
                  requiredInputs: [
                    "Origine et référence source",
                    "Responsable, priorité et échéance",
                    "Résultat attendu et preuve de réalisation",
                  ],
                  whyItMatters:
                    "La traçabilité de l’origine évite les doubles saisies et permet de vérifier pourquoi une action existe et si elle a réellement produit l’effet attendu.",
                  howToRead: [
                    "Les KPI résument volume, ouvert, retard et priorité",
                    "Les filtres pilotent la même population dans cartes, tableaux et analyses",
                    "Le détail conserve le lien vers l’objet source",
                  ],
                  howToAnalyze: [
                    "Prioriser les actions hautes ou en retard",
                    "Contrôler les actions Qualité sans preuve",
                    "Comparer responsable, échéance initiale et replanifiée",
                  ],
                  recommendedActions: [
                    "Renseigner une cause et un résultat attendu",
                    "Joindre une preuve avant clôture",
                    "Planifier un contrôle d’efficacité lorsque pertinent",
                  ],
                  commonMistakes: [
                    "Transformer une action en copie de tâche Projet",
                    "Clôturer sans preuve",
                    "Perdre la référence de l’audit, du risque ou de la décision",
                  ],
                  practicalExample:
                    "Une non-conformité fournisseur crée une action corrective liée à sa référence ; la page suit le responsable, l’échéance, la preuve puis l’efficacité.",
                  crossModuleLinks: [
                    {
                      label: "Qualité",
                      href: `/${encodeURIComponent(orgId)}/qualite`,
                    },
                    {
                      label: "Projets",
                      href: `/${encodeURIComponent(orgId)}/projects`,
                    },
                  ],
                }}
              />) : (<PageHelp
                title={page.title}
                content={{
                  objective: mode === "portfolio"
                    ? "Arbitrer les projets autorisés à partir des engagements, délais, coûts, ressources, risques et résultats réels."
                    : page.subtitle,
                  audience: [
                    "Direction",
                    "PMO",
                    "Chefs de projet",
                    "Finance et staffing",
                  ],
                  whenToUse: mode === "portfolio" ? [
                    "En revue de portefeuille",
                    "Avant un arbitrage de budget ou de capacité",
                    "Pour ouvrir le cockpit détaillé d’un projet habilité",
                  ] : ["Pour consulter cette vue des projets autorisés", "Pour analyser le périmètre sélectionné avant un arbitrage"],
                  requiredInputs: [
                    "Projet et organisation propriétaire",
                    "Baseline, budget, responsable et dates",
                    "Avancement, risques et données de charge",
                  ],
                  whyItMatters: mode === "portfolio"
                    ? "Le portefeuille donne une lecture synthétique ; le détail reste protégé par session, membership, grant de lecture et propriété tenant."
                    : "Le périmètre sélectionné doit rester cohérent entre les représentations ; les actions restent soumises aux droits existants et à l’état métier.",
                  howToRead: [
                    "Les KPI reflètent le périmètre filtré",
                    "Les contrôles disponibles dépendent de la vue et des droits",
                    "Un refus d’accès indique le code serveur sans contourner le guard",
                  ],
                  howToAnalyze: [
                    "Comparer budget restant et avancement",
                    "Prioriser retards et risques critiques",
                    "Vérifier charge et capacité avant replanification",
                  ],
                  recommendedActions: [
                    "Ouvrir le détail pour confirmer la cause d’une alerte",
                    "Tracer chaque arbitrage",
                    "Conserver la baseline et la preuve du changement",
                  ],
                  commonMistakes: [
                    "Déduire l’accès du seul affichage de la carte",
                    "Mesurer l’avancement par le temps écoulé",
                    "Réduire un risque à sa seule couleur",
                  ],
                  practicalExample:
                    "Un projet visible dans le portefeuille ne s’ouvre que si un grant projects/portefeuille projets/view actif couvre l’utilisateur et le tenant.",
                }}
              />)}
{qualityContext && <PageTutorial
              compact
              title="Aide · Actions transversales"
              description="Une action conserve son origine, son responsable, son échéance et les preuves associées."
              steps={[
                {title:"Cibler",description:"Ouvrir le périmètre Qualité pour filtrer par projet, responsable ou statut."},
                {title:"Prioriser",description:"Utiliser les KPI et la vue Retards pour repérer les actions urgentes."},
                {title:"Vérifier",description:"Consulter l’action et ses preuves avant de confirmer son efficacité."},
              ]}
            />} </>} actions={portfolioPdf && <OnepilotPdfButton disabled={!canExport} fileName="onepilot_portefeuille_projets" config={portfolioPdf} />} primaryAction={
          <>

            {(canCreate || qualityActions) && (
              <P6Button variant="primary" disabled={!canCreate} disabledReason={qualityCreateAuthority==="unavailable"?"La vérification des droits Qualité est indisponible.":"Le droit d’écriture Qualité est requis."} onClick={() => setEditing(null)}>
                <Plus className="h-4 w-4" />
                {mode === "gantt"
                  ? "Nouvelles tâches"
                  : mode === "performance"
                    ? "Satisfaction client"
                    : mode === "actions"
                      ? "Créer une action"
                      : `Nouveau ${page.entity}`}
              </P6Button>
            )}
          </>
        }
      />,
      form: (editing===null?canCreate:canManage) &&
        editing !== undefined &&
        (mode === "gantt" ? (
          <BulkTaskForm
            organizationId={data.organization.id}
            projects={projectCreationChoices(enriched.projects).map(project=>({id:String(project.id),code:String(project.code),name:String(project.name)}))}
            employees={data.employees}
            tasks={data.tasks}
            onClose={() => setEditing(undefined)}
            onSaved={refresh}
          />
        ) : mode === "performance" ? (
          <SatisfactionForm
            organizationId={data.organization.id}
            projects={projectScope}
            row={editing}
            onClose={() => setEditing(undefined)}
            onSaved={refresh}
          />
        ) : mode === "actions" ? (
          <CanonicalQualityContextForm orgId={orgId} table="project_actions" row={editing??(filters.project!=="all"?{project_id:filters.project}:{})} projects={projectCreationChoices(enriched.projects).map(project=>({id:String(project.id),code:String(project.code),name:String(project.name)}))} onClose={()=>setEditing(undefined)} onSaved={refresh}/>
        ) : mode==='timeline'&&editing ? (
          timelineEditProject&&<ProjectEntityForm key={String(editing.id)} table="project_milestones" row={editing}
            organizationId={data.organization.id} projectId={String(timelineEditProject.id)}
            projectWindow={{start_date:timelineEditProject.start_date,end_date:timelineEditProject.end_date}}
            canSave={timelineEditingAllowed} onClose={()=>setEditing(undefined)} onSaved={refresh}
            onVerifiedMilestone={acceptVerifiedTimelineMilestone}/>
        ) : (
          <Form
            canSave={canManage}
            mode={mode}
            data={data}
            row={editing}
            initialProjectId={filters.project}
            onClose={() => setEditing(undefined)}
            onSaved={refresh}
          />
        )),
      kpis: mode === "actions" ? (
        <P6KpiGroup>
          <HrMetricCard
            icon={ListChecks}
            label="Nombre d’actions"
            meaning="volume"
            value={rows.length}
            description="Actions du périmètre filtré."
            accent="indigo"
          />
          <HrMetricCard
            icon={Clock3}
            label="Actions ouvertes"
            meaning="open_actions"
            value={
              rows.filter(
                (row) =>
                  qualityActionIsOpen(row),
              ).length
            }
            description="À démarrer, en cours ou en vérification."
            accent="slate"
          />
          <HrMetricCard
            icon={AlertTriangle}
            label="Actions en retard"
            meaning="overdue"
            value={
              rows.filter(
                (row) =>
                  qualityActionIsOpen(row) && Boolean(qualityActionDueDate(row)) &&
                  qualityActionDueDate(row)! < today(),
              ).length
            }
            description="Échéances dépassées à arbitrer."
            accent="amber"
          />
          <HrMetricCard
            icon={ShieldAlert}
            label="Priorité haute"
            meaning="critical"
            tone={rows.some(row=>row.priority==='critical'&&qualityActionIsOpen(row))?'danger':rows.some(row=>row.priority==='high'&&qualityActionIsOpen(row))?'warning':'neutral'}
            value={
              rows.filter(
                (row) =>
                  ["high", "critical"].includes(row.priority) &&
                  qualityActionIsOpen(row),
              ).length
            }
            description="Actions hautes ou critiques à sécuriser."
            accent="rose"
          />
        </P6KpiGroup>
      ) : mode === "performance" ? (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <HrMetricCard
            icon={Activity}
            label="TACE moyen"
            value="Non disponible"
            description="Consultez un projet sélectionné pour ses heures approuvées et sa capacité canonique ; aucune moyenne de ratios n’est présumée."
            accent="indigo"
          />
          <HrMetricCard
            icon={CheckCircle2}
            label="Satisfaction moyenne"
            value={projectScope.length&&projectScope.every(row=>p6MeasuredNumber(row.satisfaction_score)!==null)?`${Math.round(projectScope.reduce((sum,row)=>sum+Number(row.satisfaction_score)*20,0)/projectScope.length)}/100`:'Non évaluée'}
            description="Note mensuelle moyenne issue des cinq critères clients."
            accent={projectScope.length&&projectScope.every(row=>p6MeasuredNumber(row.satisfaction_score)!==null)?'emerald':'slate'}
          />
          <HrMetricCard
            icon={ShieldAlert}
            label="Projets à risque"
            value={
              projectScope.filter(
                (row) =>
                  ["amber", "red"].includes(row.health_status) ||
                  row.critical_risks > 0,
              ).length
            }
            description="Projets à surveiller ou critiques selon le score de santé."
            accent="amber"
          />
          <HrMetricCard
            icon={AlertTriangle}
            label="Actions en retard"
            value={
              data.actions.filter(
                (row) =>
                  !row.archived_at &&
                  (row.replanned_due_date || row.due_date) < today() &&
                  !["done", "closed", "cancelled"].includes(row.status),
              ).length
            }
            description="Actions échues nécessitant arbitrage ou escalade."
            accent="rose"
          />
        </section>
      ) : mode === "gantt" ? (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <HrMetricCard
            icon={FolderKanban}
            label="Projets actifs"
            value={
              projectScope.filter((row) =>
                ["planned", "active"].includes(row.status),
              ).length
            }
            description="Projets ouverts ou en cours avec une planification exploitable."
            accent="indigo"
          />
          <HrMetricCard
            icon={ListChecks}
            label="Nombre de tâches"
            value={rows.length}
            description="Tâches et jalons présents dans le périmètre sélectionné."
            accent="emerald"
          />
          <HrMetricCard
            icon={Target}
            label="Avancement"
            value={percent(
              rows.length
                ? rows.reduce(
                    (sum, row) => sum + number(row.progress_percent),
                    0,
                  ) / rows.length
                : 0,
            )}
            description="Avancement physique moyen des tâches filtrées."
            accent="amber"
          />
          <HrMetricCard
            icon={AlertTriangle}
            label="Risques"
            value={critical}
            description="Risques critiques et tâches sensibles à traiter."
            accent="rose"
          />
        </section>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <HrMetricCard
            icon={FolderKanban}
            label="Projets actifs"
            value={
              projectScope.filter((row) =>
                ["planned", "active"].includes(row.status),
              ).length
            }
            description="Projets ouverts, planifiés ou en cours dans le périmètre."
            accent="indigo"
          />
          <HrMetricCard
            icon={CircleDollarSign}
            label="Budget restant"
            value={consumed===null?money(null):money(totalBudget-consumed)}
            description={`${money(totalBudget)} commandés et ${money(consumed)} consommés.`}
            accent="emerald"
          />
          <HrMetricCard
            icon={Target}
            label="Avancement moyen"
            value={percent(
              projectScope.length
                ? projectScope.reduce(
                    (sum, row) => sum + number(row.progress_percent),
                    0,
                  ) / projectScope.length
                : 0,
            )}
            description="Avancement physique pondéré du travail réellement achevé."
            accent="amber"
          />
          <HrMetricCard
            icon={AlertTriangle}
            label="Points critiques"
            value={late + critical}
            description={`${late} tâche(s) en retard et ${critical} risque(s) critique(s).`}
            accent="rose"
          />
        </section>
      ),
      scope: <Filters
        title={qualityContext ? "Périmètre Qualité" : undefined}
        mode={mode}
        data={data}
        values={filters}
        onChange={changeFilter}
        count={rows.length}
        total={rawRows.length}
      />,
      selector: <>
      {mode === "actions" && <P6WorkflowSelector label={qualityContext ? "Vue Qualité" : "Vue des actions"} items={tabs.map(item => ({key:item.key,label:item.key==="pilotage"?"Plan d’actions":item.key==="analyses"?"Analyses":item.key==="alerts"?"Retards":item.label}))} value={tab} onChange={setTab} />}
      {mode === "gantt" && <P6WorkflowSelector label={english?"Planning view":"Vue Projet"} items={tabs} value={tab} onChange={setTab} />}
      {mode !== "actions" && mode !== "gantt" && <GoldenControlRow
        left={
          <P6WorkflowSelector items={tabs.map(item => ({...item,label:item.key==="pilotage"?"Synthèse":item.key==="analyses"?"Analyses":item.label}))} value={tab} onChange={setTab} label="Section du workflow" description={page.title} />
        }
      />}
      </>,
    }}>
      {tab === "pilotage" && (
        <div className="space-y-5">
          {mode === "timeline" ? (
            <HrSectionCard
              icon={Route}
              title={english?"Portfolio timeline":"Timeline décisionnelle"}
              description={english?"Review projects and key milestones, with progress, delays, revised dates and links to project records.":"Trajectoire commune des projets et jalons majeurs, avec avancement, retards, criticité, replanifications et accès au cockpit projet."}
            >
              <ProjectTimelineBoard
                projects={projectScope}
                milestones={rows}
                onOpenMilestone={openRow}
                onOpenProject={(row) =>
                  router.push(
                    `/${encodeURIComponent(orgId)}/projects/${row.id}`,
                  )
                }
              />
            </HrSectionCard>
          ) : mode === "actions" ? (
<DataTable
                  canExport={canExport}
                  mode={mode}
                  rows={rows}
                  columns={columns}
                  canManage={canManage}
                  canArchive={canArchive}
                  onView={openRow}
                  onEdit={setEditing}
                  onArchive={(row) => archive.mutate({ row, restore: false })}
                  onRestore={(row) => archive.mutate({ row, restore: true })}
                renderCard={(row) => <ProjectCard data={data} mode={mode} row={row} canManage={canManage} canArchive={canArchive} onView={() => openRow(row)} onEdit={() => setEditing(row)} onArchive={() => archive.mutate({ row, restore: false })} onRestore={() => archive.mutate({ row, restore: true })} />} />
          ) : mode === "performance" ? (
            <PerformancePilotage
              projects={projectScope}
              onOpen={setPerformanceDetails}
              onEdit={canManage ? setEditing : undefined}
              onArchive={
                canArchive
                  ? (row) => archive.mutate({ row, restore: false })
                  : undefined
              }
              onRestore={
                canArchive
                  ? (row) => archive.mutate({ row, restore: true })
                  : undefined
              }
            />
          ) : (
<DataTable
                  canExport={canExport}
                  mode={mode}
                  rows={rows}
                  columns={columns}
                  canManage={canManage}
                  canArchive={canArchive}
                  onView={openRow}
                  onEdit={setEditing}
                  onArchive={(row) => archive.mutate({ row, restore: false })}
                  onRestore={(row) => archive.mutate({ row, restore: true })}
                renderCard={(row) => <ProjectCard data={data} mode={mode} row={row} canManage={canManage} canArchive={canArchive} onView={() => openRow(row)} onEdit={() => setEditing(row)} onArchive={() => archive.mutate({ row, restore: false })} onRestore={() => archive.mutate({ row, restore: true })} />} />
          )}
          {mode === "portfolio" && (
            <>
              <div className="grid gap-4 xl:grid-cols-2">
                <GoldenBlock
                  semantic="operational"
                  icon={Target}
                  title="Synthèse opérationnelle"
                  subtitle="Indicateurs réels du portefeuille filtré."
                >
                  <GoldenSummaryValues items={[
                    ["Projets", projectScope.length],
                    ["Avancement", percent(projectScope.length ? projectScope.reduce((sum, row) => sum + number(row.progress_percent), 0) / projectScope.length : 0)],
                    ["Budget / consommé", `${money(totalBudget)} / ${money(consumed)}`, "text-emerald-700 dark:text-emerald-300"],
                    ["Signaux prioritaires", late + critical],
                  ]} />

                </GoldenBlock>
                <GoldenBlock
                  semantic="priority-shortcuts"
                  icon={Lightbulb}
                  title="Priorités & raccourcis"
                  subtitle="Accès directs aux surfaces Projet canoniques."
                >
                  <p className="text-sm text-slate-700 dark:text-slate-200">{late + critical ? `${late + critical} signal(aux) à arbitrer sur le périmètre.` : "Aucun signal critique détecté dans les sources disponibles."}</p>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {[
                      [`/${encodeURIComponent(orgId)}/projects/overview`, "Vue d’ensemble"],
                      [`/${encodeURIComponent(orgId)}/projects/gantt`, "Planning"],
                      [`/${encodeURIComponent(orgId)}/projects/performance`, "Performance"],
                      [`/${encodeURIComponent(orgId)}/qualite/actions`, "Actions"],
                      [`/${encodeURIComponent(orgId)}/qualite/risques`, "Risques"],
                      [`/${encodeURIComponent(orgId)}/pilotage/rapports`, "Rapports"],
                    ].map(([href, label]) => <button key={href} type="button" onClick={() => router.push(href)} className={goldenSecondaryButtonClassName}>{label}</button>)}
                  </div>
                </GoldenBlock>
              </div>
              <GoldenBlock
                semantic="recent-activity"
                icon={Activity}
                title="Activité récente"
                subtitle="Journal Projet disponible ; aucune activité n’est reconstituée."
                counter={data.audit.length}
                right={<GoldenCollapseButton open={activityOpen} onToggle={() => setActivityOpen((value) => !value)} label="l’activité récente" />}
              >
                {activityOpen && (data.audit.length ? (
                  <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-700">
                    {data.audit.slice(0, 6).map((row, index) => <li key={String(row.id || `audit-${index}`)} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="text-xs text-slate-700 dark:text-slate-200">{projectValueLabel(row.action)} · {projectValueLabel(row.entity_table)}</span><time className="text-xs text-slate-500 dark:text-slate-400">{formatDate(row.created_at)}</time></li>)}
                  </ul>
                ) : <p className="text-sm text-slate-500 dark:text-slate-400">Aucune activité Projet disponible.</p>)}
              </GoldenBlock>
            </>
          )}
        </div>
      )}
      {tab === "projectSummary" && (
        <ActionPortfolioSummary actions={rows} projects={projectScope} canExport={canExport} />
      )}
      {tab === "wbs" && (
        <ProjectWbsBoard canExport={canExport}
          tasks={rows}
          onView={openRow}
          onEdit={canEditTask ? setTaskEditing : undefined}
          onArchive={
            canArchive
              ? (row) => archive.mutate({ row, restore: false })
              : undefined
          }
          onRestore={
            canArchive
              ? (row) => archive.mutate({ row, restore: true })
              : undefined
          }
        />
      )}
      {tab === "gantt" && (
        <ProjectGanttBoard
          tasks={rows}
          authorizedTasks={rawRows}
          dependencies={planningDependencies}
          onRetryDependencies={refresh}
          canExport={canExport}
          employeeMap={enriched.employeeMap}
          onViewTask={openRow}
          onEditTask={canEditTask ? setTaskEditing : undefined}
          onArchiveTask={
            canArchive
              ? (row) => archive.mutate({ row, restore: false })
              : undefined
          }
          onRestoreTask={
            canArchive
              ? (row) => archive.mutate({ row, restore: true })
              : undefined
          }
        />
      )}
      {tab === "critical" && (
        <div className="space-y-5">
          {!data.dependenciesAvailable&&<P6EmptyState title={english?'Project dependencies unavailable':'Dépendances projet indisponibles'}
            description={projectPlanningDependencyMessage(english)}
            action={<P6Button onClick={refresh} disabled={query.isFetching}>{english?'Retry':'Réessayer'}</P6Button>}/>}
          {!projectScope.length&&<P6EmptyState title={english?"No tasks in the current scope":"Aucune tâche dans le périmètre courant"}
            description={english?"Review the planning filters or choose a project with accessible scheduled tasks.":"Vérifier les filtres du planning ou choisir un projet comportant des tâches planifiées accessibles."}/>}
          {projectScope.map(project=>{
            const result=planningNetworkByProject.get(String(project.id));
            return result&&<ProjectPertGroup key={project.id} project={project} tasks={result.visibleTasks} network={result.network}
              hiddenActivities={result.hiddenActivities} selectedTaskId={selectedRecordId} onViewTask={openRow} canExport={canExport}/>;
          })}
        </div>
      )}
      {tab === "analyses" && (
        <ProjectAnalyticsPanel orgId={orgId} mode={mode} data={analyticsData} projectActions={{canExport,onView:openRow,onEdit:canManage ? setEditing : undefined,onArchive:canArchive ? row=>archive.mutate({row,restore:false}) : undefined,onReactivate:canArchive ? row=>archive.mutate({row,restore:true}) : undefined}} />
      )}
      {tab === "alerts" && <Alerts data={data} mode={mode} />}
      {mode!=="portfolio"&&searchParams.has('recordId')&&!selected&&(
        <GoldenPanel as="div" className="flex flex-wrap items-center justify-between gap-3 border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
          <p>{english?"The requested record is unavailable in the current Project scope. The current filters and permissions still apply.":"L’objet demandé n’est pas accessible dans le périmètre Projet filtré. Les filtres et droits courants restent appliqués."}</p>
          <P6Button variant="secondary" onClick={()=>setSelected(null)}>{english?"Close this context":"Fermer ce contexte"}</P6Button>
        </GoldenPanel>
      )}
      {selected && (mode==='timeline'?(!editing&&<ProjectTimelineMilestoneDrawer row={selected} onClose={()=>setSelected(null)}
        onEdit={timelineEditingAllowed&&selected.archived_at===null?()=>setEditing(selected):undefined}/>):
        mode==='gantt'?(!taskEditing&&<ProjectPlanningTaskDrawer row={selected} onClose={()=>setSelected(null)}
          network={selectedPlanningNetwork}
          dependencyTargets={dependencyTargets}
          onOpenDependency={taskId=>{const task=dependencyTargets.get(taskId);if(task)setSelected(task,String(selected.id));}}
          onReturnDependency={dependencyReturn?()=>setSelected(dependencyReturn):undefined}
          onEdit={canEditTask?()=>{setTaskEditing(selected);setSelected(null);}:undefined}/>):
        <Drawer
          mode={mode}
          row={selected}
          onClose={() => setSelected(null)}
          onEdit={
            canManage
              ? () => {
                  setEditing(selected);
                  setSelected(null);
                }
              : undefined
          }
        />
      )}
      {performanceDetails && (
        <PerformanceDetailsDrawer
          project={performanceDetails}
          surveys={data.satisfaction}
          onClose={() => setPerformanceDetails(null)}
        />
      )}
      {canEditTask && taskEditing && (
        <ProjectTaskEditDrawer
          task={taskEditing}
          organizationId={data.organization.id}
          employees={data.employees}
          tasks={data.tasks}
          dependencies={data.dependencies}
          onClose={() => setTaskEditing(null)}
          onSaved={refresh}
        />
      )}
    </P6PageShell></ProjectPdfScopeContext.Provider>
  );
}
