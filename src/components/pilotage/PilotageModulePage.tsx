"use client";
import {pilotageAlertCoverage, pilotageFinanceCostCoverage, pilotageSourceCountComplete, pilotageSourceMetric, pilotageSourceState} from "@/lib/pilotage/sourceCoverage";
import {pilotageEditorPayload,pilotagePercentInput,requirePilotageSavedRow} from "@/lib/pilotage/manualEditor";
import {P6BusinessForm} from "@/components/p6/P6BusinessForm";
import {pilotageFinancialSummary} from "@/lib/pilotage/financialSummary";
import {financeSeriesCoverage} from "@/lib/business/financePeriods";
import {formatP6Month,formatP6Number,p6MeasuredNumber} from "@/lib/p6-ui/formatters";
import {pilotageMonthlyObjectiveMeasurements, pilotageObjectiveProgress} from "@/lib/pilotage/objectiveMeasurements";
import {qualityPlanKpis} from "@/lib/business/qualityRecords";
import {resourceStaffingDemandCoverage} from "@/lib/hr/resourceStaffing";
import {deliveryIsOverdue} from "@/lib/business/deliveryDate";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useP6Tenant } from "@/components/p6/P6TenantContext";
import { pilotageProjectDetailHref, pilotageProjectSourceModules, readPilotageProjectScope, pilotageRecordProjectIds, pilotageRowsForProject, type PilotageProjectScope } from "@/lib/pilotage/projectScope";
import {commerceMetrics,commercialOutcome,commercialStageLabel,type CommercialOpportunityMetric} from '@/lib/business/commerceMetrics';
import {readCompatibleAuditSummary} from '@/lib/projects/auditSummaryCompatibility';

