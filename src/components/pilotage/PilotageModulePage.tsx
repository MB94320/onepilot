"use client";
import {pilotageAlertCoverage, pilotageFinanceCostCoverage, pilotageSourceCountComplete, pilotageSourceMetric, pilotageSourceState} from "@/lib/pilotage/sourceCoverage";
import {pilotageEditorPayload,pilotagePercentInput,requirePilotageSavedRow} from "@/lib/pilotage/manualEditor";
import {P6DataTable} from "@/components/p6/P6DataTable";
import {pilotageOrganizationNcEvidence} from "@/lib/pilotage/organizationNonconformities";
import {P6BusinessForm} from "@/components/p6/P6BusinessForm";
import {pilotageFinancialSummary} from "@/lib/pilotage/financialSummary";
import {financeSeriesCoverage} from "@/lib/business/financePeriods";
import {formatP6Currency,formatP6Month,formatP6Number,p6MeasuredNumber} from "@/lib/p6-ui/formatters";
import {pilotageMonthlyObjectiveMeasurements, pilotageObjectiveProgress} from "@/lib/pilotage/objectiveMeasurements";
import {qualityPlanKpis} from "@/lib/business/qualityRecords";
import {readHrVisibleHeadcount} from "@/lib/hr/hrOverviewCoverage";
import {resourceStaffingDemandCoverage} from "@/lib/hr/resourceStaffing";
import {deliveryIsOverdue} from "@/lib/business/deliveryDate";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useP6Tenant } from "@/components/p6/P6TenantContext";
import { pilotageProjectDetailHref, pilotageProjectSourceModules, readPilotageProjectScope, pilotageRecordProjectIds, readPilotageReportSelection, pilotageRowsForProject, type PilotageProjectScope } from "@/lib/pilotage/projectScope";
import {commerceMetrics,type CommercialOpportunityMetric} from '@/lib/business/commerceMetrics';
import {p6CommerceAnalysisStage} from '@/lib/p6-ui/commerceAnalysisCopy';
import {readCompatibleAuditSummary} from '@/lib/projects/auditSummaryCompatibility';

