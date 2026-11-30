"use client";
import {deliveryIsOverdue} from '@/lib/business/deliveryDate';
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {projectPersonLabel} from '@/lib/projects/projectPersonLabel';
import {P6RadarChart as RadarChart} from "@/components/p6/P6RadarChart";
import {auditSummaryColumns,auditQuestionColumns,auditThemeColumns,projectEventColumns} from '@/lib/projects/auditPublicReadModel';
import {readCompatibleAuditSummary,readCompatibleAuditQuestions} from '@/lib/projects/auditSummaryCompatibility';
import { projectValueLabel as frenchValue, projectStatusSemantic, projectHandoverOrderId, projectOpportunityId, projectOpportunityLabel } from "@/lib/projects/projectSemantics";
import {qualityReferenceLabel,qualityReferenceOptions,riskScore,riskCriticalityEntry} from '@/lib/business/taxonomies';
import {measureRecordedRiskExposure} from '@/lib/business/riskExposure';
import {formatRiskExposure,riskExposureCopy} from '@/lib/p6-ui/riskExposurePresentation';
import { canonicalAssessment, assessmentLevel, validatedAssessmentLevel, skillPeopleCoverage } from "@/lib/projects/skillAssessment";
import {resourceSkillValidation} from '@/lib/hr/resourceSkills';
import { ProjectDeliverableCreateForm } from "@/components/projects/ProjectDeliverableCreateForm";

import { GoldenPanel, GoldenFilterPanel } from "@/components/golden/GoldenPage";
import { P6DateInput } from "@/components/p6/P6DateInput";
import { P6ChartXAxis as XAxis, P6ChartYAxis as YAxis, P6ChartTooltip as Tooltip } from "@/components/p6/P6ChartFormatting";

import { goldenInputClassName } from "@/components/golden/GoldenPage";

import {
  createContext,
  isValidElement,
  use,
  useContext,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { financePeriodActualCost, financePeriodSourceHref, financeProjectHref, summarizeFinancePeriods } from "@/lib/business/financePeriods";
import {projectAuditRegisterHref,projectAuditResponseHref} from '@/lib/projects/auditWorkspaceNavigation';
import { projectDocumentCatalogueHref } from "@/lib/business/documentContextLinks";
import { useRouter, useSearchParams } from "next/navigation";
import { useP6Tenant } from "@/components/p6/P6TenantContext";
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {commerceOpportunityHref} from '@/lib/business/commerceContinuity';
import {clearProjectQualitySelection,projectDetailViewUpdate,projectQualityDetailSelection,readProjectDetailContext,projectDetailQuery,projectPlanningTaskId,projectPlanningDeliverables,projectPlanningDeliverableHref,readProjectPlanningMilestone,projectMilestoneDeliverables,projectMilestoneDeliverableHref,projectTaskMilestoneLinks,readProjectDeliverableSelection,resolveProjectDeliverable,projectDeliverableQualityHref,projectResourceProjectionHref} from '@/lib/projects/projectDetailNavigation';
import {ProjectMilestoneCreateForm} from './ProjectMilestoneCreateForm';
import {timelineStatus} from './ProjectTimelineBoard';
import {ProjectTimelineMilestoneDrawer} from './ProjectTimelineMilestoneDrawer';
import {ProjectTaskDependencyRead} from './ProjectTaskDependencyRead';
import {projectDependencyFromKey, projectTaskDependencies, projectTaskDependencySelection, readProjectDependencyFrom} from './projectTaskDependencyScope';
import {ProjectExecutionDeliveryMetrics} from './ProjectExecutionDeliveryMetrics';
import {ProjectDeliverableReadDrawer} from './ProjectDeliverableReadDrawer';
import {qualityRiskActions} from '@/lib/projects/qualityRiskNavigation';
import {projectRiskMatchesMatrixCell,type ProjectRiskMatrixCell} from '@/lib/projects/projectRiskMatrixSelection';
import {projectPortfolioHref} from '@/lib/projects/projectPortfolioNavigation';
import { P6WorkflowSelector } from "@/components/p6/P6LocalSectionSelect";
import { p6ChartColors as colors, p6ChartGrid, p6ChartMotion } from "@/lib/p6-ui/chartStyle";
import { P6Info as HrInfo, P6PropertyGrid, P6Accordion, P6KpiCard, P6PageHeader, P6PageShell, P6SectionCard, P6Button, P6Drawer, P6EmptyState, P6SemanticBadge } from "@/components/p6/P6Primitives";
import { CanonicalQualityRecordForm } from "@/components/quality/CanonicalQualityRecordForm";
import { CanonicalQualitySummary } from "@/components/quality/CanonicalQualitySummary";
import {requirementKpis,requirementConformities,type ProjectRequirement} from '@/lib/business/projectRequirements';
import {pulseProjectLaunchHref} from '@/lib/business/assistantPreparationContext';
import {P6PulseIcon} from '@/components/branding/P6PulseIcon';
import {measuredNumber,assessedHealthStatus} from '@/lib/projects/projectHealthProjection';
import { financialMarginRate } from '@/lib/business/financialMargin';
import {projectStaffingHref} from '@/lib/business/projectStaffingNavigation';
import {projectFinanceCoverage,projectFinanceCoverageDescription} from '@/lib/projects/projectFinanceCoverage';
import {projectManagementForecast,projectScopedEarnedValue} from '@/lib/projects/projectFinanceOverview';
import {P6CoverageNotice} from '@/components/p6/P6Primitives';
import {p6SumMeasuredNumbers} from '@/lib/p6-ui/formatters';
import { isQualityRecordTable, canonicalNcProjection, actionBlocksCloseout, type QualityRecordTable } from "@/lib/business/qualityRecords";
import { P6RecordStatusBadge as HrStatusBadge,P6GovernedBadge } from "@/components/p6/P6BusinessBadge";
import { P6DataTable } from "@/components/p6/P6DataTable";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  ClipboardCheck,
  FileCheck2,
  Files,
  Gauge,
  ListChecks,
  Network,
  Plus,
  Search,
  ShieldAlert,
  Target,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,

  ResponsiveContainer as RechartsResponsiveContainer,
} from "recharts";

function ResponsiveContainer(
  props: ComponentProps<typeof RechartsResponsiveContainer>,
) {
  return (
    <RechartsResponsiveContainer
      minWidth={1}
      minHeight={1}
      initialDimension={{ width: 640, height: 300 }}
      {...props}
    />
  );
}

import { ProjectChartPanel as HrChartCard } from "@/components/projects/ProjectChartPanel";
import type { ExportColumn } from "@/components/ui/DataExportMenu";
import { ProjectPdfScopeContext, useProjectPdfScope, type ProjectPdfScopes } from "./ProjectPdfScope";
import { SatisfactionForm } from "./ProjectSpecializedUi";
import ProjectEntityForm, { type ProjectEditableTable } from "./ProjectEntityForm";
import { ProjectNumberCell, PrimaryLabelCell, SecondaryLabelCell, PersonCell, StatusCell } from "@/components/golden/GoldenCells";
import ActionMenu from "@/components/ui/ActionMenu";
import {
  GoldenBlock,
  GoldenDrawer,
  GoldenFilterBlock,
  goldenSecondaryButtonClassName,
} from "@/components/golden/GoldenPage";
import type { GoldenColumn } from "@/components/golden/GoldenTable";
import { GoldenSpecializedGrid } from "@/components/golden/GoldenSpecializedGrid";
import {
  GoldenFormActions,
  GoldenFormError,
} from "@/components/golden/GoldenForms";
import ProjectWbsBoard from "@/components/projects/ProjectWbsBoard";
import PageHelp from "@/components/ui/PageHelp";
import { createClient } from "@/lib/supabase/client";
import ProjectGanttBoard from "@/components/projects/ProjectGanttBoard";
import {projectPlanningDependencyMessage,ProjectPlanningTasksUnavailable,readProjectPlanningCollection} from "@/lib/projects/projectCriticalPath";
import ProjectTaskEditDrawer from "@/components/projects/ProjectTaskEditDrawer";
import { ProjectHealthTable } from "@/components/projects/ProjectReferenceUi";
import { formatP6Currency, formatP6Date, formatP6Month, formatP6Number, formatP6Percent } from "@/lib/p6-ui/formatters";
import ProjectRiskMatrix from "@/components/projects/ProjectRiskMatrix";
import ProjectAuditArrow from "@/components/projects/ProjectAuditArrow";
import {ProjectQualityAudits} from '@/components/quality/QualityTargetAuditPanel';
import { GoldenColumnFilter as HrColumnFilterMenu } from "@/components/golden/GoldenColumnFilter";
import ProjectSkillRequirementsForm from "@/components/projects/ProjectSkillRequirementsForm";
import { ProjectGovernancePanel } from "@/components/projects/ProjectGovernancePanel";
import { ProjectRequirementsPanel } from "@/components/projects/ProjectRequirementsPanel";
import { ProjectStaffingPanel } from "@/components/projects/ProjectStaffingPanel";
import {clearProjectTaskStaffing,projectTaskStaffingHref,readProjectTaskStaffing} from "@/lib/projects/projectTaskStaffing";
import ProjectAccessHistory from "@/components/projects/ProjectAccessHistory";
import { mutateProjectRecord } from "@/lib/projects/projectMutations";
import {projectClientResolver} from '@/lib/projects/projectClientReference';
import type { ProjectMutationTable } from "@/lib/projects/projectMutationContract";

type DynamicValue = ReturnType<typeof JSON.parse>;
type AnyRow = Record<string, DynamicValue>;
type UnknownTaskAliases = {id:string;assignee_name?:string|null;planned_start_date?:string|null;end_date?:string|null;planned_end_date?:string|null};
type Params = { orgId: string; id: string };
export const ProjectCapabilityContext = createContext({ canExport: false });
export type ProjectDetailTab =
  | "cockpit"
  | "planning"
  | "team"
  | "quality"
  | "finance"
  | "access"
  | "architecture";
type TabKey = ProjectDetailTab;

const supabase = createClient();

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function formatDate(value?: string | null) {
  return formatP6Date(value, { fallback: "—" });
}

function formatMonth(value?: string | null) {
  return formatP6Month(value, { fallback: "—" });
}

function money(value?: number | null) {
  return formatP6Currency(measuredNumber(value));
}

function percent(value?: number | null) {
  return formatP6Percent(measuredNumber(value), { precision: 1 });
}