import { use, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, AlertTriangle, BarChart3, Bell, CalendarClock, CheckCircle2, CircleDollarSign, ClipboardList, Gauge, Plus, Target, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import {
  HrActionMenu,
  HrChartCard,
  HrColumnFilterMenu,
  HrInfo,
  HrMetricCard,
  HrSectionCard,
  HrStatusBadge,
  hrCancelButtonClassName,
  hrInputClassName,
  hrSelectClassName,
  hrStatusLabel,
  hrTableClassName,
  hrTableHeaderClassName,
} from "@/components/hr/HrReferenceUi";
import { ProjectAlertsPanel } from "@/components/projects/ProjectReferenceUi";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import DataExportMenu, { type ExportColumn } from "@/components/ui/DataExportMenu";
import {P6ExportPolicyProvider} from "@/components/p6/P6ExportPolicy";
import {P6Button,P6CoverageNotice,P6Drawer,P6EmptyState,P6FilterBar,P6PageHeader,P6PageShell} from "@/components/p6/P6Primitives";
import {P6DateInput} from "@/components/p6/P6DateInput";
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {P6ViewSwitcher} from "@/components/p6/P6ViewSwitcher";
import {executiveObjectiveRequest} from '@/lib/pilotage/executiveSignals';
import {executiveScopeHref, readExecutiveScope} from '@/lib/pilotage/executiveDashboard';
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

type AnyRow = Record<string, any>;
type Mode = "dashboard" | "reports" | "objectives";
type Tab = "pilotage" | "analyses" | "alerts";
type Column = { key: string; label: string; value: (row: AnyRow) => ReactNode; raw: (row: AnyRow) => unknown; width?: string };

const supabase = createClient();
const euro = (value: unknown) => value==null?"Non disponible":new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(Number(value || 0));
const percent = (value: unknown) => value==null?"Non disponible":`${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(Number(value || 0))} %`;
const date = (value: unknown) => value ? new Intl.DateTimeFormat("fr-FR").format(new Date(`${String(value).slice(0, 10)}T12:00:00`)) : "—";
const month = (value: unknown) => value ? new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit" }).format(new Date(`${String(value).slice(0, 10)}T12:00:00`)) : "—";
const text = (value: unknown) => String(value ?? "").trim();

const config: Record<Mode, { title: string; subtitle: string; singular: string }> = {
  dashboard: { title: "Tableau de bord exécutif", subtitle: "Arbitrez la trajectoire de l’entreprise à partir des données consolidées de tous les modules.", singular: "indicateur" },
  reports: { title: "Rapports & tableaux de bord", subtitle: "Préparez, validez et historisez les revues de management avec leur fiabilité et leurs décisions.", singular: "rapport" },
  objectives: { title: "Objectifs stratégiques", subtitle: "Déclinez la stratégie en objectifs mesurables, responsables, datés et reliés aux données opérationnelles.", singular: "objectif" },
};

function statusTone(value: unknown) {
  const key = text(value).toLowerCase();
  if (["completed", "approved", "published", "closed"].includes(key)) return "completed";
  if (["in_progress", "review"].includes(key)) return "in_progress";
  if (["blocked", "rejected", "late"].includes(key)) return "blocked";
  if (["cancelled", "archived"].includes(key)) return "archived";
  return "planned";
}

function ObjectiveHistoryChart({ objectives, measurements, complete }: { objectives: AnyRow[]; measurements: AnyRow[]; complete: boolean }) {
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
  const data = pilotageMonthlyObjectiveMeasurements(codes, measurements).map(({key, values}) => ({
    ...values, key, month: formatP6Month(key + '-01', {locale}),
  }));
  if (!financeSeriesCoverage(data, series.map(item => item.key)).hasValues) {
    return <HrSectionCard icon={Target} title={copy.title} description={copy.description}>
      <P6EmptyState title={copy.empty} description={copy.emptyDetail} />
    </HrSectionCard>;
  }
  const measurement = new Intl.NumberFormat(locale, {maximumFractionDigits: 4});
  return <HrChartCard title={copy.title} description={copy.description} exportConfig={{type: "line", data, nameKey: "month", series, columnLabels: {month: copy.period, key: copy.periodKey}}}>
    <PilotageMeasuredPlot><LineChart data={data}>
      <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" interval={0} />
      <YAxis tickFormatter={value => measurement.format(value)} />
      <Tooltip formatter={value => typeof value === 'number' ? measurement.format(value) : '—'} /><Legend />
      {series.map(item => <Line key={item.key} dataKey={item.key} name={item.label} stroke={item.color} strokeWidth={2.5} dot={{ r: 3 }} />)}
    </LineChart></PilotageMeasuredPlot>
  </HrChartCard>;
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
const exactReadSources = new Set([
  financialPeriodSource, staffingSource, "project_projects", "hr_employees", "project_audits", "project_satisfaction_surveys",
  "project_risks", "project_deliverables", "project_nonconformities", "project_actions",
  "pilotage_objectives", "pilotage_reports", "pilotage_objective_measurements",
]);
const incompleteSourceMessage = {
  partial: "Lecture limitée : le périmètre complet n’est pas disponible.",
  unavailable: "La source est indisponible.",
};

async function loadPilotage(orgId: string, focus?: { scope: PilotageProjectScope; mode: Mode; allowedOrganizationId: string | null }) {
  const organization = await resolveOrganization(orgId);
  const unavailableSources:string[]=[];
  const cappedSources:string[]=[];
  const read = async (table: string, options: { archived?: boolean; order?: string; objectiveProjectId?: string } = {}) => {
    const readPage = (withArchiveFilter: boolean) => {
      const request = (columns: string) => {
        let base = (supabase.from(table as never) as any)
          .select(columns, exactReadSources.has(table) ? { count: "exact" } : undefined)
          .eq("organization_id", organization.id);
        if (options.objectiveProjectId) {
          base = base.eq("source_entity_id", options.objectiveProjectId).in("source_module", [...pilotageProjectSourceModules]);
        }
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
  if (focus) {
    let project: AnyRow | null = null;
    if (focus.mode !== "dashboard" && focus.scope.projectId && focus.allowedOrganizationId === organization.id) {
      const result = await supabase.from("project_projects").select("id,code,name")
        .eq("organization_id", organization.id).eq("id", focus.scope.projectId).maybeSingle();
      if (result.error) unavailableSources.push("project_projects");
      else project = result.data;
    }
    const objectives = project && focus.mode === "objectives"
      ? await read("pilotage_objectives", { order: "target_date", objectiveProjectId: project.id }) : [];
    const reports = project && focus.mode === "reports"
      ? await read("pilotage_reports", { order: "period_end" }) : [];
    return {
      organization, projects: project ? [project] : [], unavailableSources, cappedSources,
      objectives: pilotageRowsForProject(objectives, "objectives", project?.id),
      reports: pilotageRowsForProject(reports, "reports", project?.id),
      objectiveMeasurements: [], financials: [], risks: [], nonconformities: [], deliverables: [],
      prospects: [], staffing: [], actions: [], employees: [], absences: [], audits: [],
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
  const [objectives, reports, objectiveMeasurements, projects, financials, risks, nonconformities, deliverables, prospects, staffing, actions, employees, absences, audits, satisfaction, offers, orders] = await Promise.all([
    read("pilotage_objectives", { order: "target_date" }), read("pilotage_reports", { order: "period_end" }),
    read("pilotage_objective_measurements", { archived: false, order: "measured_on" }),
    read("project_projects", { order: "code" }), read(financialPeriodSource, { order: "period_start" }),
    read("project_risks", { order: "review_date" }), read("project_nonconformities", { order: "due_date" }),
    read("project_deliverables", { order: "planned_date" }), readCommercialReporting(),
    read(staffingSource, { archived: false }), read("project_actions", { order: "due_date" }),
    read("hr_employees", { archived: false }), read("hr_absence_requests", { archived: false }),
    read("project_audits", { order: "audit_date" }), read("project_satisfaction_surveys", { order: "survey_month" }),
    read("offres", { archived: false }), read("commandes", { archived: false }),
  ]);
  return { organization, objectives, reports, objectiveMeasurements, projects, financials, risks, nonconformities, deliverables, prospects, staffing, actions, employees, absences, audits, satisfaction, offers, orders,unavailableSources,cappedSources };
}

const emptyObjective = { title: "", description: "", strategic_axis: "performance", status: "open", priority: "medium", owner_name: "", start_date: "", target_date: "", baseline_value: "0", current_value: "0", target_value: "100", unit: "%", confidence_percent: "60", management_comment: "" };
const emptyReport = { title: "", report_type: "executive", frequency: "monthly", status: "planned", owner_name: "", period_start: "", period_end: "", reliability_percent: "60", executive_summary: "", decisions: "", recommended_actions: "" };

export default function PilotageModulePage({ params, mode }: { params: Promise<{ orgId: string }>; mode: Mode }) {
  const { orgId } = use(params); const language=useP6SelectorLanguage(); const reportCopy=getPilotageReportsCopy(language); const page = mode === "reports" ? reportCopy.page : config[mode]; const queryClient = useQueryClient();
  const { active, allowedModules } = useP6Tenant();
  const searchParams = useSearchParams();
  const projectScope = readPilotageProjectScope(searchParams);
  const objectiveValuesFromUrl = mode === 'objectives' ? searchParams.getAll('pilotage_objective') : [];
  const requestedObjective = executiveObjectiveRequest(objectiveValuesFromUrl);
  const objectiveCreateFromUrl = mode === 'objectives' && searchParams.getAll('pilotage_create').length === 1 && searchParams.get('pilotage_create') === '1';
  const objectiveCopy = getPilotageSignalsCopy(language);
  const requestedReturnYear = searchParams.getAll('pilotage_year');
  const executiveReturnScope = searchParams.get('pilotage_origin') === 'executive'
    ? readExecutiveScope({pilotage_project:searchParams.getAll('pilotage_project').length?searchParams.getAll('pilotage_project'):undefined,
      pilotage_year:requestedReturnYear.length===0?undefined:requestedReturnYear.length===1?requestedReturnYear[0]:requestedReturnYear})
    : null;
  const allowedOrganizationId = allowedModules.includes("projects") ? active?.id ?? null : null;
  const focus = projectScope ? { scope: projectScope, mode, allowedOrganizationId } : undefined;
  const pilotageQueryKey = ["pilotage-v13", orgId];
  const query = useQuery({
    queryKey: focus ? [...pilotageQueryKey, "project", focus] : pilotageQueryKey,
    queryFn: () => loadPilotage(orgId, focus),
  });
  const authority=useQuery({
    queryKey:['pilotage-authority',orgId,mode],
    queryFn:()=>requestPilotageAuthority(orgId,mode),
    retry:false,
  });
  const canWrite=authority.data?.canWrite===true&&!authority.error;
  const canExport=authority.data?.canExport===true&&!authority.error;
  const authorizeWrite=async()=>{await requestPilotageAuthority(orgId,mode,'write');};
  const authorizeExport=async()=>{await requestPilotageAuthority(orgId,mode,'export');};
  const authorizeRead=async()=>{await requestPilotageAuthority(orgId,mode,'read');};
  const [workspace,setWorkspace]=useWorkspaceQuery<{pilotage_view:Tab;pilotage_project:string;pilotage_layout:"cards" | "table";pilotage_objective:string;pilotage_create:string}>({pilotage_view:"pilotage",pilotage_project:"",pilotage_layout:"cards",pilotage_objective:"",pilotage_create:""});
  const tab:Tab=!focus&&(workspace.pilotage_view==="analyses"||workspace.pilotage_view==="alerts")?workspace.pilotage_view:"pilotage";
  const view=workspace.pilotage_layout==="table"?"table":"cards";
  const setView=(pilotage_layout:"cards" | "table")=>setWorkspace({pilotage_layout});
  const [search, setSearch] = useState(""); const [status, setStatus] = useState(""); const [owner, setOwner] = useState(""); const [axis, setAxis] = useState(""); const [end, setEnd] = useState("");
  const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>({}); const [selected, setSelected] = useState<AnyRow | null>(null); const [editing, setEditing] = useState<AnyRow | null>(null); const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<AnyRow>(mode === "reports" ? emptyReport : emptyObjective); const [initialForm,setInitialForm]=useState<AnyRow>(form); const tableRef = useRef<HTMLElement | null>(null);
  const data = query.data;
  const financialSource = pilotageSourceState(data, [financialPeriodSource]);
  const objectivesSource = pilotageSourceState(data, ["pilotage_objectives"]);
  const reportsSource = pilotageSourceState(data, ["pilotage_reports"]);
  const projectsSource = pilotageSourceState(data, ["project_projects"]);
  const auditsSource = pilotageSourceState(data, ["project_audits"]);
  const commerceSource = pilotageSourceState(data, ["commercial_opportunities"]);
  const financialCostCoverage = useMemo(() => pilotageFinanceCostCoverage(financialSource,data?.financials ?? []),[data?.financials,financialSource]);
  const activeObjectiveCount = pilotageSourceMetric(objectivesSource, () =>
    (data?.objectives ?? []).filter(row => !["completed", "cancelled"].includes(row.status)).length);
  const publishedReportCount = pilotageSourceMetric(reportsSource, () =>
    (data?.reports ?? []).filter(row => row.status === "published").length);
  const auditCount = pilotageSourceMetric(auditsSource, () => data?.audits.length ?? 0);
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
  const dashboardRows = useMemo<AnyRow[]>(() => {
    if (!data) return [];
    const activeProjects = data.projects.filter((row: AnyRow) => ["open", "active", "in_progress", "blocked"].includes(row.status));
    const activeProspects = data.prospects.filter((row: AnyRow) => (row.currency??'EUR')==='EUR'&&!['archived','cancelled'].includes(String(row.status).toLowerCase())&&commercialOutcome(row)===null);
    const canonicalCommerce=commerceMetrics(data.prospects as CommercialOpportunityMetric[],[]);
    const commercialValue = data.unavailableSources.includes('commercial_opportunities')?null:canonicalCommerce.weighted;
    const {production,cost,margin}=financialSummary;
    const activeEmployees = data.employees.filter((row: AnyRow) => row.is_active !== false).length;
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
      row("KPI-COM", "Pipeline commercial pondéré (EUR)", "Commerce", commercialValue, "€", "Direction commerciale", activeProspects.length ? "in_progress" : "planned", `${activeProspects.length} opportunité(s) active(s) ; valeur calculée depuis les probabilités commerciales.`),
      row("KPI-PRJ", "Projets actifs", "Projets", activeProjects.length, "projets", "Direction des projets", activeProjects.some((item: AnyRow) => item.status === "blocked") ? "blocked" : "in_progress", `${activeProjects.length} projet(s) en exécution sur ${data.projects.length}.`),
      row("KPI-RH", "Ressources actives", "Ressources humaines", activeEmployees, "ressources", "Direction RH", "completed", "Effectif actif disponible dans le tenant courant."),
      row("KPI-CAP", "Couverture des besoins projets", "Ressources humaines", staffingCoverage, "%", "Staffing & capacité", staffingCoverage===null?"planned":staffingCoverage < 80 ? "blocked" : staffingCoverage < 95 ? "in_progress" : "completed", staffingDescription),
      row("KPI-QUA", "Audits suivis", "Qualité", auditScore, "audits", "Direction qualité", "planned", "Audits accessibles ; aucun score moyen entre référentiels ou résultats historiques incompatibles."),
      row("KPI-FIN", "Marge consolidée", "Finance", margin, "%", "Direction financière", margin===null ? "planned" : margin < 10 ? "blocked" : margin < 20 ? "in_progress" : "completed", `${euro(production)} de production et ${euro(cost)} de coût total ; achats et frais constituent sa ventilation.`),
      row("KPI-ACT", "Actions ouvertes", "Actions", actionKpis.open, "actions", "PMO", actionKpis.late ? "blocked" : actionKpis.open ? "in_progress" : "completed", actionKpiDescription),
      row("KPI-SAT", "Satisfaction client", "Performance", satisfaction, "/ 5", "Direction clients", satisfaction === null ? "planned" : satisfaction < 3 ? "blocked" : satisfaction < 4 ? "in_progress" : "completed", `${data.satisfaction.length} mesure(s) de satisfaction consolidée(s).`),
    ].map(item=>{
      const dependencies:Record<string,string[]>={'KPI-COM':['commercial_opportunities'],'KPI-PRJ':['project_projects'],'KPI-RH':['hr_employees'],'KPI-CAP':['project_staffing_project_overview'],'KPI-QUA':['project_audits'],'KPI-FIN':['project_financial_periods'],'KPI-ACT':['project_actions'],'KPI-SAT':['project_satisfaction_surveys']};
      const state = item.code==="KPI-FIN"?financialCostCoverage.state:pilotageSourceState(data, dependencies[item.code] ?? []);
      return state === "complete" ? item : {
        ...item, current_value: null, metric_value: null, status: "planned", priority: "low",
        management_comment: incompleteSourceMessage[state],
      };
    });
  }, [data,financialSummary,financialCostCoverage.state,actionKpis,actionKpiDescription,staffingCoverage,staffingDescription]);
  const rows: AnyRow[] = mode === "reports" ? data?.reports || [] : mode === "objectives" ? data?.objectives || [] : dashboardRows;
  const projectsVisible = allowedOrganizationId && allowedOrganizationId === data?.organization.id ? data.projects : [];
  const focusedProject = focus ? projectsVisible[0] : undefined;
  const focusedProjectHref = focusedProject ? pilotageProjectDetailHref(orgId, focusedProject.id) : null;
  const selectedInScope = selected || requestedObjective ? rows.find(row => row.id === (selected?.id ?? requestedObjective)) : undefined;
  const closeDetail=()=>{setSelected(null);if(objectiveValuesFromUrl.length)setWorkspace({pilotage_objective:""});};
  const selectedProjectIds = selectedInScope && mode !== "dashboard" ? pilotageRecordProjectIds(mode, selectedInScope) : [];
  const selectedProjects = projectsVisible.filter((project) => selectedProjectIds.includes(project.id));
  const directCreate = objectiveCreateFromUrl && canWrite && !focus;
  const canShowForm = (formOpen || directCreate) && canWrite && (!focus || Boolean(editing && rows.some((row) => row.id === editing.id)));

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
  const visibleRows = rows.filter((row) => { const haystack = columns.map((column) => valueFor(row, column)).join(" ").toLocaleLowerCase("fr"); const rowEnd = String(row.target_date || row.period_end || "").slice(0, 10); return (!search || haystack.includes(search.toLocaleLowerCase("fr"))) && (!status || row.status === status) && (!owner || row.owner_name === owner) && (!axis || row.strategic_axis === axis) && (!end || !rowEnd || rowEnd <= end) && columns.every((column) => !columnFilters[column.key]?.length || columnFilters[column.key].includes(valueFor(row, column))); });
  const statuses: string[] = Array.from(new Set<string>(rows.map((row) => text(row.status)).filter(Boolean))).sort();
  const owners: string[] = Array.from(new Set<string>(rows.map((row) => text(row.owner_name)).filter(Boolean))).sort((a, b) => a.localeCompare(b, "fr"));
  const axes: string[] = Array.from(new Set<string>((focus ? mode === "objectives" ? rows : [] : data?.objectives || []).map((row: AnyRow) => text(row.strategic_axis)).filter(Boolean))).sort((a, b) => a.localeCompare(b, "fr"));
  const filtersActive = Boolean(search || status || owner || axis || end || Object.values(columnFilters).some((values) => values.length));
  const resetFilters = () => { setSearch(""); setStatus(""); setOwner(""); setAxis(""); setEnd(""); setColumnFilters({}); };
  const exportColumns: ExportColumn<AnyRow>[] = columns.map((column) => ({ key: column.key, label: column.label, value: (row) => valueFor(row, column) }));

  const financialSeries = financialSummary.months.map(({key, production, costs, invoiced, collected}) => ({
    month: mode==="reports"?formatPilotageReportMonth(key+"-01",language):month(key + "-01"), production, costs, invoiced, collected,
  }));
  const financialChartSeries = [
    { key: "production", label: mode==="reports"?reportCopy.analysis.series.production:"Production", color: "#4f46e5" },
    { key: "costs", label: mode==="reports"?reportCopy.analysis.series.costs:"Coût total", color: "#fb7185" },
    { key: "invoiced", label: mode==="reports"?reportCopy.analysis.series.invoiced:"Facturé", color: "#f59e0b" },
    { key: "collected", label: mode==="reports"?reportCopy.analysis.series.collected:"Encaissé", color: "#10b981" },
  ];
  const financeChartCoverage = financeSeriesCoverage(financialSeries, financialChartSeries.map(series => series.key));
  const financialChartMessage = financialSummary.status === "partial" ? (mode==="reports"?reportCopy.analysis.financePartial:"La lecture de la source Finance est incomplète.")
    : financialSummary.status === "unavailable" ? (mode==="reports"?reportCopy.analysis.financeUnavailable:"La source Finance est indisponible.")
    : financialSummary.status === "empty" ? (mode==="reports"?reportCopy.analysis.financeEmpty:"Aucune période financière accessible.")
    : financialSeries.length === 0 ? (mode==="reports"?reportCopy.analysis.financeUndatedOnly:"Aucune période financière avec une date exploitable.")
    : (mode==="reports"?reportCopy.analysis.financeNoAmount:"Aucun montant mensuel renseigné pour ces mesures.");
  const financialChartDescription = [
    mode==="reports"?reportCopy.analysis.financeDescription:"Trajectoire financière mensuelle des projets accessibles.",
    mode==="reports"?reportCopy.analysis.financeCostRule:"Le coût total canonique est rapproché de sa ventilation achats + notes de frais, sans double comptage.",
    mode==="reports"?reportCopy.analysis.financeForecastRule:"ETC et EAC portefeuille utilisent uniquement la dernière période datée de chaque projet.",
    financialSummary.forecastExcludedPeriodCount ? (mode==="reports"?reportCopy.analysis.financeExcluded:"Prévision du portefeuille indisponible : au moins une période financière est sans date valide ou sans projet identifiable.") : "",
    financialSummary.forecastIncompleteProjectCount ? (mode==="reports"?reportCopy.analysis.financeForecastIncomplete:"Au moins un projet ne dispose pas de toutes les mesures nécessaires à sa prévision.") : "",
    financialCostCoverage.variance ? (mode==="reports"?reportCopy.analysis.financeVariance(financialCostCoverage.variance):financialCostCoverage.variance + " période(s) avec écart entre coût total et ventilation.") : "",
    financialCostCoverage.incomplete ? (mode==="reports"?reportCopy.analysis.financeIncomplete(financialCostCoverage.incomplete):financialCostCoverage.incomplete + " période(s) sans coût total enregistré.") : "",
    financialSummary.undatedPeriodCount ? (mode==="reports"?reportCopy.analysis.financeUndated(financialSummary.undatedPeriodCount):"Périodes hors graphique pour date absente ou invalide : " + financialSummary.undatedPeriodCount + ".") : "",
    financeChartCoverage.hasGaps ? (mode==="reports"?reportCopy.analysis.financeGaps:"Les montants non renseignés apparaissent comme des valeurs manquantes.") : "",
  ].filter(Boolean).join(" ");
  const objectiveHistoryCoverage = pilotageAlertCoverage(data, ["pilotage_objectives", "pilotage_objective_measurements"]);
  const objectiveSeries = pilotageSourceMetric(objectivesSource, () => (data?.objectives ?? []).map(row => ({
    name: row.title, progression: pilotageObjectiveProgress(row), confiance: p6MeasuredNumber(row.confidence_percent),
  }))) ?? [];
  const objectiveSeriesHasValues = objectiveSeries.some(row => row.progression !== null || row.confiance !== null);
  const projectSeries = useMemo(() => {
    if (projectsSource !== "complete") return [];
    const counts = new Map<string, number>();
    for (const project of data?.projects ?? []) {
      const status = mode==="reports"?(reportCopy.analysis.projectStatuses[String(project.status)]??String(project.status)):hrStatusLabel(project.status);
      counts.set(status, (counts.get(status) ?? 0) + 1);
    }
    return [...counts].map(([name, value]) => ({name, value}));
  }, [data?.projects, mode, projectsSource, reportCopy]);
  const {production:totalProduction,cost:totalCost,margin:marginRate,etc:portfolioEtc,eac:portfolioEac}=financialSummary;
  const criticalRisks = (data?.risks || []).filter((row: AnyRow) => Number(row.inherent_score || Number(row.probability || 0) * Number(row.impact || 0)) >= 12 && !["closed", "completed"].includes(row.status)).length;
  const lateDeliverables = (data?.deliverables || []).filter((row: AnyRow) => deliveryIsOverdue({planned_date:row.planned_date??null,replanned_date:row.replanned_date,status:text(row.status),actual_date:row.actual_date},today)).length;
  const overdueNc = (data?.nonconformities || []).filter((row: AnyRow) => !["closed", "completed"].includes(row.status) && row.due_date && row.due_date < new Date().toISOString().slice(0, 10)).length;
  const dashboardMetric = (code: string) => dashboardRows.find((row) => row.code === code)?.current_value ?? null;
  const commerceSeries = useMemo(() => { const map = new Map<string, number>(); (data?.prospects || []).forEach((row: AnyRow) => { const key = commercialStageLabel(row.stage || ""); map.set(key, (map.get(key) || 0) + 1); }); return [...map].map(([name, value]) => ({ name, value })); }, [data?.prospects]);
  const qualityCoverage=pilotageAlertCoverage(data,["project_risks","project_deliverables","project_nonconformities"]);
  const alertCoverage=pilotageAlertCoverage(data,["project_risks","project_deliverables","project_nonconformities","pilotage_objectives"]);
  const qualitySeries = [
    {name:"Risques critiques",value:qualityCoverage.missing.includes("project_risks")?null:criticalRisks},
    {name:"Livrables en retard",value:qualityCoverage.missing.includes("project_deliverables")?null:lateDeliverables},
    {name:"NC échues",value:qualityCoverage.missing.includes("project_nonconformities")?null:overdueNc},
    {name:"Actions ouvertes",value:pilotageAlertCoverage(data,["project_actions"]).complete?dashboardMetric("KPI-ACT"):null},
  ];

  const saveMutation = useMutation({mutationFn:async()=>{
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
      if(generated.error||!generated.data)throw Error("Impossible de générer la référence.");
      code=generated.data;
    }
    if("report_type" in fields){
      const table=supabase.from("pilotage_reports");
      const result=id?await table.update(fields).eq("organization_id",organizationId).eq("id",id).is("archived_at",null).select("id").maybeSingle()
        :await table.insert({...fields,organization_id:organizationId,code:code!}).select("id").single();
      requirePilotageSavedRow(result,id);
    } else {
      const table=supabase.from("pilotage_objectives");
      const result=id?await table.update(fields).eq("organization_id",organizationId).eq("id",id).is("archived_at",null).select("id").maybeSingle()
        :await table.insert({...fields,organization_id:organizationId,code:code!}).select("id").single();
      requirePilotageSavedRow(result,id);
    }
  },onSuccess:async()=>{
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
  const openForm=(row:AnyRow|null,draft:AnyRow)=>{
    setInitialForm(draft);
    setEditing(row);setForm(draft);setFormOpen(true);
  };
  const closeForm=()=>{setFormOpen(false);setEditing(null);if(objectiveCreateFromUrl)setWorkspace({pilotage_create:""});};
  const openEdit = (row: AnyRow) => {if(canWrite)openForm(row,mode === "reports" ? { title: row.title || "", report_type: row.report_type || "executive", frequency: row.frequency || "monthly", status: row.status || "planned", owner_name: row.owner_name || "", period_start: row.period_start || "", period_end: row.period_end || "", reliability_percent: pilotagePercentInput(row.reliability_percent), executive_summary: row.executive_summary || "", decisions: row.decisions || "", recommended_actions: row.recommended_actions || "" } : { title: row.title || "", description: row.description || "", strategic_axis: row.strategic_axis || "performance", status: row.status || "open", priority: row.priority || "medium", owner_name: row.owner_name || "", start_date: row.start_date || "", target_date: row.target_date || "", baseline_value: String(row.baseline_value || 0), current_value: String(row.current_value || 0), target_value: String(row.target_value || 0), unit: row.unit || "%", confidence_percent: pilotagePercentInput(row.confidence_percent), management_comment: row.management_comment || "" });};

  if (query.isLoading) return <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm font-bold text-slate-500">Chargement du pilotage…</div>;
  if (query.error || !data) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-bold text-rose-700">Impossible de charger le pilotage : {query.error instanceof Error ? query.error.message : "erreur inconnue"}</div>;

  let formIssue="";
  if(canShowForm&&mode!=="dashboard"){
    try{pilotageEditorPayload(mode,form);}
    catch(error){const message=error instanceof Error?error.message:"Vérifiez les champs du formulaire.";formIssue=mode==="reports"?pilotageReportFormError(message,language):message;}
  }
  const alerts = mode==="reports" ? [
    { ...reportCopy.alerts.risks, count: criticalRisks, accent: "rose" as const },
    { ...reportCopy.alerts.deliverables, count: lateDeliverables, accent: "amber" as const },
    { ...reportCopy.alerts.nonconformities, count: overdueNc, accent: "sky" as const },
    { ...reportCopy.alerts.objectives, count: (data.objectives || []).filter((row: AnyRow) => row.status === "blocked").length, accent: "indigo" as const },
  ] : [
    { label: "Risques inacceptables", count: criticalRisks, impact: "Exposition forte sur les objectifs, la marge ou les délais.", action: "Arbitrer le plan de réduction, le responsable et l’échéance.", accent: "rose" as const },
    { label: "Livrables en retard", count: lateDeliverables, impact: "Risque contractuel, satisfaction client et décalage de facturation.", action: "Replanifier avec accord, traiter la cause et sécuriser l’acceptation.", accent: "amber" as const },
    { label: "NC échues", count: overdueNc, impact: "Écarts non maîtrisés et risque de récurrence.", action: "Finaliser 8D, preuves et contrôle d’efficacité.", accent: "sky" as const },
    { label: "Objectifs bloqués", count: (data.objectives || []).filter((row: AnyRow) => row.status === "blocked").length, impact: "Trajectoire stratégique compromise sans décision.", action: "Décider d’un levier, d’un responsable et d’une nouvelle prévision.", accent: "indigo" as const },
  ];
  const tutorialDescription=mode==="reports"?reportCopy.tutorial.description:mode === "dashboard" ? "Consolider Commerce, Projets, RH, Qualité et Finance dans une lecture exécutive unique.\nLes indicateurs sont calculés depuis les données opérationnelles et servent à décider, pas à ressaisir." : "Transformer la stratégie en objectifs mesurables, affectés, datés et reliés à une source opérationnelle.\nComparer valeur de départ, valeur courante, cible, confiance et tendance avant tout arbitrage.";
  const tutorialObjectives=mode==="reports"?[...reportCopy.tutorial.objectives]:["Partager une source de vérité multi-métiers.", "Détecter les dérives et documenter les décisions.", "Éviter les doubles saisies entre modules."];
  const tutorialSteps=mode==="reports"?[...reportCopy.tutorial.steps]:[{ title: "Cadrer", description: "Définir périmètre, responsable, période, cible et fiabilité." }, { title: "Analyser", description: "Comparer trajectoire, tendance, risques, qualité et finance." }, { title: "Décider", description: "Formaliser arbitrages, actions, échéances et preuves." }];
  const tutorialAnalyses=mode==="reports"?[{title:reportCopy.tutorial.analysisTitle,description:reportCopy.tutorial.analysisDescription}]:[{ title: "Lecture attendue", description: "La recherche et les filtres réduisent le registre et son export. Les KPI de synthèse et les analyses couvrent l’organisation. Un accès depuis Projet 360 affiche uniquement le registre des éléments rattachés au projet. Un livrable sans échéance ne compte pas comme en retard. La couverture Staffing divise les heures affectées par les heures demandées des projets comparables. Le nombre de projets couverts précise le périmètre du ratio." }];
  const tutorialRecommendations=mode==="reports"?[...reportCopy.tutorial.recommendations]:["Traiter les alertes critiques avant les moyennes consolidées.", "Justifier tout objectif bloqué ou rapport peu fiable.", "Réviser les droits de partage avant diffusion externe."];
  const reportActionLabels={view:reportCopy.register.view,edit:reportCopy.register.edit,archive:reportCopy.register.archive,restore:reportCopy.register.restore};
  const rowActionLabels=mode==="reports"?reportActionLabels:{ view: `Voir ${page.singular}`, edit: `Modifier ${page.singular}`, archive: `Archiver ${page.singular}`, restore: `Réactiver ${page.singular}` };
  const reportMoney=(value:unknown)=>value==null?reportCopy.common.unavailable:new Intl.NumberFormat(language==="EN"?"en-US":"fr-FR",{style:"currency",currency:"EUR",maximumFractionDigits:0}).format(Number(value||0));
  const reportStaffingDescription=staffingComplete?reportCopy.kpis.staffingCoverage(formatPilotageReportPercent(staffingCoverage,language)):reportCopy.kpis.sourceUnavailable;
  const reportActionDescription=pilotageAlertCoverage(data,["project_actions"]).complete?reportCopy.kpis.actionsDescription(actionKpis.late,actionKpis.withoutDeadline):reportCopy.kpis.sourceUnavailable;

  return <P6ExportPolicyProvider value={{allowed:canExport,authorize:authorizeExport,copy:{allowed:authority.data?.canRead===true,authorize:authorizeRead}}}><P6PageShell className="onepilot-business-page" composition={{
    header: <P6PageHeader title={page.title} description={(mode==="reports"?reportCopy.page.preview:"Préversion")+' · '+page.subtitle} helpAction={<PageTutorial compact title={page.title} description={tutorialDescription} objectives={tutorialObjectives} steps={tutorialSteps} analyses={tutorialAnalyses} recommendations={tutorialRecommendations} />} primaryAction={!focus && mode !== "dashboard" && canWrite && <P6Button variant="primary" onClick={() => openForm(null,mode === "reports" ? emptyReport : emptyObjective)}><Plus className="h-4 w-4" />{mode==="reports"?reportCopy.page.newReport:`Nouveau ${page.singular}`}</P6Button>} />,
    form: canShowForm && mode !== "dashboard" && <P6Drawer title={mode==="reports"?(editing?reportCopy.form.edit:reportCopy.form.create):(editing?objectiveCopy.objectiveEdit:objectiveCopy.objectiveCreate)} size="large" onClose={closeForm}>
      <P6BusinessForm dirty={JSON.stringify(form)!==JSON.stringify(initialForm)} valid={!formIssue} disabledReason={formIssue||undefined} submitLabel={mode==="reports"?reportCopy.form.save:objectiveCopy.fields.save} onCancel={closeForm} onSave={async()=>{await saveMutation.mutateAsync();}}>
        <div className="grid gap-4 md:grid-cols-2"><label className="md:col-span-2"><span className="text-xs font-bold text-slate-600">{mode==="reports"?reportCopy.form.title:objectiveCopy.fields.title}</span><input value={form.title} onChange={(event) => setForm((current: AnyRow) => ({ ...current, title: event.target.value }))} className={`${hrInputClassName} mt-1 w-full`} /></label>{mode === "reports" ? <><label><span className="text-xs font-bold text-slate-600">{reportCopy.form.type}</span><select value={form.report_type} onChange={(event) => setForm((current: AnyRow) => ({ ...current, report_type: event.target.value }))} className={`${hrSelectClassName} mt-1 w-full`}>{Object.entries(reportCopy.form.reportTypes).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label><span className="text-xs font-bold text-slate-600">{reportCopy.form.frequency}</span><select value={form.frequency} onChange={(event) => setForm((current: AnyRow) => ({ ...current, frequency: event.target.value }))} className={`${hrSelectClassName} mt-1 w-full`}>{Object.entries(reportCopy.form.frequencies).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label><span className="text-xs font-bold text-slate-600">{reportCopy.form.periodStart}</span><P6DateInput aria-label={reportCopy.form.periodStart} value={form.period_start} onValueChange={value=>setForm(current=>({...current,period_start:value}))}/></label><label><span className="text-xs font-bold text-slate-600">{reportCopy.form.periodEnd}</span><P6DateInput aria-label={reportCopy.form.periodEnd} value={form.period_end} onValueChange={value=>setForm(current=>({...current,period_end:value}))}/></label><label><span className="text-xs font-bold text-slate-600">{reportCopy.form.owner}</span><input value={form.owner_name} onChange={(event) => setForm((current: AnyRow) => ({ ...current, owner_name: event.target.value }))} className={`${hrInputClassName} mt-1 w-full`} /></label><label><span className="text-xs font-bold text-slate-600">{reportCopy.form.reliability}</span><input type="number" min="0" max="100" step="any" value={form.reliability_percent} onChange={(event) => setForm((current: AnyRow) => ({ ...current, reliability_percent: event.target.value }))} className={`${hrInputClassName} mt-1 w-full`} /></label>{[["executive_summary",reportCopy.form.executiveSummary],["decisions",reportCopy.form.decisions],["recommended_actions",reportCopy.form.recommendedActions]].map(([key,label]) => <label key={key} className="md:col-span-2"><span className="text-xs font-bold text-slate-600">{label}</span><textarea value={form[key]} onChange={(event) => setForm((current: AnyRow) => ({ ...current, [key]: event.target.value }))} rows={3} className={`${hrInputClassName} mt-1 h-auto w-full py-3`} /></label>)}</> : <><label><span className="text-xs font-bold text-slate-600">{objectiveCopy.columns.axis}</span><select value={form.strategic_axis} onChange={(event) => setForm((current: AnyRow) => ({ ...current, strategic_axis: event.target.value }))} className={`${hrSelectClassName} mt-1 w-full`}>{Object.entries(objectiveCopy.axes).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label><span className="text-xs font-bold text-slate-600">{objectiveCopy.columns.priority}</span><select value={form.priority} onChange={(event) => setForm((current: AnyRow) => ({ ...current, priority: event.target.value }))} className={`${hrSelectClassName} mt-1 w-full`}>{Object.entries(objectiveCopy.priorities).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label><span className="text-xs font-bold text-slate-600">{objectiveCopy.columns.owner}</span><input value={form.owner_name} onChange={(event) => setForm((current: AnyRow) => ({ ...current, owner_name: event.target.value }))} className={`${hrInputClassName} mt-1 w-full`} /></label><label><span className="text-xs font-bold text-slate-600">{objectiveCopy.fields.start}</span><P6DateInput aria-label={objectiveCopy.fields.start} value={form.start_date} onValueChange={value=>setForm(current=>({...current,start_date:value}))}/></label><label><span className="text-xs font-bold text-slate-600">{objectiveCopy.due}</span><P6DateInput aria-label={objectiveCopy.due} value={form.target_date} onValueChange={value=>setForm(current=>({...current,target_date:value}))}/></label>{[["baseline_value",objectiveCopy.fields.baseline],["current_value",objectiveCopy.fields.current],["target_value",objectiveCopy.target],["confidence_percent",objectiveCopy.fields.confidence]].map(([key,label]) => <label key={key}><span className="text-xs font-bold text-slate-600">{label}</span><input type="number" step="any" value={form[key]} onChange={(event) => setForm((current: AnyRow) => ({ ...current, [key]: event.target.value }))} className={`${hrInputClassName} mt-1 w-full`} /></label>)}<label className="md:col-span-2"><span className="text-xs font-bold text-slate-600">{objectiveCopy.fields.description}</span><textarea value={form.description} onChange={(event) => setForm((current: AnyRow) => ({ ...current, description: event.target.value }))} rows={3} className={`${hrInputClassName} mt-1 h-auto w-full py-3`} /></label><label className="md:col-span-2"><span className="text-xs font-bold text-slate-600">{objectiveCopy.fields.comment}</span><textarea value={form.management_comment} onChange={(event) => setForm((current: AnyRow) => ({ ...current, management_comment: event.target.value }))} rows={3} className={`${hrInputClassName} mt-1 h-auto w-full py-3`} /></label></>}<label><span className="text-xs font-bold text-slate-600">{mode==="reports"?reportCopy.form.status:reportCopy.columns.status}</span><select value={form.status} onChange={(event) => setForm((current: AnyRow) => ({ ...current, status: event.target.value }))} className={`${hrSelectClassName} mt-1 w-full`}>{mode === "reports" ? Object.entries(reportCopy.form.statuses).map(([value,label])=><option key={value} value={value}>{label}</option>) : Object.entries(objectiveCopy.statuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></div>
      </P6BusinessForm>
    </P6Drawer>,
    kpis: !focus && <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><HrMetricCard icon={Target} label={mode==="reports"?reportCopy.kpis.activeObjectives:"Objectifs actifs"} value={activeObjectiveCount ?? (mode==="reports"?reportCopy.common.unavailable:"Non disponible")} description={objectivesSource === "complete" ? (mode==="reports"?reportCopy.kpis.activeObjectivesDescription:"Objectifs nécessitant encore un suivi ou un arbitrage.") : (mode==="reports"?reportCopy.kpis.sourceUnavailable:incompleteSourceMessage[objectivesSource])} accent="indigo" /><HrMetricCard icon={TrendingUp} label={mode==="reports"?reportCopy.kpis.weightedPipeline:"Pipeline pondéré (EUR)"} value={mode==="reports"?reportMoney(dashboardMetric("KPI-COM")):euro(dashboardMetric("KPI-COM"))} description={commerceSource === "complete" ? (mode==="reports"?reportCopy.kpis.opportunitiesRead(data.prospects.length):`${data.prospects.length} opportunité(s) lues · EUR uniquement.`) : (mode==="reports"?reportCopy.kpis.sourceUnavailable:incompleteSourceMessage[commerceSource])} accent="sky" /><HrMetricCard icon={Activity} label={mode==="reports"?reportCopy.kpis.projects:"Projets actifs"} value={dashboardMetric("KPI-PRJ")??(mode==="reports"?reportCopy.common.unavailable:"Non disponible")} description={projectsSource === "complete" ? (mode==="reports"?reportCopy.kpis.projectsDescription:"Portefeuille en exécution issu du module Projets.") : (mode==="reports"?reportCopy.kpis.sourceUnavailable:incompleteSourceMessage[projectsSource])} accent="emerald" /><HrMetricCard icon={ClipboardList} label={mode==="reports"?reportCopy.kpis.resources:"Ressources actives"} value={dashboardMetric("KPI-RH")??(mode==="reports"?reportCopy.common.unavailable:"Non disponible")} description={mode==="reports"?reportStaffingDescription:"Couverture des besoins projets · " + percent(staffingCoverage) + ". " + staffingDescription} accent="indigo" /><HrMetricCard icon={CheckCircle2} label={mode==="reports"?reportCopy.kpis.auditScore:"Score d’audit"} value={mode==="reports"?reportCopy.common.unavailable:"Non calculable"} description={auditCount === null ? (mode==="reports"?reportCopy.kpis.auditUnavailable:"Décompte des dossiers indisponible ou incomplet.") : (mode==="reports"?reportCopy.kpis.auditFiles(auditCount):`${auditCount} dossier(s) · score comparable non disponible dans cette projection.`)} accent="sky" /><HrMetricCard icon={CircleDollarSign} label={mode==="reports"?reportCopy.kpis.margin:"Marge consolidée"} value={mode==="reports"?formatPilotageReportPercent(marginRate,language):percent(marginRate)} description={mode==="reports"?reportCopy.kpis.marginDescription(reportMoney(totalProduction)):`${euro(totalProduction)} de production consolidée.`} accent="amber" /><HrMetricCard icon={CalendarClock} label={mode==="reports"?reportCopy.kpis.openActions:"Actions ouvertes"} value={dashboardMetric("KPI-ACT")??(mode==="reports"?reportCopy.common.unavailable:"Non disponible")} description={mode==="reports"?reportActionDescription:actionKpiDescription} accent="emerald" /><HrMetricCard icon={AlertTriangle} label={mode==="reports"?reportCopy.kpis.criticalAlerts:"Alertes critiques"} value={qualityCoverage.complete?criticalRisks + lateDeliverables + overdueNc:(mode==="reports"?reportCopy.common.unavailable:"Non disponible")} description={mode==="reports"?reportCopy.kpis.criticalAlertsDescription:"Risques, livrables et NC nécessitant une décision."} accent="rose" /></section>,
    scope: (!focus || focusedProject) && <P6FilterBar search={search} onSearch={setSearch} active={filtersActive} onReset={resetFilters} resultCount={visibleRows.length} totalCount={rows.length}>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"><select aria-label={mode==="reports"?reportCopy.filters.status:"Statut Pilotage"} value={status} onChange={(event) => setStatus(event.target.value)} className={hrSelectClassName}><option value="">{mode==="reports"?reportCopy.filters.allStatuses:"Tous les statuts"}</option>{statuses.map((value) => <option key={value} value={value}>{mode==="reports"?pilotageReportStatusLabel(value,language):hrStatusLabel(value)}</option>)}</select><select aria-label={mode==="reports"?reportCopy.filters.owner:"Responsable Pilotage"} value={owner} onChange={(event) => setOwner(event.target.value)} className={hrSelectClassName}><option value="">{mode==="reports"?reportCopy.filters.allOwners:"Tous les responsables"}</option>{owners.map((value) => <option key={value}>{value}</option>)}</select><select aria-label={mode==="reports"?reportCopy.filters.axis:"Axe Pilotage"} value={axis} onChange={(event) => setAxis(event.target.value)} className={hrSelectClassName}><option value="">{mode==="reports"?reportCopy.filters.allAxes:"Tous les axes"}</option>{axes.map((value: string) => <option key={value}>{value}</option>)}</select><P6DateInput aria-label={mode==="reports"?reportCopy.filters.dueDate:"Échéance Pilotage"} value={end} onValueChange={setEnd}/></div>
    </P6FilterBar>,
    selector: !focus && <P6WorkflowSelector<Tab> label={mode==="reports"?reportCopy.navigation.label:"Espace Pilotage"} value={tab} onChange={pilotage_view=>setWorkspace({pilotage_view})} items={[{key:"pilotage",label:mode==="reports"?reportCopy.navigation.pilotage:"Pilotage"},{key:"analyses",label:mode==="reports"?reportCopy.navigation.analyses:"Analyses"},{key:"alerts",label:mode==="reports"?reportCopy.navigation.alerts:"Alertes"}]}/>,
  }}>
    {(authority.error||archiveMutation.error)&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{archiveMutation.error instanceof Error?archiveMutation.error.message:(mode==="reports"?reportCopy.states.readOnly:"Les actions Pilotage sont en lecture seule car la vérification des droits est indisponible.")}</p>}
    {(data.unavailableSources.length>0||data.cappedSources.length>0)&&
      <P6CoverageNotice title={language==="EN"?"Management reporting coverage":"Couverture du Pilotage"} tone="warning">{focus
        ? (mode==="reports"?reportCopy.states.limitedProject:language==="EN"?"The project sources are unavailable or incomplete.":"La lecture de ce périmètre Projet est indisponible ou incomplète.")
        : (mode==="reports"?reportCopy.states.limitedGlobal:language==="EN"?"Some sources are unavailable or incomplete. Affected indicators remain unavailable when coverage is insufficient.":"Certaines sources sont indisponibles ou limitées. Les indicateurs concernés restent indisponibles si la couverture est insuffisante.")}</P6CoverageNotice>}
    {focus && <section aria-label={mode==="reports"?reportCopy.states.projectScope:"Périmètre Projet"} className="flex flex-wrap items-center gap-3 text-sm">
      {focusedProject && focusedProjectHref
        ? <><p className="font-semibold">{mode==="reports"&&language==="EN"?"Project":"Projet"} {focusedProject.code} · {focusedProject.name}</p><Link href={focusedProjectHref} className="text-indigo-700 underline dark:text-indigo-300">{mode==="reports"?reportCopy.states.projectBack:"Retour au projet 360"}</Link></>
        : <p role="status">{mode==="reports"?reportCopy.states.projectUnavailable:"Projet demandé indisponible dans ce périmètre."}</p>}
      <P6Button onClick={() => { closeForm(); setSelected(null); resetFilters(); setWorkspace({pilotage_project:"",pilotage_view:"pilotage",pilotage_objective:""}); }}>{mode==="reports"?reportCopy.states.showOrganization:"Afficher le registre de l’organisation"}</P6Button>
    </section>}
    {!focus && <nav aria-label={mode==="reports"?reportCopy.sources.aria:"Sources des indicateurs"} className="flex flex-wrap gap-3 text-xs"><Link className="text-indigo-700 underline dark:text-indigo-300" href={`/${encodeURIComponent(orgId)}/commerce`}>{mode==="reports"?reportCopy.sources.pipeline:"Source du pipeline · Commerce"}</Link><Link className="text-indigo-700 underline dark:text-indigo-300" href={`/${encodeURIComponent(orgId)}/qualite`}>{mode==="reports"?reportCopy.sources.audits:"Source des audits · Qualité"}</Link></nav>}

    {focus && focusedProject && visibleRows.length === 0 && !data.unavailableSources.length && !data.cappedSources.length &&
      <P6EmptyState title={filtersActive ? (mode==="reports"?reportCopy.states.noFilteredResult:"Aucun résultat pour ces filtres") : mode === "reports" ? reportCopy.states.noProjectReport : "Aucun objectif rattaché à ce projet"} />}

    {tab === "pilotage" && (!focus || focusedProject) && <section ref={tableRef} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm fullscreen:overflow-auto"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-sky-50 via-white to-indigo-50 px-5 py-4"><div className="flex items-center gap-3"><span className="rounded-xl bg-indigo-100 p-2.5 text-indigo-700"><Gauge className="h-4 w-4" /></span><div><h2 className="text-sm font-bold text-slate-950">{mode === "dashboard" ? "Trajectoire stratégique consolidée" : mode==="reports"?reportCopy.register.title:`Pilotage des ${page.title.toLocaleLowerCase("fr")}`}</h2><p className="mt-1 text-xs text-slate-500">{mode==="reports"?reportCopy.register.description:"Même source, même périmètre et mêmes règles de lecture dans les cartes et le tableau."}</p></div></div><div className="flex items-center gap-2"><ProjectVisualActions targetRef={tableRef} fileName={`onepilot-${mode}`} label={mode==="reports"?reportCopy.register.visualLabel:`le tableau ${page.title}`} betweenActions={<DataExportMenu data={visibleRows} columns={exportColumns} fileName={`onepilot_${mode}`} sheetName={page.title} disabled={!canExport||!visibleRows.length} />}/><P6ViewSwitcher value={view} onChange={setView} items={[{key:"cards",label:mode==="reports"?reportCopy.register.cards:"Cartes"},{key:"table",label:mode==="reports"?reportCopy.register.table:"Tableau"}]}/></div></div>{view === "cards" ? <div className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">{visibleRows.map((row) => <article key={row.id} onClick={() => setSelected(row)} className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"><div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-wide text-indigo-600">{row.code}</p><h3 className="mt-1 text-sm font-bold text-slate-950">{row.title}</h3></div><HrActionMenu labels={rowActionLabels} onView={() => setSelected(row)} onEdit={mode === "dashboard"||!canWrite ? undefined : () => openEdit(row)} onArchive={mode === "dashboard"||!canWrite ? undefined : () => archiveMutation.mutate(row)} /></div><div className="mt-4 grid grid-cols-2 gap-2"><HrInfo label={mode==="reports"?reportCopy.register.owner:"Responsable"} value={row.owner_name || (mode==="reports"?reportCopy.common.unassigned:"Non affecté")} accent="sky" /><HrInfo label={mode === "reports" ? reportCopy.register.reliability : "Progression"} value={mode === "reports" ? formatPilotageReportPercent(row.reliability_percent,language) : percent(pilotageObjectiveProgress(row))} accent={mode === "reports" && Number(row.reliability_percent) < 70 ? "rose" : "emerald"} /><HrInfo label={mode==="reports"?reportCopy.register.dueDate:"Échéance"} value={mode==="reports"?formatPilotageReportDate(row.period_end,language):date(row.target_date || row.period_end)} accent="amber" /><HrInfo label={mode==="reports"?reportCopy.register.status:"Statut"} value={<HrStatusBadge status={row.status} label={mode==="reports"?pilotageReportStatusLabel(row.status,language):undefined} />} accent="indigo" /></div></article>)}</div> : <div data-visual-scroll className="max-h-[430px] overflow-auto"><table className={`${hrTableClassName} min-w-[1500px]`}><thead className={hrTableHeaderClassName}><tr>{columns.map((column, index) => <th key={column.key} className={`${index === 0 ? "sticky left-0 z-30 bg-sky-50" : ""} text-left ${column.width || "min-w-36"}`}><HrColumnFilterMenu label={column.label} values={rows.map((row) => valueFor(row, column))} selected={columnFilters[column.key] || []} onChange={(values) => setColumnFilters((current) => ({ ...current, [column.key]: values }))} /></th>)}<th className="sticky right-0 z-30 bg-sky-50 text-right">{mode==="reports"?reportCopy.register.actions:"Actions"}</th></tr></thead><tbody>{visibleRows.map((row) => <tr key={row.id}>{columns.map((column, index) => <td key={column.key} className={`${index === 0 ? "sticky left-0 z-10 bg-white font-semibold text-slate-900" : "font-normal"} ${column.width || ""}`}>{column.value(row)}</td>)}<td className="sticky right-0 bg-white text-right"><HrActionMenu labels={rowActionLabels} onView={() => setSelected(row)} onEdit={mode === "dashboard"||!canWrite ? undefined : () => openEdit(row)} onArchive={mode === "dashboard"||!canWrite ? undefined : () => archiveMutation.mutate(row)} /></td></tr>)}</tbody></table></div>}</section>}

    {tab === "analyses" && <div className="space-y-5"><P6ChartGrid>{objectiveSeriesHasValues ? <HrChartCard title={mode==="reports"?reportCopy.analysis.objectivesTitle:"Progression et confiance des objectifs"} description={mode==="reports"?reportCopy.analysis.objectivesDescription:"Progression vers cible et niveau de confiance dans les données consolidées."} exportConfig={{ type: "bar", data: objectiveSeries, nameKey: "name", series: [{ key: "progression", label: mode==="reports"?reportCopy.analysis.series.progress:"Progression", color: "#818cf8" }, { key: "confiance", label: mode==="reports"?reportCopy.analysis.series.confidence:"Confiance", color: "#6ee7b7" }], unit: "%" }}><ResponsiveContainer width="100%" height="100%"><BarChart data={objectiveSeries}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" interval={0} tick={{ fontSize: 10 }} /><YAxis domain={[0, 100]} /><Tooltip /><Legend /><Bar dataKey="progression" name={mode==="reports"?reportCopy.analysis.series.progress:"Progression"} fill="#818cf8" radius={[5,5,0,0]} /><Bar dataKey="confiance" name={mode==="reports"?reportCopy.analysis.series.confidence:"Confiance"} fill="#6ee7b7" radius={[5,5,0,0]} /></BarChart></ResponsiveContainer></HrChartCard> : <HrSectionCard icon={Target} title={mode==="reports"?reportCopy.analysis.objectivesTitle:"Progression et confiance des objectifs"} description={mode==="reports"?reportCopy.analysis.objectivesDescription:"Comparaison des mesures disponibles dans le registre."}>
      <P6EmptyState title={mode==="reports"?reportCopy.analysis.objectivesEmpty:"Comparaison non calculable"} description={objectivesSource === "complete" ? (mode==="reports"?reportCopy.analysis.objectivesNoMeasure:"Aucune mesure d’objectif exploitable.") : (mode==="reports"?reportCopy.analysis.objectivesUnavailable:incompleteSourceMessage[objectivesSource])} />
    </HrSectionCard>}{financeChartCoverage.hasValues ? <HrChartCard title={mode==="reports"?reportCopy.analysis.financeTitle:"Coûts, production, facturation et encaissement"} description={financialChartDescription}
        exportConfig={{type:"line", data:financialSeries, nameKey:"month", series:financialChartSeries, unit:" €"}}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={financialSeries}>
            <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" interval={financialSeries.length > 9 ? 1 : 0} />
            <YAxis /><Tooltip formatter={value=>mode==="reports"?reportMoney(value):euro(value)} /><Legend />
            {financialChartSeries.map(series => <Line key={series.key} dataKey={series.key} name={series.label} stroke={series.color} strokeWidth={3} />)}
          </LineChart>
        </ResponsiveContainer>
      </HrChartCard> : <HrSectionCard icon={TrendingUp} title={mode==="reports"?reportCopy.analysis.financeTitle:"Coûts, production, facturation et encaissement"} description={financialChartDescription}>
        <P6EmptyState title={mode==="reports"?reportCopy.analysis.financeNotCalculable:"Trajectoire financière non calculable"} description={financialChartMessage} />
      </HrSectionCard>}{projectSeries.length > 0 ? <HrChartCard title={mode==="reports"?reportCopy.analysis.portfolioTitle:"Portefeuille par statut"} description={mode==="reports"?reportCopy.analysis.portfolioDescription:"Répartition des projets actifs, clos, bloqués ou planifiés."} exportConfig={{ type: "bar", data: projectSeries, nameKey: "name", series: [{ key: "value", label: mode==="reports"?reportCopy.analysis.series.projects:"Projets", color: "#7dd3fc" }] }}><ResponsiveContainer width="100%" height="100%"><BarChart data={projectSeries}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="value" fill="#7dd3fc" radius={[6,6,0,0]} /></BarChart></ResponsiveContainer></HrChartCard> : <HrSectionCard icon={Activity} title={mode==="reports"?reportCopy.analysis.portfolioTitle:"Portefeuille par statut"} description={mode==="reports"?reportCopy.analysis.portfolioDescription:"Répartition des projets par statut dans le périmètre accessible."}>
        <P6EmptyState title={projectsSource === "complete" ? (mode==="reports"?reportCopy.analysis.portfolioEmpty:"Aucun projet accessible") : (mode==="reports"?reportCopy.analysis.portfolioUnavailable:"Portefeuille non consolidable")}
          description={projectsSource === "complete" ? (mode==="reports"?reportCopy.analysis.portfolioEmptyDescription:"Le registre des projets ne contient aucune ligne dans ce périmètre.") : (mode==="reports"?reportCopy.kpis.sourceUnavailable:incompleteSourceMessage[projectsSource])} />
      </HrSectionCard>}</P6ChartGrid>
      <HrSectionCard icon={TrendingUp} title={mode==="reports"?reportCopy.analysis.decisionTitle:"Lecture décisionnelle"} description={mode==="reports"?reportCopy.analysis.decisionDescription:"Interprétation automatique du périmètre consolidé."}><div className="grid gap-3 sm:grid-cols-2"><HrInfo label={mode==="reports"?reportCopy.analysis.production:"Production cumulée"} value={mode==="reports"?reportMoney(totalProduction):euro(totalProduction)} accent="indigo" /><HrInfo label={mode==="reports"?reportCopy.analysis.costs:"Coût total cumulé"} value={mode==="reports"?reportMoney(totalCost):euro(totalCost)} accent="rose" /><HrInfo label={mode==="reports"?reportCopy.analysis.etc:"ETC portefeuille"} value={mode==="reports"?reportMoney(portfolioEtc):euro(portfolioEtc)} accent="amber" /><HrInfo label={mode==="reports"?reportCopy.analysis.eac:"EAC portefeuille"} value={mode==="reports"?reportMoney(portfolioEac):euro(portfolioEac)} accent="amber" /><HrInfo label={mode==="reports"?reportCopy.analysis.margin:"Marge consolidée"} value={mode==="reports"?formatPilotageReportPercent(marginRate,language):percent(marginRate)} accent={marginRate===null?"slate":marginRate >= 20 ? "emerald" : marginRate >= 10 ? "amber" : "rose"} /><HrInfo label={mode==="reports"?reportCopy.analysis.publishedReports:"Rapports publiés"} value={publishedReportCount ?? (mode==="reports"?reportCopy.common.unavailable:"Non disponible")} accent="sky" /></div><p className="mt-4 text-sm leading-5 text-slate-700 dark:text-slate-200">{marginRate===null?(mode==="reports"?reportCopy.analysis.marginUnavailable:"Marge indisponible : vérifiez la couverture de la source, la production et le coût total."):marginRate < 15 ? (mode==="reports"?reportCopy.analysis.marginArbitration:"La marge consolidée appelle un arbitrage : rapprocher le coût total de sa ventilation, du reste à faire et de la facturation.") : (mode==="reports"?reportCopy.analysis.marginControlled:"La marge consolidée est maîtrisée ; conserver la discipline de prévision et traiter les écarts projet avant qu’ils ne dégradent la terminaison.")}</p></HrSectionCard></div>}
    {tab === "analyses" && mode === "dashboard" && <P6ChartGrid>{pilotageAlertCoverage(data,["commercial_opportunities"]).complete?<HrChartCard title="Commerce — opportunités par étape" description="Volume issu des opportunités Commerce canoniques, sans ressaisie dans Pilotage." exportConfig={{ type: "bar", data: commerceSeries, nameKey: "name", series: [{ key: "value", label: "Opportunités", color: "#38bdf8" }] }}><ResponsiveContainer width="100%" height="100%"><BarChart data={commerceSeries}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" interval={0} tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="value" name="Opportunités" fill="#38bdf8" radius={[6,6,0,0]} /></BarChart></ResponsiveContainer></HrChartCard>:<P6EmptyState title="Pipeline non consolidable" description="Le registre Commerce est indisponible ou incomplet."/>}<HrChartCard title="Qualité et actions — exposition à traiter" description="Risques, retards, non-conformités et actions ouvertes issus des registres opérationnels." exportConfig={{ type: "bar", data: qualitySeries, nameKey:"name", series: [{ key: "value", label: "Éléments", color: "#fb7185" }] }}><ResponsiveContainer width="100%" height="100%"><BarChart data={qualitySeries}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" interval={0} tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="value" name="Éléments" fill="#fb7185" radius={[6,6,0,0]} /></BarChart></ResponsiveContainer></HrChartCard></P6ChartGrid>}
    {tab === "analyses" && mode === "objectives" && <P6ChartGrid><ObjectiveHistoryChart
      objectives={data.objectives} measurements={data.objectiveMeasurements} complete={objectiveHistoryCoverage.complete}
    /></P6ChartGrid>}
    {tab === "pilotage" && mode === "reports" && <HrSectionCard icon={ClipboardList} title={reportCopy.finality.title} description={reportCopy.finality.description}><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><HrInfo label={reportCopy.finality.collect} value={reportCopy.finality.collectValue} accent="sky" /><HrInfo label={reportCopy.finality.consolidate} value={reportCopy.finality.consolidateValue} accent="indigo" /><HrInfo label={reportCopy.finality.decide} value={reportCopy.finality.decideValue} accent="amber" /><HrInfo label={reportCopy.finality.publish} value={reportCopy.finality.publishValue} accent="emerald" /></div></HrSectionCard>}
    {tab === "pilotage" && mode === "objectives" && <HrSectionCard icon={Target} title="Finalité métier des objectifs" description="Un objectif relie une ambition stratégique à une mesure opérationnelle, une cible, un responsable et une échéance."><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><HrInfo label="Point de départ" value="Valeur initiale documentée" accent="sky" /><HrInfo label="Mesure courante" value="Alimentée par le module source" accent="indigo" /><HrInfo label="Cible" value="Valeur attendue et datée" accent="amber" /><HrInfo label="Décision" value="Levier lorsque la trajectoire dérive" accent="emerald" /></div></HrSectionCard>}
    {tab === "alerts" && (alertCoverage.complete
      ? <ProjectAlertsPanel title={mode==="reports"?reportCopy.alerts.title:"Alertes de pilotage"} description={mode==="reports"?reportCopy.alerts.description:"Risques critiques, retards de livrables, non-conformités échues et objectifs bloqués."} items={alerts} />
      : <P6EmptyState title={mode==="reports"?reportCopy.alerts.unavailableTitle:"Synthèse des alertes non calculable"} description={mode==="reports"?reportCopy.alerts.unavailableDescription:"Au moins une source est indisponible ou incomplète. Consultez les registres métier pour instruire les alertes connues."} />)}

    {mode==='objectives' && objectiveValuesFromUrl.length>0 && !selectedInScope && !canShowForm && <P6EmptyState title={objectiveCopy.objectiveNotFound}
      action={<P6Button onClick={closeDetail}>{objectiveCopy.close}</P6Button>}/>}
    {mode==='objectives' && selectedInScope && !canShowForm && <P6Drawer title={String(selectedInScope.title)} subtitle={String(selectedInScope.code)} onClose={closeDetail}>
      {executiveReturnScope?.valid && <Link href={executiveScopeHref(orgId,executiveReturnScope)} className="mb-3 inline-flex text-sm text-indigo-700 underline dark:text-indigo-300">
        {objectiveCopy.backToExecutive}
      </Link>}
      <div className="grid gap-3 sm:grid-cols-2">
        <HrInfo label={objectiveCopy.registerValue} value={formatP6Number(p6MeasuredNumber(selectedInScope.current_value),{locale:language==='EN'?'en':'fr'})}/>
        <HrInfo label={objectiveCopy.target} value={formatP6Number(p6MeasuredNumber(selectedInScope.target_value),{locale:language==='EN'?'en':'fr'})}/>
        {columns.map(column => <HrInfo key={column.key} label={column.label} value={column.value(selectedInScope)}/>)}
      </div>
      {selectedInScope.management_comment && <p className="mt-3 text-sm">{selectedInScope.management_comment}</p>}
      {selectedProjects.map(project => {const href=pilotageProjectDetailHref(orgId,project.id);return href&&<Link key={project.id} href={href} className="text-sm text-indigo-700 underline dark:text-indigo-300">{project.code} · {project.name}</Link>;})}
      <ObjectiveMeasurementHistory orgId={orgId} objectiveId={selectedInScope.id} projectId={projectScope?.projectId ?? undefined}
        canExport={canExport} canCopy={authority.data?.canRead===true&&!authority.error}/>
    </P6Drawer>}
    {mode!=='objectives' && selectedInScope && !canShowForm && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/35 p-4" onMouseDown={(event) => { if (event.currentTarget === event.target) closeDetail(); }}><section className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"><div className="flex items-center justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-wide text-indigo-600">{selectedInScope.code}</p><h2 className="mt-1 text-lg font-black text-slate-950">{selectedInScope.title}</h2></div><button type="button" onClick={closeDetail} className={hrCancelButtonClassName}>{mode==="reports"?reportCopy.detail.close:"Fermer"}</button></div>
      {selectedProjects.length > 0 && <nav aria-label={mode==="reports"?reportCopy.detail.linkedProjects:"Projets rattachés"} className="mt-4 flex flex-wrap gap-3 text-sm">
        {selectedProjects.map((project) => {
          const href = pilotageProjectDetailHref(orgId, project.id);
          return href && <Link key={project.id} href={href} className="text-indigo-700 underline dark:text-indigo-300">{mode==="reports"&&language==="EN"?"Project 360":"Projet 360"} · {project.code}</Link>;
        })}
      </nav>}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">{columns.map((column) => <HrInfo key={column.key} label={column.label} value={column.value(selectedInScope)} />)}</div>{(selectedInScope.executive_summary || selectedInScope.management_comment) && <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm leading-6 text-indigo-900">{selectedInScope.executive_summary || selectedInScope.management_comment}</div>}</section></div>}
  </P6PageShell></P6ExportPolicyProvider>;
}