import { use, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, AlertTriangle, BarChart3, Bell, CalendarClock, CheckCircle2, CircleDollarSign, ClipboardList, Gauge, Plus, Target, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";

import {
  HrActionMenu,
  HrChartCard,
  HrInfo,
  HrSectionCard,
  HrStatusBadge,
  hrInputClassName,
  hrSelectClassName,
  hrStatusLabel,
  hrTableClassName,
  hrTableHeaderClassName,
} from "@/components/hr/HrReferenceUi";
import {P6BusinessAlert} from "@/components/p6/P6BusinessAlert";
import {P6ColumnFilter} from "@/components/p6/P6ColumnFilter";
import {matchesColumnFilter,type ColumnFilterValue} from "@/lib/p6-ui/columnFilters";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import DataExportMenu, { type ExportColumn } from "@/components/ui/DataExportMenu";
import {P6ExportPolicyProvider} from "@/components/p6/P6ExportPolicy";
import {P6Button,P6CardGrid,P6CoverageNotice,P6Drawer,P6EmptyState,P6EntityCard,P6FilterBar,P6KpiCard,P6KpiGrid,P6Loading,P6PageHeader,P6PageShell,P6PropertyGrid} from "@/components/p6/P6Primitives";
import {goldenSecondaryButtonClassName} from "@/components/golden/GoldenPage";
import {P6DateInput} from "@/components/p6/P6DateInput";
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {P6ViewSwitcher} from "@/components/p6/P6ViewSwitcher";
import {executiveRiskWithEvidence, executiveObjectiveRequest, executiveObjectiveReturnHref, objectiveMatchesDueYear, readExecutiveObjectiveNavigation, readExecutiveObjectiveReturnScope} from '@/lib/pilotage/executiveSignals';
import {getPilotageSignalsCopy} from './pilotageSignalsCopy';
import {ObjectiveMeasurementHistory} from './ObjectiveMeasurementHistory';
import {PilotageMeasuredPlot} from './PilotageMeasuredPlot';
import {P6WorkflowSelector} from "@/components/p6/P6LocalSectionSelect";
import {useWorkspaceQuery} from "@/components/p6/useWorkspaceQuery";
import PageTutorial from "@/components/ui/PageTutorial";
import { createClient } from "@/lib/supabase/client";
import {requestPilotageAuthority} from "@/lib/pilotage/authorization";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {formatPilotageReportDate,formatPilotageReportMonth,formatPilotageReportPercent,getPilotageReportsCopy,pilotageReportFormError,pilotageReportFrequencyLabel,pilotageReportStatusLabel,pilotageReportTypeLabel} from "@/components/pilotage/pilotageReportsCopy";
import {pilotageReportDraftCoverage,pilotageReportEmptyState} from '@/lib/pilotage/reportDraftCoverage';
import {pilotageReportConfirmationColumns,pilotageReportWriteConfirmed,type PendingPilotageReportWrite,type PilotageReportWriteFields} from '@/lib/pilotage/reportWriteConfirmation';
import {pilotageReportFinanceSourceCoverage} from '@/lib/pilotage/reportFinanceSources';
import {pilotageReportFinanceCollection} from '@/lib/pilotage/reportFinanceCollection';
import {pilotageObjectiveReportReturnHref,pilotageReportObjectiveFinanceProofHref,pilotageReportObjectiveSources,readPilotageObjectiveReportOrigin} from '@/lib/pilotage/reportObjectiveSources';
import {pilotageAlertSourceHref,type PilotageAlertSource} from '@/lib/pilotage/alertSourceNavigation';
import {objectiveMeasurementRecordParameter,objectiveMeasurementRecordRequested,objectiveMeasurementSelection} from '@/lib/pilotage/objectiveMeasurementHistory';
import {emptyPilotageRegisterFilters,pilotageRegisterWorkspaceDefaults,pilotageReportTypeFilterValue,pilotageReportTypes,readPilotageReportTypeFilter} from '@/lib/pilotage/registerContext';
import {pilotageRecordMatchesEndDate,pilotageRegisterFilterDate} from '@/lib/pilotage/registerDateFilter';

type AnyRow = Record<string, any>;
type Mode = "dashboard" | "reports" | "objectives";
type Tab = "pilotage" | "analyses" | "alerts";
type Column = { key: string; label: string; value: (row: AnyRow) => ReactNode; raw: (row: AnyRow) => unknown; width?: string };

const supabase = createClient();
const euro = (value: unknown) => value==null?"Non disponible":new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(Number(value || 0));
const percent = (value: unknown) => value==null?"Non disponible":`${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(Number(value || 0))} %`;
const text = (value: unknown) => String(value ?? "").trim();

const config: Record<Mode, { title: string; subtitle: string; singular: string }> = {
  dashboard: { title: "Tableau de bord exécutif", subtitle: "Arbitrez la trajectoire de l’entreprise à partir des données consolidées de tous les modules.", singular: "indicateur" },
  reports: { title: "Rapports & tableaux de bord", subtitle: "Préparez, validez et historisez les revues de management avec leur fiabilité et leurs décisions.", singular: "rapport" },
  objectives: { title: "Objectifs stratégiques", subtitle: "Déclinez la stratégie en objectifs mesurables, responsables, datés et reliés aux données opérationnelles.", singular: "objectif" },
};
const measurementIntentDefaults={[objectiveMeasurementRecordParameter]:''};

function statusTone(value: unknown) {
  const key = text(value).toLowerCase();
  if (["completed", "approved", "published", "closed"].includes(key)) return "completed";
  if (["in_progress", "review"].includes(key)) return "in_progress";
  if (["blocked", "rejected", "late"].includes(key)) return "blocked";
  if (["cancelled", "archived"].includes(key)) return "archived";
  return "planned";
}

function ObjectiveHistoryChart({ objectives, measurements, complete, year }: { objectives: AnyRow[]; measurements: AnyRow[]; complete: boolean; year: string | null }) {
  const language = useP6SelectorLanguage();
  const locale = language === 'EN' ? 'en' : 'fr';
  const copy = getPilotageSignalsCopy(language).historyChart;
  if (!complete) {
    return <HrSectionCard icon={Target} title={copy.title} description={copy.description}>
      <P6EmptyState title={copy.unavailable} description={copy.unavailableDetail} />
    </HrSectionCard>;
  }
  const colors = ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#fb7185", "#8b5cf8", "#14b8a6", "#64748b"];
  const chartObjectives = objectives.slice(0, 8);
  const series = chartObjectives.map((row, index) => ({ key: row.code, label: row.title, color: colors[index] }));
  const codes = new Map<string,string>(chartObjectives.map(row => [String(row.id), row.code]));
  const measurementRows = measurements.map(row => ({objective_id:row.objective_id, measured_on:row.measured_on,
    measured_value:row.measured_value, target_value:row.target_value}));
  const monthlyMeasurements = pilotageMonthlyObjectiveMeasurements(codes, measurementRows, undefined, year);
  const ambiguousMeasurementCount = monthlyMeasurements.reduce((count, row) => count + row.ambiguousCodes.length, 0);
  const ambiguityNotice = ambiguousMeasurementCount > 0
    ? <P6CoverageNotice title={copy.ambiguousTitle} tone="warning">{copy.ambiguous(ambiguousMeasurementCount)}</P6CoverageNotice>
    : null;
  const data = monthlyMeasurements.map(({key, values}) => ({
    ...values, key, month: formatP6Month(key + '-01', {locale}),
  }));
  if (!financeSeriesCoverage(data, series.map(item => item.key)).hasValues) {
    return <div className="space-y-3">{ambiguityNotice}<HrSectionCard icon={Target} title={copy.title} description={copy.description}>
      <P6EmptyState title={copy.empty} description={copy.emptyDetail} />
    </HrSectionCard></div>;
  }
  const measurement = new Intl.NumberFormat(locale, {maximumFractionDigits: 4});
  return <div className="space-y-3">{ambiguityNotice}<HrChartCard title={copy.title} description={copy.description} exportConfig={{type: "line", data, nameKey: "month", series, columnLabels: {month: copy.period, key: copy.periodKey}}}>
    <PilotageMeasuredPlot><LineChart data={data}>
      <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" interval={0} />
      <YAxis tickFormatter={value => measurement.format(value)} />
      <Tooltip formatter={value => typeof value === 'number' ? measurement.format(value) : '—'} /><Legend />
      {series.map(item => <Line key={item.key} dataKey={item.key} name={item.label} stroke={item.color} strokeWidth={2.5} dot={{ r: 3 }} />)}
    </LineChart></PilotageMeasuredPlot>
  </HrChartCard></div>;
}
function objectiveValues(row: AnyRow, locale:'fr'|'en') {
  const current = p6MeasuredNumber(row.current_value);
  const target = p6MeasuredNumber(row.target_value);
  const unit = text(row.unit);
  const label = `${current?.toLocaleString(locale) ?? "—"} / ${target?.toLocaleString(locale) ?? "—"}`;
  return unit ? `${label} ${unit}` : label;
}

async function resolveOrganization(orgId: string) {
  const request = (supabase.from("organizations" as never) as any).select("id,name,slug");
  const result = /^[0-9a-f-]{36}$/i.test(orgId) ? await request.eq("id", orgId).maybeSingle() : await request.eq("slug", orgId).maybeSingle();
  if (result.error) throw new Error(result.error.message);
  if (!result.data?.id) throw new Error("Organisation introuvable.");
  return result.data as AnyRow;
}

const financialPeriodSource = "project_financial_periods";
const staffingSource = "project_staffing_project_overview";
const headcountSource = "p6_hr_visible_headcount";
const exactReadSources = new Set([
  financialPeriodSource, staffingSource, "project_projects", "project_audits", "project_satisfaction_surveys",
  "project_risks", "project_deliverables", "project_nonconformities", "project_actions",
  "pilotage_objectives", "pilotage_reports", "pilotage_objective_measurements",
]);
const incompleteSourceMessage = {
  partial: "Lecture limitée : le périmètre complet n’est pas disponible.",
  unavailable: "La source est indisponible.",
};

async function loadPilotage(orgId: string, focus: { scope: PilotageProjectScope; mode: Mode; allowedOrganizationId: string | null; objectiveId: string | null }|undefined, allowedFinanceOrganizationId:string|null, allowedQualityOrganizationId:string|null) {
  const organization = await resolveOrganization(orgId);
  const unavailableSources:string[]=[];
  const cappedSources:string[]=[];
  const financeAllowed=allowedFinanceOrganizationId===organization.id;
  const qualityAllowed=allowedQualityOrganizationId===organization.id;
  const read = async (table: string, options: { archived?: boolean; order?: string; objectiveProjectId?: string; objectiveIds?: readonly string[]; projectId?: string } = {}) => {
    if(table==='project_nonconformities'){
      const access=qualityAllowed?await supabase.rpc('p6_feature_authorized' as never,
        {p_tenant:organization.id,p_feature:'quality.capa',p_permission:'READ'} as never):null;
      if(access?.error||access?.data!==true){unavailableSources.push(table);return [];}
    }
    const readPage = (withArchiveFilter: boolean) => {
      const request = (columns: string) => {
        let base = (supabase.from(table as never) as any)
          .select(columns, exactReadSources.has(table) ? { count: "exact" } : undefined)
          .eq("organization_id", organization.id);
        if (options.objectiveProjectId) {
          base = base.eq("source_entity_id", options.objectiveProjectId).in("source_module", [...pilotageProjectSourceModules]);
        }
        if(options.objectiveIds?.length)base=base.in('objective_id',[...options.objectiveIds]);
        if(options.projectId)base=base.eq('project_id',options.projectId);
        return (withArchiveFilter ? base.is("archived_at", null) : base).limit(1500);
      };
      return table === "project_audits" ? readCompatibleAuditSummary<AnyRow>(request) : request("*");
    };
    let result = await readPage(options.archived!==false);
    // Compatibilité avec les schémas historiques qui ne possèdent pas encore
    // archived_at : on conserve impérativement le filtre tenant puis on trie ici.
    if (result.error && options.archived !== false && ['42703','PGRST204'].includes(result.error.code??'') && /\barchived_at\b/.test(result.error.message)) result = await readPage(false);
    if(result.error)unavailableSources.push(table);
    else if(exactReadSources.has(table) ? !pilotageSourceCountComplete(result.count,result.data?.length??0) : (result.data?.length??0)>=1500)cappedSources.push(table);
    const rows: AnyRow[] = result.error ? [] : (result.data || []);
    return options.order ? rows.sort((left, right) => String(right[options.order!] || "").localeCompare(String(left[options.order!] || ""), "fr", { numeric: true })) : rows;
  };
  const readFinancials=(projectId?:string)=>{
    if(!financeAllowed){unavailableSources.push(financialPeriodSource);return Promise.resolve([] as AnyRow[]);}
    return read(financialPeriodSource,{archived:true,order:'period_start',projectId});
  };
  if (focus) {
    let project: AnyRow | null = null;
    if (focus.mode !== "dashboard" && focus.scope.projectId && focus.allowedOrganizationId === organization.id) {
      const result = await supabase.from("project_projects").select("id,code,name,currency")
        .eq("organization_id", organization.id).eq("id", focus.scope.projectId).maybeSingle();
      if (result.error) unavailableSources.push("project_projects");
      else project = result.data;
    }
    if(project&&!qualityAllowed)unavailableSources.push('project_risks','project_nonconformities','project_deliverables');
    const [objectives,reports,reportFinancials,risks,nonconformities,deliverables]=await Promise.all([
      project&&(focus.mode==='objectives'||focus.mode==='reports')?read('pilotage_objectives',{order:'target_date',objectiveProjectId:project.id}):Promise.resolve([]),
      project&&focus.mode==='reports'?read('pilotage_reports',{order:'period_end'}):Promise.resolve([]),
      project&&focus.mode==='reports'?readFinancials(project.id):Promise.resolve(null),
      project&&qualityAllowed?read('project_risks',{order:'review_date',projectId:project.id}):Promise.resolve([]),
      project&&qualityAllowed?read('project_nonconformities',{order:'due_date',projectId:project.id}):Promise.resolve([]),
      project&&qualityAllowed?read('project_deliverables',{order:'planned_date',projectId:project.id}):Promise.resolve([]),
    ]);
    const scopedObjectives=pilotageRowsForProject(objectives,"objectives",project?.id);
    const exactObjectiveSelected=focus.mode==='objectives'&&focus.objectiveId!==null&&scopedObjectives.some(row=>row.id===focus.objectiveId);
    const financials=reportFinancials??(project&&exactObjectiveSelected?await readFinancials(project.id):[]);
    const objectiveIds=scopedObjectives.map(row=>String((row as AnyRow).id)).filter(value=>/^[0-9a-f-]{36}$/i.test(value));
    const objectiveMeasurements=project&&focus.mode==='reports'&&objectiveIds.length
      ?await read('pilotage_objective_measurements',{archived:false,order:'measured_on',objectiveIds})
      :[];
    return {
      organization, projects: project ? [project] : [], unavailableSources, cappedSources,
      objectives: scopedObjectives,
      reports: pilotageRowsForProject(reports, "reports", project?.id),
      objectiveMeasurements, financials, risks, nonconformities, deliverables,
      prospects: [], staffing: [], actions: [], headcount: null, absences: [], audits: [],
      satisfaction: [], offers: [], orders: [],
    };
  }

  async function readCommercialReporting(){
    try{
      const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/commerce/reporting`,{cache:'no-store'});
      if(!response.ok){unavailableSources.push('commercial_opportunities');return [];}
      const value=await response.json() as {rows:CommercialOpportunityMetric[];truncated:boolean};
      if(value.truncated)cappedSources.push('commercial_opportunities');
      return value.rows;
    }catch{unavailableSources.push('commercial_opportunities');return [];}
  }
  async function readHeadcount(){
    const result=await supabase.from(headcountSource as never).select("total,active,probation,departures")
      .eq("organization_id",organization.id).maybeSingle();
    const headcount=result.error ? null : readHrVisibleHeadcount(result.data);
    if(!headcount)unavailableSources.push(headcountSource);
    return headcount;
  }
  const [objectives, reports, objectiveMeasurements, projects, financials, risks, nonconformities, deliverables, prospects, staffing, actions, headcount, absences, audits, satisfaction, offers, orders] = await Promise.all([
    read("pilotage_objectives", { order: "target_date" }), read("pilotage_reports", { order: "period_end" }),
    read("pilotage_objective_measurements", { archived: false, order: "measured_on" }),
    read("project_projects", { order: "code" }), readFinancials(),
    read("project_risks", { order: "review_date" }), read("project_nonconformities", { order: "due_date" }),
    read("project_deliverables", { order: "planned_date" }), readCommercialReporting(),
    read(staffingSource, { archived: false }), read("project_actions", { order: "due_date" }),
    readHeadcount(), read("hr_absence_requests", { archived: false }),
    read("project_audits", { order: "audit_date" }), read("project_satisfaction_surveys", { order: "survey_month" }),
    read("offres", { archived: false }), read("commandes", { archived: false }),
  ]);
  return { organization, objectives, reports, objectiveMeasurements, projects, financials, risks, nonconformities, deliverables, prospects, staffing, actions, headcount, absences, audits, satisfaction, offers, orders,unavailableSources,cappedSources };
}

const emptyObjective = { title: "", description: "", strategic_axis: "performance", status: "open", priority: "medium", owner_name: "", start_date: "", target_date: "", baseline_value: "0", current_value: "0", target_value: "100", unit: "%", confidence_percent: "60", management_comment: "" };
const emptyReport = { title: "", report_type: "executive", frequency: "monthly", status: "planned", owner_name: "", period_start: "", period_end: "", reliability_percent: "60", executive_summary: "", decisions: "", recommended_actions: "" };

export default function PilotageModulePage({ params, mode }: { params: Promise<{ orgId: string }>; mode: Mode }) {
  const { orgId } = use(params);
  const language=useP6SelectorLanguage();
  const locale=language==='EN'?'en':'fr';
  const reportCopy=getPilotageReportsCopy(language);
  const objectiveCopy=getPilotageSignalsCopy(language);
  const page = mode === "reports" ? reportCopy.page : mode === "objectives" ? objectiveCopy.objectivePage : config[mode];
  const queryClient = useQueryClient();
  const { active, allowedModules } = useP6Tenant();
  const searchParams = useSearchParams();
  const projectScope = readPilotageProjectScope(searchParams);
  const objectiveValuesFromUrl = mode === 'objectives' ? searchParams.getAll('pilotage_objective') : [];
  const measurementSelection=objectiveMeasurementSelection(searchParams);
  const measurementRecordRequested=mode==='objectives'&&objectiveMeasurementRecordRequested(searchParams);
  const requestedObjective = executiveObjectiveRequest(objectiveValuesFromUrl);
  const reportSelection = mode === 'reports' ? readPilotageReportSelection(searchParams) : null;
  const objectiveCreateFromUrl = mode === 'objectives' && searchParams.getAll('pilotage_create').length === 1 && searchParams.get('pilotage_create') === '1';
  const objectiveNavigation = mode === 'objectives' ? readExecutiveObjectiveNavigation(searchParams) : null;
  const invalidObjectiveScope = objectiveNavigation?.scope.valid === false;
  const objectiveYear = objectiveNavigation?.scope.year ?? null;
  const objectiveReturnScope = objectiveNavigation ? readExecutiveObjectiveReturnScope(searchParams, objectiveNavigation.scope) : null;
  const executiveReturnHref = objectiveNavigation?.fromExecutive
    ? executiveObjectiveReturnHref(orgId, objectiveReturnScope ?? objectiveNavigation.scope, objectiveNavigation.attention) : null;
  const objectiveReportOriginId=mode==='objectives'?readPilotageObjectiveReportOrigin(searchParams):null;
  const allowedOrganizationId = allowedModules.includes("projects") ? active?.id ?? null : null;
  const allowedFinanceOrganizationId=allowedModules.includes('finance')?active?.id??null:null;
  const allowedQualityOrganizationId=allowedModules.includes('quality')?active?.id??null:null;
  const pilotageEntitlementKey=[...allowedModules].sort().join('|')||'none';
  const focus = projectScope ? { scope: projectScope, mode, allowedOrganizationId, objectiveId: requestedObjective } : undefined;
  const pilotageQueryKey = ["pilotage-v13", orgId, "entitlements",pilotageEntitlementKey,"finance-authority", allowedFinanceOrganizationId??"denied","quality-authority",allowedQualityOrganizationId??"denied"];
  const query = useQuery({
    queryKey: focus ? [...pilotageQueryKey, "project", focus] : pilotageQueryKey,
    queryFn: () => loadPilotage(orgId, focus, allowedFinanceOrganizationId,allowedQualityOrganizationId),
    enabled: !invalidObjectiveScope,
  });
  const authority=useQuery({
    queryKey:['pilotage-authority',orgId,mode],
    queryFn:()=>requestPilotageAuthority(orgId,mode),
    retry:false,
  });
  const canWrite=authority.data?.canWrite===true&&!authority.error;
  const canExport=authority.data?.canExport===true&&!authority.error;
  const authorizeWrite=async()=>{await requestPilotageAuthority(orgId,mode,'write').catch(()=>{throw Error('PILOTAGE_WRITE_DENIED');});};
  const authorizeExport=async()=>{await requestPilotageAuthority(orgId,mode,'export');};
  const authorizeRead=async()=>{await requestPilotageAuthority(orgId,mode,'read');};
  const [workspace,setWorkspace]=useWorkspaceQuery(pilotageRegisterWorkspaceDefaults);
  const [measurementIntent,setMeasurementIntent]=useWorkspaceQuery(measurementIntentDefaults);
  const tab:Tab=workspace.pilotage_view==="alerts"||!focus&&workspace.pilotage_view==="analyses"?workspace.pilotage_view:"pilotage";
  const view=workspace.pilotage_layout==="table"?"table":"cards";
  const setView=(pilotage_layout:"cards" | "table")=>setWorkspace({pilotage_layout});
  const search=workspace.pilotage_search, status=workspace.pilotage_status, owner=workspace.pilotage_owner,
    axis=mode==='reports'?'':workspace.pilotage_axis, end=workspace.pilotage_end;
  const reportType=mode==='reports'?readPilotageReportTypeFilter(searchParams):null;
  const setSearch=(pilotage_search:string)=>setWorkspace({pilotage_search});
  const setStatus=(pilotage_status:string)=>setWorkspace({pilotage_status});
  const setOwner=(pilotage_owner:string)=>setWorkspace({pilotage_owner});
  const setAxis=(pilotage_axis:string)=>setWorkspace({pilotage_axis});
  const setEnd=(pilotage_end:string)=>setWorkspace({pilotage_end});
  const effectiveEnd=pilotageRegisterFilterDate(end);
  const [columnFilters, setColumnFilters] = useState<Record<string, ColumnFilterValue>>({}); const [editing, setEditing] = useState<AnyRow | null>(null); const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<AnyRow>(mode === "reports" ? emptyReport : emptyObjective); const [initialForm,setInitialForm]=useState<AnyRow>(form); const tableRef = useRef<HTMLElement | null>(null);
  const [pendingReportWrite,setPendingReportWrite]=useState<PendingPilotageReportWrite|null>(null);
  const [verifyingReportWrite,setVerifyingReportWrite]=useState(false);
  const reportInsertId=useRef<string|null>(null);
  const data = query.data;
  const financialSource = pilotageSourceState(data, [financialPeriodSource]);
  const objectivesSource = pilotageSourceState(data, ["pilotage_objectives"]);
  const reportsSource = pilotageSourceState(data, ["pilotage_reports"]);
  const projectsSource = pilotageSourceState(data, ["project_projects"]);
  const objectiveHistoryCoverage = pilotageAlertCoverage(data, ["pilotage_objectives", "pilotage_objective_measurements"]);
  const financialCostCoverage = useMemo(() => pilotageFinanceCostCoverage(financialSource,data?.financials ?? []),[data?.financials,financialSource]);
  const scopedObjectives = (data?.objectives ?? []).filter(row => objectiveMatchesDueYear(row.target_date, objectiveYear));
  const activeObjectiveCount = pilotageSourceMetric(objectivesSource, () =>
    scopedObjectives.filter(row => !["completed", "cancelled"].includes(row.status)).length);
  const publishedReportCount = pilotageSourceMetric(reportsSource, () =>
    (data?.reports ?? []).filter(row => row.status === "published").length);
  const financialSummary = useMemo(() => pilotageFinancialSummary(data?.financials ?? [], financialCostCoverage.state), [data?.financials, financialCostCoverage.state]);
  const today = new Date().toISOString().slice(0, 10);
  const actionKpis=useMemo(()=>qualityPlanKpis([],data?.actions??[],[],today).actions,[data?.actions,today]);
  const actionKpiDescription=pilotageAlertCoverage(data,["project_actions"]).complete
    ? `${actionKpis.late} en retard · ${actionKpis.withoutDeadline} sans échéance`
    : "Source indisponible ou lecture limitée.";
  const staffingComplete = pilotageAlertCoverage(data,[staffingSource]).complete;
  const demandCoverage = useMemo(() => resourceStaffingDemandCoverage((data?.staffing ?? []).map((row: AnyRow) => ({
    staffing_need_count: row.staffing_need_count ?? 0,
    requested_hours: row.requested_hours ?? null,
    assigned_hours: row.assigned_hours ?? null,
    remaining_to_staff_hours: row.remaining_to_staff_hours ?? null,
  }))), [data?.staffing]);
  const staffingCoverage = staffingComplete && demandCoverage.coverage !== null ? 100 * demandCoverage.coverage : null;
  const staffingDescription = !staffingComplete ? "Source Staffing indisponible ou lecture limitée."
    : staffingCoverage === null ? "Aucun besoin de projet comparable dans la source Staffing."
      : demandCoverage.coveredProjects + " projet(s) comparable(s) sur " + demandCoverage.totalProjects + " lus · heures affectées / heures demandées.";
  const opportunityRows = data?.prospects;
  const canonicalCommerce = useMemo(
    () => commerceMetrics((opportunityRows ?? []) as CommercialOpportunityMetric[], []),
    [opportunityRows],
  );
  const dashboardRows = useMemo<AnyRow[]>(() => {
    if (!data) return [];
    const activeProjects = data.projects.filter((row: AnyRow) => ["open", "active", "in_progress", "blocked"].includes(row.status));
    const activeOpportunityCount = canonicalCommerce.openCount;
    const commercialValue = canonicalCommerce.alerts.missingRevenue || canonicalCommerce.alerts.missingProbability
      ? null : canonicalCommerce.weighted;
    const {production,cost,margin}=financialSummary;
    const activeEmployees = data.headcount?.active ?? null;
    // Different historical questionnaires are not a comparable mean. Count the
    // readable audit records; detail scores remain in the canonical Quality view.
    const auditScore = data.unavailableSources.includes('project_audits')?null:data.audits.length;
    const satisfactionValues = data.satisfaction.map(item =>
      p6MeasuredNumber(item.overall_score) ?? p6MeasuredNumber(item.global_score) ?? p6MeasuredNumber(item.average_score));
    const satisfaction = satisfactionValues.length && satisfactionValues.every(value => value !== null)
      ? satisfactionValues.reduce<number>((sum, value) => sum + (value ?? 0), 0) / satisfactionValues.length
      : null;
    const row = (code: string, title: string, axis: string, value: number|null, unit: string, owner: string, status: string, comment: string) => ({ id: code, code, title, strategic_axis: axis, metric_value: value, current_value: value, baseline_value: null, target_value: null, unit, owner_name: owner, confidence_percent: null, status, priority: status === "blocked" ? "high" : status === "in_progress" ? "medium" : "low", target_date: null, management_comment: comment });
    return [
      row("KPI-COM", "Pipeline commercial pondéré (EUR)", "Commerce", commercialValue, "€", "Direction commerciale", activeOpportunityCount ? "in_progress" : "planned", `${activeOpportunityCount} opportunité(s) active(s) ; valeur calculée depuis les probabilités commerciales.`),
      row("KPI-PRJ", "Projets actifs", "Projets", activeProjects.length, "projets", "Direction des projets", activeProjects.some((item: AnyRow) => item.status === "blocked") ? "blocked" : "in_progress", `${activeProjects.length} projet(s) en exécution sur ${data.projects.length}.`),
      row("KPI-RH", "Ressources actives", "Ressources humaines", activeEmployees, "ressources", "Direction RH", "completed", "Effectif actif du périmètre autorisé, issu de l’agrégat RH."),
      row("KPI-CAP", "Couverture des besoins projets", "Ressources humaines", staffingCoverage, "%", "Staffing & capacité", staffingCoverage===null?"planned":staffingCoverage < 80 ? "blocked" : staffingCoverage < 95 ? "in_progress" : "completed", staffingDescription),
      row("KPI-QUA", "Audits suivis", "Qualité", auditScore, "audits", "Direction qualité", "planned", "Audits accessibles ; aucun score moyen entre référentiels ou résultats historiques incompatibles."),
      row("KPI-FIN", "Marge consolidée", "Finance", margin, "%", "Direction financière", margin===null ? "planned" : margin < 10 ? "blocked" : margin < 20 ? "in_progress" : "completed", `${euro(production)} de production et ${euro(cost)} de coût total ; achats et frais constituent sa ventilation.`),
      row("KPI-ACT", "Actions ouvertes", "Actions", actionKpis.open, "actions", "PMO", actionKpis.late ? "blocked" : actionKpis.open ? "in_progress" : "completed", actionKpiDescription),
      row("KPI-SAT", "Satisfaction client", "Performance", satisfaction, "/ 5", "Direction clients", satisfaction === null ? "planned" : satisfaction < 3 ? "blocked" : satisfaction < 4 ? "in_progress" : "completed", `${data.satisfaction.length} mesure(s) de satisfaction consolidée(s).`),
    ].map(item=>{
      const dependencies:Record<string,string[]>={'KPI-COM':['commercial_opportunities'],'KPI-PRJ':['project_projects'],'KPI-RH':[headcountSource],'KPI-CAP':['project_staffing_project_overview'],'KPI-QUA':['project_audits'],'KPI-FIN':['project_financial_periods'],'KPI-ACT':['project_actions'],'KPI-SAT':['project_satisfaction_surveys']};
      const state = item.code==="KPI-FIN"?financialCostCoverage.state:pilotageSourceState(data, dependencies[item.code] ?? []);
      return state === "complete" ? item : {
        ...item, current_value: null, metric_value: null, status: "planned", priority: "low",
        management_comment: incompleteSourceMessage[state],
      };
    });
  }, [data,canonicalCommerce,financialSummary,financialCostCoverage.state,actionKpis,actionKpiDescription,staffingCoverage,staffingDescription]);
  const rows: AnyRow[] = mode === "reports" ? data?.reports || [] : mode === "objectives" ? scopedObjectives : dashboardRows;
  const projectsVisible = allowedOrganizationId && allowedOrganizationId === data?.organization.id ? data.projects : [];
  const focusedProject = focus ? projectsVisible[0] : undefined;
  const focusedProjectHref = focusedProject ? pilotageProjectDetailHref(orgId, focusedProject.id) : null;
  const selectedId = mode === 'objectives' ? requestedObjective : reportSelection?.id;
  const selectedInScope = selectedId ? rows.find(row => row.id === selectedId) : undefined;
  const openDetail=(row:AnyRow)=>{
    if(mode === 'objectives'&&measurementIntent.pilotage_measurement_action)setMeasurementIntent({pilotage_measurement_action:''});
    if(mode === 'objectives')setWorkspace({pilotage_objective:String(row.id),pilotage_measurement:''});
    else if(mode === 'reports')setWorkspace({pilotage_report:String(row.id)});
  };
  const closeDetail=()=>{
    if(mode === 'objectives'&&measurementIntent.pilotage_measurement_action)setMeasurementIntent({pilotage_measurement_action:''});
    if(mode === 'objectives')setWorkspace({pilotage_objective:"",pilotage_measurement:""});
    else if(mode === 'reports')setWorkspace({pilotage_report:""});
  };
  const selectedProjectIds = selectedInScope && mode !== "dashboard" ? pilotageRecordProjectIds(mode, selectedInScope) : [];
  const selectedProjects = projectsVisible.filter((project) => selectedProjectIds.includes(project.id));
  const selectedReportFinanceCoverage=selectedInScope&&mode==='reports'
    ?pilotageReportFinanceSourceCoverage(orgId,selectedInScope,selectedProjects.map(project=>project.id),data?.financials??[],financialSource==='complete',searchParams)
    :{state:'not_declared' as const,items:[] as const};
  const selectedReportFinanceCollection=selectedInScope&&mode==='reports'
    ?pilotageReportFinanceCollection(selectedInScope,selectedReportFinanceCoverage,data?.financials??[],selectedProjects)
    :null;
  const selectedReportObjectiveSources=selectedInScope&&mode==='reports'
    ?pilotageReportObjectiveSources(orgId,selectedInScope,data?.objectives??[],data?.objectiveMeasurements??[],objectiveHistoryCoverage.complete,searchParams)
    :{state:'not_declared' as const,items:[] as const};
  const objectiveOriginReport=objectiveReportOriginId&&reportsSource==='complete'
    ?data?.reports.find((report:AnyRow)=>report.id===objectiveReportOriginId):undefined;
  const objectiveOriginSources=objectiveOriginReport&&selectedInScope&&mode==='objectives'
    ?pilotageReportObjectiveSources(orgId,objectiveOriginReport,data?.objectives??[],data?.objectiveMeasurements??[],objectiveHistoryCoverage.complete,searchParams)
    :{state:'not_declared' as const,items:[] as const};
  const objectiveReportReturnHref=objectiveOriginReport&&selectedInScope&&objectiveOriginSources.state==='available'
    &&objectiveOriginSources.items.some(source=>source.id===selectedInScope.id)
    ?pilotageObjectiveReportReturnHref(orgId,searchParams,objectiveOriginReport):null;
  const directCreate = objectiveCreateFromUrl && canWrite && !focus;
  const canShowForm = (formOpen || directCreate) && canWrite && (mode !== "reports" || reportsSource === "complete") && (!focus || Boolean(editing && rows.some((row) => row.id === editing.id)));

  const columns: Column[] = useMemo(() => mode === "dashboard" ? [
    { key: "code", label: "Indicateur", value: (row) => row.code, raw: (row) => row.code },
    { key: "title", label: "KPI consolidé", value: (row) => row.title, raw: (row) => row.title, width: "min-w-72" },
    { key: "axis", label: "Module source", value: (row) => row.strategic_axis, raw: (row) => row.strategic_axis },
    { key: "value", label: "Valeur", value: (row) => row.current_value==null?"Non disponible":row.unit === "€" ? euro(row.current_value) : `${Number(row.current_value).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ${row.unit}`, raw: (row) => row.current_value },
    { key: "target", label: "Référence", value: (row) => row.target_value==null?"Non configurée":row.unit === "€" ? euro(row.target_value) : `${Number(row.target_value).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ${row.unit}`, raw: (row) => row.target_value },
    { key: "owner", label: "Responsable", value: (row) => row.owner_name, raw: (row) => row.owner_name },
    { key: "confidence", label: "Fiabilité", value: (row) => percent(row.confidence_percent), raw: (row) => percent(row.confidence_percent) },
    { key: "status", label: "Situation", value: (row) => <HrStatusBadge status={row.status} />, raw: (row) => hrStatusLabel(row.status) },
  ] : mode === "reports" ? [
    { key: "code", label: reportCopy.columns.code, value: (row) => row.code, raw: (row) => row.code },
    { key: "title", label: reportCopy.columns.title, value: (row) => row.title, raw: (row) => row.title, width: "min-w-72" },
    { key: "type", label: reportCopy.columns.type, value: (row) => pilotageReportTypeLabel(row.report_type,language), raw: (row) => pilotageReportTypeLabel(row.report_type,language) },
    { key: "frequency", label: reportCopy.columns.frequency, value: (row) => pilotageReportFrequencyLabel(row.frequency,language), raw: (row) => pilotageReportFrequencyLabel(row.frequency,language) },
    { key: "period", label: reportCopy.columns.period, value: (row) => `${formatPilotageReportDate(row.period_start,language)} → ${formatPilotageReportDate(row.period_end,language)}`, raw: (row) => `${formatPilotageReportDate(row.period_start,language)} → ${formatPilotageReportDate(row.period_end,language)}` },
    { key: "owner", label: reportCopy.columns.owner, value: (row) => row.owner_name || reportCopy.common.unassigned, raw: (row) => row.owner_name || reportCopy.common.unassigned },
    { key: "reliability", label: reportCopy.columns.reliability, value: (row) => formatPilotageReportPercent(row.reliability_percent,language), raw: (row) => formatPilotageReportPercent(row.reliability_percent,language) },
    { key: "status", label: reportCopy.columns.status, value: (row) => <HrStatusBadge status={row.status} label={pilotageReportStatusLabel(row.status,language)} />, raw: (row) => pilotageReportStatusLabel(row.status,language) },
  ] : [
    { key: "code", label: objectiveCopy.columns.code, value: row => row.code, raw: row => row.code },
    { key: "title", label: objectiveCopy.objective, value: row => row.title, raw: row => row.title, width: "min-w-72" },
    { key: "axis", label: objectiveCopy.columns.axis, value: row => objectiveCopy.axes[row.strategic_axis as keyof typeof objectiveCopy.axes] ?? row.strategic_axis, raw: row => objectiveCopy.axes[row.strategic_axis as keyof typeof objectiveCopy.axes] ?? row.strategic_axis },
    { key: "owner", label: objectiveCopy.columns.owner, value: row => row.owner_name || reportCopy.common.unassigned, raw: row => row.owner_name || reportCopy.common.unassigned },
    { key: "priority", label: objectiveCopy.columns.priority, value: row => <HrStatusBadge status={row.priority === "high" ? "blocked" : row.priority === "medium" ? "in_progress" : "planned"} label={objectiveCopy.priorities[row.priority as keyof typeof objectiveCopy.priorities] ?? reportCopy.common.unavailable} />, raw: row => objectiveCopy.priorities[row.priority as keyof typeof objectiveCopy.priorities] ?? reportCopy.common.unavailable },
    { key: "current", label: objectiveCopy.columns.current, value: row => objectiveValues(row, language==='EN'?'en':'fr'), raw: row => objectiveValues(row, language==='EN'?'en':'fr') },
    { key: "progress", label: objectiveCopy.progress, value: row => formatPilotageReportPercent(pilotageObjectiveProgress(row),language), raw: row => formatPilotageReportPercent(pilotageObjectiveProgress(row),language) },
    { key: "date", label: objectiveCopy.due, value: row => formatPilotageReportDate(row.target_date,language), raw: row => formatPilotageReportDate(row.target_date,language) },
    { key: "confidence", label: objectiveCopy.columns.confidence, value: row => formatPilotageReportPercent(row.confidence_percent,language), raw: row => formatPilotageReportPercent(row.confidence_percent,language) },
    { key: "status", label: reportCopy.columns.status, value: row => <HrStatusBadge status={row.status} label={objectiveCopy.statuses[row.status as keyof typeof objectiveCopy.statuses] ?? reportCopy.common.unavailable}/>, raw: row => objectiveCopy.statuses[row.status as keyof typeof objectiveCopy.statuses] ?? reportCopy.common.unavailable },
  ], [language,mode,objectiveCopy,reportCopy]);
  const valueFor = (row: AnyRow, column: Column) => String(column.raw(row) ?? "—");
  const visibleRows = rows.filter((row) => {
    const haystack = columns.map((column) => valueFor(row, column)).join(" ").toLocaleLowerCase(locale);
    const dateMatches=mode==='dashboard'||pilotageRecordMatchesEndDate(mode,row,effectiveEnd);
    return (!search || haystack.includes(search.toLocaleLowerCase(locale))) && (!status || row.status === status)
      && (!owner || row.owner_name === owner) && (!axis || row.strategic_axis === axis) && (!reportType || row.report_type === reportType)
      && dateMatches && columns.every((column) => matchesColumnFilter(valueFor(row, column), {kind:"text"}, columnFilters[column.key] ?? {}));
  });
  const statuses: string[] = Array.from(new Set<string>(rows.map((row) => text(row.status)).filter(Boolean))).sort();
  const owners: string[] = Array.from(new Set<string>(rows.map((row) => text(row.owner_name)).filter(Boolean))).sort((a, b) => a.localeCompare(b, locale));
  const axes: string[] = Array.from(new Set<string>((mode === "objectives" ? rows : focus ? [] : data?.objectives || []).map((row: AnyRow) => text(row.strategic_axis)).filter(Boolean))).sort((a, b) => a.localeCompare(b, locale));
  const reportTypeOptions=mode==='reports'?pilotageReportTypes.filter(type=>reportType===type||rows.some(row=>row.report_type===type)):[];
  const filtersActive = Boolean(search || status || owner || axis || reportType || effectiveEnd || Object.values(columnFilters).some(value => Boolean(value.text || value.values?.length)));
  const reportDraftSources=pilotageReportDraftCoverage({
    unavailableSources:data?.unavailableSources??[],cappedSources:data?.cappedSources??[],
    counts:{commerce:data?.prospects.length??0,projects:data?.projects.length??0,resources:data?.staffing.length??0,
      quality:data?.risks.length??0,finance:data?.financials.length??0,objectives:data?.objectives.length??0},
  });
  const reportRegisterEmpty=mode==='reports'&&!focus?pilotageReportEmptyState(reportsSource,filtersActive,visibleRows.length):null;
  const resetFilters = () => { setWorkspace(emptyPilotageRegisterFilters); setColumnFilters({}); };
  const exportColumns: ExportColumn<AnyRow>[] = columns.map((column) => ({ key: column.key, label: column.label, value: (row) => valueFor(row, column) }));

  const financialSeries = financialSummary.months.map(({key, production, costs, invoiced, collected}) => ({
    month: formatPilotageReportMonth(key+"-01",language), production, costs, invoiced, collected,
  }));
  const financialChartSeries = [
    { key: "production", label: reportCopy.analysis.series.production, color: "#4f46e5" },
    { key: "costs", label: reportCopy.analysis.series.costs, color: "#fb7185" },
    { key: "invoiced", label: reportCopy.analysis.series.invoiced, color: "#f59e0b" },
    { key: "collected", label: reportCopy.analysis.series.collected, color: "#10b981" },
  ];
  const financeChartCoverage = financeSeriesCoverage(financialSeries, financialChartSeries.map(series => series.key));
  const financialChartMessage = financialSummary.status === "partial" ? (reportCopy.analysis.financePartial)
    : financialSummary.status === "unavailable" ? (reportCopy.analysis.financeUnavailable)
    : financialSummary.status === "empty" ? (reportCopy.analysis.financeEmpty)
    : financialSeries.length === 0 ? (reportCopy.analysis.financeUndatedOnly)
    : (reportCopy.analysis.financeNoAmount);
  const financialChartDescription = [
    reportCopy.analysis.financeDescription,
    reportCopy.analysis.financeCostRule,
    reportCopy.analysis.financeForecastRule,
    financialSummary.forecastExcludedPeriodCount ? (reportCopy.analysis.financeExcluded) : "",
    financialSummary.forecastIncompleteProjectCount ? (reportCopy.analysis.financeForecastIncomplete) : "",
    financialCostCoverage.variance ? reportCopy.analysis.financeVariance(financialCostCoverage.variance) : "",
    financialCostCoverage.incomplete ? reportCopy.analysis.financeIncomplete(financialCostCoverage.incomplete) : "",
    financialSummary.undatedPeriodCount ? reportCopy.analysis.financeUndated(financialSummary.undatedPeriodCount) : "",
    financeChartCoverage.hasGaps ? (reportCopy.analysis.financeGaps) : "",
  ].filter(Boolean).join(" ");
  const objectiveSeries = pilotageSourceMetric(objectivesSource, () => scopedObjectives.map(row => ({
    name: row.title, progression: pilotageObjectiveProgress(row), confiance: p6MeasuredNumber(row.confidence_percent),
  }))) ?? [];
  const objectiveSeriesHasValues = objectiveSeries.some(row => row.progression !== null || row.confiance !== null);
  const projectSeries = useMemo(() => {
    if (projectsSource !== "complete") return [];
    const counts = new Map<string, number>();
    for (const project of data?.projects ?? []) {
      const status = (reportCopy.analysis.projectStatuses[String(project.status)]??reportCopy.common.unavailable);
      counts.set(status, (counts.get(status) ?? 0) + 1);
    }
    return [...counts].map(([name, value]) => ({name, value}));
  }, [data?.projects, mode, projectsSource, reportCopy]);
  const {production:totalProduction,cost:totalCost,margin:marginRate,etc:portfolioEtc,eac:portfolioEac}=financialSummary;
  const criticalRisks = pilotageAlertCoverage(data, ["project_risks"]).complete
    ? executiveRiskWithEvidence((data?.risks ?? []).map(row=>({
        id:row.id, project_id:row.project_id, code:row.code, title:row.title, status:row.status,
        probability:row.probability, impact:row.impact,
      }))).value : null;
  const lateDeliverables = (data?.deliverables || []).filter((row: AnyRow) => deliveryIsOverdue(row,today)).length;
  const overdueNc = (data?.nonconformities || []).filter((row: AnyRow) => !["closed", "completed"].includes(row.status) && row.due_date && row.due_date < new Date().toISOString().slice(0, 10)).length;
  const dashboardMetric = (code: string) => dashboardRows.find((row) => row.code === code)?.current_value ?? null;
  const commerceSeries = canonicalCommerce.stages.map(({ stage, volume }) => ({
    name: p6CommerceAnalysisStage(stage, language), value: volume,
  }));
  const commerceVolumeCopy = {
    title: language === 'EN' ? 'Commerce — open opportunities by stage' : 'Commerce — opportunités ouvertes par étape',
    description: language === 'EN' ? 'Count of open opportunities in the canonical EUR pipeline.' : 'Nombre d’opportunités ouvertes dans le pipeline canonique en euros.',
    unit: language === 'EN' ? 'Opportunities' : 'Opportunités',
    unavailable: language === 'EN' ? 'Pipeline unavailable' : 'Pipeline non consolidable',
    unavailableReason: language === 'EN' ? 'The Commerce register is unavailable or incomplete.' : 'Le registre Commerce est indisponible ou incomplet.',
  };
  const qualityCoverage=pilotageAlertCoverage(data,["project_risks","project_deliverables","project_nonconformities"]);
  const alertCoverage=pilotageAlertCoverage(data,["project_risks","project_deliverables","project_nonconformities","pilotage_objectives"]);
  const qualitySeries = [
    {name:"Risques critiques",value:criticalRisks},
    {name:"Livrables en retard",value:qualityCoverage.missing.includes("project_deliverables")?null:lateDeliverables},
    {name:"NC échues",value:qualityCoverage.missing.includes("project_nonconformities")?null:overdueNc},
    {name:"Actions ouvertes",value:pilotageAlertCoverage(data,["project_actions"]).complete?dashboardMetric("KPI-ACT"):null},
  ];

  const readConfirmedReport=async(expected:PendingPilotageReportWrite)=>{
    const result=await supabase.from('pilotage_reports').select(pilotageReportConfirmationColumns)
      .eq('organization_id',expected.organizationId).eq('id',expected.id).is('archived_at',null).maybeSingle();
    return !result.error&&pilotageReportWriteConfirmed(expected,result.data);
  };
  const saveMutation = useMutation({mutationFn:async()=>{
    if(mode==='reports'&&pendingReportWrite)throw Error('PILOTAGE_REPORT_UNCONFIRMED');
    await authorizeWrite();
    const organizationId=data?.organization?.id;
    if(!organizationId||mode==="dashboard")throw Error("Périmètre Pilotage indisponible.");
    const fields=pilotageEditorPayload(mode,form);
    const id=editing?.id;
    if(focus&&!rows.some((row)=>row.id===id))throw Error("Enregistrement hors du périmètre Projet.");
    let code:string|undefined;
    if(!id){
      const generated=await supabase.rpc("next_project_code",{
        target_organization_id:organizationId,target_year:new Date().getFullYear(),code_prefix:mode==="reports"?"RAP":"OBJ",
      });
      if(generated.error?.message==="NUMBERING_LIMIT_REACHED")throw Error("NUMBERING_LIMIT_REACHED");
      if(generated.error||!generated.data)throw Error("Impossible de générer la référence.");
      code=generated.data;
    }
    if("report_type" in fields){
      const reportId=id??reportInsertId.current??crypto.randomUUID();
      reportInsertId.current=reportId;
      const expected:PendingPilotageReportWrite={id:reportId,organizationId,fields:fields as PilotageReportWriteFields};
      const table=supabase.from("pilotage_reports");
      let confirmed=false;
      try{
        const result=id?await table.update(fields).eq("organization_id",organizationId).eq("id",reportId).is("archived_at",null).select(pilotageReportConfirmationColumns).maybeSingle()
          :await table.insert({...fields,id:reportId,organization_id:organizationId,code:code!}).select(pilotageReportConfirmationColumns).maybeSingle();
        confirmed=pilotageReportWriteConfirmed(expected,result.data)||await readConfirmedReport(expected);
      }catch{confirmed=await readConfirmedReport(expected).catch(()=>false);}
      if(!confirmed){setPendingReportWrite(expected);throw Error('PILOTAGE_REPORT_UNCONFIRMED');}
      return {kind:'report' as const};
    } else {
      const table=supabase.from("pilotage_objectives");
      const result=id?await table.update(fields).eq("organization_id",organizationId).eq("id",id).is("archived_at",null).select("id").maybeSingle()
        :await table.insert({...fields,organization_id:organizationId,code:code!}).select("id").single();
      requirePilotageSavedRow(result,id);
      return {kind:'objective' as const};
    }
  },onSuccess:async result=>{
    if(result.kind==='report'){reportInsertId.current=null;setPendingReportWrite(null);}
    setFormOpen(false);setEditing(null);
    if(objectiveCreateFromUrl)setWorkspace({pilotage_create:""});
    await queryClient.invalidateQueries({queryKey:pilotageQueryKey});
  }});
  const archiveMutation = useMutation({mutationFn:async(row:AnyRow)=>{
    await authorizeWrite();
    const organizationId=data?.organization?.id;
    if(!organizationId||mode==="dashboard")throw Error("Périmètre Pilotage indisponible.");
    if(focus&&!rows.some((record)=>record.id===row.id))throw Error("Enregistrement hors du périmètre Projet.");
    const table=mode==="reports"?"pilotage_reports":"pilotage_objectives";
    const result=await supabase.from(table).update({archived_at:new Date().toISOString()})
      .eq("organization_id",organizationId).eq("id",row.id).is("archived_at",null).select("id").maybeSingle();
    requirePilotageSavedRow(result,row.id);
  },onSettled:async()=>queryClient.invalidateQueries({queryKey:pilotageQueryKey})});
  const verifyPendingReport=async()=>{
    const expected=pendingReportWrite;
    if(!expected||verifyingReportWrite)return;
    setVerifyingReportWrite(true);
    try{
      if(await readConfirmedReport(expected)){
        reportInsertId.current=null;setPendingReportWrite(null);setFormOpen(false);setEditing(null);
        await queryClient.invalidateQueries({queryKey:pilotageQueryKey});
      }
    }finally{setVerifyingReportWrite(false);}
  };
  const openForm=(row:AnyRow|null,draft:AnyRow)=>{
    reportInsertId.current=null;setPendingReportWrite(null);
    setInitialForm(draft);
    setEditing(row);setForm(draft);setFormOpen(true);
  };
  const closeForm=()=>{
    const uncertain=Boolean(pendingReportWrite);
    reportInsertId.current=null;setPendingReportWrite(null);setFormOpen(false);setEditing(null);
    if(uncertain)void queryClient.invalidateQueries({queryKey:pilotageQueryKey});
    if(objectiveCreateFromUrl)setWorkspace({pilotage_create:""});
  };
  const openEdit = (row: AnyRow) => {if(canWrite)openForm(row,mode === "reports" ? { title: row.title || "", report_type: row.report_type || "executive", frequency: row.frequency || "monthly", status: row.status || "planned", owner_name: row.owner_name || "", period_start: row.period_start || "", period_end: row.period_end || "", reliability_percent: pilotagePercentInput(row.reliability_percent), executive_summary: row.executive_summary || "", decisions: row.decisions || "", recommended_actions: row.recommended_actions || "" } : { title: row.title || "", description: row.description || "", strategic_axis: row.strategic_axis || "performance", status: row.status || "open", priority: row.priority || "medium", owner_name: row.owner_name || "", start_date: row.start_date || "", target_date: row.target_date || "", baseline_value: String(row.baseline_value ?? ""), current_value: String(row.current_value ?? ""), target_value: String(row.target_value ?? ""), unit: row.unit || "%", confidence_percent: pilotagePercentInput(row.confidence_percent), management_comment: row.management_comment || "" });};

  if (invalidObjectiveScope) return <P6PageShell composition={{header:<P6PageHeader title={page.title} description={page.subtitle}/>}}>
    <P6EmptyState title={objectiveCopy.objectiveNavigation.invalidScope} action={<P6Button onClick={()=>setWorkspace({
      pilotage_year:"",pilotage_project:"",pilotage_objective:"",pilotage_measurement:"",pilotage_origin:"",pilotage_objectives_view:"",pilotage_create:"",
    })}>{reportCopy.states.showOrganization}</P6Button>}/>
  </P6PageShell>;
  if (query.isLoading) return <P6Loading label={reportCopy.states.loading}/>;
  if (query.error || !data) return <P6EmptyState title={reportCopy.states.loadError} action={<P6Button onClick={()=>void query.refetch()}>{reportCopy.states.retry}</P6Button>}/>;

  let formIssue="";
  if(canShowForm&&mode!=="dashboard"){
    try{pilotageEditorPayload(mode,form);}
    catch(error){const message=error instanceof Error?error.message:"Vérifiez les champs du formulaire.";formIssue=pilotageReportFormError(message,language,objectiveCopy.objectiveValidation);}
  }
  const alerts = [
    ...(criticalRisks === null ? [] : [{...reportCopy.alerts.risks, count: criticalRisks, tone: "critical" as const, module: "quality", source:"risks"}]),
    {...reportCopy.alerts.deliverables, count: lateDeliverables, tone: "warning", module: "quality", source:"deliverables"},
    {...reportCopy.alerts.nonconformities, count: overdueNc, tone: "risk", module: "quality", source:"nonconformities"},
    {...reportCopy.alerts.objectives, count: data.objectives.filter(row => row.status === "blocked").length, tone: "warning", module: "pilotage", source:"objectives"},
  ] as const;
  const activeAlerts=alerts.filter(item=>item.count>0);
  const organizationNc=pilotageOrganizationNcEvidence(data.nonconformities,{
    tenant:data.organization.id,organization:orgId,asOf:today,projectFocus:Boolean(focus),
    complete:pilotageAlertCoverage(data,['project_nonconformities']).complete,
  });
  const organizationNcCopy=language==='EN'
    ? {title:'Open organization nonconformities',source:'Quality register · organization scope · Detected through',empty:'No open organization nonconformities',detected:'Detected on',due:'Due date',reference:'Reference',titleColumn:'Title'}
    : {title:'Non-conformités d’organisation ouvertes',source:'Registre Qualité · périmètre organisation · Détection jusqu’au',empty:'Aucune non-conformité d’organisation ouverte',detected:'Détectée le',due:'Échéance',reference:'Référence',titleColumn:'Intitulé'};
  const tutorial = mode === "objectives" ? objectiveCopy.objectiveTutorial : reportCopy.tutorial;
  const reportActionLabels={view:reportCopy.register.view,edit:reportCopy.register.edit,archive:reportCopy.register.archive,restore:reportCopy.register.restore};
  const rowActionLabels=mode==="objectives"?objectiveCopy.objectiveRegisterUi:reportActionLabels;
  const objectiveFinality=objectiveCopy.objectiveFinality;
  const reportMoney=(value:unknown)=>formatP6Currency(p6MeasuredNumber(value),{locale,precision:0,fallback:reportCopy.common.unavailable});



  return <P6ExportPolicyProvider value={{allowed:canExport,authorize:authorizeExport,copy:{allowed:authority.data?.canRead===true,authorize:authorizeRead}}}><P6PageShell className="onepilot-business-page" composition={{
    header: <P6PageHeader title={page.title} description={mode === "reports" ? reportCopy.page.preview + " · " + page.subtitle : page.subtitle} helpAction={<PageTutorial compact title={page.title} description={tutorial.description} objectives={[...tutorial.objectives]} steps={[...tutorial.steps]} analyses={[{title:tutorial.analysisTitle,description:tutorial.analysisDescription}]} recommendations={[...tutorial.recommendations]} />} primaryAction={!focus && mode !== "dashboard" && canWrite && (mode!=="reports"||reportsSource==="complete") && <P6Button variant="primary" onClick={() => openForm(null,mode === "reports" ? emptyReport : emptyObjective)}><Plus className="h-4 w-4" />{mode==="reports"?reportCopy.page.newReport:objectiveCopy.objectiveCreate}</P6Button>} />,
    form: canShowForm && mode !== "dashboard" && <P6Drawer title={mode==="reports"?(editing?reportCopy.form.edit:reportCopy.form.create):(editing?objectiveCopy.objectiveEdit:objectiveCopy.objectiveCreate)} size="large" onClose={closeForm}>
      <P6BusinessForm dirty={JSON.stringify(form)!==JSON.stringify(initialForm)} valid={!formIssue&&!pendingReportWrite} disabledReason={formIssue||(pendingReportWrite?reportCopy.form.validation.unconfirmed:undefined)} submitLabel={mode==="reports"?reportCopy.form.save:objectiveCopy.fields.save} onCancel={closeForm} onSave={async()=>{try{await saveMutation.mutateAsync();}catch(error){throw Error(pilotageReportFormError(error instanceof Error ? error.message : error,language,objectiveCopy.objectiveValidation));}}}>
        {mode==="reports"&&!focus&&<P6CoverageNotice title={reportCopy.draftSources.title} tone={reportDraftSources.some(source=>source.state==='partial'||source.state==='unavailable')?'warning':'info'}>
          <p>{reportCopy.draftSources.description}</p><ul className="mt-2 grid gap-1 sm:grid-cols-2">{reportDraftSources.map(source=><li key={source.key}><strong>{reportCopy.draftSources.labels[source.key]}</strong> · {source.state!=="unavailable"&&<>{reportCopy.draftSources.count(source.count)} · </>}{reportCopy.draftSources.states[source.state]}</li>)}</ul>
        </P6CoverageNotice>}
        {mode==='reports'&&pendingReportWrite&&<P6CoverageNotice title={reportCopy.form.validation.save} tone="warning"
          action={<div className="flex flex-wrap gap-2"><P6Button type="button" disabled={verifyingReportWrite} onClick={()=>void verifyPendingReport()}>{verifyingReportWrite?reportCopy.form.validation.verifying:reportCopy.form.validation.verify}</P6Button><P6Button type="button" variant="ghost" disabled={verifyingReportWrite} onClick={closeForm}>{reportCopy.form.validation.close}</P6Button></div>}>
          {reportCopy.form.validation.unconfirmed}
        </P6CoverageNotice>}
        <fieldset disabled={mode==='reports'&&Boolean(pendingReportWrite)} className="contents">
        <div className="grid gap-4 md:grid-cols-2"><label className="md:col-span-2"><span className="text-xs font-bold text-slate-600">{mode==="reports"?reportCopy.form.title:objectiveCopy.fields.title}</span><input value={form.title} onChange={(event) => setForm((current: AnyRow) => ({ ...current, title: event.target.value }))} className={`${hrInputClassName} mt-1 w-full`} /></label>{mode === "reports" ? <><label><span className="text-xs font-bold text-slate-600">{reportCopy.form.type}</span><select value={form.report_type} onChange={(event) => setForm((current: AnyRow) => ({ ...current, report_type: event.target.value }))} className={`${hrSelectClassName} mt-1 w-full`}>{Object.entries(reportCopy.form.reportTypes).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label><span className="text-xs font-bold text-slate-600">{reportCopy.form.frequency}</span><select value={form.frequency} onChange={(event) => setForm((current: AnyRow) => ({ ...current, frequency: event.target.value }))} className={`${hrSelectClassName} mt-1 w-full`}>{Object.entries(reportCopy.form.frequencies).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label><span className="text-xs font-bold text-slate-600">{reportCopy.form.periodStart}</span><P6DateInput aria-label={reportCopy.form.periodStart} value={form.period_start} onValueChange={value=>setForm(current=>({...current,period_start:value}))}/></label><label><span className="text-xs font-bold text-slate-600">{reportCopy.form.periodEnd}</span><P6DateInput aria-label={reportCopy.form.periodEnd} value={form.period_end} onValueChange={value=>setForm(current=>({...current,period_end:value}))}/></label><label><span className="text-xs font-bold text-slate-600">{reportCopy.form.owner}</span><input value={form.owner_name} onChange={(event) => setForm((current: AnyRow) => ({ ...current, owner_name: event.target.value }))} className={`${hrInputClassName} mt-1 w-full`} /></label><label><span className="text-xs font-bold text-slate-600">{reportCopy.form.reliability}</span><input type="number" min="0" max="100" step="any" value={form.reliability_percent} onChange={(event) => setForm((current: AnyRow) => ({ ...current, reliability_percent: event.target.value }))} className={`${hrInputClassName} mt-1 w-full`} /></label>{[["executive_summary",reportCopy.form.executiveSummary],["decisions",reportCopy.form.decisions],["recommended_actions",reportCopy.form.recommendedActions]].map(([key,label]) => <label key={key} className="md:col-span-2"><span className="text-xs font-bold text-slate-600">{label}</span><textarea value={form[key]} onChange={(event) => setForm((current: AnyRow) => ({ ...current, [key]: event.target.value }))} rows={3} className={`${hrInputClassName} mt-1 h-auto w-full py-3`} /></label>)}</> : <><label><span className="text-xs font-bold text-slate-600">{objectiveCopy.columns.axis}</span><select value={form.strategic_axis} onChange={(event) => setForm((current: AnyRow) => ({ ...current, strategic_axis: event.target.value }))} className={`${hrSelectClassName} mt-1 w-full`}>{Object.entries(objectiveCopy.axes).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label><span className="text-xs font-bold text-slate-600">{objectiveCopy.columns.priority}</span><select value={form.priority} onChange={(event) => setForm((current: AnyRow) => ({ ...current, priority: event.target.value }))} className={`${hrSelectClassName} mt-1 w-full`}>{Object.entries(objectiveCopy.priorities).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label><span className="text-xs font-bold text-slate-600">{objectiveCopy.columns.owner}</span><input value={form.owner_name} onChange={(event) => setForm((current: AnyRow) => ({ ...current, owner_name: event.target.value }))} className={`${hrInputClassName} mt-1 w-full`} /></label><label><span className="text-xs font-bold text-slate-600">{objectiveCopy.fields.start}</span><P6DateInput aria-label={objectiveCopy.fields.start} value={form.start_date} onValueChange={value=>setForm(current=>({...current,start_date:value}))}/></label><label><span className="text-xs font-bold text-slate-600">{objectiveCopy.due}</span><P6DateInput aria-label={objectiveCopy.due} value={form.target_date} onValueChange={value=>setForm(current=>({...current,target_date:value}))}/></label>{[["baseline_value",objectiveCopy.fields.baseline],["current_value",objectiveCopy.fields.current],["target_value",objectiveCopy.target],["confidence_percent",objectiveCopy.fields.confidence]].map(([key,label]) => <label key={key}><span className="text-xs font-bold text-slate-600">{label}</span><input type="number" step="any" value={form[key]} onChange={(event) => setForm((current: AnyRow) => ({ ...current, [key]: event.target.value }))} className={`${hrInputClassName} mt-1 w-full`} /></label>)}<label><span className="text-xs font-bold text-slate-600">{objectiveCopy.fields.unit}</span><input value={form.unit} onChange={event=>setForm(current=>({...current,unit:event.target.value}))} className={hrInputClassName+" mt-1 w-full"}/></label><label className="md:col-span-2"><span className="text-xs font-bold text-slate-600">{objectiveCopy.fields.description}</span><textarea value={form.description} onChange={(event) => setForm((current: AnyRow) => ({ ...current, description: event.target.value }))} rows={3} className={`${hrInputClassName} mt-1 h-auto w-full py-3`} /></label><label className="md:col-span-2"><span className="text-xs font-bold text-slate-600">{objectiveCopy.fields.comment}</span><textarea value={form.management_comment} onChange={(event) => setForm((current: AnyRow) => ({ ...current, management_comment: event.target.value }))} rows={3} className={`${hrInputClassName} mt-1 h-auto w-full py-3`} /></label></>}<label><span className="text-xs font-bold text-slate-600">{mode==="reports"?reportCopy.form.status:reportCopy.columns.status}</span><select value={form.status} onChange={(event) => setForm((current: AnyRow) => ({ ...current, status: event.target.value }))} className={`${hrSelectClassName} mt-1 w-full`}>{mode === "reports" ? Object.entries(reportCopy.form.statuses).map(([value,label])=><option key={value} value={value}>{label}</option>) : Object.entries(objectiveCopy.statuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></div>
        </fieldset>
      </P6BusinessForm>
    </P6Drawer>,
    kpis: !focus && <P6KpiGrid>
      <P6KpiCard icon={Target} label={reportCopy.kpis.activeObjectives} value={activeObjectiveCount ?? reportCopy.common.unavailable}
        description={objectivesSource === "complete" ? reportCopy.kpis.activeObjectivesDescription : reportCopy.kpis.sourceUnavailable} accent="indigo"/>
      <P6KpiCard icon={Activity} label={reportCopy.kpis.projects} value={dashboardMetric("KPI-PRJ") ?? reportCopy.common.unavailable}
        description={projectsSource === "complete" ? reportCopy.kpis.projectsDescription : reportCopy.kpis.sourceUnavailable} accent="emerald"/>
      <P6KpiCard icon={CircleDollarSign} label={reportCopy.kpis.margin} value={formatPilotageReportPercent(marginRate,language)}
        description={reportCopy.kpis.marginDescription(reportMoney(totalProduction))} accent="amber"/>
      <P6KpiCard icon={AlertTriangle} label={reportCopy.kpis.criticalAlerts}
        value={qualityCoverage.complete && criticalRisks !== null ? criticalRisks + lateDeliverables + overdueNc : reportCopy.common.unavailable}
        description={reportCopy.kpis.criticalAlertsDescription} accent="rose"/>
    </P6KpiGrid>,
    scope: tab === "pilotage" && (!focus || focusedProject) && <P6FilterBar search={search} onSearch={setSearch} active={filtersActive} onReset={resetFilters} resultCount={visibleRows.length} totalCount={rows.length}>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"><select aria-label={reportCopy.filters.status} value={status} onChange={(event) => setStatus(event.target.value)} className={hrSelectClassName}><option value="">{reportCopy.filters.allStatuses}</option>{statuses.map((value) => <option key={value} value={value}>{mode==="objectives"?(objectiveCopy.statuses[value as keyof typeof objectiveCopy.statuses]??reportCopy.common.unavailable):pilotageReportStatusLabel(value,language)}</option>)}</select><select aria-label={reportCopy.filters.owner} value={owner} onChange={(event) => setOwner(event.target.value)} className={hrSelectClassName}><option value="">{reportCopy.filters.allOwners}</option>{owners.map((value) => <option key={value}>{value}</option>)}</select>
        {mode==='reports'?<select aria-label={reportCopy.filters.reportType} value={reportType??''} onChange={event=>setAxis(pilotageReportTypeFilterValue(event.target.value))} className={hrSelectClassName}>
          <option value="">{reportCopy.filters.allReportTypes}</option>{reportTypeOptions.map(value=><option key={value} value={value}>{reportCopy.form.reportTypes[value]}</option>)}
        </select>:<select aria-label={reportCopy.filters.axis} value={axis} onChange={(event) => setAxis(event.target.value)} className={hrSelectClassName}><option value="">{reportCopy.filters.allAxes}</option>{axes.map((value: string) => <option key={value} value={value}>{objectiveCopy.axes[value as keyof typeof objectiveCopy.axes]??reportCopy.common.unavailable}</option>)}</select>}
        <P6DateInput aria-label={mode==='reports'?reportCopy.filters.reportEnd:reportCopy.filters.objectiveDue} value={effectiveEnd??""} onValueChange={setEnd}/></div>
    </P6FilterBar>,
    selector: (!focus||focusedProject) && <P6WorkflowSelector<Tab> label={reportCopy.navigation.label} value={tab} onChange={pilotage_view=>setWorkspace({pilotage_view})} items={[{key:"pilotage",label:reportCopy.navigation.pilotage},...(!focus?[{key:"analyses" as const,label:reportCopy.navigation.analyses}]:[]),{key:"alerts",label:reportCopy.navigation.alerts}]}/>,
  }}>
    {(authority.error||archiveMutation.error)&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{archiveMutation.error?reportCopy.states.archiveError:(reportCopy.states.readOnly)}</p>}
    {(data.unavailableSources.length>0||data.cappedSources.length>0)&&
      <P6CoverageNotice title={reportCopy.states.coverage} tone="warning">{focus
        ? (reportCopy.states.limitedProject)
        : (reportCopy.states.limitedGlobal)}</P6CoverageNotice>}
    {(objectiveYear || executiveReturnHref) && <nav aria-label={objectiveCopy.objectiveScope} className="flex flex-wrap items-center gap-3 text-sm">
      {objectiveYear && <>
        <span className="font-semibold">{objectiveCopy.objectiveNavigation.yearScope} · {objectiveYear}</span>
        <P6Button onClick={()=>{closeForm();setWorkspace({pilotage_year:"",pilotage_objective:"",pilotage_create:"",pilotage_measurement:""});}}>
          {objectiveCopy.objectiveNavigation.clearYear}
        </P6Button>
      </>}
      {executiveReturnHref && <Link href={executiveReturnHref} className={goldenSecondaryButtonClassName}>
        {objectiveCopy.backToExecutive}
      </Link>}
    </nav>}
    {focus && <section aria-label={reportCopy.states.projectScope} className="flex flex-wrap items-center gap-3 text-sm">
      {focusedProject && focusedProjectHref
        ? <><p className="font-semibold">{language==="EN"?"Project":"Projet"} {focusedProject.code} · {focusedProject.name}</p><Link href={focusedProjectHref} className="text-indigo-700 underline dark:text-indigo-300">{reportCopy.states.projectBack}</Link></>
        : <p role="status">{reportCopy.states.projectUnavailable}</p>}
      <P6Button onClick={() => { closeForm(); resetFilters(); setWorkspace({pilotage_project:"",pilotage_view:"pilotage",pilotage_objective:"",pilotage_measurement:"",pilotage_report:""}); }}>{reportCopy.states.showOrganization}</P6Button>
    </section>}
    {!focus && <nav aria-label={reportCopy.sources.aria} className="flex flex-wrap gap-3 text-xs"><Link className="text-indigo-700 underline dark:text-indigo-300" href={`/${encodeURIComponent(orgId)}/commerce`}>{reportCopy.sources.pipeline}</Link><Link className="text-indigo-700 underline dark:text-indigo-300" href={`/${encodeURIComponent(orgId)}/qualite`}>{reportCopy.sources.audits}</Link></nav>}

    {reportRegisterEmpty&&<P6EmptyState
      title={reportRegisterEmpty==='filtered'?reportCopy.states.noFilteredResult:reportRegisterEmpty==='empty'?reportCopy.emptyRegister.title:reportCopy.emptyRegister.unavailableTitle}
      description={reportRegisterEmpty==='empty'?reportCopy.emptyRegister.description:reportRegisterEmpty==='unavailable'?reportCopy.emptyRegister.unavailableDescription:undefined}
      action={reportRegisterEmpty==='empty'&&canWrite?<P6Button onClick={()=>openForm(null,emptyReport)}>{reportCopy.emptyRegister.prepare}</P6Button>:undefined}/>}

    {(focus && focusedProject || objectiveYear && !focus) && visibleRows.length === 0 && objectivesSource === 'complete' && !data.unavailableSources.length && !data.cappedSources.length &&
      <P6EmptyState title={filtersActive ? reportCopy.states.noFilteredResult : objectiveYear ? objectiveCopy.objectiveNavigation.noYearResult : mode === "reports" ? reportCopy.states.noProjectReport : objectiveCopy.objectiveRegisterUi.noProject} />}

    {tab === "pilotage" && (!focus || focusedProject) && <section ref={tableRef} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm fullscreen:overflow-auto dark:border-slate-700 dark:bg-slate-900"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-sky-50 via-white to-indigo-50 px-5 py-4 dark:border-slate-700 dark:from-slate-800 dark:via-slate-900 dark:to-slate-900"><div className="flex items-center gap-3"><span className="rounded-xl bg-indigo-100 p-2.5 text-indigo-700"><Gauge className="h-4 w-4" /></span><div><h2 className="text-sm font-bold text-slate-950 dark:text-slate-100">{mode === "objectives" ? objectiveCopy.objectiveRegisterUi.title : reportCopy.register.title}</h2><p className="mt-1 text-xs text-slate-500 dark:text-slate-300">{reportCopy.register.description}</p></div></div><div className="flex flex-wrap items-center gap-2"><ProjectVisualActions targetRef={tableRef} fileName={`onepilot-${mode}`} label={mode==="objectives"?objectiveCopy.objectiveRegisterUi.title:reportCopy.register.visualLabel} betweenActions={<DataExportMenu data={visibleRows} columns={exportColumns} fileName={`onepilot_${mode}`} sheetName={page.title} disabled={!canExport||!visibleRows.length} />}/><P6ViewSwitcher value={view} onChange={setView} items={[{key:"cards",label:reportCopy.register.cards},{key:"table",label:reportCopy.register.table}]}/></div></div>{view === "cards" ? <P6CardGrid className="p-4">{visibleRows.map((row) => <P6EntityCard key={row.id} reference={String(row.code)} title={String(row.title)} onView={()=>openDetail(row)} actions={<HrActionMenu labels={rowActionLabels} onView={()=>openDetail(row)} onEdit={mode === "dashboard"||!canWrite ? undefined : () => openEdit(row)} onArchive={mode === "dashboard"||!canWrite ? undefined : () => archiveMutation.mutate(row)} />}><div className="mt-4 grid grid-cols-2 gap-2"><HrInfo label={reportCopy.register.owner} value={row.owner_name || (reportCopy.common.unassigned)} accent="sky" /><HrInfo label={mode === "reports" ? reportCopy.register.reliability : reportCopy.analysis.series.progress} value={formatPilotageReportPercent(mode === "reports" ? row.reliability_percent : pilotageObjectiveProgress(row),language)} accent={mode === "reports" && Number(row.reliability_percent) < 70 ? "rose" : "emerald"} /><HrInfo label={reportCopy.register.dueDate} value={formatPilotageReportDate(mode==="reports" ? row.period_end : row.target_date,language)} accent="amber" /><HrInfo label={reportCopy.register.status} value={<HrStatusBadge status={row.status} label={mode==="objectives"?(objectiveCopy.statuses[row.status as keyof typeof objectiveCopy.statuses]??reportCopy.common.unavailable):pilotageReportStatusLabel(row.status,language)} />} accent="indigo" /></div></P6EntityCard>)}</P6CardGrid> : <div data-visual-scroll className="max-h-[430px] overflow-auto"><table className={`${hrTableClassName} min-w-[1500px]`}><thead className={hrTableHeaderClassName}><tr>{columns.map((column, index) => <th key={column.key} className={`${index === 0 ? "sticky left-0 z-30 bg-sky-50 dark:bg-slate-800" : ""} text-left ${column.width || "min-w-36"}`}><div className="flex items-center gap-2">{column.label}<P6ColumnFilter label={column.label} filter={{kind:"text",options:[...new Set(rows.map(row=>valueFor(row,column)))].map(value=>({value,label:value}))}} value={columnFilters[column.key] ?? {}} onChange={value=>setColumnFilters(current=>({...current,[column.key]:value}))}/></div></th>)}<th className="sticky right-0 z-30 bg-sky-50 dark:bg-slate-800 text-right">{reportCopy.register.actions}</th></tr></thead><tbody>{visibleRows.map((row) => <tr key={row.id}>{columns.map((column, index) => <td key={column.key} className={`${index === 0 ? "sticky left-0 z-10 bg-white font-semibold text-slate-900 dark:bg-slate-900 dark:text-slate-100" : "font-normal"} ${column.width || ""}`}>{column.value(row)}</td>)}<td className="sticky right-0 bg-white text-right dark:bg-slate-900"><HrActionMenu labels={rowActionLabels} onView={() => openDetail(row)} onEdit={mode === "dashboard"||!canWrite ? undefined : () => openEdit(row)} onArchive={mode === "dashboard"||!canWrite ? undefined : () => archiveMutation.mutate(row)} /></td></tr>)}</tbody></table></div>}</section>}

    {tab === "analyses" && <div className="space-y-5"><P6ChartGrid>{objectiveSeriesHasValues ? <HrChartCard title={reportCopy.analysis.objectivesTitle} description={reportCopy.analysis.objectivesDescription} exportConfig={{ type: "bar", data: objectiveSeries, nameKey: "name", series: [{ key: "progression", label: reportCopy.analysis.series.progress, color: "#818cf8" }, { key: "confiance", label: reportCopy.analysis.series.confidence, color: "#6ee7b7" }], unit: "%" }}><PilotageMeasuredPlot><BarChart data={objectiveSeries}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" interval={0} tick={{ fontSize: 10 }} /><YAxis domain={[0, 100]} /><Tooltip /><Legend /><Bar dataKey="progression" name={reportCopy.analysis.series.progress} fill="#818cf8" radius={[5,5,0,0]} /><Bar dataKey="confiance" name={reportCopy.analysis.series.confidence} fill="#6ee7b7" radius={[5,5,0,0]} /></BarChart></PilotageMeasuredPlot></HrChartCard> : <HrSectionCard icon={Target} title={reportCopy.analysis.objectivesTitle} description={reportCopy.analysis.objectivesDescription}>
      <P6EmptyState title={reportCopy.analysis.objectivesEmpty} description={objectivesSource === "complete" ? (reportCopy.analysis.objectivesNoMeasure) : (reportCopy.analysis.objectivesUnavailable)} />
    </HrSectionCard>}{financeChartCoverage.hasValues ? <HrChartCard title={reportCopy.analysis.financeTitle} description={financialChartDescription}
        exportConfig={{type:"line", data:financialSeries, nameKey:"month", series:financialChartSeries, unit:" €"}}>
        <PilotageMeasuredPlot>
          <LineChart data={financialSeries}>
            <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" interval={financialSeries.length > 9 ? 1 : 0} />
            <YAxis /><Tooltip formatter={value=>reportMoney(value)} /><Legend />
            {financialChartSeries.map(series => <Line key={series.key} dataKey={series.key} name={series.label} stroke={series.color} strokeWidth={3} />)}
          </LineChart>
        </PilotageMeasuredPlot>
      </HrChartCard> : <HrSectionCard icon={TrendingUp} title={reportCopy.analysis.financeTitle} description={financialChartDescription}>
        <P6EmptyState title={reportCopy.analysis.financeNotCalculable} description={financialChartMessage} />
      </HrSectionCard>}{projectSeries.length > 0 ? <HrChartCard title={reportCopy.analysis.portfolioTitle} description={reportCopy.analysis.portfolioDescription} exportConfig={{ type: "bar", data: projectSeries, nameKey: "name", series: [{ key: "value", label: reportCopy.analysis.series.projects, color: "#7dd3fc" }] }}><PilotageMeasuredPlot><BarChart data={projectSeries}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="value" fill="#7dd3fc" radius={[6,6,0,0]} /></BarChart></PilotageMeasuredPlot></HrChartCard> : <HrSectionCard icon={Activity} title={reportCopy.analysis.portfolioTitle} description={reportCopy.analysis.portfolioDescription}>
        <P6EmptyState title={projectsSource === "complete" ? (reportCopy.analysis.portfolioEmpty) : (reportCopy.analysis.portfolioUnavailable)}
          description={projectsSource === "complete" ? (reportCopy.analysis.portfolioEmptyDescription) : (reportCopy.kpis.sourceUnavailable)} />
      </HrSectionCard>}</P6ChartGrid>
      <HrSectionCard icon={TrendingUp} title={reportCopy.analysis.decisionTitle} description={reportCopy.analysis.decisionDescription}><div className="grid gap-3 sm:grid-cols-2"><HrInfo label={reportCopy.analysis.production} value={reportMoney(totalProduction)} accent="indigo" /><HrInfo label={reportCopy.analysis.costs} value={reportMoney(totalCost)} accent="rose" /><HrInfo label={reportCopy.analysis.etc} value={reportMoney(portfolioEtc)} accent="amber" /><HrInfo label={reportCopy.analysis.eac} value={reportMoney(portfolioEac)} accent="amber" /><HrInfo label={reportCopy.analysis.margin} value={formatPilotageReportPercent(marginRate,language)} accent={marginRate===null?"slate":marginRate >= 20 ? "emerald" : marginRate >= 10 ? "amber" : "rose"} /><HrInfo label={reportCopy.analysis.publishedReports} value={publishedReportCount ?? (reportCopy.common.unavailable)} accent="sky" /></div><p className="mt-4 text-sm leading-5 text-slate-700 dark:text-slate-200">{marginRate===null?(reportCopy.analysis.marginUnavailable):marginRate < 15 ? (reportCopy.analysis.marginArbitration) : (reportCopy.analysis.marginControlled)}</p></HrSectionCard></div>}
    {tab === "analyses" && mode === "dashboard" && <P6ChartGrid>{pilotageAlertCoverage(data,["commercial_opportunities"]).complete?<HrChartCard title={commerceVolumeCopy.title} description={commerceVolumeCopy.description} exportConfig={{ type: "bar", data: commerceSeries, nameKey: "name", series: [{ key: "value", label: commerceVolumeCopy.unit, color: "#38bdf8" }] }}><PilotageMeasuredPlot><BarChart data={commerceSeries}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" interval={0} tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="value" name={commerceVolumeCopy.unit} fill="#38bdf8" radius={[6,6,0,0]} /></BarChart></PilotageMeasuredPlot></HrChartCard>:<P6EmptyState title={commerceVolumeCopy.unavailable} description={commerceVolumeCopy.unavailableReason}/>}<HrChartCard title="Qualité et actions — exposition à traiter" description="Risques, retards, non-conformités et actions ouvertes issus des registres opérationnels." exportConfig={{ type: "bar", data: qualitySeries, nameKey:"name", series: [{ key: "value", label: "Éléments", color: "#fb7185" }] }}><PilotageMeasuredPlot><BarChart data={qualitySeries}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" interval={0} tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="value" name="Éléments" fill="#fb7185" radius={[6,6,0,0]} /></BarChart></PilotageMeasuredPlot></HrChartCard></P6ChartGrid>}
    {tab === "analyses" && mode === "objectives" && <P6ChartGrid><ObjectiveHistoryChart
      objectives={scopedObjectives} measurements={data.objectiveMeasurements} complete={objectiveHistoryCoverage.complete} year={objectiveYear}
    /></P6ChartGrid>}
    {tab === "pilotage" && mode === "reports" && <HrSectionCard icon={ClipboardList} title={reportCopy.finality.title} description={reportCopy.finality.description}><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><HrInfo label={reportCopy.finality.collect} value={reportCopy.finality.collectValue} accent="sky" /><HrInfo label={reportCopy.finality.consolidate} value={reportCopy.finality.consolidateValue} accent="indigo" /><HrInfo label={reportCopy.finality.decide} value={reportCopy.finality.decideValue} accent="amber" /><HrInfo label={reportCopy.finality.publish} value={reportCopy.finality.publishValue} accent="emerald" /></div></HrSectionCard>}
    {tab === "pilotage" && mode === "objectives" && <HrSectionCard icon={Target} title={objectiveFinality.title} description={objectiveFinality.description}><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><HrInfo label={objectiveFinality.baseline} value={objectiveFinality.baselineValue} accent="sky" /><HrInfo label={objectiveFinality.current} value={objectiveFinality.currentValue} accent="indigo" /><HrInfo label={objectiveFinality.target} value={objectiveFinality.targetValue} accent="amber" /><HrInfo label={objectiveFinality.decision} value={objectiveFinality.decisionValue} accent="emerald" /></div></HrSectionCard>}
    {tab === "alerts" && <HrSectionCard icon={AlertTriangle} title={reportCopy.alerts.title} description={reportCopy.alerts.description}>
      {!alertCoverage.complete ? <P6EmptyState title={reportCopy.alerts.unavailableTitle} description={reportCopy.alerts.unavailableDescription}/>
        : !activeAlerts.length ? <P6EmptyState title={reportCopy.alerts.empty}/>
        : <div className="grid gap-3 md:grid-cols-2">{activeAlerts.map(item=>{
          const href=active?.id===data.organization.id && allowedModules.includes(item.module)
            ?pilotageAlertSourceHref(orgId,item.source as PilotageAlertSource,focusedProject?.id??null):null;
          return <P6BusinessAlert key={item.source}
            tone={item.tone} title={item.label} observed={formatP6Number(item.count,{locale})}
            impact={item.impact} recommendation={item.action}
            action={href?<Link href={href} className={goldenSecondaryButtonClassName}>{reportCopy.alerts.sourceAction}</Link>:undefined}/>;
        })}</div>}
    </HrSectionCard>}

    {tab==="alerts"&&!focus&&<HrSectionCard icon={AlertTriangle} title={organizationNcCopy.title}
      description={organizationNcCopy.source+' '+formatPilotageReportDate(today,language)}>
      {organizationNc===null?<P6EmptyState title={reportCopy.kpis.sourceUnavailable}/>:<P6DataTable
        label={organizationNcCopy.title} contextKey="pilotage-organization-nc" rows={organizationNc}
        emptyTitle={organizationNcCopy.empty} canExport={false} canCopy={false}
        columns={[
          {key:'code',label:organizationNcCopy.reference,value:row=>row.code,render:row=><Link className="underline" href={row.href}>{row.code}</Link>},
          {key:'title',label:organizationNcCopy.titleColumn,value:row=>row.title},
          {key:'detected',label:organizationNcCopy.detected,value:row=>row.detected,displayValue:row=>row.detected?formatPilotageReportDate(row.detected,language):reportCopy.common.unavailable},
          {key:'due',label:organizationNcCopy.due,value:row=>row.due,displayValue:row=>row.due?formatPilotageReportDate(row.due,language):reportCopy.common.unavailable},
        ]}/>}
    </HrSectionCard>}

    {mode==='objectives' && objectiveValuesFromUrl.length>0 && !selectedInScope && !canShowForm && <P6EmptyState title={objectiveCopy.objectiveNotFound}
      action={<P6Button onClick={closeDetail}>{objectiveCopy.close}</P6Button>}/>}
    {mode==='objectives' && selectedInScope && !canShowForm && <P6Drawer title={String(selectedInScope.title)} subtitle={String(selectedInScope.code)}
      size="large" expandable onClose={closeDetail} actions={<>
        <P6Button onClick={closeDetail}>{objectiveCopy.objectiveNavigation.backToRegister}</P6Button>
        {executiveReturnHref && <Link href={executiveReturnHref} className={goldenSecondaryButtonClassName}>{objectiveCopy.backToExecutive}</Link>}
        {objectiveReportReturnHref && <Link href={objectiveReportReturnHref} className={goldenSecondaryButtonClassName} prefetch={false}>{reportCopy.detail.backToSourceReport}</Link>}
      </>}>
      <P6PropertyGrid columns={2} items={[
        {label:objectiveCopy.fields.baseline,value:formatP6Number(p6MeasuredNumber(selectedInScope.baseline_value),{locale,precision:4,fallback:reportCopy.common.unavailable})},
        {label:objectiveCopy.registerValue,value:formatP6Number(p6MeasuredNumber(selectedInScope.current_value),{locale,precision:4,fallback:reportCopy.common.unavailable})},
        {label:objectiveCopy.objectiveNavigation.registerTarget,value:formatP6Number(p6MeasuredNumber(selectedInScope.target_value),{locale,precision:4,fallback:reportCopy.common.unavailable})},
        {label:objectiveCopy.fields.unit,value:text(selectedInScope.unit)||reportCopy.common.unavailable},
        ...columns.filter(column=>!['code','title','current'].includes(column.key)).map(column=>({label:column.label,value:column.value(selectedInScope)})),
      ]}/>
      {selectedInScope.management_comment && <p className="mt-3 text-sm">{selectedInScope.management_comment}</p>}
      {selectedProjects.map(project => {const href=pilotageProjectDetailHref(orgId,project.id);return href&&<Link key={project.id} href={href} className="text-sm text-indigo-700 underline dark:text-indigo-300">{project.code} · {project.name}</Link>;})}
      <ObjectiveMeasurementHistory orgId={orgId} objectiveId={selectedInScope.id} projectId={projectScope?.projectId ?? undefined}
        sourceProjectId={selectedProjectIds[0]}
        measurementSelection={measurementSelection}
        financePeriods={data?.financials ?? []} canNavigateFinance={allowedModules.includes('finance') && financialSource === 'complete'}
        canWrite={canWrite} canExport={canExport} canCopy={authority.data?.canRead===true&&!authority.error}
        startRecording={measurementRecordRequested}
        onRecordingStarted={()=>setMeasurementIntent({pilotage_measurement_action:''})}
        onRecordedMeasurement={pilotage_measurement=>setWorkspace({pilotage_measurement})}/>
    </P6Drawer>}
    {mode==='reports' && reportSelection?.requested && !selectedInScope && !canShowForm && <P6EmptyState
      title={reportCopy.recordSelection.unavailable} description={reportCopy.recordSelection.description}
      action={<P6Button onClick={closeDetail}>{reportCopy.recordSelection.back}</P6Button>}/>}
    {mode==='reports' && selectedInScope && !canShowForm && <P6Drawer title={String(selectedInScope.title)} subtitle={String(selectedInScope.code)}
      size="large" expandable onClose={closeDetail} actions={<P6Button onClick={closeDetail}>{reportCopy.recordSelection.back}</P6Button>}>
      {selectedProjects.length > 0 && <nav aria-label={reportCopy.detail.linkedProjects} className="mt-4 flex flex-wrap gap-3 text-sm">
        {selectedProjects.map((project) => {
          const href = pilotageProjectDetailHref(orgId, project.id);
          return href && <Link key={project.id} href={href} className={goldenSecondaryButtonClassName} prefetch={false}>{language==="EN"?"Project 360":"Projet 360"} · {project.code}</Link>;
        })}
      </nav>}
      {selectedReportFinanceCoverage.state!=='not_declared'&&<section aria-label={reportCopy.detail.financeSources} className="mt-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
        <h3 className="text-sm font-semibold">{reportCopy.detail.financeSources}</h3>
        {!allowedModules.includes('finance')?<p className="mt-2 text-sm">{reportCopy.detail.financeDenied}</p>
          :selectedReportFinanceCoverage.state==='unavailable'?<p className="mt-2 text-sm">{reportCopy.detail.financeUnavailable}</p>
          :selectedReportFinanceCoverage.state==='missing_project'?<p className="mt-2 text-sm">{reportCopy.detail.financeMissingProject}</p>
          :selectedReportFinanceCoverage.state==='invalid_period'?<p className="mt-2 text-sm">{reportCopy.detail.financeInvalidPeriod}</p>
          :selectedReportFinanceCoverage.state==='empty'?<p className="mt-2 text-sm">{reportCopy.detail.financeEmpty}</p>
          :<><nav className="mt-3 flex flex-wrap gap-3">{selectedReportFinanceCoverage.items.map(source=>{
            const project=selectedProjects.find(item=>item.id===source.projectId);
            return <Link key={source.id} href={source.href} className={goldenSecondaryButtonClassName} prefetch={false}>
              {reportCopy.detail.financeSourceAction} · {project?.code??reportCopy.common.unavailable} · {formatPilotageReportMonth(source.periodStart,language)}
            </Link>;
          })}</nav>
          {selectedReportFinanceCollection&&<div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-700">
            <h4 className="text-sm font-semibold">{reportCopy.detail.financeCollectionTitle}</h4>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{reportCopy.detail.financeCollectionDescription}</p>
            {selectedReportFinanceCollection.state==='available'?<>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <HrInfo label={reportCopy.detail.financeCollectionInvoiced} value={formatP6Currency(selectedReportFinanceCollection.invoiced,{locale,currency:selectedReportFinanceCollection.currency??undefined,precision:2,fallback:reportCopy.common.unavailable})}/>
                <HrInfo label={reportCopy.detail.financeCollectionCollected} value={formatP6Currency(selectedReportFinanceCollection.collected,{locale,currency:selectedReportFinanceCollection.currency??undefined,precision:2,fallback:reportCopy.common.unavailable})}/>
                <HrInfo label={reportCopy.detail.financeCollectionRate} value={selectedReportFinanceCollection.collectionRate===null?reportCopy.common.unavailable:`${formatP6Number(selectedReportFinanceCollection.collectionRate,{locale,precision:2})} %`}/>
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{reportCopy.detail.financeCollectionCoverage(selectedReportFinanceCollection.measuredPeriodCount,selectedReportFinanceCollection.periodCount)}</p>
            </>:<P6CoverageNotice title={reportCopy.detail.financeCollectionTitle} tone="warning">
              {selectedReportFinanceCollection.state==='mixed_currency'
                ?reportCopy.detail.financeCollectionMixed(selectedReportFinanceCollection.currencies)
                :selectedReportFinanceCollection.state==='non_aligned'
                  ?reportCopy.detail.financeCollectionNonAligned
                  :reportCopy.detail.financeCollectionPartial}
            </P6CoverageNotice>}
          </div>}</>}
      </section>}
      {selectedReportObjectiveSources.state!=='not_declared'&&<section aria-label={reportCopy.detail.objectiveSources} className="mt-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
        <h3 className="text-sm font-semibold">{reportCopy.detail.objectiveSources}</h3>
        {selectedReportObjectiveSources.state==='unavailable'?<p className="mt-2 text-sm">{reportCopy.detail.objectiveUnavailable}</p>
          :selectedReportObjectiveSources.state==='invalid_period'?<p className="mt-2 text-sm">{reportCopy.detail.objectiveInvalidPeriod}</p>
          :selectedReportObjectiveSources.state==='empty'?<p className="mt-2 text-sm">{reportCopy.detail.objectiveEmpty}</p>
          :<div className="mt-3 space-y-2">{selectedReportObjectiveSources.items.map(source=>{
            const financeProofHref=pilotageReportObjectiveFinanceProofHref(source,selectedReportFinanceCoverage.state==='available'?selectedReportFinanceCoverage.items:[]);
            return <div key={source.id} className="flex flex-wrap gap-2"><Link href={source.href} className={goldenSecondaryButtonClassName} prefetch={false}>
              {reportCopy.detail.objectiveSourceAction} · {source.code||source.title||reportCopy.common.unavailable} · {formatP6Number(source.measuredValue,{locale,precision:4})}{source.unit?` ${source.unit}`:''} · {reportCopy.detail.objectiveMeasuredOn} {formatPilotageReportDate(source.measuredOn,language)}
            </Link>{financeProofHref&&<Link href={financeProofHref} className={goldenSecondaryButtonClassName} prefetch={false}>{reportCopy.detail.objectiveFinanceProofAction}</Link>}</div>;
          })}</div>}
      </section>}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">{columns.map((column) => <HrInfo key={column.key} label={column.label} value={column.value(selectedInScope)} />)}</div>
      {[["executive_summary",reportCopy.form.executiveSummary],["decisions",reportCopy.form.decisions],["recommended_actions",reportCopy.form.recommendedActions]].map(([key,label]) =>
        selectedInScope[key] && <section key={key} className="mt-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
          <h3 className="text-sm font-semibold">{label}</h3><p className="mt-1 whitespace-pre-wrap text-sm">{selectedInScope[key]}</p>
        </section>)}
    </P6Drawer>}
  </P6PageShell></P6ExportPolicyProvider>;
}