function ProjectManagementForecastCards({orgId,organizationId,projectId,periodStart,locale}: {
  orgId: string; organizationId: string; projectId: string; periodStart: string; locale: 'fr' | 'en';
}) {
  const query = useQuery({
    queryKey: ['project-management-forecast', organizationId, projectId, periodStart],
    queryFn: async ({signal}) => {
      const {data,error} = await supabase.from('project_financial_periods')
        .select('id,period_start,actual_cost,forecast_to_complete')
        .eq('organization_id', organizationId).eq('project_id', projectId)
        .eq('period_start', periodStart).is('archived_at', null).abortSignal(signal).maybeSingle();
      if (error) throw error;
      return data;
    },
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const english = locale === 'en';
  const period = query.isSuccess ? query.data : null;
  const forecast = projectManagementForecast(periodStart, period ? [period] : null);
  const valuationHref = period ? financePeriodSourceHref(orgId, 'marges', projectId, period.id, periodStart) : null;
  const show = (value: number | null) => query.isPending
    ? (english ? 'Loading…' : 'Chargement…')
    : formatP6Currency(value, {locale});
  return <>
    <HrInfo label={english?'ETC · Finance forecast':'ETC · prévision de gestion'} value={show(forecast.etc)} accent="sky"/>
    <HrInfo label={english?'EAC · Finance forecast':'EAC · prévision de gestion'} value={show(forecast.eac)} accent="amber"/>
    {valuationHref && <div className="flex items-center">
      <Link href={valuationHref} prefetch={false} className={goldenSecondaryButtonClassName}>
        {english?'Return to this valuation':'Revenir à cette valorisation'}
      </Link>
    </div>}
  </>;
}

function employeeName(row?: AnyRow | null, recordedName?:unknown) {
  return projectPersonLabel(recordedName,row);
}

async function resolveOrganization(orgId: string) {
  const request = (
    supabase.from("organizations" as never) as unknown as DynamicValue
  ).select("id,name,slug");
  const result = isUuid(orgId)
    ? await request.eq("id", orgId).maybeSingle()
    : await request.eq("slug", orgId).maybeSingle();
  if (result.error) throw new Error(result.error.message);
  if (!result.data?.id) throw new Error("Organisation introuvable.");
  return result.data as AnyRow;
}

function ProjectCommercialLinks({orgId, project, english}: {orgId: string; project: AnyRow; english: boolean}) {
  const sourceOpportunityId = projectOpportunityId(project);
  const sourceOpportunityHref = commerceOpportunityHref(orgId, sourceOpportunityId);
  const handoverOrderId = projectHandoverOrderId(project);
  return <>
    {sourceOpportunityHref&&<Link className={goldenSecondaryButtonClassName} href={sourceOpportunityHref} prefetch={false}>
      {english?'Open source opportunity':'Ouvrir l’opportunité source'}
            </Link>}
    {sourceOpportunityId && <Link className={goldenSecondaryButtonClassName}
      href={`/${encodeURIComponent(orgId)}/commerce/workflow?avvOpportunityId=${encodeURIComponent(sourceOpportunityId)}`}>
      {english?'Open source sales dossier':'Ouvrir le dossier AVV source'}
            </Link>}
    {handoverOrderId && <Link className={goldenSecondaryButtonClassName}
      href={`/${encodeURIComponent(orgId)}/commerce/workflow?section=documents&type=order&orderSheetId=${encodeURIComponent(handoverOrderId)}`}>
      <FileCheck2 className="h-4 w-4" aria-hidden />
      {english?'Open linked order':'Ouvrir la commande liée'}
            </Link>}
  </>;
}

class ProjectDetailSourcesUnavailable extends Error {
  constructor(readonly organizationId: string, readonly project: AnyRow, cause: unknown) {
    super("PROJECT_DETAIL_SOURCES_UNAVAILABLE", { cause });
  }
}

async function loadProject(orgId: string, projectId: string) {
  const organization = await resolveOrganization(orgId);
  const table = (name: string, columns?:string) =>
    (supabase.from(name as never) as unknown as DynamicValue)
      .select(columns??(name==='project_audits'?auditSummaryColumns:name==='project_audit_questions'?auditQuestionColumns:name==='project_audit_themes'?auditThemeColumns:name==='project_audit_events'?projectEventColumns:'*'))
      .eq("organization_id", organization.id);
  const projectResult = await table("project_projects")
    .eq("id", projectId)
    .maybeSingle();
  if (projectResult.error) throw new Error(projectResult.error.message);
  if (!projectResult.data)
    throw new Error("Projet introuvable dans cette organisation.");
  const project = projectResult.data as AnyRow;
  return loadProjectSources(organization, project, projectId, table).catch((cause: unknown) => {
    throw new ProjectDetailSourcesUnavailable(String(organization.id), project, cause);
  });
}

async function loadProjectSources(
  organization: AnyRow, project: AnyRow, projectId: string,
  table: (name: string, columns?: string) => DynamicValue,
) {
  const [
    clients,
    employees,
    tasks,
    dependencies,
    milestones,
    actions,
    deliverables,
    risks,
    nonconformities,
    assignments,
    skills,
    financials,
    satisfaction,
    health,
    audit,
    auditThemes,
    auditQuestions,
    projectAudits,
    auditResponses,
  ] = await Promise.all([
    table("project_clients"),
    table("hr_employee_overview"),
    readProjectPlanningCollection((from,to)=>supabase.from('project_tasks').select('*',{count:'exact'})
      .eq('organization_id',organization.id).eq('project_id',projectId).order('id').range(from,to))
      .then(data=>({data,error:null})).catch(error=>{throw new ProjectPlanningTasksUnavailable(error);}),
    readProjectPlanningCollection((from,to)=>supabase.from('project_dependencies').select('*',{count:'exact'})
      .eq('organization_id',organization.id).eq('project_id',projectId).order('id').range(from,to))
      .then(data=>({data,error:null})).catch(()=>({data:null,error:null})),
    table("project_milestones").eq("project_id", projectId),
    table("project_actions").eq("project_id", projectId),
    readProjectPlanningCollection((from,to)=>supabase.from('project_deliverables').select('*',{count:'exact'})
      .eq('organization_id',organization.id).eq('project_id',projectId).order('id').range(from,to))
      .then(data=>({data,error:null})).catch(()=>({data:null,error:null})),
    table("project_risks").eq("project_id", projectId),
    table("project_nonconformities").eq("project_id", projectId),
    table("project_task_assignments").eq("project_id", projectId),
    table("project_skill_requirements").eq("project_id", projectId),
    table("project_financial_metrics")
      .eq("project_id", projectId)
      .order("period_start"),
    table("project_satisfaction_surveys")
      .eq("project_id", projectId)
      .order("survey_month"),
    table("project_health_snapshots")
      .eq("project_id", projectId)
      .order("snapshot_date"),
    table("project_audit_events")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(300),
    table("project_audit_themes").order("display_order"),
    readCompatibleAuditQuestions<AnyRow>(columns=>table("project_audit_questions",columns).order("question_order")),
    readCompatibleAuditSummary<AnyRow>(columns=>table("project_audits",columns)
      .eq("project_id", projectId)
      .order("audit_date", { ascending: false })),
    table("project_audit_responses").eq("project_id", projectId),
  ]);
  const results = [
    clients,
    employees,
    tasks,
    dependencies,
    milestones,
    actions,
    deliverables,
    risks,
    nonconformities,
    assignments,
    skills,
    financials,
    satisfaction,
    health,
    audit,
    auditThemes,
    auditQuestions,
    projectAudits,
    auditResponses,
  ];
  const failure = results.find((result) => result.error)?.error;
  if (failure) throw new Error(failure.message);
  const [skillLibraryResult, employeeSkillsResult, staffingResult,requirementResult,canonicalClients] = await Promise.all([
    table("hr_skill_catalog")
      .is("archived_at", null)
      .order("family")
      .order("category")
      .order("code"),
    table("hr_employee_skills").is("archived_at", null),
    (supabase.from("project_staffing_assignments") as unknown as DynamicValue).select("id,employee_id,task_id,assignment_status").eq("organization_id", organization.id).eq("project_id", projectId).in("assignment_status", ["planned", "confirmed", "active"]),
    supabase.rpc('p6_project_requirement_detail' as never,{p_tenant:organization.id,p_project:projectId} as never),
    supabase.from('external_organizations').select('id,legal_name').eq('organization_id',organization.id).eq('id',String(project.client_organization_id??'00000000-0000-0000-0000-000000000000')),
  ]);
  if (staffingResult.error) throw new Error("Lecture de l’équipe affectée indisponible.");
  const employeeMap = new Map<string, AnyRow>(
    (employees.data || []).map((row: AnyRow) => [String(row.id), row]),
  );
  const taskMap = new Map<string, AnyRow>(
    (tasks.data || []).map((row: AnyRow) => [String(row.id), row]),
  );
  const clientLabel=projectClientResolver(canonicalClients.data??[],(clients.data??[]).map((row:AnyRow)=>({id:String(row.id),name:String(row.name)})));
  return {
    organization,
    project: {
      ...project,
      client_name:clientLabel(project),
      manager_name: employeeName(
        employeeMap.get(project.project_manager_employee_id), project.project_manager_name,
      ),
      sponsor_name: employeeName(employeeMap.get(project.sponsor_employee_id),project.sponsor_name),
    } as AnyRow,
    employees: employees.data || [],
    employeeMap,
    tasks: tasks.data.map((row) => {
      const legacy:UnknownTaskAliases=row;
      const assignee=row.assignee_employee_id?employeeMap.get(row.assignee_employee_id):undefined;
      return {
        ...row,
        project_code: project.code,
        project_name: project.name,
        start_date:row.start_date??legacy.planned_start_date,
        due_date:row.due_date??legacy.end_date??legacy.planned_end_date,
        assignee_name:employeeName(assignee,legacy.assignee_name),
      };
    }),
    dependencies: dependencies.data ?? [],
    dependenciesAvailable:dependencies.data!==null,
    milestones: (milestones.data || []).map((row: AnyRow) => ({
      ...row,
      owner_name: employeeName(employeeMap.get(row.owner_employee_id),row.owner_name),
    })),
    actions: (actions.data || []).map((row: AnyRow) => ({
      ...row,
      owner_name: employeeName(employeeMap.get(row.owner_employee_id),row.owner_name),
    })),
    deliverablesAvailable:deliverables.data!==null,
    deliverables: (deliverables.data || []).map((row):AnyRow => ({
      ...row,
      owner_name:
        row.owner_name || employeeName(employeeMap.get(row.owner_employee_id??'')),
    })),
    risks: (risks.data || []).map((row: AnyRow) => ({
      ...row,
      owner_name:
        row.owner_name || employeeName(employeeMap.get(row.owner_employee_id)),
    })),
    nonconformities: (nonconformities.data || []).map((row: AnyRow) => ({
      ...canonicalNcProjection(row,actions.data || []),
      owner_name:
        row.owner_name || employeeName(employeeMap.get(row.owner_employee_id)),
    })),
    assignments: (assignments.data || []).map((row: AnyRow) => ({
      ...row,
      resource_name:
        row.resource_name || employeeName(employeeMap.get(row.employee_id)),
      task_name: taskMap.get(row.task_id)?.name || "—",
    })),
    staffingAssignments: staffingResult.data || [],
    requirementIndicators:requirementResult.error?null:requirementKpis((requirementResult.data as unknown as {requirements:ProjectRequirement[]})?.requirements??[]),
    requirementRecords:requirementResult.error?null:(requirementResult.data as unknown as {requirements:ProjectRequirement[]})?.requirements??[],
    skills: skills.data || [],
    skillLibrary: skillLibraryResult.error ? [] : skillLibraryResult.data || [],
    employeeSkills: employeeSkillsResult.error
      ? []
      : employeeSkillsResult.data || [],
    employeeSkillsWarning: employeeSkillsResult.error ? 'Évaluations indisponibles sous les droits courants.' : null,
    financials: financials.data || [],
    satisfaction: satisfaction.data || [],
    health: health.data || [],
    audit: audit.data || [],
    auditThemes: auditThemes.data || [],
    auditQuestions: auditQuestions.data || [],
    projectAudits: projectAudits.data || [],
    auditResponses: auditResponses.data || [],
  };
}

function filterText(value: ReactNode): string {
  if (value == null || typeof value === "boolean")
    return value === false ? "Non" : value === true ? "Oui" : "—";
  if (typeof value === "string" || typeof value === "number")
    return String(value);
  if (Array.isArray(value))
    return value.map(filterText).filter(Boolean).join(" · ");
  if (isValidElement(value)) {
    const props = value.props as Record<string, unknown>;
    if (value.type === BusinessBadge) return businessBadgeLabel({ value: props.value, kind: props.kind as Parameters<typeof businessBadgeLabel>[0]["kind"] });
    return filterText(
      (props.label ?? props.children ?? (props.status ? frenchValue(props.status) : props.value) ?? "—") as ReactNode,
    );
  }
  return String(value);
}

type ProjectColumn = {
  label: string;
  value: (row: AnyRow) => ReactNode;
  filterValue?: (row: AnyRow) => string;
  exportValue?: ExportColumn<AnyRow>['value'];
  raw?: (row:AnyRow)=>string|number|null;
  kind?: 'date'|'number'|'text';
  secondary?:boolean;
};

export function ProjectTable({
  title,
  description,
  columns,
  rows,
  right,
  onView, onEdit, onArchive, onRestore,
  suppressExtraction = false,
}: {
  suppressExtraction?: boolean;
  onView?: (row: AnyRow) => void | false;
  onEdit?: (row: AnyRow) => void;
  onArchive?: (row: AnyRow) => void;
  onRestore?: (row: AnyRow) => void;
  title?: string;
  description?: string;
  icon?: LucideIcon;
  columns: ProjectColumn[];
  rows: AnyRow[];
  right?: ReactNode;
}) {
  const { canExport } = useContext(ProjectCapabilityContext);
  const [selected, setSelected] = useState<AnyRow | null>(null);
  const viewRow = (row:AnyRow) => { if(!onView||onView(row)===false)setSelected(row); };
  const [columnFilters, setColumnFilters] = useState<Record<number, string[]>>(
    {},
  );
  const textFor = (column: ProjectColumn, row: AnyRow) =>
    column.filterValue?.(row) ?? filterText(column.value(row));
  const visibleRows = rows.filter((row) =>
    columns.every(
      (column, index) =>
        !columnFilters[index]?.length ||
        columnFilters[index].includes(textFor(column, row)),
    ),
  );
  const hasColumnFilters = Object.values(columnFilters).some(
    (values) => values.length > 0,
  );
  const exportColumns: ExportColumn<AnyRow>[] = columns.map(
    (column, index) => ({
      key: `column_${index}`,
      label: column.label,
      value: column.exportValue ?? ((row) => typeof column.value(row) === "number" ? column.value(row) as number : textFor(column, row)),
    }),
  );
  useProjectPdfScope(title || "Détail du projet", {table:{title:title || "Détail du projet",columns:exportColumns.map(c=>c.label),rows:visibleRows.map(row=>exportColumns.map(c=>c.value(row)))},ids:visibleRows.map(row=>String(row.id)),filters:Object.fromEntries(columns.map((c,i)=>[c.label,columnFilters[i] || []]))},!suppressExtraction);
  const canonicalRows: AnyRow[] = visibleRows.map((row, index) => ({
    ...row,
    id: String(row.id || `${title || "detail"}-${index}`),
  }));
  const canonicalColumns: (GoldenColumn<AnyRow>&{filter?:{kind:'date'|'number'|'text'}})[] = columns.map(
    (column, index) => ({
      key: `${index}-${column.label}`,
      label: column.label,
      value: (row) => column.raw ? column.raw(row) : typeof column.value(row)==='number' ? column.value(row) as number : textFor(column,row),
      filter:column.kind?{kind:column.kind}:undefined,
      secondary:column.secondary,
      render: (row) => {
        const value=column.value(row);
        if (isValidElement(value) && value.type === HrStatusBadge) { const props=value.props as {status?: string;label?:string}; return <StatusCell value={props.status} label={props.label} />; }
        if(isValidElement(value))return value;
        const text=textFor(column,row);
        if(index===0)return <ProjectNumberCell value={text} />;
        if(/^(Responsable|Ressource)$/.test(column.label))return <PersonCell value={text} />;
        if(/^(Compétence|Livrable|Tâche|Projet)$/.test(column.label))return <PrimaryLabelCell value={text} />;
        return value == null || value === "" ? <SecondaryLabelCell value="Non renseigné" /> : value;
      },
      headerAddon: (
        <HrColumnFilterMenu
          compact
          label={column.label}
          values={rows.map((row) => textFor(column, row))}
          selected={columnFilters[index] || []}
          onChange={(values) =>
            setColumnFilters((current) => ({ ...current, [index]: values }))
          }
        />
      ),
      cellClassName: /question|commentaire|critère|description|plan/i.test(
        column.label,
      )
        ? "max-w-96 whitespace-normal"
        : "whitespace-nowrap",
    }),
  );
  return (
    <>
      <P6DataTable
        label={title || "Détail du projet"}
        rows={canonicalRows}
        columns={canonicalColumns}
        emptyDescription={description || "Données détaillées, filtrées et traçables du projet."}
        canExport={canExport && !suppressExtraction}
        canCopy={!suppressExtraction}
        toolbarActions={right}
        exportConfig={{ fileName: `onepilot_${title || "detail_projet"}`, sheetName: title || "Détail projet" }}
        filtersActive={hasColumnFilters}
        onResetFilters={() => setColumnFilters({})}
        onSelect={viewRow}
        selectedId={selected?.id}
        actions={(row) => <ActionMenu label={title || "Détail"} onView={() => viewRow(row)} archived={Boolean(row.archived_at)} onEdit={onEdit ? () => onEdit(row) : undefined} onArchive={onArchive ? () => onArchive(row) : undefined} onReactivate={onRestore ? () => onRestore(row) : undefined} />}
      />
      {selected && (
        <GoldenDrawer
          title={title || "Détail"}
          onClose={() => setSelected(null)}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {columns.map((column) => (
              <div
                key={column.label}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900"
              >
                <p className="text-xs font-semibold text-slate-500">
                  {column.label}
                </p>
                <div className="mt-1 text-sm text-slate-800 dark:text-slate-100">
                  {column.value(selected)}
                </div>
              </div>
            ))}
          </div>
        </GoldenDrawer>
      )}
    </>
  );
}

/** Compatibility adapter: presentation delegates entirely to the common registry/badge. */
function businessBadgeLabel({value,kind="status"}:{value:unknown;kind?:"status"|"priority"|"strategy"|"effectiveness"|"origin"}) {
  const references={priority:"action_priority",strategy:"risk_strategy",effectiveness:"effectiveness",origin:"action_origin"} as const;
  return kind==="status" ? projectStatusSemantic(String(value??"")).label : qualityReferenceLabel(references[kind],value);
}
function BusinessBadge({value,kind="status"}:Parameters<typeof businessBadgeLabel>[0]) {
  const references={priority:"action_priority",strategy:"risk_strategy",effectiveness:"effectiveness",origin:"action_origin"} as const;
  return kind==="status" ? <HrStatusBadge status={String(value??"")}/> : <P6GovernedBadge reference={references[kind]} value={value}/>;
}


export function ProjectSkillForm({
  organizationId,
  projectId,
  library,
  initialRows,
  onClose,
  onSaved,
}: {
  organizationId: string;
  projectId: string;
  library: AnyRow[];
  initialRows: AnyRow[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const emptyRow = {
    skill_name: "",
    required_level: 2,
    minimum_people: 1,
    importance: "required",
    planned_hours: 0,
    coverage_percent: 0,
    justification: "",
  };
  const [rows, setRows] = useState<AnyRow[]>(
    initialRows.length
      ? initialRows.map((row) => ({ ...row }))
      : [{ ...emptyRow }],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const sortedLibrary = useMemo(
    () =>
      library
        .slice()
        .sort(
          (left, right) =>
            String(left.code || "").localeCompare(
              String(right.code || ""),
              "fr",
              { numeric: true },
            ) ||
            String(left.name || left.label || "").localeCompare(
              String(right.name || right.label || ""),
              "fr",
            ),
        ),
    [library],
  );
  const skillMeta = (row: AnyRow) => {
    const selected = library.find(
      (skill) => String(skill.id) === String(row.skill_id),
    );
    return {
      chapter:
        selected?.domain_name ||
        selected?.domain ||
        selected?.chapter ||
        selected?.family ||
        row.skill_chapter ||
        "Général",
      subchapter:
        selected?.subdomain_name ||
        selected?.subdomain ||
        selected?.subchapter ||
        selected?.category ||
        row.skill_subchapter ||
        "Compétences",
    };
  };
  const updateRow = (index: number, patch: AnyRow) =>
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...patch } : row,
      ),
    );
  const save = async () => {
    const validRows = rows.filter((row) => String(row.skill_name || "").trim());
    if (!validRows.length) {
      setError("Renseignez au moins une compétence.");
      return;
    }
    setSaving(true);
    setError("");
    for (const row of validRows) {
      const selected = library.find(
        (skill) => String(skill.id) === String(row.skill_id),
      );
      const payload = {
        organization_id: organizationId,
        project_id: projectId,
        skill_id: selected?.id || null,
        skill_code: selected?.code || row.skill_code || null,
        skill_name: String(row.skill_name).trim(),
        skill_family:
          selected?.family || selected?.category || row.skill_family || null,
        required_level: Number(row.required_level || 0),
        minimum_people: Number(row.minimum_people || 0),
        importance: row.importance || "required",
        planned_hours: Number(row.planned_hours || 0),
        coverage_percent: Number(row.coverage_percent || 0),
        justification: row.justification || null,
        updated_at: new Date().toISOString(),
      };
      if (row.id) {
        const patch = Object.fromEntries(
          Object.entries(payload).filter(
            ([key]) => !["organization_id", "project_id", "updated_at"].includes(key),
          ),
        );
        try {
          await mutateProjectRecord({
            orgId: organizationId,
            projectId,
            recordId: String(row.id),
            table: "project_skill_requirements",
            operation: "modify",
            patch,
          });
        } catch (error) {
          setError(error instanceof Error ? error.message : "SERVER_MUTATION_REJECTED");
          setSaving(false);
          return;
        }
      } else {
        const result = await (
          supabase.from("project_skill_requirements" as never) as unknown as DynamicValue
        ).insert(payload);
        if (result.error) {
          setError(result.error.message);
          setSaving(false);
          return;
        }
      }
    }
    setSaving(false);
    onSaved();
    onClose();
  };
  return (
    <GoldenDrawer
      title="Besoins en compétences du projet"
      subtitle="Sélectionnez les compétences du référentiel RH, classées par chapitre et sous-chapitre, ou utilisez la saisie autonome."
      onClose={onClose}
      maxWidthClassName="max-w-7xl"
      footer={
        <GoldenFormActions
          onCancel={onClose}
          onSave={() => void save()}
          saving={saving}
        />
      }
    >
      <GoldenSpecializedGrid
        label="Couverture des besoins en compétences"
        variant="editable-grid"
        minWidthClassName="min-w-[1680px]"
      >
        <thead className="sticky top-0 z-40 bg-sky-50 text-xs font-semibold text-slate-500 dark:bg-slate-600 dark:text-slate-200">
          <tr>
            {[
              "Chapitre",
              "Sous-chapitre",
              "Compétence",
              "Niveau requis",
              "Effectif",
              "Importance",
              "Charge",
              "Couverture",
              "Justification",
            ].map((label, index) => (
              <th
                key={label}
                className={
                  "whitespace-nowrap border-b border-slate-200 px-3 py-3 text-left " +
                  (index === 0
                    ? "sticky left-0 z-50 w-40 bg-sky-50 dark:bg-slate-600"
                    : index === 1
                      ? "sticky left-40 z-50 w-48 bg-sky-50 dark:bg-slate-600"
                      : index === 2
                        ? "sticky left-[352px] z-50 min-w-80 bg-sky-50 dark:bg-slate-600"
                        : "")
                }
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const meta = skillMeta(row);
            return (
              <tr
                key={row.id || index}
                className="hover:bg-indigo-50/35 dark:hover:bg-indigo-900/20"
              >
                <td className="sticky left-0 z-30 w-40 border-b border-slate-100 bg-white px-3 py-2 font-semibold text-slate-700 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100">
                  {meta.chapter}
                </td>
                <td className="sticky left-40 z-30 w-48 border-b border-slate-100 bg-white px-3 py-2 font-semibold text-slate-600 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200">
                  {meta.subchapter}
                </td>
                <td className="sticky left-[352px] z-30 min-w-80 border-b border-slate-100 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-700">
                  <select
                    value={row.skill_id || "manual"}
                    onChange={(event) => {
                      const selected = library.find(
                        (skill) => String(skill.id) === event.target.value,
                      );
                      updateRow(
                        index,
                        selected
                          ? {
                              skill_id: selected.id,
                              skill_name: selected.name || selected.label,
                              skill_code: selected.code,
                              skill_chapter:
                                selected.domain_name ||
                                selected.domain ||
                                selected.family,
                              skill_subchapter:
                                selected.subdomain_name ||
                                selected.subdomain ||
                                selected.category,
                            }
                          : { skill_id: null },
                      );
                    }}
                    className={goldenInputClassName}
                  >
                    <option value="manual">Saisie autonome</option>
                    {sortedLibrary.map((skill) => (
                      <option key={skill.id} value={skill.id}>
                        {(skill.code ? String(skill.code) + " · " : "") +
                          (skill.name || skill.label)}
                      </option>
                    ))}
                  </select>
                  {!row.skill_id && (
                    <input
                      value={row.skill_name || ""}
                      onChange={(event) =>
                        updateRow(index, { skill_name: event.target.value })
                      }
                      placeholder="Nom de la compétence"
                      className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-400"
                    />
                  )}
                </td>
                <td className="border-b border-slate-100 px-3 py-2">
                  <select
                    value={row.required_level ?? 2}
                    onChange={(event) =>
                      updateRow(index, {
                        required_level: Number(event.target.value),
                      })
                    }
                    className="rounded-xl border border-slate-200 px-3 py-2"
                  >
                    {[0, 1, 2, 3, 4].map((level) => (
                      <option key={level} value={level}>
                        {level} / 4
                      </option>
                    ))}
                  </select>
                </td>
                <td className="border-b border-slate-100 px-3 py-2">
                  <input
                    type="number"
                    min="0"
                    value={row.minimum_people ?? 1}
                    onChange={(event) =>
                      updateRow(index, {
                        minimum_people: event.target.value,
                      })
                    }
                    className="w-24 rounded-xl border border-slate-200 px-3 py-2"
                  />
                </td>
                <td className="border-b border-slate-100 px-3 py-2">
                  <select
                    value={row.importance || "required"}
                    onChange={(event) =>
                      updateRow(index, { importance: event.target.value })
                    }
                    className="rounded-xl border border-slate-200 px-3 py-2"
                  >
                    {qualityReferenceOptions('skill_requirement_importance').map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </td>
                <td className="border-b border-slate-100 px-3 py-2">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={row.planned_hours || 0}
                    onChange={(event) =>
                      updateRow(index, {
                        planned_hours: event.target.value,
                      })
                    }
                    className="w-28 rounded-xl border border-slate-200 px-3 py-2"
                  />
                </td>
                <td className="border-b border-slate-100 px-3 py-2">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={row.coverage_percent || 0}
                    onChange={(event) =>
                      updateRow(index, {
                        coverage_percent: event.target.value,
                      })
                    }
                    className="w-24 rounded-xl border border-slate-200 px-3 py-2"
                  />
                </td>
                <td className="min-w-72 border-b border-slate-100 px-3 py-2">
                  <input
                    value={row.justification || ""}
                    onChange={(event) =>
                      updateRow(index, {
                        justification: event.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </GoldenSpecializedGrid>
      <P6Button
        type="button"
        onClick={() => setRows((current) => [...current, { ...emptyRow }])}
        variant="secondary"
        className="mt-4"
      >
        <Plus className="h-4 w-4" />
        Ajouter une compétence
      </P6Button>
      {error && <GoldenFormError>{error}</GoldenFormError>}
    </GoldenDrawer>
  );
}

export default function ProjectDetailPage({
  params,
  initialTab = "cockpit",
  canExport = false,
  canManage = false,
  canArchive = false,
}: {
  params: Promise<Params>;
  initialTab?: ProjectDetailTab;
  canExport?: boolean;
  canManage?: boolean;
  canArchive?: boolean;
}) {
  const { orgId, id } = use(params);
  const router = useRouter();
  const { active, allowedModules, loading:tenantLoading, switching:tenantSwitching, error:tenantError } = useP6Tenant();
  const queryClient=useQueryClient();
  const english=useP6SelectorLanguage()==='EN';
  const [, setPdfScopes] = useState<ProjectPdfScopes>({});
  const searchParams=useSearchParams();
  const context=readProjectDetailContext(searchParams,initialTab),tab:TabKey=context.view;
  const replaceContext=(updates:Record<string,string>)=>{const query=projectDetailQuery(new URLSearchParams(window.location.search),updates);window.history.replaceState(null,'',`${window.location.pathname}${query?`?${query}`:''}`);};
  const setTab=(view:TabKey)=>replaceContext({...projectDetailViewUpdate(view),
    ...(view==='planning'||view==='architecture'?{}:{[projectDependencyFromKey]:''}),
    ...(view==='team'||!readProjectTaskStaffing(searchParams).requested?{}:clearProjectTaskStaffing),
  });
  const [taskEditing, setTaskEditing] = useState<AnyRow | null>(null);
  const [satisfactionEditing, setSatisfactionEditing] = useState<AnyRow | null>(null);
  const [requestedRequirementId,setRequestedRequirementId]=useState('');
  const [mutationError, setMutationError] = useState("");
  const [skillsEditing, setSkillsEditing] = useState(false);
  const [milestoneCreating,setMilestoneCreating]=useState<string|null>(null);
  const [createdMilestoneOutsideScope,setCreatedMilestoneOutsideScope]=useState<AnyRow|null>(null);
  const [deliverableCreating,setDeliverableCreating] = useState<{taskId?:string;milestoneId?:string}|null>(null);
  const [entityEditing, setEntityEditing] = useState<{ table: ProjectEditableTable; row: AnyRow } | null>(null);
  const {skillChapter,skillSubchapter,skillResource,skillLevel,skillImportance}=context;
  const scopeSearch=context.search,scopeStatus=context.status,scopeStart=context.from,scopeEnd=context.to;
  const setSkillChapter=(value:string)=>replaceContext({skillChapter:value});
  const setSkillSubchapter=(value:string)=>replaceContext({skillSubchapter:value});
  const setSkillResource=(value:string)=>replaceContext({skillResource:value});
  const setSkillLevel=(value:string)=>replaceContext({skillLevel:value});
  const setSkillImportance=(value:string)=>replaceContext({skillImportance:value});
  const setScopeSearch=(value:string)=>replaceContext({q:value});
  const setScopeStatus=(value:string)=>replaceContext({scopeStatus:value});
  const setScopeStart=(value:string)=>replaceContext({scopeFrom:value});
  const setScopeEnd=(value:string)=>replaceContext({scopeTo:value});
  const query = useQuery({
    queryKey: ["project-detail", orgId, id],
    queryFn: () => loadProject(orgId, id),
  });
  if (query.isLoading)
    return (
      <GoldenPanel as="div" className="p-6 text-sm font-semibold text-slate-500">
        Chargement du cockpit projet…
      </GoldenPanel>
    );
  const commerceVisible = !tenantLoading && !tenantSwitching && !tenantError
    && (active?.id === orgId || active?.slug === orgId)
    && allowedModules.includes('projects') && allowedModules.includes('commerce');
  const partial = query.error instanceof ProjectDetailSourcesUnavailable ? query.error : null;
  if (partial && !tenantLoading && !tenantSwitching && !tenantError
      && active?.id === partial.organizationId && (active.id === orgId || active.slug === orgId)
      && allowedModules.includes('projects') && partial.project.id === id) {
    const planningUnavailable = partial.cause instanceof ProjectPlanningTasksUnavailable;
    return <div className="space-y-4" data-project-partial-coverage>
      <P6PageHeader title={[partial.project.code, partial.project.name].filter(Boolean).join(' · ')}
        actions={commerceVisible ? <ProjectCommercialLinks orgId={orgId} project={partial.project} english={english}/> : undefined}/>
      <P6CoverageNotice title={planningUnavailable
        ? english ? 'Project tasks unavailable' : 'Tâches projet indisponibles'
        : english ? 'Some project sources are unavailable' : 'Certaines sources projet sont indisponibles'} tone="warning"
        action={<P6Button onClick={()=>void query.refetch()} disabled={query.isFetching}>{english?'Retry':'Réessayer'}</P6Button>}>
        {english?'Reload the project before reviewing schedules, reports or totals.':'Rechargez le projet avant de consulter le planning, les rapports ou les totaux.'}
      </P6CoverageNotice>
    </div>;
  }
  if (query.error || !query.data)
    return <P6EmptyState title={english?'Project unavailable':'Projet indisponible'}
      description={english?'The project could not be verified in the current scope.':'La fiche projet n’a pas pu être vérifiée dans le périmètre courant.'}
      action={<P6Button onClick={()=>void query.refetch()} disabled={query.isFetching}>{english?'Retry':'Réessayer'}</P6Button>}/>;
  const data = query.data;
  const project = data.project;
  const portfolioHref=projectPortfolioHref(orgId,id,searchParams);
  const resourceProjectionHref=projectResourceProjectionHref(orgId,id,tab,searchParams);
  const openQualityRecord=(table:QualityRecordTable,row:AnyRow)=>replaceContext({view:'quality',qualityTable:table,qualityRecord:String(row.id),qualityAction:'',projectDeliverable:''});
  const closeQualityRecord=()=>replaceContext(clearProjectQualitySelection);
  const setQualityAction=(qualityAction:string)=>replaceContext({qualityAction});
  const projectDocumentsHref = active?.id === data.organization.id
    && allowedModules.includes("projects") && allowedModules.includes("documents")
    ? projectDocumentCatalogueHref(orgId)
    : null;
  const assistantHref = active?.id === data.organization.id
    && allowedModules.includes("projects") && allowedModules.includes("documents")
    ? pulseProjectLaunchHref(orgId,id,tab) : null;
  const scopedFinanceHref = active?.id === data.organization.id
    && allowedModules.includes("projects") && allowedModules.includes("finance")
    ? financeProjectHref(orgId,id) : null;
  const canReadProjectAudit = active?.id === data.organization.id
    && Boolean(active&&(active.id===orgId||active.slug===orgId))
    && allowedModules.includes('projects') && allowedModules.includes('quality');
  const canReadPlanningDeliverables=canReadProjectAudit;
  const auditRegisterHref=canReadProjectAudit?projectAuditRegisterHref(orgId,project.id,{view:tab,search:searchParams}):null;
  const staffingNeedsHref = active?.id === data.organization.id
    && allowedModules.includes("projects") && allowedModules.includes("resources")
    ? projectStaffingHref(orgId,id,"needs") : null;
  const staffingAssignmentsHref = active?.id === data.organization.id
    && allowedModules.includes("projects") && allowedModules.includes("resources")
    ? projectStaffingHref(orgId,id,"assignments") : null;
  const scopeActive = Boolean(
    scopeSearch || scopeStatus || scopeStart || scopeEnd,
  );
  const matchesScope = (row: AnyRow) => {
    const searchable = Object.values(row)
      .map((value) => filterText(value))
      .join(" ")
      .toLocaleLowerCase("fr");
    const status = String(
      row.status || row.quality_status || row.answer || "",
    ).toLocaleLowerCase("fr");
    const date = String(
      row.start_date ||
        row.period_start ||
        row.planned_date ||
        row.forecast_date ||
        row.due_date ||
        row.created_at ||
        "",
    ).slice(0, 10);
    return (
      (!scopeSearch ||
        searchable.includes(scopeSearch.toLocaleLowerCase("fr"))) &&
      (!scopeStatus || status === scopeStatus) &&
      (!scopeStart || !date || date >= scopeStart) &&
      (!scopeEnd || !date || date <= scopeEnd)
    );
  };
  const scopedTasks = data.tasks.filter(matchesScope);
  const canEditTask=canManage&&data.dependenciesAvailable;
  const taskView=tab==='architecture'?'architecture':'planning';
  const milestoneSelection=readProjectPlanningMilestone(searchParams);
  const planningMilestoneRequested=tab==='planning'&&milestoneSelection.requested;
  const planningTaskRequested=(tab==='planning'||tab==='architecture')&&Boolean(context.planningTask)&&!planningMilestoneRequested;
  const planningTaskId=projectPlanningTaskId(context.planningTask);
  const taskInProject=(task:AnyRow)=>task.organization_id===data.organization.id&&task.project_id===project.id;
  const planningTask=planningTaskRequested&&planningTaskId?scopedTasks.find((task:AnyRow)=>taskInProject(task)&&projectPlanningTaskId(task.id)===planningTaskId):null;
  const taskStaffingSelection=readProjectTaskStaffing(searchParams);
  const taskStaffingView=tab==='team'&&taskStaffingSelection.requested;
  const canOpenTaskStaffing=!tenantLoading&&!tenantSwitching&&!tenantError&&active?.id===data.organization.id
    && (active?.id===orgId||active?.slug===orgId) && allowedModules.includes('projects') && allowedModules.includes('resources');
  const taskStaffingHref=canOpenTaskStaffing&&planningTask&&!planningTask.archived_at
    ?projectTaskStaffingHref(orgId,id,planningTask.id,taskView,searchParams):null;
  const planningDeliverables=planningTask&&canReadPlanningDeliverables?projectPlanningDeliverables(data.organization.id,id,planningTask.id,data.deliverables):[];
  const taskMilestones=planningTask&&canReadPlanningDeliverables&&data.deliverablesAvailable
    ?projectTaskMilestoneLinks<AnyRow>(orgId,data.organization.id,id,planningTask.id,planningDeliverables,data.milestones,searchParams):[];
  const planningDependencies=planningTask&&data.dependenciesAvailable?projectTaskDependencies(data.organization.id,id,planningTask.id,scopedTasks,data.dependencies,readProjectDependencyFrom(searchParams)):null;
  const closePlanningTask=()=>replaceContext(projectTaskDependencySelection(''));
  const openTask=(task:AnyRow,view:'planning'|'architecture')=>{
    const planningTask=projectPlanningTaskId(task.id);
    if(planningTask&&taskInProject(task))replaceContext({view,...projectTaskDependencySelection(planningTask),planningMilestone:''});
  };
  const openPlanningTask=(task:AnyRow)=>openTask(task,'planning');
  const scopedActions = data.actions.filter(matchesScope);
  const scopedMilestones = data.milestones.filter(matchesScope);
  const planningMilestone=planningMilestoneRequested&&milestoneSelection.id?scopedMilestones.find((row:AnyRow)=>projectPlanningTaskId(row.id)===milestoneSelection.id):null;
  const openPlanningMilestone=(row:AnyRow)=>{
    const milestoneId=projectPlanningTaskId(row.id);
    if(!milestoneId)return false as const;
    replaceContext({view:'planning',...projectTaskDependencySelection(''),planningMilestone:milestoneId});
  };
  const closePlanningMilestone=()=>replaceContext({planningMilestone:''});
  const milestoneDeliverables=planningMilestone&&canReadPlanningDeliverables?projectMilestoneDeliverables(data.organization.id,id,String(planningMilestone.id),data.deliverables):[];
  const scopedDeliverables = data.deliverables.filter(matchesScope);
  const deliverableSelection=readProjectDeliverableSelection(searchParams);
  const projectDeliverableRequested=(tab==='quality'||tab==='cockpit'||tab==='planning'||tab==='architecture')&&deliverableSelection.requested;
  const fromPlanning=tab==='planning'||tab==='architecture';
  const deliveryRegister=fromPlanning?data.deliverables:scopedDeliverables;
  const selectedDeliverable=projectDeliverableRequested?resolveProjectDeliverable<AnyRow>(data.organization.id,id,deliverableSelection.id,deliveryRegister):null;
  const projectDeliverable=selectedDeliverable&&(!fromPlanning||
    (planningTask&&selectedDeliverable.task_id===planningTask.id)||(planningMilestone&&selectedDeliverable.milestone_id===planningMilestone.id))?selectedDeliverable:null;
  const canCreatePlanningDeliverable=canManage&&data.deliverablesAvailable&&(tab==='planning'||tab==='architecture');
  const deliveryReadUnavailable=english?'The project deliverable register could not be verified. Refresh to try again.':'Le registre des livrables du projet n’a pas pu être vérifié. Actualisez pour réessayer.';
  const planningChoices=(rows:AnyRow[])=>rows.flatMap(row=>{
    const choiceId=projectPlanningTaskId(row.id);
    if(!choiceId||row.organization_id!==data.organization.id||row.project_id!==id||row.archived_at)return [];
    return [{id:choiceId,name:String(row.name||row.code||choiceId),
      due_date:typeof row.due_date==='string'?row.due_date:null,
      planned_date:typeof row.planned_date==='string'?row.planned_date:null,
      forecast_date:typeof row.forecast_date==='string'?row.forecast_date:null,
      assignee_employee_id:projectPlanningTaskId(row.assignee_employee_id),
    }];
  });
  const createdDeliverable=(recordId:string)=>{
    if(!projectPlanningTaskId(recordId))return;
    replaceContext({view:tab,...clearProjectQualitySelection,projectDeliverable:recordId});
    void query.refetch();
  };
  const closeProjectDeliverable=()=>replaceContext({projectDeliverable:''});
  const openProjectDeliverable=(row:AnyRow,view:'quality'|'cockpit'='quality')=>{
    const recordId=projectPlanningTaskId(row.id);
    if(!recordId||!resolveProjectDeliverable<AnyRow>(data.organization.id,id,recordId,scopedDeliverables))return false as const;
    replaceContext({view,...clearProjectQualitySelection,projectDeliverable:recordId});
  };
  const deliveryEditorCanSave=canManage&&!tenantLoading&&!tenantSwitching&&!tenantError&&active?.id===data.organization.id
    &&(active?.id===orgId||active?.slug===orgId)&&allowedModules.includes('projects');
  const openProjectDeliverableEditor=(row:AnyRow)=>{
    if(!deliveryEditorCanSave||!resolveProjectDeliverable<AnyRow>(data.organization.id,id,projectPlanningTaskId(row.id),deliveryRegister)
      ||(fromPlanning&&projectDeliverable?.id!==row.id))return;
    if(!fromPlanning)openProjectDeliverable(row,tab==='cockpit'?'cockpit':'quality');
    setEntityEditing({table:'project_deliverables',row});
  };
  const acceptVerifiedDeliverable=(stored:Record<string,unknown>)=>{
    const row=resolveProjectDeliverable(data.organization.id,id,projectPlanningTaskId(stored.id),[stored]);
    if(!row||!deliveryEditorCanSave)return;
    queryClient.setQueryData<Awaited<ReturnType<typeof loadProject>>>(['project-detail',orgId,id],current=>current&&({
      ...current,deliverables:current.deliverables.map((item:AnyRow)=>item.id===row.id
        ? {...row,owner_name:row.owner_name||employeeName(typeof row.owner_employee_id==='string'?current.employeeMap.get(row.owner_employee_id):undefined)}
        : item),
    }));
  };
  const acceptVerifiedMilestone=(stored:Record<string,unknown>,allowInsert=false)=>{
    const recordId=projectPlanningTaskId(stored.id);
    if(!recordId||!deliveryEditorCanSave||stored.organization_id!==data.organization.id||stored.project_id!==id||stored.archived_at!==null)return;
    queryClient.setQueryData<Awaited<ReturnType<typeof loadProject>>>(['project-detail',orgId,id],current=>{
      if(!current||current.organization.id!==data.organization.id)return current;
      const milestone={...stored,owner_name:employeeName(typeof stored.owner_employee_id==='string'?current.employeeMap.get(stored.owner_employee_id):undefined,stored.owner_name)};
      return {...current,milestones:current.milestones.some((item:AnyRow)=>item.id===recordId)
        ?current.milestones.map((item:AnyRow)=>item.id===recordId?milestone:item)
        :allowInsert?[...current.milestones,milestone]:current.milestones,
      };
    });
  };
  const canReadMilestoneCreation=active?.id===data.organization.id&&!tenantLoading&&!tenantSwitching&&!tenantError&&
    (active?.id===orgId||active?.slug===orgId)&&allowedModules.includes('projects');
  const canCreateMilestone=canReadMilestoneCreation&&canManage&&!project.archived_at&&
    !['cancelled','closed','archived'].includes(String(project.status??'').toLowerCase());
  const acceptCreatedMilestone=(stored:Record<string,unknown>)=>{
    if(!canReadMilestoneCreation||!milestoneCreating||window.location.pathname!==milestoneCreating||readProjectDetailContext(new URLSearchParams(window.location.search),initialTab).view!=='planning')return;
    acceptVerifiedMilestone(stored,true);
    if(matchesScope(stored)){setCreatedMilestoneOutsideScope(null);replaceContext({view:'planning',...projectTaskDependencySelection(''),planningMilestone:String(stored.id),projectDeliverable:''});}
    else setCreatedMilestoneOutsideScope(stored);
    void query.refetch();
  };
  const qualityDeliverableHref=projectDeliverable&&canReadPlanningDeliverables?projectDeliverableQualityHref(orgId,projectDeliverable,searchParams,tab==='cockpit'||tab==='planning'||tab==='architecture'?tab:'quality'):null;
  const scopedRisks = data.risks.filter(matchesScope);
  const riskCell=context.riskMatrixCell;
  const riskRegisterRows=riskCell?scopedRisks.filter((row:AnyRow)=>projectRiskMatchesMatrixCell(row,riskCell)):scopedRisks;
  const qualityRows=context.qualityTable==='project_nonconformities'?data.nonconformities:context.qualityTable==='project_actions'?data.actions:[];
  const qualityContext=projectDeliverableRequested?{...context,qualityRecord:''}:context;
  const {requested:qualityRecordRequested,row:qualityViewing}=projectQualityDetailSelection<AnyRow>(qualityContext,qualityRows,riskRegisterRows);
  const clearRiskCell=()=>replaceContext({riskExposure:'',riskCell:''});
  function selectRiskCell(cell:ProjectRiskMatrixCell){
    replaceContext({view:'quality',riskExposure:cell.exposure,riskCell:`${cell.probability}-${cell.impact}`});
    document.getElementById('project-risk-register')?.focus({preventScroll:false});
  }
  const scopedNonconformities = data.nonconformities.filter(matchesScope);
  const visibleObjectCount = [
    scopedTasks,
    scopedActions,
    scopedDeliverables,
    scopedRisks,
    scopedNonconformities,
  ].reduce((sum, rows) => sum + rows.length, 0);
  const totalObjectCount = [
    data.tasks,
    data.actions,
    data.deliverables,
    data.risks,
    data.nonconformities,
  ].reduce((sum, rows) => sum + rows.length, 0);
  const scopedFinancials = data.financials.filter(matchesScope);
  const scopedSatisfaction = data.satisfaction.filter(matchesScope);
  const scopedAudit = data.audit.filter(matchesScope);
  const scopedAuditResponses = data.auditResponses.filter(matchesScope);
  const scopeStatuses = [
    ...new Set(
      [
        ...data.tasks,
        ...data.actions,
        ...scopedMilestones,
        ...scopedDeliverables,
        ...data.risks,
        ...data.nonconformities,
        ...data.audit,
      ]
        .map((row: AnyRow) =>
          String(
            row.status || row.quality_status || row.answer || "",
          ).toLocaleLowerCase("fr"),
        )
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, "fr"));
  const latestFinance = data.financials[data.financials.length - 1] || {};
  const forecastRevenue = p6SumMeasuredNumbers(scopedFinancials.map((row: AnyRow) => row.forecast_production_amount));
  const forecastCosts = p6SumMeasuredNumbers(scopedFinancials.map((row: AnyRow) => row.forecast_cost_amount));
  const forecastMargin = forecastRevenue !== null && forecastCosts !== null ? forecastRevenue - forecastCosts : null;
  const recorded = summarizeFinancePeriods(scopedFinancials.map((row: AnyRow) => ({ ...row, actual_cost: row.actual_cost ?? row.ac })));
  const recordedRevenue = recorded.totals.production;
  const recordedCosts = recorded.totals.costs;
  // A period initialized with two zeros does not attest realized activity.
  const recordedMargin = recordedRevenue !== null && recordedCosts !== null && (recordedRevenue !== 0 || recordedCosts !== 0)
    ? recorded.margin
    : null;
  const earnedValue = projectScopedEarnedValue(scopedFinancials);
  const financeLocale = english ? "en" : "fr";
  const financeMoney = (value: number | null) => formatP6Currency(value, { locale: financeLocale });
  const evmIndex = (value: number | null, precision: number) => formatP6Number(value, { precision, locale: financeLocale });
  const latestHealth = data.health[data.health.length - 1] || {};
  const criticalRisks = data.risks.filter(
    (risk: AnyRow) =>
      (riskScore(risk.probability,risk.impact) ?? 0) >= 8
      && !risk.archived_at && !['closed','accepted'].includes(risk.status),
  ).length;
  const riskExposureLabels = riskExposureCopy(english);
  const activeDeliverables=data.deliverables.filter((row:AnyRow)=>!row.archived_at);
  const lateDeliverables = data.deliverablesAvailable ? activeDeliverables.filter(
    (row: AnyRow) => deliveryIsOverdue(row, new Date().toISOString().slice(0, 10)),
  ).length : null;
  const financialSeries = scopedFinancials.map((row: AnyRow) => {
    const costs = financePeriodActualCost({ actual_cost: row.actual_cost ?? row.ac });
    const production = measuredNumber(row.production_amount);
    return {
      month: formatMonth(row.period_start),
      pv: measuredNumber(row.pv ?? row.planned_value),
      ev: measuredNumber(row.ev ?? row.earned_value),
      ac: measuredNumber(row.ac ?? row.actual_cost),
      costs,
      production,
      billed: measuredNumber(row.invoiced_amount),
      margin: financialMarginRate(production, costs),
      plannedCosts: measuredNumber(row.forecast_cost_amount),
      plannedProduction: measuredNumber(row.forecast_production_amount),
    };
  });
  const financeCoverage=projectFinanceCoverage(financialSeries);
  const satisfactionRadar = [
    [english ? "Listening" : "Écoute client", "customer_listening_score"],
    [english ? "Planning" : "Planification", "planning_score"],
    [english ? "Skills" : "Compétences", "technical_skills_score"],
    [english ? "Metrics" : "Indicateurs", "monitoring_score"],
    [english ? "Risks" : "Risques", "risk_management_score"],
  ].map(([name,key])=>{
    const scores=scopedSatisfaction.map((row:AnyRow)=>measuredNumber(row[key])).filter((value:number|null):value is number=>value!==null);
    return {name,score:scores.length?scores.reduce((sum:number,value:number)=>sum+value,0)/scores.length:null};
  });
  const skillCatalogById = new Map<string, AnyRow>(
    data.skillLibrary.map((row: AnyRow) => [String(row.id), row]),
  );
  const skillMeta = (row: AnyRow) => {
    const catalog = skillCatalogById.get(String(row.skill_id)) || {};
    const [legacyChapter = "Général", legacySubchapter = "Compétences"] =
      String(row.skill_family || "Général / Compétences")
        .split("/")
        .map((value: string) => value.trim());
    return {
      chapter: catalog.family || row.skill_chapter || legacyChapter,
      subchapter: catalog.category || row.skill_subchapter || legacySubchapter,
      chapterCode: catalog.chapter_code || "—",
      subchapterCode: catalog.subchapter_code || "—",
      skillCode: catalog.code || row.skill_code || "—",
    };
  };
  const skillChapters: string[] = [
    ...new Set<string>(
      data.skillLibrary
        .map((row: AnyRow) => String(row.family || ""))
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
  const skillSubchapters: string[] = [
    ...new Set<string>(
      data.skillLibrary
        .filter((row: AnyRow) => !skillChapter || row.family === skillChapter)
        .map((row: AnyRow) => String(row.category || ""))
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
  const scopedSkills = data.skills.filter((row: AnyRow) => {
    const meta = skillMeta(row);
    const searchable =
      `${meta.chapter} ${meta.subchapter} ${row.skill_name || ""} ${row.justification || ""}`.toLocaleLowerCase(
        "fr",
      );
    return (
      (!scopeSearch ||
        searchable.includes(scopeSearch.toLocaleLowerCase("fr"))) &&
      (!skillChapter || meta.chapter === skillChapter) &&
      (!skillSubchapter || meta.subchapter === skillSubchapter) &&
      (!skillLevel || Number(row.required_level) === Number(skillLevel)) &&
      (!skillImportance || row.importance === skillImportance)
    );
  });
  const assignedEmployeeIds = [
    ...new Set<string>(
      [...data.assignments, ...data.staffingAssignments]
        .map((row: AnyRow) => String(row.employee_id || ""))
        .filter(Boolean),
    ),
  ];
  const skillToday=new Date().toISOString().slice(0,10);
  const skillReferenceDate=project.end_date&&project.end_date>skillToday?String(project.end_date):skillToday;
  const skillGapRows = scopedSkills
    .flatMap((requirement: AnyRow) =>
      assignedEmployeeIds.map((employeeId) => {
        const employee = data.employeeMap.get(employeeId) || {};
        const assessment = canonicalAssessment(data.employeeSkills, employeeId, String(requirement.skill_id));
        const assessmentRecord=assessment?data.employeeSkills.find((row:AnyRow)=>row.id===assessment.id):undefined;
        const currentLevel = assessmentLevel(assessment);
        const validatedLevel=validatedAssessmentLevel(assessment,skillReferenceDate);
        const requiredLevel = Number(requirement.required_level || 0);
        const meta = skillMeta(requirement);
        return {
          id: `${requirement.id}-${employeeId}`,
          requirement_id: requirement.id,
          canonical_skill_id:requirement.skill_id,
          archived_at: requirement.archived_at,
          employee_id: employeeId,
          resource_name: employeeName(employee),
          ...meta,
          skill_name: requirement.skill_name,
          current_level: currentLevel,
          validated_level:validatedLevel,
          validation_label:assessment?resourceSkillValidation(assessment,skillReferenceDate).label:"Évaluation non disponible",
          valid_until:assessment?.valid_until??null,
          required_level: requiredLevel,
          gap: validatedLevel == null ? null : Math.max(0, requiredLevel - validatedLevel),
          importance: requirement.importance,
          evidence: assessment ? data.employeeSkills.find((row: AnyRow) => row.id === assessment.id)?.evidence || "Aucune preuve enregistrée" : "Preuve non disponible sous les droits courants",
          validation_status: assessment?.validation_status || "Évaluation non disponible",
          assessment_date: assessmentRecord?.assessment_date ?? null,
          assessment_reference: assessment?.id ? `Évaluation RH · ${assessment.id}` : 'Évaluation non disponible sous les droits courants',
          project_reference: `${project.code} · ${project.name}`,
          action:
            validatedLevel == null
              ? "Vérifier la validation et sa validité ; aucun déficit ni niveau validé présumé"
              : requiredLevel - validatedLevel >= 2
                ? "Formation certifiante et tutorat projet"
                : requiredLevel > validatedLevel
                  ? "Accompagnement ciblé et mise en situation"
                  : "Maintenir et valoriser le niveau",
        };
      }),
    )
    .filter(
      (row: AnyRow) => !skillResource || row.employee_id === skillResource,
    );
  const skillRadar = scopedSkills
    .slice()
    .sort((left: AnyRow, right: AnyRow) =>
      String(skillMeta(left).skillCode).localeCompare(
        String(skillMeta(right).skillCode),
        "fr",
        { numeric: true },
      ),
    )
    .slice(0, 12)
    .map((row: AnyRow) => {
      const assessments = skillGapRows.filter(
        (item: AnyRow) => item.canonical_skill_id === row.skill_id && item.validated_level != null,
      );
      return {
        name: row.skill_name,
        besoin: Number(row.required_level || 0),
        équipe: assessments.length
          ? Number(
              (
                assessments.reduce(
                  (sum: number, item: AnyRow) =>
                    sum + Number(item.validated_level),
                  0,
                ) / assessments.length
              ).toFixed(2),
            )
          : null,
      };
    });
  const tabs = [
    { key: "cockpit", label: "Cockpit", icon: Gauge },
    { key: "architecture", label: "WBS", icon: Network },
    { key: "planning", label: "Planning", icon: CalendarDays },
    { key: "team", label: "Compétences", icon: Users },
    { key: "quality", label: "Qualité", icon: ShieldAlert },
    { key: "finance", label: "Finance", icon: CircleDollarSign },
    { key: "access", label: "Historique", icon: ShieldAlert },
  ] as const;
  async function archiveEntity(table: "project_projects" | ProjectEditableTable | "project_tasks" | "project_skill_requirements" | "project_satisfaction_surveys", row: AnyRow, archive: boolean) {
    if (!canArchive) return;
    setMutationError("");
    try {
      await mutateProjectRecord({orgId,projectId:id,recordId:String(row.id),table:table as ProjectMutationTable,operation:archive?"archive":"reactivate"});
    } catch (error) {
      setMutationError(error instanceof Error ? error.message : "SERVER_MUTATION_REJECTED");
      return;
    }
    void query.refetch();
  }
  const hasOpenForm = Boolean(milestoneCreating&&tab==='planning') || skillsEditing || qualityRecordRequested || projectDeliverableRequested || planningTaskRequested || planningMilestoneRequested || Boolean(canManage && (
    entityEditing || satisfactionEditing || taskEditing || deliverableCreating
  ));
  return (
    <ProjectCapabilityContext.Provider value={{ canExport }}><ProjectPdfScopeContext.Provider value={setPdfScopes}>
      <P6PageShell className="project-module project-golden-detail" composition={{
        header: <P6PageHeader
          title={`${project.code} · ${project.name}`}
          subtitle="Cockpit projet complet : exécution, charge, compétences, qualité, risques, finance, performance et décisions."
           helpAction={<> {<PageHelp
                title="Aide Projet"
                content={{
                  objective: `Piloter ${project.code} du cadrage à la clôture avec une lecture unique du réalisé et du reste à faire.`,
                  audience: ["Direction", "Chef de projet", "Équipe"],
                  whenToUse: [
                    "Revue projet",
                    "Arbitrage",
                    "Préparation de comité",
                  ],
                  whyItMatters:
                    "Les décisions relient planning, charge, coûts, risques, qualité et valeur client.",
                  howToRead: [
                    "Commencer par le cockpit",
                    "Ouvrir Architecture / WBS avant Planning",
                    "Vérifier les preuves avant clôture",
                    "Dans Identité et gouvernance, ouvrir la commande liée pour consulter les lignes et le rapprochement de la commande retenue au transfert Commerce.",
                    "Dans Objets liés au projet, Préparer le résumé dans l’Assistant reprend la référence du dossier lorsque vous avez accès à Projet et Documents.",
                  ],
                  recommendedActions: [
                    "Actualiser le réalisé",
                    "Traiter les écarts",
                    "Tracer la décision",
                  ],
                  commonMistakes: [
                    "Confondre temps écoulé et avancement",
                    "Modifier une baseline sans preuve",
                  ],
                  practicalExample:
                    "Un SPI inférieur à 1 déclenche une revue du chemin critique et de la charge.",
                }}
              />} </>} actions={<Link href={portfolioHref} className={goldenSecondaryButtonClassName} prefetch={false}><ArrowLeft size={16} aria-hidden/>{english?'Back to the portfolio':'Retour au portefeuille'}</Link>} primaryAction={tab === "team" && !taskStaffingView && (
             <P6Button variant="primary" onClick={() => setSkillsEditing(true)}>
               <Plus className="h-4 w-4" aria-hidden/>
               Définir les besoins de compétences
             </P6Button>
           )}
        />,
        form: hasOpenForm && <>
          {planningTaskRequested&&!taskEditing&&!deliverableCreating&&!projectDeliverableRequested&&!milestoneCreating&&<P6Drawer title={planningTask?String(planningTask.name):(english?'Task details':'Détail de la tâche')} subtitle={planningTask?String(planningTask.code??planningTask.wbs_code??''):undefined} onClose={closePlanningTask} size="large"
            actions={planningTask&&<>{taskStaffingHref&&<Link href={taskStaffingHref} prefetch={false} className={goldenSecondaryButtonClassName}><Users size={16} aria-hidden/>{english?'View task assignments':'Voir les affectations de la tâche'}</Link>}{canEditTask&&<P6Button onClick={()=>setTaskEditing(planningTask)}>{english?'Edit task':'Modifier la tâche'}</P6Button>}{canManage&&canCreatePlanningDeliverable&&!planningTask.archived_at&&<P6Button onClick={()=>setDeliverableCreating({taskId:String(planningTask.id)})}>{english?'Create linked deliverable':'Créer un livrable lié'}</P6Button>}</>}>
            {planningTask?<div className="space-y-3"><P6PropertyGrid columns={2} items={[
              {label:english?'Start':'Début',value:formatP6Date(planningTask.start_date,{locale:english?'en':'fr'})},
              {label:english?'Due date':'Échéance',value:formatP6Date(planningTask.due_date,{locale:english?'en':'fr'})},
              {label:english?'Progress':'Avancement',value:formatP6Percent(measuredNumber(planningTask.progress_percent),{locale:english?'en':'fr',precision:1})},
              {label:english?'Recorded deliverable reference':'Référence de livrable saisie',value:planningTask.deliverable_reference??'—'},
            ]}/><p className="whitespace-pre-wrap text-sm">{planningTask.description|| (english?'No description':'Description non renseignée')}</p>
            {!data.dependenciesAvailable&&<p role="status" className="text-sm">{projectPlanningDependencyMessage(english)}</p>}
            {planningDependencies&&<ProjectTaskDependencyRead data={planningDependencies} locale={english?'en':'fr'}
              onOpenTask={taskId=>replaceContext(projectTaskDependencySelection(taskId,planningTask.id))}
              onReturnTask={taskId=>replaceContext(projectTaskDependencySelection(taskId))}/>}
            {taskMilestones.length>0&&<P6SectionCard title={english?'Linked milestones':'Jalons liés'}>
              <ul className="flex flex-wrap gap-2">{taskMilestones.map(({row,href})=><li key={String(row.id)}>
                <Link href={href} prefetch={false} className={goldenSecondaryButtonClassName}>
                  {[row.code,row.name].filter(Boolean).join(' · ')||(english?'Open milestone':'Ouvrir le jalon')}
                </Link>
              </li>)}</ul>
            </P6SectionCard>}
            {canReadPlanningDeliverables&&<P6SectionCard title={english?'Linked deliverables':'Livrables liés'}>
              {!data.deliverablesAvailable?<p role="status" className="text-sm">{deliveryReadUnavailable}</p>:planningDeliverables.length?<ul className="flex flex-wrap gap-2">{planningDeliverables.map(deliverable=>{
                const href=projectPlanningDeliverableHref(orgId,deliverable,searchParams,taskView);
                return href&&<li key={String(deliverable.id)}><Link href={href} prefetch={false} className={goldenSecondaryButtonClassName}>{[deliverable.code,deliverable.name].filter(Boolean).join(' · ')||(english?'Open deliverable':'Ouvrir le livrable')}</Link></li>;
              })}</ul>:<p className="text-sm">{english?'No accessible deliverable is linked to this task.':'Aucun livrable accessible n’est lié à cette tâche.'}</p>}
            </P6SectionCard>}</div>:<P6EmptyState
              title={english?'Task unavailable':'Tâche indisponible'} description={english?'The requested task is unavailable in the current project scope.':'La tâche demandée est indisponible dans le périmètre actuel du projet.'}
              action={<P6Button onClick={closePlanningTask}>{taskView==='architecture'?(english?'Back to WBS':'Revenir à la WBS'):(english?'Back to planning':'Revenir au planning')}</P6Button>}/>}
          </P6Drawer>}
          {planningMilestoneRequested&&!entityEditing&&!deliverableCreating&&!projectDeliverableRequested&&!milestoneCreating&&(planningMilestone?<ProjectTimelineMilestoneDrawer row={planningMilestone} onClose={closePlanningMilestone}
            onEdit={deliveryEditorCanSave?()=>setEntityEditing({table:'project_milestones',row:planningMilestone}):undefined} backLabel={english?'Back to planning':'Revenir au planning'}>
            {canCreatePlanningDeliverable&&!planningMilestone.archived_at&&<P6Button onClick={()=>setDeliverableCreating({milestoneId:String(planningMilestone.id)})}>{english?'Create linked deliverable':'Créer un livrable lié'}</P6Button>}
            {canReadPlanningDeliverables&&<P6SectionCard title={english?'Linked deliverables':'Livrables liés'}>
              {!data.deliverablesAvailable?<p role="status" className="text-sm">{deliveryReadUnavailable}</p>:milestoneDeliverables.length?<ul className="flex flex-wrap gap-2">{milestoneDeliverables.map(deliverable=>{
                const href=projectMilestoneDeliverableHref(orgId,deliverable,searchParams);
                return href&&<li key={String(deliverable.id)}><Link href={href} prefetch={false} className={goldenSecondaryButtonClassName}>{[deliverable.code,deliverable.name].filter(Boolean).join(' · ')||(english?'Open deliverable':'Ouvrir le livrable')}</Link></li>;
              })}</ul>:<p className="text-sm">{english?'No accessible deliverable is linked to this milestone.':'Aucun livrable accessible n’est lié à ce jalon.'}</p>}
            </P6SectionCard>}
          </ProjectTimelineMilestoneDrawer>:<P6Drawer title={english?'Milestone details':'Détail du jalon'} onClose={closePlanningMilestone}>
            <P6EmptyState title={english?'Milestone unavailable':'Jalon indisponible'} description={english?'The requested milestone is unavailable in the current project scope.':'Le jalon demandé est indisponible dans le périmètre actuel du projet.'} action={<P6Button onClick={closePlanningMilestone}>{english?'Back to planning':'Revenir au planning'}</P6Button>}/>
          </P6Drawer>)}
          {projectDeliverableRequested&&!entityEditing&&!deliverableCreating&&!milestoneCreating&&(projectDeliverable
            ?<ProjectDeliverableReadDrawer row={projectDeliverable} project={data.project} onClose={closeProjectDeliverable} qualityHref={qualityDeliverableHref}
              onEdit={deliveryEditorCanSave?()=>openProjectDeliverableEditor(projectDeliverable):undefined}/>
            :<P6Drawer title={english?'Deliverable details':'Fiche livrable'} onClose={closeProjectDeliverable}>
              {query.isFetching?<p role="status">{english?'Reading the deliverable…':'Lecture du livrable…'}</p>:<P6EmptyState title={english?'Deliverable unavailable':'Livrable indisponible'} description={!data.deliverablesAvailable?deliveryReadUnavailable:english?'The deliverable may have left the current filters or its planning link may have changed. Return to the register to review the current scope.':'Le livrable peut être sorti des filtres courants ou son lien de planning peut avoir changé. Revenez au registre pour consulter le périmètre actuel.'}
                action={<P6Button onClick={closeProjectDeliverable}>{fromPlanning?(english?'Back to the planning record':'Retour à l’objet du planning'):(english?'Back to deliverables':'Retour aux livrables')}</P6Button>}/>}
            </P6Drawer>)}
          {qualityViewing&&<CanonicalQualityRecordForm key={`view-${context.qualityTable}-${String(qualityViewing.id)}`} initialMode="view" table={context.qualityTable as QualityRecordTable} row={qualityViewing} orgId={orgId} projectId={id} selectedActionId={context.qualityAction} onSelectedActionIdChange={setQualityAction} onClose={closeQualityRecord} onSaved={()=>void query.refetch()}/>}
          {qualityRecordRequested&&!qualityViewing&&<P6EmptyState title={english?'Quality record unavailable':'Objet Qualité non accessible'} description={english?'The requested record is unavailable in the current Project and Quality scope.':'La fiche demandée est indisponible dans le périmètre Projet et Qualité courant.'} action={<P6Button onClick={closeQualityRecord}>{english?'Back to the Quality register':'Retour au registre Qualité'}</P6Button>}/>}
          {canManage && entityEditing && (isQualityRecordTable(entityEditing.table) ? <CanonicalQualityRecordForm key={String(entityEditing.row.id??entityEditing.table)} table={entityEditing.table} row={entityEditing.row} orgId={orgId} projectId={id} onClose={()=>setEntityEditing(null)} onSaved={()=>void query.refetch()} /> : <ProjectEntityForm key={String(entityEditing.row.id)} table={entityEditing.table} row={entityEditing.row} organizationId={data.organization.id} projectId={id}
            auditResponseHref={canReadProjectAudit&&entityEditing.table==='project_audit_responses'?projectAuditResponseHref(orgId,id,entityEditing.row,data.projectAudits):null}
            projectWindow={entityEditing.table==='project_milestones'?{start_date:project.start_date,end_date:project.end_date}:undefined}
            canSave={entityEditing.table==='project_deliverables'||entityEditing.table==='project_milestones'?deliveryEditorCanSave:canManage} onClose={()=>setEntityEditing(null)}
            onVerifiedDeliverable={entityEditing.table==='project_deliverables'?acceptVerifiedDeliverable:undefined}
            onVerifiedMilestone={entityEditing.table==='project_milestones'?acceptVerifiedMilestone:undefined}
            onSaved={entityEditing.table==='project_deliverables'?()=>{}:()=>void query.refetch()} />)}
          {canManage && satisfactionEditing && <SatisfactionForm organizationId={data.organization.id} projects={[project]} row={satisfactionEditing} onClose={()=>setSatisfactionEditing(null)} onSaved={()=>void query.refetch()} />}
          {canEditTask && taskEditing && (
            <ProjectTaskEditDrawer
              task={taskEditing}
              organizationId={data.organization.id}
              employees={data.employees}
              tasks={data.tasks}
              dependencies={data.dependencies}
              onClose={() => setTaskEditing(null)}
              onSaved={() => void query.refetch()}
            />
          )}
          {skillsEditing && (
            <ProjectSkillRequirementsForm
              canSave={canManage}
              organizationId={data.organization.id}
              projectId={project.id}
              library={data.skillLibrary}
              initialRows={data.skills}
              onClose={() => setSkillsEditing(false)}
              onSaved={() => void query.refetch()}
            />
          )}
          {tab==='planning'&&milestoneCreating&&<ProjectMilestoneCreateForm key={id} organizationId={data.organization.id} projectId={id}
            project={project} owners={[...data.employeeMap.values()].map((person:AnyRow)=>({id:String(person.id),name:employeeName(person)}))}
            canRead={Boolean(canReadMilestoneCreation)} canSave={canCreateMilestone} onClose={()=>setMilestoneCreating(null)} onSaved={acceptCreatedMilestone}/>}
          {(tab==='quality'||canCreatePlanningDeliverable)&&canManage&&deliverableCreating&&data.deliverablesAvailable&&<ProjectDeliverableCreateForm orgId={data.organization.id} projectId={id} initialTaskId={deliverableCreating.taskId} initialMilestoneId={deliverableCreating.milestoneId} canSave={canManage} tasks={planningChoices(data.tasks)} milestones={planningChoices(data.milestones)} people={[...data.employeeMap.values()].map((person:AnyRow)=>({id:String(person.id),name:employeeName(person)}))} onClose={()=>setDeliverableCreating(null)} onSaved={createdDeliverable}/>}
        </>,
        kpis: taskStaffingView?null:tab==='planning'
          ? <ProjectExecutionDeliveryMetrics orgId={orgId} organizationId={data.organization.id} projectId={id} deliverables={scopedDeliverables}
              complete={data.deliverablesAvailable} onRetry={()=>void query.refetch()} asOf={new Date().toISOString().slice(0,10)} />
          : <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <P6KpiCard
            icon={Target}
            label="Avancement physique"
            value={percent(project.progress_percent)}
            description="Pondération du travail réellement terminé dans la WBS."
            accent="indigo"
          />
          <P6KpiCard
            icon={CircleDollarSign}
            label="Coûts prévisionnels — forecast"
            value={tab==="finance" ? financeMoney(forecastCosts) : money(p6SumMeasuredNumbers(data.financials.map((row:AnyRow)=>row.forecast_cost_amount)))}
            description="Projection des périodes financières canoniques ; ne prouve ni coûts consommés ni marge réelle."
            accent="indigo"
          />
          <P6KpiCard
            icon={Gauge}
            label="SPI / CPI"
            value={tab==="finance" ? `${evmIndex(earnedValue.spi,2)} / ${evmIndex(earnedValue.cpi,2)}` : `${Number(latestFinance.pv??latestFinance.planned_value)>0&&latestFinance.spi!=null?formatP6Number(Number(latestFinance.spi),{precision:2}):'Non calculable'} / ${Number(latestFinance.ac??latestFinance.actual_cost)>0&&latestFinance.cpi!=null?formatP6Number(Number(latestFinance.cpi),{precision:2}):'Non calculable'}`}
            description="Indices valeur acquise ; sans VP / coût réel mesuré, aucun zéro présumé."
            accent="amber"
          />
          <P6KpiCard
            icon={AlertTriangle}
            label="Points critiques"
            value={data.requirementIndicators&&lateDeliverables!==null?criticalRisks+lateDeliverables+data.requirementIndicators.criticalOpen+data.actions.filter(actionBlocksCloseout).length:'Non disponible'}
            description={`${criticalRisks} risque(s) critique(s), ${lateDeliverables??'non disponible'} livrable(s) en retard ; ${data.requirementIndicators?.criticalOpen??'non disponible'} exigence(s) critique(s) ouverte(s). Actions critiques incluses, sans lever les réserves.`}
            accent="rose"
          />
        </section>,
        scope: !taskStaffingView && ["cockpit", "planning", "team", "quality", "finance"].includes(
          tab,
        ) && (
          <GoldenFilterBlock
            title={
              tab === "team"
                ? "Recherche et périmètre des compétences"
                : "Périmètre du détail"
            }
            subtitle={
              tab === "team"
                ? "Recherchez une compétence puis affinez le radar et les écarts par ressource, chapitre, niveau et importance."
                : !data.deliverablesAvailable
                    ? (english?'The filter count excludes deliverables because their register could not be verified.':'Le compteur du périmètre exclut les livrables car leur registre n’a pas pu être vérifié.')
                    : "Affinez les objets du projet affichés dans l’onglet actif ; les cartes, tableaux et graphiques suivent ce même périmètre."
            }
            resultCount={visibleObjectCount}
            totalCount={totalObjectCount}
            active={scopeActive}
            onReset={() => {
              setScopeSearch("");
              setScopeStatus("");
              setScopeStart("");
              setScopeEnd("");
            }}
          >
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" />
              <input
                aria-label="Recherche du périmètre Projet"
                value={scopeSearch}
                onChange={(event) => setScopeSearch(event.target.value)}
                placeholder="Rechercher une tâche, un livrable, un risque, une action ou une période…"
                className={goldenInputClassName + " pl-10"}
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-300">
                Statut
              </span>
              <select
                aria-label="Statut du périmètre Projet"
                value={scopeStatus}
                onChange={(event) => setScopeStatus(event.target.value)}
                className={goldenInputClassName}
              >
                <option value="">Tous les statuts</option>
                {scopeStatuses.map((status) => (
                  <option key={status} value={status}>
                    {frenchValue(status)}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-300">
                Début de période
              </span>
              <P6DateInput
                aria-label="Début de période"
                value={scopeStart}
                onValueChange={setScopeStart}
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-300">
                Fin de période
              </span>
              <P6DateInput
                aria-label="Fin de période"
                value={scopeEnd}
                onValueChange={setScopeEnd}
              />
            </label>
          </GoldenFilterBlock>
        ),
        selector: <P6WorkflowSelector label="Section du workflow" description={`${project.code} · Projet 360`} items={tabs.map(item=>({...item,label:item.key==="cockpit"?"Vue d’ensemble":item.label,group:item.key==="cockpit"?"Vue d’ensemble":["architecture","planning"].includes(item.key)?"Exécution":["team","quality","finance"].includes(item.key)?"Performance":"Référentiel"}))} value={tab} onChange={setTab} />,
      }}>
        {!data.deliverablesAvailable&&tab!=='planning'&&<P6CoverageNotice title={english?'Deliverables unavailable':'Livrables indisponibles'} tone="warning"
          action={<P6Button onClick={()=>void query.refetch()}>{english?'Retry':'Réessayer'}</P6Button>}>{deliveryReadUnavailable}</P6CoverageNotice>}
        <P6SectionCard
          icon={BriefcaseBusiness}
          title="Identité et gouvernance"
          description="Données contractuelles, rattachement Commerce et responsabilités du projet."
          right={commerceVisible && active?.id === data.organization.id
            ? <ProjectCommercialLinks orgId={orgId} project={project} english={english}/>
            : undefined}
        >
          <P6PropertyGrid items={[
            {label:"Client",value:project.client_name},
            {label:"Chef de projet",value:project.manager_name},
            {label:"Sponsor",value:project.sponsor_name},
            {label:"Statut",value:<HrStatusBadge status={project.status}/>},
            {label:"N° Opportunité",value:projectOpportunityLabel(project)},
            {label:"Début",value:formatDate(project.start_date)},
            {label:"Fin",value:formatDate(project.end_date)},
            {label:"Santé évaluée",value:<HrStatusBadge status={assessedHealthStatus(latestHealth)} label={assessedHealthStatus(latestHealth)==='unassessed'?'Non évaluée':undefined}/>}
          ]}/>
        </P6SectionCard>
        <GoldenBlock
          semantic="priority-shortcuts"
          icon={Target}
          title="Objets liés au projet"
          subtitle="Accès directs au projet et aux objets de ses modules liés."
        >
          <P6Accordion title="Ouvrir un objet lié"><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
            {[
              [portfolioHref, "Portefeuille", BriefcaseBusiness],
              [`/${encodeURIComponent(orgId)}/pilotage/acces-partage?project=${encodeURIComponent(id)}`, "Gérer les accès", ShieldAlert],
              [`/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(id)}/planning`, "Planning", CalendarDays],
              [`/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(id)}/reports`, "Rapports", BarChart3],
              [`/${encodeURIComponent(orgId)}/qualite/actions?projectId=${encodeURIComponent(id)}`, "Actions", ListChecks],
              [`/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(id)}/risks`, "Risques", AlertTriangle],
              [`/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(id)}/deliverables`, "Livrables", FileCheck2],
              [`/${encodeURIComponent(orgId)}/qualite/non-conformite?projectId=${encodeURIComponent(id)}&view=pilotage`, "NC", ShieldAlert],
              [`/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(id)}/objectives`, "Objectifs", Target],
            ].map(([href, label, Icon]) => { const ShortcutIcon = Icon as LucideIcon; return <button key={String(label)} type="button" onClick={() => router.push(String(href))} className={goldenSecondaryButtonClassName}><ShortcutIcon className="h-4 w-4" />{String(label)}</button>; })}
            {auditRegisterHref&&<Link className={goldenSecondaryButtonClassName} href={auditRegisterHref} prefetch={false}>
              <ClipboardCheck className="h-4 w-4" aria-hidden />{english?'Project audit register':'Registre des audits du projet'}
            </Link>}
            {resourceProjectionHref&&<Link className={goldenSecondaryButtonClassName} href={resourceProjectionHref} prefetch={false}>
              <Users className="h-4 w-4" aria-hidden />{english?'Project resources':'Ressources du projet'}
            </Link>}
            {projectDocumentsHref && <Link className={goldenSecondaryButtonClassName} href={projectDocumentsHref}>
              <Files className="h-4 w-4" aria-hidden />
              Bibliothèque documentaire Projet
            </Link>}
            {scopedFinanceHref && <Link className={goldenSecondaryButtonClassName} href={scopedFinanceHref}>
              <CircleDollarSign className="h-4 w-4" aria-hidden />
              Ouvrir le registre Finance du projet
            </Link>}
            {staffingNeedsHref && <Link className={goldenSecondaryButtonClassName} href={staffingNeedsHref}>
              <ListChecks className="h-4 w-4" aria-hidden />
              Besoins de staffing du projet
            </Link>}
            {staffingAssignmentsHref && <Link className={goldenSecondaryButtonClassName} href={staffingAssignmentsHref}>
              <Users className="h-4 w-4" aria-hidden />
              Affectations RH du projet
            </Link>}
            {assistantHref && <Link className={goldenSecondaryButtonClassName} href={assistantHref} prefetch={false}>
              <P6PulseIcon className="h-4 w-4" aria-hidden />
              {english?'Prepare a summary with P6ONE Pulse':'Préparer le résumé avec P6ONE Pulse'}
            </Link>}
          </div></P6Accordion>
        </GoldenBlock>

        {tab === "cockpit" && (
          <div className="space-y-4"><P6ChartGrid>
            <HrChartCard
              title={english ? "Project S-curve" : "Courbe en S du projet"}
              description={english ? "Cumulative planned value (PV), earned value (EV) and actual cost (AC)." : "Valeur planifiée (VP), valeur acquise (VA) et coûts réels (CR) cumulés."}
              exportConfig={{
                type: "line",
                data: financialSeries,
                nameKey: "month",
                series: [
                  { key: "pv", label: english ? "PV" : "VP", color: colors.indigo },
                  { key: "ev", label: english ? "EV" : "VA", color: colors.emerald },
                  { key: "ac", label: english ? "AC" : "CR", color: colors.rose },
                ],
                unit: " €",
              }}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={financialSeries}>
                  <CartesianGrid {...p6ChartGrid} />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="pv"
                    name={english ? "PV" : "VP"}
                    stroke={colors.indigo}
                    strokeWidth={3}
                    {...p6ChartMotion}
                  />
                  <Line
                    type="monotone"
                    dataKey="ev"
                    name={english ? "EV" : "VA"}
                    stroke={colors.emerald}
                    strokeWidth={3}
                    {...p6ChartMotion}
                  />
                  <Line
                    type="monotone"
                    dataKey="ac"
                    name={english ? "AC" : "CR"}
                    stroke={colors.rose}
                    strokeWidth={3}
                    {...p6ChartMotion}
                  />
                </LineChart>
              </ResponsiveContainer>
            </HrChartCard>
            <HrChartCard
              title={english ? "Customer satisfaction radar" : "Radar de satisfaction client"}
              description={english ? "Listening, planning, skills, reporting and risk management on a five-point scale." : "Écoute, planification, compétences, reporting et gestion des risques sur 5."}
              exportConfig={{
                type: "radar",
                data: satisfactionRadar,
                nameKey: "name",
                series: [
                  { key: "score", label: "Satisfaction", color: colors.sky },
                ],
                unit: "/5",
              }}
            >
              {satisfactionRadar.some(row=>row.score!==null)?<ResponsiveContainer width="100%" height="100%">
                <RadarChart data={satisfactionRadar}>
                  <PolarGrid />
                  <PolarAngleAxis dataKey="name" />
                  <Radar
                    dataKey="score"
                    name="Satisfaction"
                    stroke={colors.sky}
                    fill={colors.sky}
                    fillOpacity={0.25}
                  />
                  <Tooltip />
                  <Legend />
                </RadarChart>
              </ResponsiveContainer>:<P6EmptyState title={english ? "Customer satisfaction not assessed" : "Satisfaction client non évaluée"} description={english ? "No customer feedback has been recorded. QA checks or approvals do not imply a score." : "Aucun retour client enregistré. Aucun score n’est déduit des contrôles ou acceptations QA."}/>}
            </HrChartCard></P6ChartGrid>
            <ProjectTable
              title="Décisions et actions prioritaires"
              onEdit={canManage ? row=>setEntityEditing({table:"project_actions",row}) : undefined}
              onArchive={canArchive ? row=>void archiveEntity("project_actions",row,true) : undefined}
              onRestore={canArchive ? row=>void archiveEntity("project_actions",row,false) : undefined}
              description="Actions ouvertes, bloquées ou en retard qui conditionnent les engagements."
              icon={ListChecks}
              rows={scopedActions.filter(
                (row: AnyRow) =>
                  !["closed", "done", "archived"].includes(row.status),
              )}
              columns={[
                {
                  label: "N° action",
                  value: (row) => row.code,
                },
                { label: "Intitulé", value: (row) => row.title },
                {
                  label: "Origine",
                  value: (row) => (
                    <BusinessBadge
                      value={
                        row.origin_type || row.source_module || row.action_type
                      }
                      kind="origin"
                    />
                  ),
                },
                { label: "Responsable", value: (row) => row.owner_name },
                {
                  label: "Échéance",
                  raw:(row)=>(row.replanned_due_date ||
                        row.rescheduled_due_date ||
                        row.due_date)||null, kind:'date', value:(row)=>formatDate(row.replanned_due_date ||
                        row.rescheduled_due_date ||
                        row.due_date),
                },
                {
                  label: "Priorité",
                  value: (row) => (
                    <BusinessBadge value={row.priority} kind="priority" />
                  ),
                },
                {
                  label: "Avancement",
                  value: (row) => percent(row.progress_percent),
                },
              ]}
            />
            <ProjectTable
              title="Prochains jalons et livrables"
              onView={row=>row.sourceTable==='project_milestones'?openPlanningMilestone(row):openProjectDeliverable(row,'cockpit')}
              onEdit={canManage ? row=>setEntityEditing({table:row.sourceTable,row}) : undefined}
              onArchive={canArchive ? row=>void archiveEntity(row.sourceTable,row,true) : undefined}
              onRestore={canArchive ? row=>void archiveEntity(row.sourceTable,row,false) : undefined}
              description="Échéances contractuelles et qualité à sécuriser dans les prochaines semaines."
              icon={FileCheck2}
              rows={[...scopedMilestones.map((row:AnyRow)=>({...row,sourceTable:'project_milestones'})),
                ...scopedDeliverables.map((row:AnyRow)=>({...row,sourceTable:'project_deliverables'}))]
                .sort((a: AnyRow, b: AnyRow) =>
                  String(
                    a.forecast_date || a.replanned_date || a.planned_date,
                  ).localeCompare(
                    String(
                      b.forecast_date || b.replanned_date || b.planned_date,
                    ),
                  ),
                )
                .slice(0, 12)}
              columns={[
                { label: "Référence", value: (row) => row.code },
                { label: "Intitulé", value: (row) => row.name },
                {
                  label: "Type",
                  value: (row) =>
                    frenchValue(row.milestone_type || row.deliverable_type),
                },
                {
                  label: "Date",
                  raw:(row)=>(row.forecast_date ||
                        row.replanned_date ||
                        row.planned_date)||null, kind:'date', value:(row)=>formatDate(row.forecast_date ||
                        row.replanned_date ||
                        row.planned_date),
                },
                { label: "Responsable", value: (row) => row.owner_name },
                {
                  label: "Statut",
                  value: (row) => <HrStatusBadge status={row.status} />,
                },
              ]}
            />
          </div>
        )}
        {tab === "cockpit" && (
          <ProjectHealthTable canExport={canExport}
            title="Santé synthétique du projet"
            onEdit={canManage ? ()=>router.push(`/${orgId}/projects?edit=${id}`) : undefined}
            onArchive={canArchive ? ()=>void archiveEntity("project_projects",project,true) : undefined}
            onReactivate={canArchive ? ()=>void archiveEntity("project_projects",project,false) : undefined}
            description="Lecture homogène planning, ressources, budget, risques, qualité et satisfaction avec seuils de décision."
            projects={[
              {
                ...project,
                ...latestHealth,
                ...latestFinance,
                id: project.id,
                code: project.code,
                name: project.name,
                archived_at: project.archived_at,
                critical_risks: criticalRisks,
                deliverable_count: data.deliverablesAvailable?activeDeliverables.length:null,
                late_deliverables: lateDeliverables,
                satisfaction_score: data.satisfaction.at(-1)?.overall_score,
              },
            ]}
          />
        )}
            {tab === "cockpit" && <ProjectGovernancePanel orgId={orgId} projectId={id} canExport={canExport} />}
        {tab==='cockpit'&&<P6DataTable label="Réserves de clôture — objets canoniques" canExport={false} canCopy={false} contextKey="project-closeout-reserves" emptyDescription="Aucune réserve listée sous les droits courants ; cela ne remplace pas la revue de clôture." rows={[
          ...(data.requirementRecords??[]).filter(row=>row.criticality==='critical'&&!['compliant','not_applicable'].includes(row.conformity)).map(row=>({id:row.id,type:'requirement',code:row.code,title:row.title,criticality:'Critique',owner:employeeName(data.employeeMap.get(row.owner_resource_id??'')),due:data.deliverables.find((item:AnyRow)=>item.id===row.deliverable_id)?.replanned_date??data.deliverables.find((item:AnyRow)=>item.id===row.deliverable_id)?.planned_date,status:requirementConformities[row.conformity],proof:row.evidence_reference||'Preuve non renseignée',comment:row.project_comment||'Preuve de conformité industrielle à obtenir',origin:'Exigence',source:row.source_reference||'Source non renseignée',linkedActions:data.actions.filter((action:AnyRow)=>(action.source_entity_type??action.origin_type)==='requirement'&&(action.source_entity_id??action.origin_id)===row.id).map((action:AnyRow)=>String(action.code??'Référence non renseignée')).join(', ')||'Aucun lien explicite retrouvé dans le périmètre accessible',closed:null})),
          ...data.actions.filter((row:AnyRow)=>actionBlocksCloseout(row)).map((row:AnyRow)=>({id:String(row.id),type:'action',code:String(row.code),title:String(row.title),criticality:'Critique',owner:String(row.owner_name),due:row.replanned_due_date??row.due_date,status:qualityReferenceLabel('action_status',row.status),proof:row.proof_reference||row.evidence_url||'Preuve de fermeture non renseignée',comment:row.expected_result||row.description,origin:qualityReferenceLabel('action_origin',row.source_entity_type??row.origin_type),source:String(row.source_reference??row.origin_reference??'Source non renseignée'),linkedActions:'Objet action de cette ligne',closed:row.closed_at})),
        ]} columns={[
          {key:'reference',label:'Référence',value:row=>row.code,filter:{kind:'text'}},{key:'title',label:'Intitulé',value:row=>row.title,filter:{kind:'text'}},{key:'criticality',label:'Criticité',value:row=>row.criticality,render:row=><P6SemanticBadge label={row.criticality} tone="danger"/>},{key:'owner',label:'Responsable',value:row=>row.owner,filter:{kind:'text'}},{key:'due',label:'Échéance',value:row=>row.due,filter:{kind:'date'},render:row=>formatDate(row.due)},{key:'status',label:'État',value:row=>row.status,render:row=><P6SemanticBadge label={row.status} tone="warning"/>},{key:'origin',label:'Origine',value:row=>row.origin,secondary:true},{key:'source',label:'Référence source',value:row=>row.source,secondary:true},{key:'linkedActions',label:'Actions liées',value:row=>row.linkedActions,secondary:true},{key:'proof',label:'Preuve',value:row=>row.proof,secondary:true},{key:'comment',label:'Commentaire',value:row=>row.comment,secondary:true},{key:'closed',label:'Date de levée',value:row=>row.closed,filter:{kind:'date'},render:row=>formatDate(row.closed),secondary:true},
        ]} actions={row=><P6Button onClick={()=>{if(row.type==='requirement'){setRequestedRequirementId(row.id);setTab('quality');}else{const action=data.actions.find((item:AnyRow)=>item.id===row.id);if(action)setEntityEditing({table:'project_actions',row:action});}}}>Ouvrir</P6Button>}/>}
        {tab === "planning" && <>
          <P6SectionCard title={english?'Project milestones':'Jalons du projet'} right={canCreateMilestone&&<P6Button variant="primary"
            onClick={()=>{setCreatedMilestoneOutsideScope(null);setMilestoneCreating(window.location.pathname);}}><Plus size={16} aria-hidden/>{english?'Create a milestone':'Créer un jalon'}</P6Button>}>
            {createdMilestoneOutsideScope&&<div className="mb-3 flex flex-wrap items-center gap-3" role="status">
              <p>{english?'The saved milestone is outside the current filters.':'Le jalon enregistré est hors des filtres courants.'}</p>
              <P6Button onClick={()=>{
                const exact=data.milestones.filter((row:AnyRow)=>row.id===createdMilestoneOutsideScope.id&&row.organization_id===data.organization.id&&row.project_id===id&&row.archived_at===null);
                if(!canReadMilestoneCreation||exact.length!==1){setCreatedMilestoneOutsideScope(null);return;}
                replaceContext({view:'planning',...projectTaskDependencySelection(''),projectDeliverable:'',planningMilestone:String(exact[0].id),q:'',scopeStatus:'',scopeFrom:'',scopeTo:''});
                setCreatedMilestoneOutsideScope(null);
              }}>{english?'Clear filters and open this milestone':'Retirer les filtres et ouvrir ce jalon'}</P6Button>
            </div>}
            <P6DataTable<AnyRow&{id:string}> label={english?'Project milestones':'Jalons du projet'} contextKey="project-360-milestones"
              rows={scopedMilestones.filter((row:AnyRow)=>row.organization_id===data.organization.id&&row.project_id===id&&row.archived_at===null)}
              canExport={canExport} canCopy={canExport} onSelect={openPlanningMilestone}
              emptyTitle={english?'No milestone in the current scope':'Aucun jalon dans le périmètre courant'}
              columns={[
               {key:'code',label:english?'Milestone no.':'N° jalon',value:row=>row.code,filter:{kind:'text'}},
               {key:'name',label:english?'Milestone':'Jalon',value:row=>row.name,filter:{kind:'text'}},
               {key:'planned',label:english?'Planned date':'Date planifiée',value:row=>row.planned_date,render:row=>formatP6Date(row.planned_date,{locale:english?'en':'fr'}),filter:{kind:'date'}},
               {key:'forecast',label:english?'Forecast date':'Date prévisionnelle',value:row=>row.forecast_date,render:row=>formatP6Date(row.forecast_date,{locale:english?'en':'fr'}),filter:{kind:'date'}},
               {key:'status',label:english?'Status':'Statut',value:row=>timelineStatus(row.status,english),render:row=><HrStatusBadge status={String(row.status??'')} label={timelineStatus(row.status,english)}/>,filter:{kind:'status'}},
              ]} actions={row=><P6Button onClick={()=>openPlanningMilestone(row)}>{english?'Open milestone':'Ouvrir le jalon'}</P6Button>}/>
          </P6SectionCard>
          <ProjectGanttBoard
            projectScope={{organizationId:data.organization.id,projectId:project.id,label:[project.code,project.name].filter(Boolean).join(' · ')}}
            tasks={scopedTasks}
            authorizedTasks={data.tasks}
            dependencies={data.dependenciesAvailable?data.dependencies:null}
            onRetryDependencies={()=>void query.refetch()}
            canExport={canExport}
            employeeMap={data.employeeMap}
            onViewTask={openPlanningTask}
            onEditTask={canEditTask ? setTaskEditing : undefined}
          />
        </>}
        {tab === "team" && !taskStaffingView && (
          <GoldenFilterPanel
            title="Périmètre du radar de compétences"
            subtitle="Affiner la comparaison du besoin projet et des niveaux réels de l’équipe par ressource, chapitre, sous-chapitre, niveau et importance."
            active={Boolean(skillResource || skillChapter || skillSubchapter || skillLevel || skillImportance)}
            onReset={() => {
              setSkillResource(""); setSkillChapter(""); setSkillSubchapter("");
              setSkillLevel(""); setSkillImportance("");
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <label>
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ressource
                </span>
                <select
                  value={skillResource}
                  onChange={(event) => setSkillResource(event.target.value)}
                  className={goldenInputClassName + " mt-1"}
                >
                  <option value="">Toutes les ressources</option>
                  {assignedEmployeeIds.map((employeeId) => (
                    <option key={employeeId} value={employeeId}>
                      {employeeName(data.employeeMap.get(employeeId))}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Chapitre
                </span>
                <select
                  value={skillChapter}
                  onChange={(event) => {
                    setSkillChapter(event.target.value);
                    setSkillSubchapter("");
                  }}
                  className={goldenInputClassName + " mt-1"}
                >
                  <option value="">Tous les chapitres</option>
                  {skillChapters.map((chapter) => (
                    <option key={chapter} value={chapter}>
                      {chapter}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Sous-chapitre
                </span>
                <select
                  value={skillSubchapter}
                  onChange={(event) => setSkillSubchapter(event.target.value)}
                  className={goldenInputClassName + " mt-1"}
                >
                  <option value="">Tous les sous-chapitres</option>
                  {skillSubchapters.map((subchapter) => (
                    <option key={subchapter} value={subchapter}>
                      {subchapter}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Niveau requis
                </span>
                <select
                  value={skillLevel}
                  onChange={(event) => setSkillLevel(event.target.value)}
                  className={goldenInputClassName + " mt-1"}
                >
                  <option value="">Tous les niveaux</option>
                  {[0, 1, 2, 3, 4].map((level) => (
                    <option key={level} value={level}>
                      N{level} / 4
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Importance
                </span>
                <select
                  value={skillImportance}
                  onChange={(event) => setSkillImportance(event.target.value)}
                  className={goldenInputClassName + " mt-1"}
                >
                  <option value="">Toutes les importances</option>
                  {qualityReferenceOptions('skill_requirement_importance').map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
            </div>
          </GoldenFilterPanel>
        )}
        {tab === "team" && <ProjectStaffingPanel key={taskStaffingSelection.id??'project'} orgId={orgId} projectId={id} onSaved={()=>void query.refetch()} />}
        {tab === "team" && !taskStaffingView && (
          <div className="space-y-5">
            <ProjectTable
              title="Affectations détaillées par tâche"
              suppressExtraction
              onEdit={canManage ? row=>setEntityEditing({table:"project_task_assignments",row}) : undefined}
              onArchive={canArchive ? row=>void archiveEntity("project_task_assignments",row,true) : undefined}
              onRestore={canArchive ? row=>void archiveEntity("project_task_assignments",row,false) : undefined}
              description="Granularité historique par tâche, distincte des affectations de staffing qui alimentent le moteur de capacité. Aucune disponibilité n’est déduite de cette seule table."
              icon={Users}
              rows={data.assignments.filter(matchesScope)}
              columns={[
                { label: "Ressource", value: (row) => row.resource_name },
                { label: "Rôle", value: (row) => row.assignment_role },
                { label: "Tâche", value: (row) => row.task_name },
                { label: "Début", raw:(row)=>(row.start_date)||null, kind:'date', value:(row)=>formatDate(row.start_date) },
                { label: "Fin", raw:(row)=>(row.end_date)||null, kind:'date', value:(row)=>formatDate(row.end_date) },
                {
                  label: "Allocation",
                  value: (row) =>
                    percent(Number(row.allocation_percent || 0) * 100),
                },
                {
                  label: "Charge prévue",
                  value: (row) => `${Number(row.planned_hours || 0)} h`,
                },
                {
                  label: "Charge réelle",
                  value: (row) => `${Number(row.actual_hours || 0)} h`,
                },
              ]}
            />
            <ProjectTable
              title="Besoins en compétences"
              onEdit={canManage ? ()=>setSkillsEditing(true) : undefined}
              onArchive={canArchive ? row=>void archiveEntity("project_skill_requirements",row,true) : undefined}
              onRestore={canArchive ? row=>void archiveEntity("project_skill_requirements",row,false) : undefined}
              description="Exigences projet reliées à la bibliothèque RH, avec fonctionnement autonome si le module RH n’est pas souscrit."
              icon={Network}
              rows={scopedSkills}
              columns={[
                { label: "Référence", value: (row) => skillMeta(row).skillCode },
                { label: "Compétence", value: (row) => row.skill_name },
                {
                  label: "Niveau requis",
                  value: (row) => `${row.required_level}/4`,
                },
                {
                  label: "Importance",
                  value: (row) => (
                    <P6GovernedBadge reference="skill_requirement_importance" value={row.importance}/>
                  ),
                },
                {
                  label: "Effectif minimum",
                  value: (row) => row.minimum_people,
                },
                {
                  label: "Couverture validée — effectif",
                  value: (row) => {
                    const coverage = skillPeopleCoverage(data.employeeSkills, assignedEmployeeIds, String(row.skill_id), Number(row.required_level), Number(row.minimum_people),{required:true,asOf:skillReferenceDate});
                    return coverage.percent == null ? "Non évaluée" : `${coverage.qualifying} / ${row.minimum_people} · ${percent(coverage.percent)}`;
                  },
                },
                {
                  label: "Charge",
                  value: (row) => `${Number(row.planned_hours || 0)} h`,
                },
                {
                  label: "Justification",
                  value: (row) => row.justification || "—",
                },
              ]}
            />
          </div>
        )}
        {tab === "quality" && (
          <ProjectAuditArrow
            orgId={orgId}
            projectId={id}
            themes={data.auditThemes}
            questions={data.auditQuestions}
            audits={data.projectAudits}
            responses={data.auditResponses}
            actions={data.actions}
            nonconformities={data.nonconformities}
          />
        )}
        {tab === "quality" && (
          <div className="space-y-5">
            <CanonicalQualitySummary risks={scopedRisks} actions={scopedActions} nonconformities={scopedNonconformities}/>
            <ProjectRequirementsPanel key={requestedRequirementId} orgId={data.organization.id} projectId={id} initialRequirementId={requestedRequirementId}/>
            <ProjectRiskMatrix
              risks={scopedRisks}
              selectedCell={riskCell}
              onSelectCell={selectRiskCell}
              onExposureChange={clearRiskCell}
              description="Probabilité × impact, exposition brute et plans de réduction par projet."
            />
            {data.deliverablesAvailable&&<section id="project-deliverables-register" tabIndex={-1} className="scroll-mt-4" aria-label={english?'Project deliverables':'Livrables du projet'}><ProjectTable
              title="Livrables et critères d’acceptation"
              onView={openProjectDeliverable}
              right={canManage?<P6Button onClick={()=>setDeliverableCreating({})}>Créer un livrable</P6Button>:undefined}
              onEdit={deliveryEditorCanSave?openProjectDeliverableEditor:undefined}
              onArchive={canArchive ? row=>void archiveEntity("project_deliverables",row,true) : undefined}
              onRestore={canArchive ? row=>void archiveEntity("project_deliverables",row,false) : undefined}
              description="Baseline, replanification, livraison, acceptation, preuve et bon du premier coup."
              icon={FileCheck2}
              rows={scopedDeliverables}
              columns={[
                {
                  label: "Référence",
                  value: (row) => row.code,
                },
                {
                  label: "Désignation",
                  value: (row) => row.name,
                },
                {
                  label: "Planifié",
                  raw:(row)=>(row.planned_date)||null, kind:'date', value:(row)=>formatDate(row.planned_date),
                },
                {
                  label: "Replanifié",
                  raw:(row)=>(row.replanned_date)||null, kind:'date', value:(row)=>formatDate(row.replanned_date),
                },
                {
                  label: "Livré",
                  raw:(row)=>(row.actual_delivery_date)||null, kind:'date', value:(row)=>formatDate(row.actual_delivery_date),
                },
                {
                  label: "Statut préparation",
                  value: (row) => <HrStatusBadge status={row.status} />,
                },
                {
                  label: "Premier coup",
                  value: (row) =>
                    row.first_time_right == null
                      ? "—"
                      : row.first_time_right
                        ? "Oui"
                        : "Non",
                },
                {
                  label: "Critères",
                  value: (row) => row.acceptance_criteria || "—",
                },
                {label:'Validation / transmission',value:row=><HrStatusBadge status={row.internal_validation_status} label={row.internal_validation_status==='SENT_TO_CLIENT'?'Transmis — validation interne distincte':undefined}/>},
                {label:'Décision client enregistrée',value:row=><HrStatusBadge status={row.acceptance_decision} label={row.acceptance_decision==='accepted_with_reserve'?'Accepté avec réserves':row.acceptance_decision==='rejected'?'Refusé':row.acceptance_decision?undefined:'Aucune décision'}/>},
                {label:'Date décision client',value:row=>formatDate(row.accepted_date)},
                {label:'Preuve du livrable',value:row=>row.evidence_url||'Non renseignée'},
              ]}
            /></section>}
            <section id="project-risk-register" tabIndex={-1} className="scroll-mt-4" aria-label={english?'Project risk register':'Registre des risques du projet'}>
            {riskCell&&<div className="mb-3 flex flex-wrap items-center gap-3">
              <p role="status" className="text-sm">{english?'Matrix filter':'Filtre de la matrice'} · {riskCell.exposure==='residual'?(english?'Residual':'Résiduel'):(english?'Gross':'Brut')} · {riskCell.probability} × {riskCell.impact} · {riskRegisterRows.length}</p>
              <P6Button onClick={clearRiskCell}>{english?'Clear matrix filter':'Retirer le filtre de la matrice'}</P6Button>
            </div>}
            <p className="text-xs text-slate-600 dark:text-slate-300">{riskExposureLabels.scope}</p>
            <ProjectTable
              title="Registre des risques"
              onView={row=>openQualityRecord('project_risks',row)}
              right={canManage?<P6Button onClick={()=>setEntityEditing({table:'project_risks',row:{}})}>Créer un risque</P6Button>:undefined}
              onEdit={canManage ? row=>setEntityEditing({table:"project_risks",row}) : undefined}
              onArchive={canArchive ? row=>void archiveEntity("project_risks",row,true) : undefined}
              onRestore={canArchive ? row=>void archiveEntity("project_risks",row,false) : undefined}
              description={riskExposureLabels.scope}
              icon={AlertTriangle}
              rows={riskRegisterRows}
              columns={[
                {
                  label: "Référence",
                  value: (row) => row.code,
                },
                {
                  label: "Désignation",
                  value: (row) => row.title,
                },
                {
                  label: "Criticité",
                  value: (row) => {
                    const entry=riskCriticalityEntry(riskScore(row.probability,row.impact));
                    return <P6SemanticBadge label={entry.label} tone={entry.tone}/>;
                  },
                },
                {label:'Probabilité brute',raw:row=>row.probability??null,kind:'number',secondary:true,value:row=>row.probability??'Non évaluée'},
                {label:'Impact brut',raw:row=>row.impact??null,kind:'number',secondary:true,value:row=>row.impact??'Non évalué'},
                {label:'Score brut /16',raw:row=>riskScore(row.probability,row.impact),kind:'number',value:row=>riskScore(row.probability,row.impact)??'Non évalué'},
                {label:'Probabilité résiduelle',raw:row=>row.residual_probability??null,kind:'number',secondary:true,value:row=>row.residual_probability??'Non évaluée'},
                {label:'Impact résiduel',raw:row=>row.residual_impact??null,kind:'number',secondary:true,value:row=>row.residual_impact??'Non évalué'},
                {label:'Score résiduel /16',raw:row=>riskScore(row.residual_probability,row.residual_impact),kind:'number',value:row=>riskScore(row.residual_probability,row.residual_impact)??'Non évalué'},
                { label: "Statut", value: row => <P6GovernedBadge reference="risk_status" value={row.status}/> },
                { label: "Type", value: row => <P6GovernedBadge reference="risk_type" value={row.risk_type}/> },
                { label: "Catégorie", value: row => <P6GovernedBadge reference="risk_category" value={row.category}/> },
                ...(['gross','residual'] as const).map(basis => {
                  const amount = (row: AnyRow) => measureRecordedRiskExposure(row)[basis].exposure;
                  return {
                    label: riskExposureLabels[basis],
                    kind: 'number' as const,
                    raw: amount,
                    exportValue: amount,
                    value: (row: AnyRow) => formatRiskExposure(amount(row),english),
                  };
                }),
                {
                  label: "Stratégie",
                  value: (row) => (
                    <BusinessBadge
                      value={row.response_strategy}
                      kind="strategy"
                    />
                  ),
                },
                { label: "Responsable", value: (row) => row.owner_name },
                {
                  label: "Prochaine revue",
                  raw:(row)=>(row.review_date)||null, kind:'date', value:(row)=>formatDate(row.review_date),
                },
                { label: "Plan", value: (row) => row.mitigation_plan || "—" },
                {
                  label: english?'Linked actions':'Actions liées',
                  value: (row) => {
                    const linked=qualityRiskActions(row,data.actions);
                    if(!linked.length)return english?'No linked actions':'Aucune action liée';
                    return <ul className="space-y-1">{linked.map(action=><li key={String(action.id)}>
                      <P6Button type="button" variant="ghost" onClick={event=>{event.stopPropagation();replaceContext({view:'quality',qualityTable:'project_risks',qualityRecord:String(row.id),qualityAction:String(action.id)});}}>
                        {english?'Open linked action':'Ouvrir l’action liée'} · {String(action.code??action.title??action.id)}
                      </P6Button>
                    </li>)}</ul>;
                  },
                },
              ]}
            />
            </section>
            <ProjectTable
              title="Non-conformités et actions correctives"
              onView={row=>openQualityRecord('project_nonconformities',row)}
              right={canManage?<P6Button onClick={()=>setEntityEditing({table:'project_nonconformities',row:{}})}>Créer une NC</P6Button>:undefined}
              onEdit={canManage ? row=>setEntityEditing({table:"project_nonconformities",row}) : undefined}
              onArchive={canArchive ? row=>void archiveEntity("project_nonconformities",row,true) : undefined}
              onRestore={canArchive ? row=>void archiveEntity("project_nonconformities",row,false) : undefined}
              description="Écarts, causes racines, corrections, responsables, échéances et contrôle d’efficacité."
              icon={ShieldAlert}
              rows={scopedNonconformities}
              columns={[
                { label: "Référence", value: (row) => row.code },
                { label: "Désignation", value: (row) => row.title },
                {
                  label: "Gravité",
                  value: (row) => (
                    <HrStatusBadge
                      status={row.severity === "critical" ? "blocked" : row.severity === "major" ? "in_progress" : "planned"}
                      label={frenchValue(row.severity)}
                    />
                  ),
                },
                { label: "Détectée le", raw:(row)=>(row.detected_at)||null, kind:'date', value:(row)=>formatDate(row.detected_at) },
                { label: "Responsable", value: (row) => row.owner_name },
                { label: "Échéance", raw:(row)=>(row.due_date)||null, kind:'date', value:(row)=>formatDate(row.due_date) },
                {
                  label: "Statut",
                  value: (row) => <P6GovernedBadge reference="nc_status" value={row.status} />,
                },
                { label: "Cause racine", value: (row) => row.root_cause || "Non renseigné" },
                {
                  label: "Action corrective",
                  value: (row) => row.corrective_action || row.correction_action || "Non renseigné",
                },
                {
                  label: "Efficacité",
                  value: (row) => (
                    <BusinessBadge
                      value={row.effectiveness_status || "pending"}
                      kind="effectiveness"
                    />
                  ),
                },
              ]}
            />
            <ProjectTable
              title="Qualité et efficacité"
              onView={row=>openQualityRecord('project_actions',row)}
              right={canManage?<P6Button onClick={()=>setEntityEditing({table:'project_actions',row:{}})}>Créer une action</P6Button>:undefined}
              onEdit={canManage ? row=>setEntityEditing({table:"project_actions",row}) : undefined}
              onArchive={canArchive ? row=>void archiveEntity("project_actions",row,true) : undefined}
              onRestore={canArchive ? row=>void archiveEntity("project_actions",row,false) : undefined}
              description="Décisions, actions correctives, preuves et contrôle d’efficacité ISO 9001."
              icon={CheckCircle2}
              rows={scopedActions}
              columns={[
                {
                  label: "N° action",
                  value: (row) => row.code,
                },
                { label: "Intitulé", value: (row) => row.title },
                {
                  label: "Origine",
                  value: (row) => (
                    <BusinessBadge
                      value={
                        row.origin_type || row.source_module || row.action_type
                      }
                      kind="origin"
                    />
                  ),
                },
                {
                  label: "Résultat attendu",
                  value: (row) => row.expected_result || "—",
                },
                {
                  label: "Efficacité",
                  value: (row) => (
                    <BusinessBadge
                      value={row.effectiveness_status || "pending"}
                      kind="effectiveness"
                    />
                  ),
                },
                {
                  label: "Résultat",
                  value: (row) => row.actual_result || "À renseigner",
                },
              ]}
            />
            <ProjectQualityAudits orgId={orgId} projectId={id} projectLabel={`${project.code} · ${project.name}`} onSaved={()=>void query.refetch()}/>
          </div>
        )}
        {tab === "team" && !taskStaffingView && (
          <ProjectTable
            title="Évaluations et écarts de compétences"
            description="Niveaux accessibles depuis le référentiel RH, besoin Projet et écarts. Les évaluations se modifient en RH selon ses droits ; Définir les besoins de compétences modifie uniquement le besoin Projet. Une donnée non accessible n’est ni zéro ni une absence d’évaluation."
            icon={Target}
            rows={skillGapRows
              .sort(
                (a: AnyRow, b: AnyRow) =>
                  String(a.chapter).localeCompare(String(b.chapter), "fr") ||
                  String(a.subchapter).localeCompare(
                    String(b.subchapter),
                    "fr",
                  ) ||
                  String(a.skill_name).localeCompare(
                    String(b.skill_name),
                    "fr",
                  ),
              )}
            columns={[
              { label: "Ressource", value: (row) => row.resource_name },
              { label: "Famille", value: (row) => row.chapter },
              { label: "Sous-chapitre", value: (row) => row.subchapter },
              { label: "Compétence", value: (row) => row.skill_name },
              { label: "Niveau enregistré", value: (row) => row.current_level ?? "Évaluation non disponible" },
              { label: "Niveau validé", value: (row) => row.validated_level ?? "Validation non prouvée" },
              { label: "Validation", value: (row) => row.validation_label },
              { label: "Validité", raw:(row)=>row.valid_until,kind:"date",value:(row)=>row.valid_until?formatDate(row.valid_until):"Non renseignée" },
              { label: "Date d’évaluation", raw:(row)=>(row.assessment_date)||null, kind:'date', value:(row)=>formatDate(row.assessment_date) },
              { label: "Source", value: (row) => row.assessment_reference },
              { label: "Projet", value: (row) => row.project_reference },
              { label: "Besoin projet", value: (row) => row.required_level },
              {
                label: "Écart",
                value: (row) => row.gap == null ? "Couverture non prouvée" : (
                  <HrStatusBadge
                    status={row.gap >= 2 ? "blocked" : row.gap>0 ? "in_progress" : "planned"}
                    label={row.gap===0?'Exigence couverte par validation':`−${row.gap} niveau${row.gap > 1 ? "x" : ""}`}
                  />
                ),
              },
              { label: "Preuve", value: (row) => row.evidence },
              { label: "Plan recommandé", value: (row) => row.action },
              {
                label: "Priorité",
                value: (row) => (
                  <BusinessBadge
                    value={
                      row.importance === "critical"
                        ? "high"
                        : row.gap >= 2
                          ? "high"
                          : "medium"
                    }
                    kind="priority"
                  />
                ),
              },
            ]}
          />
        )}
        {tab === "team" && !taskStaffingView && <HrChartCard title="Radar compétences besoin / équipe" description={"Niveaux validés et valides au "+formatDate(skillReferenceDate)+" uniquement · moyenne descriptive, sans preuve de couverture globale. Les déclarations restent dans le registre ; un niveau inconnu n’est jamais zéro."} exportConfig={{type:'radar',data:skillRadar,nameKey:'name',series:[{key:'besoin',label:'Besoin',color:colors.rose},{key:'équipe',label:'Équipe validée',color:colors.emerald}]}}><ResponsiveContainer width="100%" height="100%"><RadarChart data={skillRadar}><PolarGrid/><PolarAngleAxis dataKey="name"/><Radar dataKey="besoin" name="Besoin" stroke={colors.rose} fill={colors.rose} fillOpacity={0.14}/><Radar dataKey="équipe" name="Équipe validée" stroke={colors.emerald} fill={colors.emerald} fillOpacity={0.16}/><Tooltip/><Legend/></RadarChart></ResponsiveContainer></HrChartCard>}
        {tab === "quality" && (
          <ProjectTable
            title="Audit et conformité projet"
            description="Statut des contrôles, décisions, preuves et traçabilité des mises à jour sensibles."
            icon={ClipboardCheck}
            rows={scopedAudit}
            columns={[
              {
                label: "Date",
                value: (row) =>
                  new Intl.DateTimeFormat("fr-FR", {
                    dateStyle: "short",
                    timeStyle: "short",
                  }).format(new Date(row.created_at)),
              },
              {
                label: "Objet contrôlé",
                value: (row) => frenchValue(row.entity_table),
              },
              { label: "Action", value: (row) => frenchValue(row.action) },
              {
                label: "Utilisateur",
                value: (row) => row.actor_user_id || "Système",
              },
              {
                label: "Motif / preuve",
                value: (row) => row.reason || row.business_context || "—",
              },
            ]}
          />
        )}
        {tab === "quality" && (
          <ProjectTable
            title="Référentiel et résultats détaillés de l’audit"
            description="Questions applicables, conformité, commentaires et preuves, classés selon les thèmes AVV et Delivery."
            icon={ClipboardCheck}
            rows={scopedAuditResponses.map((response: AnyRow) => {
              const question =
                data.auditQuestions.find(
                  (item: AnyRow) => item.id === response.question_id,
                ) || {};
              const theme =
                data.auditThemes.find(
                  (item: AnyRow) => item.id === response.theme_id,
                ) || {};
              return {
                ...response,
                question_code: question.code || response.question_code,
                question_text: question.question_text || response.question_text || response.question_label,
                theme_name: theme.name || response.theme_name,
              };
            })}
            columns={[
              { label: "Référence", value: (row) => row.question_code || "Non renseigné" },
              { label: "Thème", value: (row) => row.theme_name },
              {
                label: "Question de contrôle",
                filterValue: (row) => row.question_text || "—",
                value: (row) => {
                  const href = canReadProjectAudit ? projectAuditResponseHref(orgId,id,row,data.projectAudits) : null;
                  if (!href) return row.question_text;
                  const label = english ? 'Open audit question' : 'Ouvrir la question d’audit';
                  return <Link href={href} prefetch={false} className="text-indigo-700 underline dark:text-indigo-300"
                    aria-label={label + (row.question_code ? ' · ' + String(row.question_code) : '')}>
                    {row.question_text || label}
                  </Link>;
                },
              },
              {
                label: "Résultat",
                value: (row) => (
                  <HrStatusBadge
                    status={
                      row.answer === "yes"
                        ? "completed"
                        : row.answer === "no"
                          ? "blocked"
                          : row.answer === "partial"
                            ? "in_progress"
                          : row.answer === "na"
                            ? "archived"
                            : "pending"
                    }
                    label={
                      row.answer === "yes"
                        ? "Conforme"
                        : row.answer === "no"
                          ? "Non conforme"
                          : row.answer === "partial"
                            ? "Partiellement conforme"
                          : row.answer === "na"
                            ? "Non applicable"
                            : "Non renseigné"
                    }
                  />
                ),
              },
              {
                label: "Score",
                value: (row) => (row.score == null ? "—" : row.score + " %"),
              },
              {
                label: "Commentaire / preuve",
                value: (row) => row.comment || row.evidence_reference || "—",
              },
            ]}
          />
        )}
        {tab === "finance" && financeCoverage.hasAnyMeasured && (
          <P6ChartGrid>
            <HrChartCard
              title="Valeur acquise et coûts cumulés"
              description="VP, VA et CR avec lecture CPI/SPI et prévision à terminaison."
              exportConfig={{
                type: "line",
                data: financialSeries,
                nameKey: "month",
                series: [
                  { key: "pv", label: "VP", color: colors.indigo },
                  { key: "ev", label: "VA", color: colors.emerald },
                  { key: "ac", label: "CR", color: colors.rose },
                ],
                unit: " €",
              }}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={financialSeries}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line
                    dataKey="pv"
                    name="VP"
                    stroke={colors.indigo}
                    strokeWidth={3}
                  />
                  <Line
                    dataKey="ev"
                    name="VA"
                    stroke={colors.emerald}
                    strokeWidth={3}
                  />
                  <Line
                    dataKey="ac"
                    name="CR"
                    stroke={colors.rose}
                    strokeWidth={3}
                  />
                </LineChart>
              </ResponsiveContainer>
            </HrChartCard>
            <HrChartCard
              title="Production et facturation"
              description="Production, facturé et encaissement mensuels pour piloter FAE, PCA et trésorerie."
              exportConfig={{
                type: "bar",
                data: financialSeries,
                nameKey: "month",
                series: [
                  {
                    key: "production",
                    label: "Production",
                    color: colors.emerald,
                  },
                  { key: "billed", label: "Facturé", color: colors.indigo },
                ],
              unit: " €",
              }}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financialSeries}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar
                    dataKey="production"
                    name="Production"
                    fill={colors.emerald}
                    radius={[7, 7, 0, 0]}
                  />
                  <Bar
                    dataKey="billed"
                    name="Facturé"
                    fill={colors.indigo}
                    radius={[7, 7, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </HrChartCard>


          </P6ChartGrid>
        )}
        {tab === "finance" && (financeCoverage.periods===0?<P6EmptyState title={english?'No financial period in this scope':'Aucune période financière dans ce périmètre'} description={english?'No amount or zero is inferred. Open the governed Finance register to review the project scope.':'Aucun montant ni zéro n’est déduit. Ouvrez le registre Finance gouverné pour vérifier le périmètre du projet.'} action={scopedFinanceHref?<Link className={goldenSecondaryButtonClassName} href={scopedFinanceHref}>{english?'Open project Finance register':'Ouvrir le registre Finance du projet'}</Link>:undefined}/>:<P6CoverageNotice title={financeCoverage.missing.length?(english?'Partial financial coverage':'Couverture financière partielle'):(english?'Financial coverage recorded':'Couverture financière enregistrée')} tone={financeCoverage.missing.length?'warning':'info'} action={scopedFinanceHref?<Link className={goldenSecondaryButtonClassName} href={scopedFinanceHref}>{english?'Open Finance register':'Ouvrir le registre Finance'}</Link>:undefined}>{projectFinanceCoverageDescription(financeCoverage,english?'EN':'FR')}</P6CoverageNotice>)}
        {tab === "finance" && financeCoverage.hasAnyMeasured && (
          <P6Accordion title={english ? "Detailed financial trends" : "Tendances financières détaillées"}>
          <P6ChartGrid>
            <HrChartCard
              title="Coûts, production et marge"
              description="Lecture mensuelle des coûts et de la production, complétée par la marge réelle en pourcentage."
              exportConfig={{
                type: "bar",
                data: financialSeries,
                nameKey: "month",
                series: [
                  { key: "costs", label: "Coûts", color: colors.rose },
                  {
                    key: "production",
                    label: "Production",
                    color: colors.emerald,
                  },
                  { key: "margin", label: "Marge", color: colors.indigo, unit: "%" },
                ],
              unit: " €",
              }}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={financialSeries}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis yAxisId="amount" unit=" €" />
                  <YAxis yAxisId="margin" orientation="right" unit=" %" />
                  <Tooltip />
                  <Legend />
                  <Bar
                    yAxisId="amount"
                    dataKey="costs"
                    name="Coûts"
                    fill={colors.rose}
                  />
                  <Bar
                    yAxisId="amount"
                    dataKey="production"
                    name="Production"
                    fill={colors.emerald}
                  />
                  <Line
                    yAxisId="margin"
                    dataKey="margin"
                    name="Marge (%)"
                    stroke={colors.indigo}
                    strokeWidth={3}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </HrChartCard>
            <HrChartCard
              title="Prévisionnel et réel — coûts et production"
              description="Comparaison des références prévues avec les montants réellement constatés pour anticiper les dérives."
              exportConfig={{
                type: "bar",
                data: financialSeries,
                nameKey: "month",
                series: [
                  {
                    key: "plannedCosts",
                    label: "Coûts prévus",
                    color: colors.sky,
                  },
                  { key: "costs", label: "Coûts réels", color: colors.rose },
                  {
                    key: "plannedProduction",
                    label: "Production prévue",
                    color: colors.indigo,
                  },
                  {
                    key: "production",
                    label: "Production réelle",
                    color: colors.emerald,
                  },
                ],
              unit: " €",
              }}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financialSeries}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar
                    dataKey="plannedCosts"
                    name="Coûts prévus"
                    fill={colors.sky}
                  />
                  <Bar dataKey="costs" name="Coûts réels" fill={colors.rose} />
                  <Bar
                    dataKey="plannedProduction"
                    name="Production prévue"
                    fill={colors.indigo}
                  />
                  <Bar
                    dataKey="production"
                    name="Production réelle"
                    fill={colors.emerald}
                  />
                </BarChart>
              </ResponsiveContainer>
            </HrChartCard>
          </P6ChartGrid>
          </P6Accordion>
        )}
        {tab === "finance" && (
            <ProjectTable
              title={english ? "Customer satisfaction history" : "Historique satisfaction"}
              onEdit={canManage ? setSatisfactionEditing : undefined}
              onArchive={canArchive ? row=>void archiveEntity("project_satisfaction_surveys",row,true) : undefined}
              onRestore={canArchive ? row=>void archiveEntity("project_satisfaction_surveys",row,false) : undefined}
              description={english ? "Monthly scores by criterion and customer improvement actions." : "Notes mensuelles par critère et actions d’amélioration client."}
              icon={Activity}
              rows={scopedSatisfaction}
              columns={[
                {
                  label: english ? "Month" : "Mois",
                  value: (row) => formatMonth(row.survey_month),
                },
                {
                  label: english ? "Listening" : "Écoute",
                  value: (row) => `${row.customer_listening_score}/5`,
                },
                {
                  label: english ? "Planning" : "Planification",
                  value: (row) => `${row.planning_score}/5`,
                },
                {
                  label: english ? "Skills" : "Compétences",
                  value: (row) => `${row.technical_skills_score}/5`,
                },
                {
                  label: english ? "Metrics" : "Indicateurs",
                  value: (row) => `${row.monitoring_score}/5`,
                },
                {
                  label: english ? "Risks" : "Risques",
                  value: (row) => `${row.risk_management_score}/5`,
                },
                {
                  label: english ? "Overall" : "Global",
                  value: (row) =>
                    `${formatP6Number(row.overall_score == null ? null : Number(row.overall_score), {precision:1})}/5`,
                },
                {
                  label: "Action",
                  value: (row) => row.improvement_actions || "—",
                },
              ]}
            />
        )}
        {tab === "finance" && (
          <P6SectionCard
            icon={CircleDollarSign}
            title="Prévisionnel, facturation et réalisé enregistré"
            description="Projection du même journal Finance sur le périmètre sélectionné. Un montant réalisé enregistré à zéro ne prouve ni consommation industrielle ni facturation client."
          >
            <P6PropertyGrid columns={4} items={[
              {label:"CA prévisionnel — forecast",value:money(forecastRevenue)},
              {label:"Coûts prévisionnels — forecast",value:money(forecastCosts)},
              {label:"Marge prévisionnelle",value:money(forecastMargin)},
              {label:"Taux de marge prévisionnel",value:forecastRevenue !== null && forecastRevenue > 0 && forecastMargin !== null ? percent(forecastMargin / forecastRevenue * 100) : 'Non calculable'},
              {label:"Facturation prévue",value:money(p6SumMeasuredNumbers(scopedFinancials.map((row: AnyRow) => row.forecast_invoice_amount)))},
              {label:"Facturation enregistrée",value:money(p6SumMeasuredNumbers(scopedFinancials.map((row: AnyRow) => row.invoiced_amount)))},
              {label:"Coûts réalisés enregistrés",value:money(recordedCosts)},
              {label:"Marge réelle",value:recordedMargin === null ? 'Non calculable' : money(recordedMargin)},
            ]}/>
          </P6SectionCard>
        )}
        {tab === "finance" && earnedValue.periodStart && (
          <P6SectionCard
            icon={CircleDollarSign}
            title={english?'Financial and earned value summary':'Synthèse financière et EVM'}
            description={english?'Latest recorded period within the selected scope.':'Dernière période enregistrée dans le périmètre sélectionné.'}
          >
            <p className="mb-3 text-xs text-slate-600 dark:text-slate-300">
              {english?'Period start':'Début de période'} · {formatP6Date(earnedValue.periodStart,{locale:financeLocale})}
            </p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <HrInfo label="BAC" value={financeMoney(earnedValue.bac)} accent="indigo"/>
              <HrInfo label={english?'CPI = EV / AC':'CPI = VA / CR'} value={evmIndex(earnedValue.cpi,3)}
                accent={earnedValue.cpi===null?'slate':earnedValue.cpi>=1?'emerald':'rose'}/>
              <HrInfo label={english?'SPI = EV / PV':'SPI = VA / VP'} value={evmIndex(earnedValue.spi,3)}
                accent={earnedValue.spi===null?'slate':earnedValue.spi>=1?'emerald':'rose'}/>
              <HrInfo label={english?"EAC · earned value projection":"EAC · projection EVM"} value={financeMoney(earnedValue.eac)} accent="amber"/>
              <HrInfo label={english?'Cost variance = EV − AC':'Écart coût = VA − CR'} value={financeMoney(earnedValue.costVariance)}/>
              <HrInfo label={english?'Schedule variance = EV − PV':'Écart délai = VA − VP'} value={financeMoney(earnedValue.scheduleVariance)}/>
              <HrInfo label={english?'Accrued revenue':'FAE'} value={financeMoney(earnedValue.fae)} accent="sky"/>
              <HrInfo label={english?'Deferred revenue':'PCA'} value={financeMoney(earnedValue.pca)} accent="amber"/>
              {scopedFinanceHref && <ProjectManagementForecastCards orgId={orgId} organizationId={data.organization.id}
                projectId={id} periodStart={earnedValue.periodStart} locale={financeLocale} />}
            </div>
          </P6SectionCard>
        )}
        {tab === "finance" && (
          <P6SectionCard
            icon={BarChart3}
            title="Définitions des indicateurs"
            description="Vocabulaire commun pour une lecture fiable des performances du projet."
          >
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <HrInfo
                label="VP / PV"
                value="Valeur planifiée du travail prévu"
                accent="indigo"
              />
              <HrInfo
                label="VA / EV"
                value="Valeur acquise du travail réellement achevé"
                accent="emerald"
              />
              <HrInfo
                label="CR / AC"
                value="Coûts réels engagés"
                accent="rose"
              />
              <HrInfo
                label="SPI"
                value="VA ÷ VP · inférieur à 1 = retard"
                accent="amber"
              />
              <HrInfo
                label="CPI"
                value="VA ÷ CR · inférieur à 1 = dérive coût"
                accent="amber"
              />
              <HrInfo
                label="EAC"
                value="Prévision du coût total à terminaison"
                accent="sky"
              />
              <HrInfo
                label="TACE"
                value="Taux d’activité congés exclus"
                accent="indigo"
              />
            </div>
          </P6SectionCard>
        )}
        {tab === "architecture" && (
          <ProjectWbsBoard canExport={canExport}
            tasks={scopedTasks}
            hierarchyTasks={data.tasks}
            onView={task=>openTask(task,'architecture')}
            onEdit={canEditTask ? setTaskEditing : undefined}
            onArchive={canArchive ? row=>void archiveEntity("project_tasks",row,true) : undefined}
            onRestore={canArchive ? row=>void archiveEntity("project_tasks",row,false) : undefined}
          />
        )}
        {tab === "access" && (
          <ProjectAccessHistory orgId={orgId} projectId={id} />
        )}
        {mutationError && <GoldenFormError>{mutationError}</GoldenFormError>}
      </P6PageShell>
    </ProjectPdfScopeContext.Provider></ProjectCapabilityContext.Provider>
  );
}
