"use client";
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {optionalTimeRows} from '@/lib/hr/resourceTimeRead';
import {readResourceCapacityAbsences} from '@/lib/hr/resourceCapacityAbsencesSource';
import {BusinessWorkflowNav} from '@/components/layout/BusinessLocalNav';
import {archiveTimeEntries,correctOwnRejectedTimeProject,decideTimeEntries,readTimeDecisionHistory,restoreTimeEntries,saveTimeEntries,submitOwnTimeEntry,type TimeDecisionHistoryRow,type TimeSaveCommand} from '@/lib/hr/saveTimeEntries';
import {GovernedResourceChartCard as HrChartCard,ResourceTimeProjectHoursChart} from './ResourceChartCard';
import {ResourceCapabilitiesProvider,useResourceCapabilities} from './ResourceCapabilities';
import {capacityAbsencesUnavailable,missingResourceCapacityRpc,readResourceColumns} from '@/lib/hr/resourceSourceCompatibility';
import {resourceSourceUnavailable} from '@/lib/hr/resourceSourceAvailability';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {nexaFounderScope} from '@/lib/hr/nexaFounderRecords';
import {NexaFounderTimeRegister} from './NexaFounderRecordViews';
import {ResourceWeeklyTimeReview} from './ResourceWeeklyTimeReview';
import {useAuth} from '@/lib/AuthContext';
import {delegatedTimeCommand,delegatedTimePreflight,saveDelegatedTimeCommand,type DelegatedTimeRpc,type DelegatedTimeScope} from '@/lib/hr/delegatedTimeDraft';
import {projectStaffingTimeOriginKey,staffingTimeContext,staffingTimeEligibleStatuses,staffingOwnTimeScope,staffingOwnTimeScopeMatches,staffingOwnTimeInitialWeek,staffingOwnTimeWeekAllowed,staffingOwnTimeIncludesDay,type StaffingOwnTimeScope} from '@/lib/hr/staffingRecordNavigation';
import {resource360TimeContext,resource360TimeCopy,resource360TimeDefaults} from '@/lib/hr/resource360TimeNavigation';
import {currentWeeklyDraftRows,resourceTimeAlertEntry,resourceTimeAlerts,submittedTimeAlertSelection,timeAlertKind,weeklyDraftAlertSelection,weeklyDraftReferences,type TimeAlertKind,type WeeklyDraftReference} from '@/lib/hr/resourceTimeAlerts';
import {resourceTimeProjectKey,resourceTimeEntries,resourceTimeEditorMatch,resourceTimeIsSubmitted,resourceTimeDecisionRows,resourceTimeSameDecisionRows,resourceTimeRejectionRemainder,resourceTimeSubmissionIssue,resourceTimeSubmissionReadback,resourceTimeWeeklyDraftAllowed,resourceTimeWeeklySaveState,resourceTimeWeeklyDraftReadback,resourceTimeWeeklySubmissionReadback,resourceTimeDecisionConfirmed,resourceTimeCanArchive,resourceTimeArchiveConfirmed,resourceTimeCanRestore,timeValidationBatchLimit,type CanonicalTimeActivity} from '@/lib/hr/resourceTime';
import {readTimeProjectDetail,resourceTimeProjectChoices,resourceTimeProjectSelection,resourceTimeAssignmentApplicable,resourceTimeProjectClosed,resourceTimeWeekContext,resourceTimeProjectPopulation,resourceTimeProjectSourceHref,resourceTimeScopeIncludes,resourceTimeExactMonth,type ResourceTimeAvailabilityScope} from '@/lib/hr/resourceTimeProjects';
import {staffingWorkloadCopy} from '@/lib/hr/staffingNeedCopy';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {ResourceDataTable} from './ResourceDataTable';
import {resourceTimeMoney,resourceTimeMoneyParts,resourceMoneySummary,formatResourceMoney,type ResourceMoneyPart} from '@/lib/hr/resourceMoney';
import {TimeMoneyProvider,TimeMoneyValue,useTimeMoney,timeMoneyNumeric} from './TimeMoneyPresentation';
import {valueTimeScope,unconfiguredMoneyContext,timeMoneySources} from '@/lib/hr/resourceTimeValuation';
import {formatConvertedMoney,groupSourceMoney,type MoneyValuationContext} from '@/lib/business/money';
import {p6CurrencyOptions} from '@/lib/p6-ui/currencyOptions';
import {formatP6Date,formatP6Metric,formatP6Month,formatP6Number} from '@/lib/p6-ui/formatters';
import {P6CoverageNotice,P6Drawer,P6Button,P6EmptyState,P6FilterBar,P6PropertyGrid,P6ActionMenu,P6Accordion,P6PageShell,P6PageHeader,P6KpiGrid} from '@/components/p6/P6Primitives';
import {P6BusinessAlert} from '@/components/p6/P6BusinessAlert';
import {P6FormFooter} from '@/components/p6/P6FormFooter';
import {GoldenAlertsShell} from '@/components/golden/GoldenAlertsShell';
import {GoldenBlock,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {useP6CanonicalDirtyGuard} from '@/components/p6/useP6DirtyGuard';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {resourceCalendar,resourceCapacity,resourceContractAt,resourceRecordedTimeTotal,type ResourceSources,type ResourcePerson} from '@/lib/projects/resourceWorkloadEngine';
import {ResourceActionMenu as HrActionMenu} from './ResourceActionMenu';

import {
  use,
  useState,
  useRef,
  useId,
  type ComponentType,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Bell,
  BriefcaseBusiness,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  Gauge,
  GraduationCap,
  Lightbulb,
  MoreHorizontal,
  Plus,
  Users,
  X,
} from "lucide-react";
import {Bar,BarChart,CartesianGrid,Legend,Line,LineChart,ResponsiveContainer} from 'recharts';
import {P6ChartTooltip as Tooltip,P6ChartXAxis as XAxis,P6ChartYAxis as YAxis} from '@/components/p6/P6ChartFormatting';

import {
  HrInfo,
  HrMetricCard,
  HrSectionCard,
  HrStatusBadge,
  hrInputClassName,
  hrSelectClassName,
} from "@/components/hr/HrReferenceUi";
import {
  type ExportColumn,
} from "@/components/hr/ResourceDataExportMenu";
import PageHeader from "@/components/ui/PageHeader";
import PageTutorial from "@/components/ui/PageTutorial";
import { createClient } from "@/lib/supabase/client";
import type {Database} from '@/lib/supabase/database.types';

const supabase = createClient();
const delegatedTimeRpc:DelegatedTimeRpc=(name,args)=>supabase.rpc(name as never,args as never);

type PageParams = { orgId: string };
type TimeEntryRow=Database['public']['Tables']['hr_time_activity_entries']['Row'];
type EmployeeOverviewRow=Database['public']['Views']['hr_employee_overview']['Row'];
type EditableTimeNumber='avv_hours'|'management_hours'|'production_hours'|'rework_hours'|'training_hours'|'intercontract_hours'|'purchase_cost'|'expense_cost';
type TimeEditField=EditableTimeNumber|'comments'|'purchase_currency'|'expense_currency';
type TabKey =
  | "entries"
  | "validations"
  | "graphs"
  | "alerts"
  | "summaries";

type DrawerMode = "view" | "edit";

type Organization = { id: string; name?: string | null; slug?: string | null };
type Employee = ResourcePerson & Partial<Pick<EmployeeOverviewRow,'full_name'|'employee_number'|'manager_name'|'department_name'|'department_free_text'|'loaded_hourly_cost'>>;
type Project = {
  id?: string | null;
  code: string;
  name: string;
  status?: string | null;
  start_date?: string | null;
  end_date?: string | null;
};
type Assignment = {
  id?:string;
  staffing_need_id?:string | null;
  employee_id: string;
  project_id: string;
  assignment_status?: string | null;
  start_date?: string | null;
  end_date?: string | null;
};
type Absence = {
  employee_id: string;
  start_date: string;
  end_date: string;
  status: string;
  absence_type_name?: string | null;
  absence_type_code?: string | null;
};
type Holiday = {
  id: string;
  calendar_id?: string | null;
  holiday_date: string;
  name: string;
  is_working_day?: boolean | null;
  hours_override?: number | null;
};
type TimeEntry = Partial<Omit<TimeEntryRow,EditableTimeNumber>> & Partial<Record<EditableTimeNumber,number|string|null>> &
  {-readonly [Key in keyof CanonicalTimeActivity]:CanonicalTimeActivity[Key]} & Pick<TimeEntryRow,'id'|'organization_id'> & {
  full_name: string;
  employee_number?: string | null;
  department_name?: string | null;
  manager_name?: string | null;
  real_loaded_hourly_cost?: number | null;
  absence_hours?:number|null;
  is_availability_row?:boolean;
  is_holiday?:boolean;
};
type TimeData = {
  selfEmployeeId:string|null;
  capacitySources:ResourceSources;
  compatibilityNotices:string[];
  decisionScopeAvailable:boolean;
  weeklyAvailable:boolean;
  assignmentsAvailable:boolean;
  moneyContext:MoneyValuationContext;
  organization: Organization;
  employees: Employee[];
  entries: TimeEntry[];
  projects: Project[];
  assignments: Assignment[];
  absences: Absence[];
  holidays: Holiday[];
};
type Filters = {
  search: string;
  status: string;
  resource: string;
  project: string;
  period: string;
  currency:string;
  valuation:string;
  coverage:string;
};
type WeekLine = {
  date: string;
  avv: string;
  management: string;
  production: string;
  rework: string;
  training: string;
  intercontract: string;
  purchase: string;
  expense: string;
  comments: string;
};

type ProjectSummary = TimeEntry & {
  project_number:string;
  project_designation:string;
  detailRows: TimeEntry[];
  resourcesCount: number|null;
  timeResourcesCount: number|null;
  firstDate?: string | null;
  lastDate?: string | null;
  projectStatus?: string | null;
  assignedEmployeeIds: string[];
};

const emptyFilters: Filters = {
  search: "",
  status: "all",
  resource: "all",
  project: "all",
  period: "all",
  currency:"all",valuation:"all",coverage:"all",
};
const emptyAssignmentContext={timeAssignmentId:'',timeAssignmentFrom:'',timeAssignmentTo:'',timeAssignmentOrigin:'',[projectStaffingTimeOriginKey]:''};
const emptyTimeDetails={timeAlert:'',timeAlertEntry:'',timeResourceSummary:'',timeProjectDetail:''};
const timeWorkspaceDefaults={...emptyFilters,tab:'entries',view:'cards',...emptyTimeDetails,...emptyAssignmentContext,...resource360TimeDefaults};
const chartColors = {
  indigo: "#818cf8",
  emerald: "#6ee7b7",
  amber: "#fcd34d",
  rose: "#fda4af",
  sky: "#7dd3fc",
  red: "#fca5a5",
  slate: "#94a3b8",
};

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}
function dateAtNoon(value: string) {
  return new Date(`${value}T12:00:00`);
}
function toIsoDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = dateAtNoon(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(date);
}
function formatHours(value: unknown) {
  if(value===null||value===undefined||value==='')return 'Non renseigné';
  const number = Number(value);
  return Number.isFinite(number)?`${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(number)} h`:'Non renseigné';
}
const formatCurrency=formatResourceMoney;
function fullName(employee?: Employee | null) {
  return (
    employee?.full_name ||
    employee?.employee_number ||
    "Ressource non renseignée"
  );
}
function department(employee?: Employee | null) {
  return (
    employee?.department_free_text ||
    employee?.department_name ||
    "Non renseigné"
  );
}
function unique(values: Array<string | null | undefined>) {
  return Array.from(
    new Set(values.filter((value): value is string => Boolean(value?.trim()))),
  ).sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }));
}
function getFrenchMonth(value?: string | null) {
  if (!value) return "—";
  const date = dateAtNoon(value);
  if (Number.isNaN(date.getTime())) return "—";
  const label = new Intl.DateTimeFormat("fr-FR", { month: "long" }).format(
    date,
  );
  return label.charAt(0).toUpperCase() + label.slice(1);
}
function getDayName(value?: string | null) {
  if (!value) return "—";
  const date = dateAtNoon(value);
  if (Number.isNaN(date.getTime())) return "—";
  const label = new Intl.DateTimeFormat("fr-FR", { weekday: "long" }).format(
    date,
  );
  return label.charAt(0).toUpperCase() + label.slice(1);
}
function getWeekNumber(value?: string | null) {
  if (!value) return "—";
  const date = dateAtNoon(value);
  const tmp = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
  const day = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - day);
  const start = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  return String(
    Math.ceil(((tmp.getTime() - start.getTime()) / 86400000 + 1) / 7),
  ).padStart(2, "0");
}
function getMonday(value: string) {
  const date = dateAtNoon(value);
  const day = date.getDay() || 7;
  date.setDate(date.getDate() - day + 1);
  return toIsoDate(date);
}
function weekDates(monday: string) {
  const first = dateAtNoon(getMonday(monday));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(first);
    date.setDate(first.getDate() + index);
    return toIsoDate(date);
  });
}
function inRange(date: string, start: string, end: string) {
  return date >= start && date <= end;
}


const timeHourFields=[
    "avv_hours",
    "management_hours",
    "production_hours",
    "rework_hours",
    "training_hours",
    "intercontract_hours",
  ] as const satisfies readonly EditableTimeNumber[];
function getHours(row: TimeEntry) {
  return timeHourFields.reduce((sum, key) => sum + Number(row[key] || 0), 0);
}
function getRate(row: TimeEntry) {
  const value = row.loaded_hourly_rate;
  return value!==null&&value!==undefined&&Number.isFinite(Number(value))&&Number(value)>=0?Number(value):NaN;
}
function rubricCost(row: TimeEntry, costKey: keyof TimeEntryRow, hourKey: EditableTimeNumber) {
  if(Number(row[hourKey])===0)return 0;
  if(Number(row[hourKey]??0)>0&&!Number.isFinite(getRate(row)))return NaN;
  const stored = Number(row[costKey]);
  if (
    Number.isFinite(stored) &&
    stored >= 0 &&
    row[costKey] !== null &&
    row[costKey] !== undefined
  )
    return stored;
  const rate = getRate(row);
  return Number.isFinite(rate) ? Number(row[hourKey] || 0) * rate : NaN;
}
function getCost(row: TimeEntry) {
  return resourceTimeMoney([row]).single?.amount??NaN;
}
function isArchived(row: TimeEntry) {
  return Boolean(row.archived_at) || row.status === "archived";
}
function statusLabel(status?: string | null) {
  const values: Record<string, string> = {
    draft: "Brouillon",
    submitted: "À valider",
    manager_approved: "Validé",
    approved: "Validé",
    rejected: "Refusé",
    archived: "Archivé",
    in_progress: "En cours",
    active: "En cours",
    on_hold: "En stand-by",
    completed: "Clos",
    cancelled: "Annulé",
    planned: "À faire",
  };
  return values[String(status || "")] || status || "Non renseigné";
}

async function resolveOrganization(slugOrId: string) {
  const query = supabase.from("organizations").select(
    "id, name, slug",
  );
  const result = isUuid(slugOrId)
    ? await query.eq("id", slugOrId).limit(1).maybeSingle()
    : await query.eq("slug", slugOrId).limit(1).maybeSingle();
  if (result.error)
    throw new Error(
      `Impossible d’identifier l’organisation : ${result.error.message}`,
    );
  if (!result.data?.id) throw new Error("Organisation introuvable.");
  return result.data;
}

async function loadTimeData(slugOrId: string): Promise<TimeData> {
  const organization = await resolveOrganization(slugOrId);
  const [
    employeeResult,
    entryRows,
    projectResult,
    assignmentResult,
    holidayResult,
    contractsResult,schedulesResult,calendarsResult,peopleResult,authResult,
  ] = await Promise.all([
    supabase.from("hr_employee_overview")
      .select("id,employee_number,full_name,department_name,department_free_text,manager_name,loaded_hourly_cost")
      .eq("organization_id", organization.id)
      .limit(1000),
    resourcePagedCollection((from,to)=>supabase.from("hr_time_activity_entries")
      .select("id,organization_id,employee_id,project_id,canonical_project_id,project_number,project_designation,project_status,project_start_date,project_end_date,activity_date,activity_type,status,validation_manager_status,manager_validated_at,manager_rejection_reason,validation_manager_comment,submitted_at,finalized_at,archived_at,updated_at,total_hours,total_cost,loaded_hourly_rate,cost_currency,purchase_cost,purchase_currency,expense_cost,expense_currency,avv_hours,management_hours,production_hours,rework_hours,training_hours,intercontract_hours,avv_cost,management_cost,production_cost,rework_cost,training_cost,intercontract_cost,comments,description,month_label,month_number,week_number,absence_label",{count:"exact"}).eq("organization_id",organization.id)
      .order("activity_date",{ascending:false}).order("id").range(from,to),row=>String(row.id??"")),
    supabase.from("project_projects")
      .select("id, code, name, status, start_date, end_date")
      .eq("organization_id", organization.id)
      .limit(1000),
    supabase.from("project_staffing_assignments")
      .select(
        "id, employee_id, project_id, staffing_need_id, assignment_status, start_date, end_date",
      )
      .eq("organization_id", organization.id)
      .in("assignment_status", [...staffingTimeEligibleStatuses])
      .limit(5000),
    supabase.from("hr_holidays")
      .select(
        "id, calendar_id, holiday_date, name, is_working_day, hours_override",
      )
      .eq("organization_id", organization.id)
      .limit(2000),
    readResourceColumns(
      () => supabase.from('hr_employee_contracts').select('id,employee_id,status,is_primary,start_date,end_date,work_schedule_id,weekly_pattern,weekly_work_pattern,loaded_hourly_cost,loaded_daily_cost,cost_currency').eq('organization_id',organization.id),
      () => supabase.from('hr_employee_contracts').select('id,employee_id,status,is_primary,start_date,end_date,work_schedule_id,weekly_pattern,weekly_work_pattern,loaded_hourly_cost,loaded_daily_cost').eq('organization_id',organization.id),
      'cost_currency',
    ),
    supabase.from('hr_work_schedules').select('id,monday_hours,tuesday_hours,wednesday_hours,thursday_hours,friday_hours,saturday_hours,sunday_hours').eq('organization_id',organization.id),
    supabase.from('hr_holiday_calendars').select('id,site_id,country_code,is_default,is_active,created_at').eq('organization_id',organization.id),
    supabase.from('hr_employees').select('id,user_id,first_name,last_name,employee_number,site_id,country_code,arrival_date,departure_date,site:hr_sites(country_code)').eq('organization_id',organization.id),
    supabase.auth.getUser(),
  ]);
  const error=resourceSourceUnavailable([{source:'Session',error:authResult.error||(!authResult.data.user&&Error('Session indisponible'))}]);
  if(error)throw error;
  const employeeSource=optionalTimeRows('Ressources',employeeResult);
  const projectSource=optionalTimeRows<Project>('Projets',projectResult);
  const assignmentSource=optionalTimeRows<Assignment>('Affectations',assignmentResult);
  const holidaySource=optionalTimeRows<Holiday & ResourceSources['holidays'][number]>('Jours fériés',holidayResult);
  const contractSource=optionalTimeRows('Contrats',contractsResult.result);
  const scheduleSource=optionalTimeRows('Rythmes de travail',schedulesResult);
  const calendarSource=optionalTimeRows('Calendriers',calendarsResult);
  const siteProjectionDenied=peopleResult.error?.code==='42501';
  const peopleSource=optionalTimeRows('Références des ressources',siteProjectionDenied
    ?await supabase.from('hr_employees').select('id,user_id,first_name,last_name,employee_number,site_id,country_code,arrival_date,departure_date').eq('organization_id',organization.id)
    :peopleResult);
  const employees:Employee[]=employeeResult.error?.code==='42501'&&peopleSource.available
    ?peopleSource.rows.map(person=>({...person,full_name:[person.first_name,person.last_name].filter(Boolean).join(' ')}))
    :employeeSource.rows.flatMap(employee=>employee.id
      ? [{...employee,id:employee.id,...peopleSource.rows.find(person=>person.id===employee.id)}] : []);
  const absenceResult = await readResourceCapacityAbsences(
    organization.id, employees.map(employee=>employee.id), undefined,
    args=>supabase.rpc('p6one_hr_capacity_absences' as never,args as never),
  );
  const missingAbsences = missingResourceCapacityRpc(absenceResult.error);
  const absenceSource=optionalTimeRows<Absence & ResourceSources['absences'][number]>('Absences applicables',absenceResult);
  const capacityReady=!siteProjectionDenied&&[holidaySource,contractSource,scheduleSource,calendarSource,peopleSource,absenceSource].every(source=>source.available);
  const notices=[employeeSource,projectSource,assignmentSource,holidaySource,contractSource,scheduleSource,calendarSource,peopleSource,...(missingAbsences?[]:[absenceSource])]
   .flatMap(source=>source.notice?[source.notice]:[]);
  const employeeMap = new Map(
    employees.map((employee) => [employee.id, employee]),
  );
  const entries = entryRows.map((entry):TimeEntry => {
    const employee = entry.employee_id===null?undefined:employeeMap.get(entry.employee_id);
    const linkedProject=entry.canonical_project_id?projectSource.rows.find(p=>p.id===entry.canonical_project_id):undefined;
    return {
      ...entry,
      project_number:entry.canonical_project_id?(linkedProject?.code??'Projet non accessible'):entry.project_number,
      project_designation:entry.canonical_project_id?(linkedProject?.name??'Référence canonique protégée'):entry.project_designation,
      full_name: fullName(employee),
      employee_number: employee?.employee_number || null,
      department_name: department(employee),
      manager_name: employee?.manager_name || null,
      real_loaded_hourly_cost: employee?.loaded_hourly_cost ?? null,
      // Historical actuals must not inherit today's resource cost retroactively.
      loaded_hourly_rate: entry.loaded_hourly_rate ?? null,
    };
  });
  return {
    moneyContext:unconfiguredMoneyContext(organization.id),
    selfEmployeeId:peopleSource.rows.find(row=>row.user_id===authResult.data.user?.id)?.id??null,
    compatibilityNotices:[
      ...notices,
      ...(siteProjectionDenied?['Les références de site nécessaires au calcul de capacité sont indisponibles.']:[]),
      ...(missingAbsences?[capacityAbsencesUnavailable]:[]),
      ...(contractsResult.historical?['La devise source des contrats n’est pas disponible sur ce schéma.']:[]),
    ],
    decisionScopeAvailable:peopleSource.available&&projectSource.available,
    weeklyAvailable:capacityReady&&employeeSource.available&&projectSource.available&&assignmentSource.available,
    assignmentsAvailable:assignmentSource.available,
    capacitySources:{absencesAvailable:capacityReady,contracts:contractSource.rows,schedules:scheduleSource.rows,
      calendars:calendarSource.rows,holidays:holidaySource.rows,absences:absenceSource.rows},
    organization,employees,entries,projects:projectSource.rows,assignments:assignmentSource.rows,
    absences:absenceSource.rows,holidays:holidaySource.rows,
  };
}

function timeProjects(data:TimeData,employeeId:string,monday:string):Project[] {
  return resourceTimeProjectChoices(data.projects,data.assignments,employeeId,monday,weekDates(monday)[6]);
}

function buildSummaries(
  entries: TimeEntry[],
  projects: Project[],
  assignments: Assignment[]|null,
) {
  const groups = new Map<string, ProjectSummary>();
  const projectById = new Map(
    projects.filter(project=>project.id).map((project) => [project.id, project]),
  );
  entries.forEach((entry) => {
    const code = entry.project_number || "NON-RENSEIGNE";
    const key=resourceTimeProjectKey(entry);
    const project = entry.canonical_project_id?projectById.get(entry.canonical_project_id):undefined;
    const current = groups.get(key);
    if (!current) {
      groups.set(key, {
        ...entry,
        id: `summary-${key}`,
        project_number: code,
        project_designation:
          entry.project_designation || project?.name || "Projet non renseigné",
        project_start_date: entry.project_start_date || project?.start_date,
        project_end_date: entry.project_end_date || project?.end_date,
        projectStatus: entry.project_status || project?.status,
        detailRows: [entry],
        resourcesCount: 1,
        timeResourcesCount: entry.employee_id?1:null,
        firstDate: entry.activity_date,
        lastDate: entry.activity_date,
        assignedEmployeeIds: entry.employee_id?[entry.employee_id]:[],
      });
      return;
    }
    current.detailRows.push(entry);
    current.assignedEmployeeIds = unique([
      ...current.assignedEmployeeIds,
      entry.employee_id,
    ]);
    current.resourcesCount = current.assignedEmployeeIds.length;
    current.firstDate =
      [current.firstDate, entry.activity_date].filter(Boolean).sort()[0] ||
      current.firstDate;
    current.lastDate =
      [current.lastDate, entry.activity_date].filter(Boolean).sort().at(-1) ||
      current.lastDate;
    current.validation_manager_status =
      current.validation_manager_status === "rejected" ||
      entry.validation_manager_status === "rejected"
        ? "rejected"
        : current.validation_manager_status === "submitted" ||
            entry.validation_manager_status === "submitted"
          ? "submitted"
          : current.validation_manager_status ||
            entry.validation_manager_status;
  });
  for(const summary of groups.values()){
    const population=resourceTimeProjectPopulation(summary.detailRows,assignments??[],summary.canonical_project_id??null);
    summary.assignedEmployeeIds=population.linkedEmployeeIds;
    summary.resourcesCount=assignments?population.linkedEmployeeIds.length:null;
    summary.timeResourcesCount=population.enteredCount;
  }
  return Array.from(groups.values()).sort((a, b) =>
    a.project_number.localeCompare(b.project_number, "fr"),
  );
}

function projectTotals(summary: ProjectSummary) {
  const values = {
    avv: 0,
    management: 0,
    production: 0,
    rework: 0,
    training: 0,
    intercontract: 0,
    purchase: 0,
    expense: 0,
    hours: 0,
    cost: 0,
    missingCosts: 0,
  };
  summary.detailRows
    .filter((row) => !isArchived(row))
    .forEach((row) => {
      values.avv += Number(row.avv_hours || 0);
      values.management += Number(row.management_hours || 0);
      values.production += Number(row.production_hours || 0);
      values.rework += Number(row.rework_hours || 0);
      values.training += Number(row.training_hours || 0);
      values.intercontract += Number(row.intercontract_hours || 0);
      values.purchase += Number(row.purchase_cost || 0);
      values.expense += Number(row.expense_cost || 0);
      values.hours += getHours(row);
      values.cost += getCost(row);
      if (getHours(row) > 0 && !Number.isFinite(getRate(row))) values.missingCosts += 1;
    });
  const active=summary.detailRows.filter(row=>!isArchived(row)),money=resourceTimeMoney(active),purchaseMoney=resourceTimeMoney(active,'purchase'),expenseMoney=resourceTimeMoney(active,'expense');
  return {...values,money,purchaseMoney,expenseMoney,cost:money.single?.amount??NaN,purchase:purchaseMoney.single?.amount??NaN,expense:expenseMoney.single?.amount??NaN,missingCosts:money.unknown};
}

function availabilityRows(summary: ProjectSummary, data: TimeData, scope:ResourceTimeAvailabilityScope) {
  const now=new Date();
  const employees = summary.assignedEmployeeIds
    .filter(id=>scope.resource==='all'||id===scope.resource)
    .map((id) => data.employees.find((employee) => employee.id === id))
    .filter((employee): employee is Employee => Boolean(employee));
  const rows: TimeEntry[] = [];
  employees.forEach((employee) => {
    const applicableCalendar=resourceCalendar(employee,data.capacitySources.calendars);
    const employeeAbsences = data.absences.filter(
      (absence) => absence.employee_id === employee.id,
    );
    const candidateDates = new Set<string>();
    employeeAbsences.forEach((absence) => {
      const start=scope.from&&scope.from>absence.start_date?scope.from:absence.start_date;
      const stop=scope.to&&scope.to<absence.end_date?scope.to:absence.end_date;
      const cursor = dateAtNoon(start);
      const end = dateAtNoon(stop);
      while (cursor <= end) {
        candidateDates.add(toIsoDate(cursor));
        cursor.setDate(cursor.getDate() + 1);
      }
    });
    data.holidays.forEach((holiday) => {
      if (
        !holiday.is_working_day &&
        applicableCalendar?.id === holiday.calendar_id
      )
        candidateDates.add(holiday.holiday_date);
    });
    candidateDates.forEach((date) => {
      if(!resourceTimeScopeIncludes(scope,employee.id,date,now))return;
      const holiday = data.holidays.find(
        (item) =>
          item.holiday_date === date &&
          !item.is_working_day &&
          applicableCalendar?.id === item.calendar_id,
      );
      const absence = employeeAbsences.find((item) =>
        inRange(date, item.start_date, item.end_date),
      );
      if (!holiday && !absence) return;
      rows.push({
        id: `${holiday ? "holiday" : "absence"}-${employee.id}-${date}`,
        organization_id: summary.organization_id,
        employee_id: employee.id,
        activity_date: date,
        project_number: summary.project_number,
        project_designation: summary.project_designation,
        full_name: fullName(employee),
        employee_number: employee.employee_number,
        real_loaded_hourly_cost: employee.loaded_hourly_cost,
        loaded_hourly_rate: employee.loaded_hourly_cost,
        absence_label:
          holiday
            ? `Calendrier · ${holiday.name}`
            : absence?.absence_type_name ||
              absence?.absence_type_code ||
              "Absence",
        absence_hours:
          holiday ? 0 : resourceCapacity(employee,date,date,data.capacitySources).absence??NaN,
        is_availability_row: true,
        is_holiday: Boolean(holiday),
        status: "availability",
        total_hours:null,validation_manager_status:null,manager_validated_at:null,
      });
    });
  });
  return rows;
}

function filterEntries(entries: TimeEntry[], filters: Filters,money:MoneyValuationContext&{source_currency_filter?:string|null}) {
  const search = filters.search.trim().toLowerCase();
  const now = new Date();
  return entries.filter((entry) => {
    if(filters.currency!=='all'&&!timeMoneySources([entry]).some(source=>source.currency_code===filters.currency))return false;
    if(filters.valuation!=='all'||filters.coverage!=='all'){
     const report=valueTimeScope([entry],money);
     if(filters.valuation!=='all'&&report.status!==filters.valuation)return false;
     if(filters.coverage==='complete'&&report.status!=='COMPLETE'||filters.coverage==='incomplete'&&report.status==='COMPLETE')return false;
    }
    if (
      search &&
      ![
        entry.project_number,
        entry.project_designation,
        entry.full_name,
        entry.employee_number,
        entry.comments,
        entry.description,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(search)
    )
      return false;
    if (
      filters.status !== "all" &&
      (isArchived(entry) ? "archived" : String(entry.validation_manager_status || entry.status)) !== filters.status
    )
      return false;
    if (filters.project !== "all" && resourceTimeProjectKey(entry) !== filters.project)
      return false;
    return resourceTimeScopeIncludes(filters,entry.employee_id,entry.activity_date,now);
  });
}

function TimeFilters({
  data,
  value,
  onChange,
  resultCount,
}: {
  data: TimeData;
  value: Filters;
  onChange: (value: Filters) => void;
  resultCount: number;
}) {
  const locale=useP6SelectorLanguage()==='EN'?'en':'fr';
  const exactMonth=resourceTimeExactMonth(value.period);
  const statuses = unique(["archived",...data.entries.map(entry=>isArchived(entry)?"archived":String(entry.validation_manager_status||entry.status||""))]);
  const projects = [...new Map(data.entries.map(entry=>[resourceTimeProjectKey(entry),entry.project_number||'Activité sans projet'])).entries()].map(([key,label])=>({key,label}));
  const hasFilters = (Object.keys(emptyFilters) as Array<keyof Filters>).some(key=>value[key]!==emptyFilters[key]);
  return (
    <P6FilterBar title="Périmètre d’analyse" search={value.search} onSearch={search=>onChange({...value,search})} resultCount={resultCount} totalCount={data.entries.length} active={hasFilters} onReset={()=>onChange(emptyFilters)}>

          <select
            aria-label="Validation des pointages"
            value={value.status}
            onChange={(event) =>
              onChange({ ...value, status: event.target.value })
            }
            className={hrSelectClassName}
          >
            <option value="all">Tous les statuts</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {statusLabel(status)}
              </option>
            ))}
          </select>
          <select
            aria-label="Ressource des pointages"
            value={value.resource}
            onChange={(event) =>
              onChange({ ...value, resource: event.target.value })
            }
            className={hrSelectClassName}
          >
            <option value="all">Toutes les ressources</option>
            {data.employees.filter(employee=>data.entries.some(entry=>entry.employee_id===employee.id)).map((employee) => (
              <option key={employee.id} value={employee.id}>
                {fullName(employee)}
              </option>
            ))}
          </select>
          <select
            aria-label="Projet des pointages"
            value={value.project}
            onChange={(event) =>
              onChange({ ...value, project: event.target.value })
            }
            className={hrSelectClassName}
          >
            <option value="all">Tous les N° de projets</option>
            {projects.map((project) => (
              <option key={project.key} value={project.key}>
                {project.label}
              </option>
            ))}
          </select>
          <select
            aria-label={locale==='en'?'Time entry period':'Période des pointages'}
            value={value.period}
            onChange={(event) =>
              onChange({ ...value, period: event.target.value })
            }
            className={hrSelectClassName}
          >
            <option value="all">{locale==='en'?'All periods':'Toutes les périodes'}</option>
            <option value="current_month">{locale==='en'?'Current month':'Mois en cours'}</option>
            <option value="previous_month">{locale==='en'?'Previous month':'Mois précédent'}</option>
            <option value="current_year">{locale==='en'?'Current year':'Année en cours'}</option>
            <option value="last_12_months">{locale==='en'?'Last 12 months':'12 derniers mois'}</option>
            {exactMonth&&<option value={value.period}>{formatP6Month(`${exactMonth}-01`,{locale})}</option>}
          </select>
    <select aria-label="Devise source" value={value.currency} onChange={event=>onChange({...value,currency:event.target.value})} className={hrSelectClassName}><option value="all">Toutes les devises sources</option>{[...new Set(timeMoneySources(data.entries).map(source=>source.currency_code).filter((code):code is string=>Boolean(code)))].sort().map(code=><option key={code} value={code}>{code}</option>)}</select>
          <select aria-label="Statut de valorisation" value={value.valuation} onChange={event=>onChange({...value,valuation:event.target.value})} className={hrSelectClassName}><option value="all">Toutes les valorisations</option><option value="COMPLETE">Complète</option><option value="PARTIAL">Partielle</option><option value="UNAVAILABLE">Non valorisable</option><option value="REPORTING_NOT_CONFIGURED">Reporting non configuré</option></select>
          <select aria-label="Couverture des coûts" value={value.coverage} onChange={event=>onChange({...value,coverage:event.target.value})} className={hrSelectClassName}><option value="all">Toutes les couvertures</option><option value="complete">Complète</option><option value="incomplete">Incomplète</option></select>
          <label className="block text-xs">Devise de reporting<input readOnly value={data.moneyContext.reporting_currency??'Non configurée'} className={hrInputClassName} aria-label="Devise de reporting"/></label>
          </P6FilterBar>
  );
}

function timeGroupStatusLabel(status: string | null | undefined, english: boolean) {
  if (status === 'mixed') return english ? 'Mixed statuses' : 'Statuts mixtes';
  if (status === 'archived' && english) return 'Archived';
  return statusLabel(status);
}

function timeGroupStatus(summary: ProjectSummary) {
  const statuses = new Set(summary.detailRows.map(row => {
    if (isArchived(row)) return 'archived';
    const status = row.validation_manager_status || row.status;
    return status === 'manager_approved' || status === 'hr_approved' ? 'approved' : status;
  }));
  const [status] = statuses;
  return statuses.size > 1 ? 'mixed' : status;
}

function ProjectCard({
  summary,
  onView,
  onEdit,
  onArchive,
  onRestore,
}: {
  summary: ProjectSummary;
  onView: () => void;
  onEdit?: () => void;
  onArchive?: () => void;
  onRestore?: () => void;
}) {
  const totals = projectTotals(summary);
  const canRestore = resourceTimeCanRestore(summary.detailRows);
  const english = useP6SelectorLanguage() === 'EN';
  const status = timeGroupStatus(summary);
  return (
    <article
      className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:bg-indigo-50/25 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-indigo-900/20"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-slate-950 dark:text-slate-100">
            <button type="button" className="text-left hover:underline" onClick={onView}>{summary.project_number} · {summary.project_designation}</button>
          </h3>
          <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-300">
            {summary.timeResourcesCount??"Non renseigné"} ressource(s) Temps · {summary.resourcesCount??"Non disponible"} liée(s) ·{" "}
            {formatDate(summary.firstDate)} → {formatDate(summary.lastDate)}
          </p>
        </div>
        <div onClick={(event) => event.stopPropagation()}>
          <HrActionMenu
            labels={{
              view: "Voir le projet",
              edit: "Modifier les pointages",
              archive: "Archiver les pointages",
              restore: "Réactiver les pointages",
            }}
            onView={onView}
            onEdit={onEdit}
            onArchive={onArchive}
            onRestore={onRestore}
            canRestore={canRestore}
          />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
          Total {formatHours(totals.hours)}
        </span>
        <span
          className={`rounded-full px-3 py-1.5 text-xs font-semibold ${totals.missingCosts ? "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"}`}
        >
          <TimeMoneyValue entries={summary.detailRows}/>
        </span>
        <HrStatusBadge
          status={status}
          label={timeGroupStatusLabel(status, english)}
        />
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <HrInfo label="AVV" value={formatHours(totals.avv)} accent="amber" />
        <HrInfo
          label="Management"
          value={formatHours(totals.management)}
          accent="indigo"
        />
        <HrInfo
          label="Production"
          value={formatHours(totals.production)}
          accent="emerald"
        />
        <HrInfo
          label="Reprise"
          value={formatHours(totals.rework)}
          accent="rose"
        />
        <HrInfo
          label="Formation"
          value={formatHours(totals.training)}
          accent="sky"
        />
        <HrInfo
          label="Intercontrat"
          value={formatHours(totals.intercontract)}
          accent="slate"
        />
        <HrInfo
          label="Achats"
          value={<TimeMoneyValue entries={summary.detailRows} kind="purchase"/>}
          accent="indigo"
        />
        <HrInfo
          label="Frais"
          value={<TimeMoneyValue entries={summary.detailRows} kind="expense"/>}
          accent="amber"
        />
      </div>
    </article>
  );
}

function ProjectsTable({summaries,onView,onEdit,onArchive,onRestore}:{summaries:ProjectSummary[];onView:(summary:ProjectSummary)=>void;onEdit?:(summary:ProjectSummary)=>void;onArchive?:(summary:ProjectSummary)=>void;onRestore?:(summary:ProjectSummary)=>void}){
 const english=useP6SelectorLanguage()==='EN';
 const money=useTimeMoney();
 const rows=summaries.map(summary=>({...summary,totals:projectTotals(summary),valuation:valueTimeScope(summary.detailRows,money)}));
 return <ResourceDataTable label="Pointages consolidés par projet" rows={rows} contextKey="rh-time-projects" onSelect={onView} minWidthClassName="min-w-[1250px]" columns={[
 {key:'project',label:'Projet',value:row=>row.project_designation,filter:{kind:'text'}},
 {key:'code',label:'Code',value:row=>row.project_number,filter:{kind:'text'}},
 {key:'resourcesTime',label:'Ressources Temps',value:row=>row.timeResourcesCount,filter:{kind:'number'}},
 {key:'resources',label:'Ressources liées',value:row=>row.resourcesCount,filter:{kind:'number'}},
 {key:'avv',label:'AVV (h)',value:row=>row.totals.avv,render:row=>formatHours(row.totals.avv),filter:{kind:'number'}},
{key:'management',label:'Management (h)',value:row=>row.totals.management,render:row=>formatHours(row.totals.management),filter:{kind:'number'}},
{key:'production',label:'Production (h)',value:row=>row.totals.production,render:row=>formatHours(row.totals.production),filter:{kind:'number'}},
{key:'rework',label:'Reprise (h)',value:row=>row.totals.rework,render:row=>formatHours(row.totals.rework),filter:{kind:'number'}},
{key:'training',label:'Formation (h)',value:row=>row.totals.training,render:row=>formatHours(row.totals.training),filter:{kind:'number'}},
{key:'intercontract',label:'Intercontrat (h)',value:row=>row.totals.intercontract,render:row=>formatHours(row.totals.intercontract),filter:{kind:'number'}},
 {key:'purchase',label:'Achats valorisés'+(money.reporting_currency?' ('+money.reporting_currency+')':''),value:row=>timeMoneyNumeric(valueTimeScope(row.detailRows,money,'purchase').total_amount),render:row=><TimeMoneyValue entries={row.detailRows} kind="purchase"/>,secondary:true,cellClassName:'text-right tabular-nums',badge:false},
 {key:'expense',label:'Frais valorisés'+(money.reporting_currency?' ('+money.reporting_currency+')':''),value:row=>timeMoneyNumeric(valueTimeScope(row.detailRows,money,'expense').total_amount),render:row=><TimeMoneyValue entries={row.detailRows} kind="expense"/>,secondary:true,cellClassName:'text-right tabular-nums',badge:false},
 {key:'total',label:'Total saisi (h)',value:row=>row.totals.hours,render:row=>formatHours(row.totals.hours),filter:{kind:'number'}},
 {key:'cost',label:'Coût valorisé'+(money.reporting_currency?' ('+money.reporting_currency+')':''),value:row=>timeMoneyNumeric(row.valuation.total_amount),render:row=><TimeMoneyValue entries={row.detailRows}/>,filter:{kind:'number'},cellClassName:'min-w-[160px] whitespace-nowrap text-right tabular-nums',badge:false},
 {key:'reporting-currency',label:'Devise de reporting',value:()=>money.reporting_currency,secondary:true},
 {key:'valuation-coverage',label:'Couverture valorisation (%)',value:row=>row.valuation.coverage===null?null:row.valuation.coverage*100,secondary:true,filter:{kind:'number'},badge:false},
 {key:'status',label:'Validation',value:row=>timeGroupStatusLabel(timeGroupStatus(row),english),render:row=>{const status=timeGroupStatus(row);return <HrStatusBadge status={status} label={timeGroupStatusLabel(status,english)}/>;}}
 ]}
 actions={row=><HrActionMenu labels={{view:'Voir le détail',edit:'Modifier les pointages',archive:'Archiver les pointages',restore:'Réactiver les pointages'}} onView={()=>onView(row)} onEdit={onEdit?()=>onEdit(row):undefined} onArchive={onArchive&&resourceTimeCanArchive(row.organization_id,row.detailRows)?()=>onArchive(row):undefined} onRestore={onRestore?()=>onRestore(row):undefined} canRestore={resourceTimeCanRestore(row.detailRows)}/>}
 renderCard={row=><ProjectCard summary={row} onView={()=>onView(row)} onEdit={onEdit?()=>onEdit(row):undefined} onArchive={onArchive&&resourceTimeCanArchive(row.organization_id,row.detailRows)?()=>onArchive(row):undefined} onRestore={onRestore?()=>onRestore(row):undefined}/>}
 legend="Ressources Temps : personnes ayant pointé. Ressources liées : pool historique du projet."
 />;
}

function ProjectDrawer({
  summary,
  data,
  mode,
  projectHref,
  availabilityScope,
  onClose,
  onSaved,
}: {
  summary: ProjectSummary;
  data: TimeData;
  mode: DrawerMode;
  projectHref?:string|null;
  availabilityScope:ResourceTimeAvailabilityScope;
  onClose: () => void;
  onSaved: () => void;
}) {
  const capabilities=useResourceCapabilities();
  const english=useP6SelectorLanguage()==='EN';
  const locale=english?'en':'fr';
  const currencyListId=useId();
  const [detailSearch,setDetailSearch]=useState("");
  const [year, setYear] = useState("all");
  const [month, setMonth] = useState("all");
  const [week, setWeek] = useState("all");
  const [resource, setResource] = useState("all");
  const [dateResetKey,setDateResetKey]=useState(0);
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");
  const [draftRows, setDraftRows] = useState<Record<string, TimeEntry>>(() =>
    Object.fromEntries(summary.detailRows.map((row) => [row.id, { ...row }])),
  );
  const [saving, setSaving] = useState(false);
  const [validatingId, setValidatingId] = useState<string | null>(null);
  const dirty=summary.detailRows.some(row=>draftRows[row.id]&&JSON.stringify(draftRows[row.id])!==JSON.stringify(row));
  const {canDiscard,confirmation:discardConfirmation}=useP6CanonicalDirtyGuard(dirty,saving);
  const closeDrawer=()=>{if(!saving)void canDiscard().then(allowed=>{if(allowed)onClose();});};
  const [rejectingRow, setRejectingRow] = useState<TimeEntry | null>(null);
  const [rejectionComment, setRejectionComment] = useState("");
  const [transfer,setTransfer]=useState<{row:TimeEntry;projectId:string;reason:string;self:boolean}|null>(null);
  const [transitionError,setTransitionError]=useState<string|null>(null);
  const [history,setHistory]=useState<{row:TimeEntry;events:TimeDecisionHistoryRow[]|null;error?:string}|null>(null);
  const transferProjects=transfer?data.projects.filter((project):project is Project&{id:string}=>
    Boolean(project.id)&&project.id!==transfer.row.canonical_project_id&&!resourceTimeProjectClosed(project)):[];
  const projectLink=mode==='view'&&projectHref&&!rejectingRow&&validatingId===null
   ? <Link className={goldenSecondaryButtonClassName} href={projectHref} prefetch={false}>{english?'Open source project':'Ouvrir le projet source'}</Link> : null;
  const availability = availabilityRows(summary,data,availabilityScope);
  const rows = [
    ...summary.detailRows.map((row) => draftRows[row.id] || row),
    ...availability,
  ];
  const years = unique(
    rows.map((row) =>
      row.activity_date
        ? String(dateAtNoon(row.activity_date).getFullYear())
        : null,
    ),
  );
  const months = unique(
    rows
      .filter(
        (row) =>
          year === "all" ||
          String(dateAtNoon(row.activity_date).getFullYear()) === year,
      )
      .map((row) => getFrenchMonth(row.activity_date)),
  );
  const weeks = unique(
    rows
      .filter(
        (row) =>
          (year === "all" ||
            String(dateAtNoon(row.activity_date).getFullYear()) === year) &&
          (month === "all" || getFrenchMonth(row.activity_date) === month),
      )
      .map((row) => getWeekNumber(row.activity_date)),
  );
  const resources = unique(rows.map((row) => row.full_name));
  const filtered = rows
    .filter(
      (row) =>
        (year === "all" ||
          String(dateAtNoon(row.activity_date).getFullYear()) === year) &&
        (month === "all" || getFrenchMonth(row.activity_date) === month) &&
        (week === "all" || getWeekNumber(row.activity_date) === week) &&
        (resource === "all" || row.full_name === resource) &&
        (!dateStart || row.activity_date >= dateStart) &&
        (!dateEnd || row.activity_date <= dateEnd) &&
        (!detailSearch.trim() || [row.full_name,formatDate(row.activity_date),getDayName(row.activity_date),statusLabel(row.validation_manager_status||row.status),row.comments??""].join(" ").toLocaleLowerCase("fr").includes(detailSearch.trim().toLocaleLowerCase("fr"))) &&
        (row.is_availability_row ||
          getHours(row) > 0 ||
          Number(row.purchase_cost || 0) > 0 ||
          Number(row.expense_cost || 0) > 0),
    )
    .sort(
      (a, b) =>
        a.full_name.localeCompare(b.full_name, "fr") ||
        a.activity_date.localeCompare(b.activity_date),
    );
  const hasDetailFilters =
    Boolean(detailSearch.trim()) ||
    year !== "all" ||
    month !== "all" ||
    week !== "all" ||
    resource !== "all" ||
    Boolean(dateStart) ||
    Boolean(dateEnd);
  const totals = filtered.reduce(
    (acc, row) => {
      if (!row.is_availability_row) {
        acc.avv += Number(row.avv_hours || 0);
        acc.management += Number(row.management_hours || 0);
        acc.production += Number(row.production_hours || 0);
        acc.rework += Number(row.rework_hours || 0);
        acc.training += Number(row.training_hours || 0);
        acc.intercontract += Number(row.intercontract_hours || 0);
        acc.avvCost += rubricCost(row, "avv_cost", "avv_hours");
        acc.managementCost += rubricCost(
          row,
          "management_cost",
          "management_hours",
        );
        acc.productionCost += rubricCost(
          row,
          "production_cost",
          "production_hours",
        );
        acc.reworkCost += rubricCost(row, "rework_cost", "rework_hours");
        acc.trainingCost += rubricCost(row, "training_cost", "training_hours");
        acc.intercontractCost += rubricCost(
          row,
          "intercontract_cost",
          "intercontract_hours",
        );
        acc.purchase += Number(row.purchase_cost || 0);
        acc.expense += Number(row.expense_cost || 0);
        acc.hours += getHours(row);
        acc.cost += getCost(row);
      }
      return acc;
    },
    {
      avv: 0,
      management: 0,
      production: 0,
      rework: 0,
      training: 0,
      intercontract: 0,
      avvCost: 0,
      managementCost: 0,
      productionCost: 0,
      reworkCost: 0,
      trainingCost: 0,
      intercontractCost: 0,
      purchase: 0,
      expense: 0,
      hours: 0,
      cost: 0,
    },
  );
  function update(id: string, field: TimeEditField, value: string) {
    setDraftRows((current) => ({
      ...current,
      [id]: { ...current[id], [field]: value },
    }));
  }
  async function openTimeHistory(row:TimeEntry) {
    setHistory({row,events:null});
    try {
      const events=await readTimeDecisionHistory(data.organization.id,row.id);
      setHistory(current=>current?.row.id===row.id?{row,events}:current);
    } catch(error) {
      const message=error instanceof Error?error.message:'L’historique de ce pointage est indisponible.';
      setHistory(current=>current?.row.id===row.id?{row,events:null,error:message}:current);
    }
  }
  async function transferTimeEntry() {
    if(!transfer||!transfer.projectId||validatingId!==null||!data.decisionScopeAvailable) return;
    setValidatingId(transfer.row.id);
    setTransitionError(null);
    try {
      if(transfer.self) await correctOwnRejectedTimeProject(data.organization.id,data.selfEmployeeId,transfer.row,transfer.projectId);
      else await decideTimeEntries(data.organization.id,[transfer.row],'reassigned',transfer.reason,transfer.projectId);
      setTransfer(null);
      onSaved();
    } catch(error) {
      setTransitionError(error instanceof Error?error.message:'La réaffectation reste à confirmer.');
    } finally {
      setValidatingId(null);
    }
  }
  function openProjectTransfer(row:TimeEntry,self:boolean) {
    setRejectingRow(null);
    setTransitionError(null);
    setTransfer({row,projectId:'',reason:'',self});
  }
  async function updateLineValidation(
    row: TimeEntry,
    status: "approved" | "rejected",
    comment?: string,
  ) {
    setValidatingId(row.id);
    try {
      if(!capabilities.canWrite||!capabilities.canValidate||!data.decisionScopeAvailable) {
        throw Error('Autorisation de validation requise.');
      }
      await decideTimeEntries(data.organization.id,resourceTimeDecisionRows([row],status,data.selfEmployeeId),status,comment);
      setDraftRows(current=>({...current,[row.id]:{...current[row.id],status,validation_manager_status:status}}));
      setRejectingRow(null);
      setRejectionComment("");
    } catch(error) {
      alert(error instanceof Error?error.message:'Décision non confirmée. Relisez le pointage avant de réessayer.');
    } finally {
      onSaved();
      setValidatingId(null);
    }
  }
  async function save() {
    setSaving(true);
    try {
      const commands:TimeSaveCommand[]=[];
      for (const row of summary.detailRows) {
        if(['approved','manager_approved','hr_approved'].includes(row.validation_manager_status??row.status??''))continue;
        const draft = draftRows[row.id];
        if(!draft||JSON.stringify(draft)===JSON.stringify(row))continue;
        const rate = getRate(draft);
        const payload = {
          avv_hours: Number(draft.avv_hours || 0),
          management_hours: Number(draft.management_hours || 0),
          production_hours: Number(draft.production_hours || 0),
          rework_hours: Number(draft.rework_hours || 0),
          training_hours: Number(draft.training_hours || 0),
          intercontract_hours: Number(draft.intercontract_hours || 0),
          purchase_cost: Number(draft.purchase_cost || 0),
          expense_cost: Number(draft.expense_cost || 0),
          purchase_currency: draft.purchase_currency||null,
          expense_currency: draft.expense_currency||null,
          comments: draft.comments || null,
          loaded_hourly_rate: Number.isFinite(rate)?rate:null,
          total_hours: getHours(draft),
          avv_cost: Number.isFinite(rate) ? Number(draft.avv_hours || 0) * rate : null,
          management_cost: Number.isFinite(rate)
            ? Number(draft.management_hours || 0) * rate
            : null,
          production_cost: Number.isFinite(rate)
            ? Number(draft.production_hours || 0) * rate
            : null,
          rework_cost: Number.isFinite(rate) ? Number(draft.rework_hours || 0) * rate : null,
          training_cost: Number.isFinite(rate) ? Number(draft.training_hours || 0) * rate : null,
          intercontract_cost: Number.isFinite(rate)
            ? Number(draft.intercontract_hours || 0) * rate
            : null,
          total_cost: Number.isFinite(rate)
            ? getCost({ ...draft, loaded_hourly_rate: rate })
            : null,
        };
        commands.push({id:row.id,expected_updated_at:row.updated_at??null,values:payload});
      }
      await saveTimeEntries(data.organization.id,commands);
      onSaved();
      onClose();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Impossible d’enregistrer les modifications.",
      );
    } finally {
      setSaving(false);
    }
  }
  const numberInput = (row: TimeEntry, field: EditableTimeNumber, disabled = false) =>
    mode === "edit" && capabilities.canWrite && !row.is_availability_row && !['approved','manager_approved','hr_approved'].includes(row.validation_manager_status??row.status??'') ? (
      <input
        type="number"
        step="0.25"
        value={row[field] ?? 0}
        onChange={(event) => update(row.id, field, event.target.value)}
        disabled={disabled}
        className={`${hrInputClassName} w-20 text-right disabled:bg-slate-100 disabled:text-slate-400`}
      />
    ) : (
      formatHours(row[field])
    );
  return (
    <P6Drawer title={(mode==='edit'?(english?'Edit time entries':'Modifier les pointages'):(english?'Time entry details':'Détail des pointages'))+' · '+summary.project_number} subtitle={summary.project_designation} onClose={closeDrawer} actions={projectLink} size="xl" expandable>
        {discardConfirmation}
        <div className="space-y-5 p-5"><datalist id={currencyListId}>{p6CurrencyOptions('').map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</datalist>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <HrInfo
              label={english?'Project code':'N° projet'}
              value={summary.project_number}
              accent="indigo"
            />
            <HrInfo
              label={english?'Name':'Désignation'}
              value={summary.project_designation}
              accent="sky"
            />
            <HrInfo
              label={english?'Start':'Début'}
              value={formatP6Date(summary.project_start_date,{locale})}
              accent="emerald"
            />
            <HrInfo
              label={english?'End':'Fin'}
              value={formatP6Date(summary.project_end_date,{locale})}
              accent="amber"
            />
            <HrInfo
              label={english?'Status':'Statut'}
              value={statusLabel(summary.projectStatus)}
              accent="rose"
            />
          </div>
          <P6FilterBar title="Périmètre d’analyse" search={detailSearch} onSearch={setDetailSearch} resultCount={filtered.length} totalCount={rows.length} active={hasDetailFilters} onReset={()=>{
            setDetailSearch("");setYear("all");setMonth("all");setWeek("all");setResource("all");setDateStart("");setDateEnd("");setDateResetKey(current=>current+1);
          }}>
              <select
                aria-label="Année"
                value={year}
                onChange={(event) => {
                  setYear(event.target.value);
                  setMonth("all");
                  setWeek("all");
                }}
                className={hrSelectClassName}
              >
                <option value="all">Toutes les années</option>
                {years.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
              <select
                aria-label="Mois"
                value={month}
                onChange={(event) => {
                  setMonth(event.target.value);
                  setWeek("all");
                }}
                className={hrSelectClassName}
              >
                <option value="all">Tous les mois</option>
                {months.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
              <select
                aria-label="Semaine"
                value={week}
                onChange={(event) => setWeek(event.target.value)}
                className={hrSelectClassName}
              >
                <option value="all">Toutes les semaines</option>
                {weeks.map((value) => (
                  <option key={value} value={value}>
                    Semaine {value}
                  </option>
                ))}
              </select>
              <label className="block min-w-0 text-xs font-medium text-slate-700 dark:text-slate-200"><span className="mb-1 block">Du</span><P6DateInput aria-label="Date de début du périmètre Temps" resetKey={dateResetKey}

                value={dateStart}
                onValueChange={value=> setDateStart(value)}
                title="Date de début"
                className={hrInputClassName}
              /></label>
              <label className="block min-w-0 text-xs font-medium text-slate-700 dark:text-slate-200"><span className="mb-1 block">Au</span><P6DateInput aria-label="Date de fin du périmètre Temps" resetKey={dateResetKey}

                value={dateEnd}
                onValueChange={value=> setDateEnd(value)}
                title="Date de fin"
                className={hrInputClassName}
              /></label>
              <select
                aria-label="Ressource"
                value={resource}
                onChange={(event) => setResource(event.target.value)}
                className={hrSelectClassName}
              >
                <option value="all">Toutes les ressources</option>
                {resources.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
          </P6FilterBar>
          <div className="max-h-[360px] overflow-auto rounded-2xl border border-slate-200 dark:border-slate-700">
            <ResourceDataTable label="Journées, rubriques et validation" rows={filtered} columns={[{key:'field-0',label:"Équipe",value:row=>row.full_name,render:row=>{return <>
                        {row.full_name}
                      </>;} },
{key:'field-1',label:"Coût horaire",value:row=>Number.isFinite(getRate(row))?getRate(row):null,render:row=>{const rate=getRate(row);const absence=Boolean(row.is_availability_row);return <>
                        {Number.isFinite(rate)
                          ? formatCurrency(rate,row.cost_currency)
                          : absence
                            ? "—"
                            : "Coût manquant"}
                      </>;} },
{key:'field-2',label:"Jour",value:row=>getDayName(row.activity_date),render:row=>{return <>
                        {getDayName(row.activity_date)}
                      </>;} },
{key:'field-3',label:"Date",value:row=>row.activity_date,render:row=>{return <>
                        {formatDate(row.activity_date)}
                      </>;} },
{key:'field-4',label:"Semaine",value:row=>getWeekNumber(row.activity_date),render:row=>{return <>
                        S{getWeekNumber(row.activity_date)}
                      </>;} },
{key:'field-5',label:"Absence / férié",value:row=>row.absence_label??null,render:row=>{return <>
                        {row.absence_label || "—"}
                      </>;} },
{key:'field-6',label:"Absence (h)",value:row=>row.absence_hours??null,render:row=>{return <>
                        {formatHours(row.absence_hours || 0)}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-7',label:"AVV (h)",value:row=>row.avv_hours??null,render:row=>{const isIc=summary.activity_type==='intercontract'||summary.project_number.startsWith("IC-");return <>
                        {numberInput(row, "avv_hours", isIc)}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-8',label:"Management (h)",value:row=>row.management_hours??null,render:row=>{const isIc=summary.activity_type==='intercontract'||summary.project_number.startsWith("IC-");return <>
                        {numberInput(row, "management_hours", isIc)}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-9',label:"Production (h)",value:row=>row.production_hours??null,render:row=>{const isIc=summary.activity_type==='intercontract'||summary.project_number.startsWith("IC-");return <>
                        {numberInput(row, "production_hours", isIc)}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-10',label:"Reprise (h)",value:row=>row.rework_hours??null,render:row=>{const isIc=summary.activity_type==='intercontract'||summary.project_number.startsWith("IC-");return <>
                        {numberInput(row, "rework_hours", isIc)}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-11',label:"Formation (h)",value:row=>row.training_hours??null,render:row=>{const isIc=summary.activity_type==='intercontract'||summary.project_number.startsWith("IC-");return <>
                        {numberInput(row, "training_hours", isIc)}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-12',label:"Intercontrat (h)",value:row=>row.intercontract_hours??null,render:row=>{const isIc=summary.activity_type==='intercontract'||summary.project_number.startsWith("IC-");return <>
                        {numberInput(row, "intercontract_hours", !isIc)}
                      </>;} ,secondary:mode!=='edit'},
{key:'source-currency',label:'Devise coût',value:row=>row.cost_currency??null},
{key:'purchase-currency',label:'Devise achats',value:row=>row.purchase_currency??null,render:row=>mode==='edit'&&capabilities.canWrite&&!row.is_availability_row&&row.validation_manager_status!=='approved'?<input aria-label={'Devise achats '+row.activity_date} list={currencyListId} maxLength={3} pattern="[A-Z]{3}" value={row.purchase_currency??''} onChange={event=>update(row.id,'purchase_currency',event.target.value.toUpperCase())} className={hrInputClassName+' w-24'} placeholder="Non renseignée"/>:row.purchase_currency||'Non renseignée'},
{key:'expense-currency',label:'Devise frais',value:row=>row.expense_currency??null,render:row=>mode==='edit'&&capabilities.canWrite&&!row.is_availability_row&&row.validation_manager_status!=='approved'?<input aria-label={'Devise frais '+row.activity_date} list={currencyListId} maxLength={3} pattern="[A-Z]{3}" value={row.expense_currency??''} onChange={event=>update(row.id,'expense_currency',event.target.value.toUpperCase())} className={hrInputClassName+' w-24'} placeholder="Non renseignée"/>:row.expense_currency||'Non renseignée'},
{key:'field-13',label:"AVV · coût",value:row=>rubricCost(row,"avv_cost","avv_hours"),render:row=>{return <>
                        {formatCurrency(rubricCost(row, "avv_cost", "avv_hours"),row.cost_currency)}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-14',label:"Management · coût",value:row=>rubricCost(row,"management_cost","management_hours"),render:row=>{return <>
                        {formatCurrency(rubricCost(
                            row,
                            "management_cost",
                            "management_hours",
                          ),row.cost_currency)}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-15',label:"Production · coût",value:row=>rubricCost(row,"production_cost","production_hours"),render:row=>{return <>
                        {formatCurrency(rubricCost(
                            row,
                            "production_cost",
                            "production_hours",
                          ),row.cost_currency)}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-16',label:"Reprise · coût",value:row=>rubricCost(row,"rework_cost","rework_hours"),render:row=>{return <>
                        {formatCurrency(rubricCost(row, "rework_cost", "rework_hours"),row.cost_currency)}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-17',label:"Formation · coût",value:row=>rubricCost(row,"training_cost","training_hours"),render:row=>{return <>
                        {formatCurrency(rubricCost(row, "training_cost", "training_hours"),row.cost_currency)}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-18',label:"Intercontrat · coût",value:row=>rubricCost(row,"intercontract_cost","intercontract_hours"),render:row=>{return <>
                        {formatCurrency(rubricCost(
                            row,
                            "intercontract_cost",
                            "intercontract_hours",
                          ),row.cost_currency)}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-19',label:"Achat",value:row=>row.purchase_cost??null,render:row=>{const absence=Boolean(row.is_availability_row);return <>
                        {mode === "edit" && capabilities.canWrite && !absence && !['approved','manager_approved','hr_approved'].includes(row.validation_manager_status??row.status??'') ? (
                          <input
                            type="number"
                            value={row.purchase_cost || 0}
                            onChange={(event) =>
                              update(
                                row.id,
                                "purchase_cost",
                                event.target.value,
                              )
                            }
                            className={`${hrInputClassName} w-24 text-right`}
                          />
                        ) : (
                          formatCurrency(row.purchase_cost,row.purchase_currency)
                        )}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-20',label:"Frais",value:row=>row.expense_cost??null,render:row=>{const absence=Boolean(row.is_availability_row);return <>
                        {mode === "edit" && capabilities.canWrite && !absence && !['approved','manager_approved','hr_approved'].includes(row.validation_manager_status??row.status??'') ? (
                          <input
                            type="number"
                            value={row.expense_cost || 0}
                            onChange={(event) =>
                              update(row.id, "expense_cost", event.target.value)
                            }
                            className={`${hrInputClassName} w-24 text-right`}
                          />
                        ) : (
                          formatCurrency(row.expense_cost,row.expense_currency)
                        )}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-21',label:"Total pointage (h)",value:row=>row.is_availability_row?null:getHours(row),render:row=>{const absence=Boolean(row.is_availability_row);return <>
                        {formatHours(absence ? 0 : getHours(row))}
                      </>;} },
{key:'field-22',label:"Total coûts",value:row=>row.is_availability_row?null:getCost(row),render:row=>{const rate=getRate(row);const absence=Boolean(row.is_availability_row);return <>
                        {absence
                          ? "—"
                          : getHours(row) > 0 && !Number.isFinite(rate)
                            ? "Coût manquant"
                            : <TimeMoneyValue entries={[row]}/>}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-23',label:"Commentaires",value:row=>row.comments||row.description||null,render:row=>{const absence=Boolean(row.is_availability_row);return <>
                        {mode === "edit" && capabilities.canWrite && !absence && !['approved','manager_approved','hr_approved'].includes(row.validation_manager_status??row.status??'') ? (
                          <input
                            value={row.comments || ""}
                            onChange={(event) =>
                              update(row.id, "comments", event.target.value)
                            }
                            className={`${hrInputClassName} w-64`}
                          />
                        ) : (
                          row.comments || row.description || "—"
                        )}
                      </>;} ,secondary:mode!=='edit'},
{key:'field-24',label:"Validation",value:row=>row.is_availability_row?'Non applicable':statusLabel(row.validation_manager_status||row.status),render:row=>{const absence=Boolean(row.is_availability_row);const decisionAllowed=capabilities.canWrite&&capabilities.canValidate&&data.decisionScopeAvailable;return <>
                        {absence ? (
                          <span className="text-xs font-bold text-slate-400">
                            Non applicable
                          </span>
                        ) : ["approved", "manager_approved"].includes(
                            String(
                              row.validation_manager_status || row.status,
                            ),
                          ) ? (
                          <HrStatusBadge status="approved" label="Validé" />
                        ) : resourceTimeIsSubmitted(row) ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <P6Button
                              variant="success"
                              disabled={validatingId!==null||!decisionAllowed||!resourceTimeDecisionRows([row],'approved',data.selfEmployeeId).length}
                              disabledReason={row.activity_date>new Date().toISOString().slice(0,10)?'Une date future ne peut pas être approuvée.':row.employee_id===data.selfEmployeeId?'Validation indépendante requise pour vos propres saisies.':'Autorisation de validation et pointage à jour requis.'}
                              onClick={() =>
                                void updateLineValidation(row, "approved")
                              }
                            >
                              Valider
                            </P6Button>
                            <P6Button
                              variant="danger"
                              disabled={validatingId!==null||!decisionAllowed||!resourceTimeDecisionRows([row],'rejected',data.selfEmployeeId).length}
                              disabledReason={row.employee_id===data.selfEmployeeId?'Validation indépendante requise pour vos propres saisies.':'Autorisation de validation et pointage à jour requis.'}
                              onClick={() => {
                                setTransfer(null);
                                setRejectingRow(row);
                                setRejectionComment(
                                  row.manager_rejection_reason ||
                                    row.validation_manager_comment ||
                                    "",
                                );
                              }}
                            >
                              Refuser
                            </P6Button>
                            {decisionAllowed&&row.canonical_project_id&&row.employee_id!==data.selfEmployeeId&&<P6Button
                              disabled={validatingId!==null} onClick={()=>openProjectTransfer(row,false)}>{english?'Reassign':'Réaffecter'}</P6Button>}
                          </div>
                        ) : <HrStatusBadge status={isArchived(row)?'archived':row.validation_manager_status||row.status} label={statusLabel(isArchived(row)?'archived':row.validation_manager_status||row.status)}/>}
                        {!absence&&!row.archived_at&&row.validation_manager_status==='rejected'&&row.canonical_project_id&&<div className="mt-2 flex gap-2">
                          {row.employee_id===data.selfEmployeeId&&capabilities.canWrite&&<P6Button disabled={validatingId!==null}
                            onClick={()=>openProjectTransfer(row,true)}>{english?'Correct project':'Corriger le projet'}</P6Button>}
                          {row.employee_id!==data.selfEmployeeId&&decisionAllowed&&<P6Button disabled={validatingId!==null}
                            onClick={()=>openProjectTransfer(row,false)}>{english?'Reassign':'Réaffecter'}</P6Button>}
                        </div>}
                        {!absence&&(row.employee_id===data.selfEmployeeId||decisionAllowed)&&<P6Button
                          onClick={()=>void openTimeHistory(row)}>{english?'History':'Historique'}</P6Button>}
                      </>;} }]} contextKey="rh-time-day-detail" minWidthClassName="min-w-[1900px]" stickyActions legend="Les valeurs approuvées sont immuables. Les indisponibilités sont des projections minimales sans motif privé."/><details className="mt-4 rounded-lg border p-3 text-xs"><summary className="cursor-pointer font-medium">Totaux du périmètre · {formatHours(totals.hours)}</summary><dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[['AVV',formatHours(totals.avv)],['Management',formatHours(totals.management)],['Production',formatHours(totals.production)],['Reprise',formatHours(totals.rework)],['Formation',formatHours(totals.training)],['Intercontrat',formatHours(totals.intercontract)],['AVV · coût',<TimeMoneyValue key="avv" entries={filtered} kind="avv"/>],['Management · coût',<TimeMoneyValue key="management" entries={filtered} kind="management"/>],['Production · coût',<TimeMoneyValue key="production" entries={filtered} kind="production"/>],['Reprise · coût',<TimeMoneyValue key="rework" entries={filtered} kind="rework"/>],['Formation · coût',<TimeMoneyValue key="training" entries={filtered} kind="training"/>],['Intercontrat · coût',<TimeMoneyValue key="intercontract" entries={filtered} kind="intercontract"/>],['Achats',<TimeMoneyValue key="purchase" entries={filtered} kind="purchase"/>],['Frais',<TimeMoneyValue key="expense" entries={filtered} kind="expense"/>],['Heures saisies',formatHours(totals.hours)],['Coûts de référence',<TimeMoneyValue key="total" entries={filtered} kind="total"/>]].map(([label,value])=><div key={String(label)}><dt className="text-slate-500">{label}</dt><dd className="font-medium">{value}</dd></div>)}</dl></details>
          </div>
          {mode === "edit" && (
            <P6FormFooter onCancel={closeDrawer} onSave={()=>void save()} busy={saving} disabled={!capabilities.canWrite||!dirty} saveLabel="Enregistrer les modifications" disabledReason={!dirty?'Aucune modification à enregistrer.':'Autorisation d’écriture Ressources requise.'}/>
          )}
          {transfer&&<section aria-label={english?'Change source project':'Changer le projet d’imputation'} className="space-y-3 rounded-lg border p-4">
            <h3 className="text-sm font-semibold">{transfer.self?(english?'Correct rejected entry':'Corriger le pointage refusé'):(english?'Reassign without approving':'Réaffecter sans approuver')}</h3>
            <label className="block text-sm">{english?'Target project':'Projet de destination'}
              <select className={hrInputClassName+' mt-1'} value={transfer.projectId} disabled={validatingId!==null}
                onChange={event=>setTransfer({...transfer,projectId:event.target.value})}>
                <option value="">{english?'Select a project':'Sélectionner un projet'}</option>
                {transferProjects.map(project=><option key={project.id} value={project.id}>{project.code} · {project.name}</option>)}
              </select>
            </label>
            {!transfer.self&&<label className="block text-sm">{english?'Reassignment reason':'Motif de réaffectation'}
              <textarea className={hrInputClassName+' mt-1 min-h-24 w-full'} value={transfer.reason} maxLength={2000} disabled={validatingId!==null}
                onChange={event=>setTransfer({...transfer,reason:event.target.value})}/>
            </label>}
            {transitionError&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{transitionError}</p>}
            <div className="flex flex-wrap gap-2">
              <P6Button disabled={validatingId!==null} onClick={()=>setTransfer(null)}>{english?'Cancel':'Annuler'}</P6Button>
              <P6Button disabled={!transfer.projectId||(!transfer.self&&!transfer.reason.trim())||validatingId!==null}
                onClick={()=>void transferTimeEntry()}>{transfer.self?(english?'Save correction':'Enregistrer la correction'):(english?'Confirm reassignment':'Confirmer la réaffectation')}</P6Button>
            </div>
          </section>}
          {history&&<section aria-label={english?'Time entry history':'Historique du pointage'} className="space-y-2 rounded-lg border p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">{english?'Time entry history':'Historique du pointage'} · {formatDate(history.row.activity_date)}</h3>
              <P6Button onClick={()=>setHistory(null)}>{english?'Close history':'Fermer l’historique'}</P6Button>
            </div>
            {history.error?<p role="alert">{history.error}</p>:history.events===null?<p role="status">{english?'Loading history…':'Chargement de l’historique…'}</p>:!history.events.length?
              <p>{english?'No event available in your scope.':'Aucun événement disponible dans votre périmètre.'}</p>:<ol className="space-y-2">
                {history.events.map(event=>{
                  const projectLabel=(id:string|null)=>id?(data.projects.find(project=>project.id===id)?.code??id):'—';
                  const amount=(value:number|null,currency:string|null)=>value===null||!currency?'—':`${formatP6Number(value,{locale})} ${currency}`;
                  return <li key={event.id} className="border-l pl-3">
                    <p><time dateTime={event.recorded_at}>{new Date(event.recorded_at).toLocaleString(locale)}</time> · {event.actor_id??'—'}</p>
                    <p>{statusLabel(event.before_state)} → {statusLabel(event.after_state)} · {projectLabel(event.before_project_id)} → {projectLabel(event.after_project_id)}</p>
                    <p>{event.before_hours??'—'} h → {event.after_hours??'—'} h · {amount(event.before_cost,event.before_currency)} → {amount(event.after_cost,event.after_currency)}</p>
                    {event.reason&&<p className="whitespace-pre-wrap">{event.reason}</p>}
                  </li>;
                })}
              </ol>}
          </section>}
          {rejectingRow && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-900/60 dark:bg-rose-950/20">
              <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">
                Motif du refus · {rejectingRow.full_name} · {formatDate(rejectingRow.activity_date)}
              </p>
              <textarea
                value={rejectionComment}
                onChange={(event) => setRejectionComment(event.target.value)}
                placeholder="Expliquer précisément la correction attendue avant une nouvelle soumission…"
                className="mt-3 min-h-24 w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-rose-900/60 dark:bg-slate-900 dark:text-slate-100"
              />
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRejectingRow(null);
                    setRejectionComment("");
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={!rejectionComment.trim() || validatingId !== null}
                  onClick={() =>
                    void updateLineValidation(
                      rejectingRow,
                      "rejected",
                      rejectionComment.trim(),
                    )
                  }
                  className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  Confirmer le refus
                </button>
              </div>
            </div>
          )}
        </div>
      </P6Drawer>
  );
}

function emptyWeekLines(monday: string): WeekLine[] {
  return weekDates(monday).map((date) => ({
    date,
    avv: "0",
    management: "0",
    production: "0",
    rework: "0",
    training: "0",
    intercontract: "0",
    purchase: "0",
    expense: "0",
    comments: "",
  }));
}

function timeEditorEntry(data:TimeData,employeeId:string,projectId:string|null,date:string){
  return resourceTimeEditorMatch(data.entries,employeeId,projectId,date).entry;
}
function storedWeekLines(data:TimeData,employeeId:string,projectId:string|null,monday:string):WeekLine[]{
 return emptyWeekLines(monday).map(line=>{const row=timeEditorEntry(data,employeeId,projectId,line.date);return !row?line:{...line,avv:String(row.avv_hours??0),management:String(row.management_hours??0),production:String(row.production_hours??0),rework:String(row.rework_hours??0),training:String(row.training_hours??0),intercontract:String(row.intercontract_hours??0),purchase:String(row.purchase_cost??0),expense:String(row.expense_cost??0),comments:row.comments??''};});
}

type WeeklyTimeAttempt={mode:'draft'|'next'|'submit';commands:TimeSaveCommand[];acknowledged:boolean};

function DelegatedTimeAction({data,onSaved}:{data:TimeData;onSaved:()=>void}){
  const actorId=useAuth().rawUser?.id;
  return actorId?<DelegatedTimeSelector key={data.organization.id+':'+actorId} data={data} actorId={actorId} onSaved={onSaved}/>:null;
}

function DelegatedTimeSelector({data,actorId,onSaved}:{data:TimeData;actorId:string;onSaved:()=>void}){
  const english=useP6SelectorLanguage()==='EN';
  const copy=(fr:string,en:string)=>english?en:fr;
  const organizationId=data.organization.id;
  const resources=data.employees.filter(employee=>employee.id!==data.selfEmployeeId);
  const projects=data.projects.filter(project=>Boolean(project.id)&&!resourceTimeProjectClosed(project));
  const eligible=Boolean(data.selfEmployeeId&&resources.length&&projects.length);
  const authority=useQuery({
    queryKey:['resource-delegated-time-actor',organizationId,actorId],
    queryFn:()=>delegatedTimePreflight(delegatedTimeRpc,organizationId),
    enabled:eligible,retry:false,
  });
  const [open,setOpen]=useState(false);
  const [employeeId,setEmployee]=useState('');
  const [projectId,setProject]=useState('');
  const [day,setDay]=useState('');
  const [review,setReview]=useState<{actorId:string;scope:DelegatedTimeScope}|null>(null);
  const [saved,setSaved]=useState('');
  const [error,setError]=useState('');
  const checking=useRef(false);
  const [busy,setBusy]=useState(false);
  const scope=review&&review.actorId===actorId&&review.scope.organizationId===organizationId&&
    resources.some(resource=>resource.id===review.scope.employeeId)&&projects.some(project=>project.id===review.scope.projectId)
      ?review.scope:null;
  if(!eligible||authority.data!==true||authority.isError)return null;
  const title=copy('Préparer un brouillon délégué','Prepare a delegated draft');

  async function verifyTarget(){
    if(checking.current||!employeeId||!projectId||!day)return;
    checking.current=true;
    setBusy(true);
    setError('');
    const next={organizationId,employeeId,projectId,day};
    try {
      if(await delegatedTimePreflight(delegatedTimeRpc,organizationId,next)){
        setReview({actorId,scope:next});
        setOpen(false);
      }else setError(copy('Ce collaborateur, ce projet ou ce jour ne peut pas être vérifié.','The team member, project or day could not be verified.'));
    } finally {checking.current=false;setBusy(false);}
  }

  return <>
    <P6Button onClick={()=>{setOpen(true);setError('');setSaved('');}}>{title}</P6Button>
    {saved===actorId&&<span role="status" className="text-sm">{copy('Brouillon enregistré. Le collaborateur peut le soumettre.','Draft saved. The team member can submit it.')}</span>}
    {open&&<P6Drawer title={title} onClose={()=>{if(!checking.current)setOpen(false);}}>
      <form className="grid gap-3" onSubmit={event=>{event.preventDefault();void verifyTarget();}}>
        <label className="grid gap-1 text-xs">{copy('Collaborateur','Team member')}
          <select required disabled={busy} className={hrSelectClassName} value={employeeId} onChange={event=>setEmployee(event.target.value)}>
            <option value="">{copy('Choisir un collaborateur','Select a team member')}</option>
            {resources.map(employee=><option key={employee.id} value={employee.id}>{fullName(employee)}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs">{copy('Projet','Project')}
          <select required disabled={busy} className={hrSelectClassName} value={projectId} onChange={event=>setProject(event.target.value)}>
            <option value="">{copy('Choisir un projet','Select a project')}</option>
            {projects.map(project=><option key={project.id} value={project.id??''}>{project.code} · {project.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs">{copy('Jour passé','Past day')}
          <P6DateInput required disabled={busy} value={day} onValueChange={setDay} />
        </label>
        {error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
        <P6Button type="submit" variant="primary" loading={busy} disabled={busy||!employeeId||!projectId||!day}>
          {copy('Vérifier et ouvrir l’éditeur','Verify and open the editor')}
        </P6Button>
      </form>
    </P6Drawer>}
    {scope&&<WeeklyTimeModal key={[scope.organizationId,scope.employeeId,scope.projectId,scope.day].join(':')}
      data={data} assignment={null} delegated={scope} canSaveWeek canVerifyWeek={false}
      onDelegatedSaved={()=>{setSaved(actorId);onSaved();}} onClose={()=>setReview(null)}/>}
  </>;
}

function WeeklyTimeModal({
  data: incomingData,
  assignment,
  canSaveWeek,
  canVerifyWeek,
  onClose,
  onSaved,
  onDraftSaved,
  onSubmitted,
  delegated,
  onDelegatedSaved,
}: {
  data: TimeData;
  assignment: StaffingOwnTimeScope|null;
  canSaveWeek: boolean;
  canVerifyWeek: boolean;
  onClose: () => void;
  onSaved?: () => Promise<TimeData>;
  onDraftSaved?: (references:WeeklyDraftReference[]) => void;
  onSubmitted?: (ids:string[]) => void;
  delegated?:DelegatedTimeScope;
  onDelegatedSaved?:()=>void;
}) {
  const data=incomingData;
  const english=useP6SelectorLanguage()==='EN';
  const scopeUnavailable=english?'The current entry scope could not be verified.':'Le périmètre de saisie actuel n’a pas pu être vérifié.';
  const formId=useId(),pending=useRef(false),draftIds=useRef(new Map<string,string>());
  const [committed,setCommitted]=useState(false);
  const [unconfirmed,setUnconfirmed]=useState<WeeklyTimeAttempt|null>(null);
  const firstEmployee = delegated?.employeeId ?? assignment?.employeeId ?? data.selfEmployeeId ?? '';
  const [delegatedId]=useState(()=>delegated?crypto.randomUUID():'');
  const [delegatedAttempt,setDelegatedAttempt]=useState<ReturnType<typeof delegatedTimeCommand>>(null);
  const today = toIsoDate(new Date());
  const [employeeId, setEmployeeId] = useState(firstEmployee);
  const [entryContext,setEntryContext]=useWorkspaceQuery({week:'',project:''},{week:'time_week',project:'time_project'});
  const initialWeek=assignment?staffingOwnTimeInitialWeek(assignment,today):resourceTimeWeekContext(entryContext.week,getMonday(today));
  const initialProject=assignment?.projectId??entryContext.project;
  const firstWeek=delegated?resourceTimeWeekContext(delegated.day,getMonday(today)):initialWeek;
  const [projectKey, setProjectKey] = useState(delegated?.projectId??initialProject);
  const [newMoneyCurrency,setNewMoneyCurrency]=useState('');
  const [costOptionsOpen,setCostOptionsOpen]=useState(false);
  const [weekStart, setWeekStart] = useState(firstWeek);
  const [lines, setLines] = useState<WeekLine[]>(
    ()=>{if(delegated)return emptyWeekLines(firstWeek).filter(line=>line.date===delegated.day);const chosen=resourceTimeProjectSelection(timeProjects(data,firstEmployee,initialWeek),initialProject);return chosen?storedWeekLines(data,firstEmployee,chosen.id??null,initialWeek):emptyWeekLines(initialWeek);},
  );
  const [saving, setSaving] = useState(false);
  const [saveError,setSaveError]=useState('');
  const employee = data.employees.find((item) => item.id === employeeId);
  const availableProjects=timeProjects(data,employeeId,weekStart);
  const projects=delegated?data.projects.filter(row=>row.id===delegated.projectId):assignment?availableProjects.filter(row=>row.id===assignment.projectId):availableProjects;
  const project = resourceTimeProjectSelection(projects,projectKey);
  const effectiveKey = projectKey||(project?.id??'activity:intercontract');
  const isIc = !!project&&!project.id;
  const projectClosed=resourceTimeProjectClosed(project);
  // Canonical refetch must also revoke a previously visible project. Do not
  // reinterpret an inaccessible UUID as the outside-project activity.
  const unplanned=(date:string)=>!!project?.id&&!resourceTimeAssignmentApplicable(data.assignments,employeeId,project.id,date);
  const originalWeek=delegated?emptyWeekLines(weekStart).filter(line=>line.date===delegated.day):storedWeekLines(data,employeeId,project?.id??null,weekStart);
  const dirty=!committed&&JSON.stringify(lines)!==JSON.stringify(originalWeek);
  const ownDraft=resourceTimeWeeklyDraftAllowed(data.organization.id,data.selfEmployeeId,employeeId);
  const canSaveForm=canSaveWeek&&!!employee&&!!project&&!projectClosed&&!committed&&!delegatedAttempt&&dirty;
  const draftConflict=english?'Only your own editable drafts can be saved as drafts. Submitted and rejected entries are left unchanged.':'Seuls vos brouillons modifiables peuvent être enregistrés comme brouillons. Les pointages soumis et refusés restent inchangés.';
  const missingJustification=english?'Explain the work outside your assignment in the comment for that day. Approval remains independent.':'Justifiez le travail hors affectation dans le commentaire de la journée concernée. La validation reste indépendante.';
  const {canDiscard,confirmation}=useP6CanonicalDirtyGuard(dirty,saving);
  const absences = data.absences.filter(
    (absence) => absence.employee_id === employeeId,
  );
  function dayLock(date: string) {
    if(delegated){
      if(date!==delegated.day||!project||projectClosed)return {label:scopeUnavailable,type:'unavailable'};
      if(resourceTimeEditorMatch(data.entries,employeeId,project.id??null,date).entry)
        return {label:english?'A time entry already exists for this day':'Un pointage existe déjà pour ce jour',type:'existing'};
      return null;
    }
    if(assignment&&!staffingOwnTimeIncludesDay(assignment,date))return {label:english?'Outside the assignment period':'Hors période d’affectation',type:'outside'};
    if(!project)return {label:'Projet non accessible — choisissez une activité autorisée',type:'unavailable'};
    if(projectClosed)return {label:'Projet clos ou archivé — nouvelle saisie indisponible',type:'closed'};
    if(resourceTimeEditorMatch(data.entries,employeeId,project?.id??null,date).ambiguous)return {label:'Plusieurs saisies existantes · consulter le détail',type:'ambiguous'};
    const existing=timeEditorEntry(data,employeeId,project?.id??null,date);
    if(existing&&['approved','manager_approved','hr_approved'].includes(existing.validation_manager_status??existing.status??''))return {label:'Temps approuvé · immuable',type:'approved'};
    const applicableCalendar=employee?resourceCalendar(employee,data.capacitySources.calendars):null;
    const holiday = data.holidays.find(
      (item) =>
        item.holiday_date === date &&
        !item.is_working_day &&
        applicableCalendar?.id === item.calendar_id,
    );
    const absence = absences.find((item) =>
      inRange(date, item.start_date, item.end_date),
    );
    const measured=employee?resourceCapacity(employee,date,date,data.capacitySources):null;
    const fullAbsence=absence&&measured?.capacity===0&&measured?.absence!==null&&measured?.absence!==undefined&&measured.absence>0;
    return holiday
      ? {
          label: `Calendrier · ${holiday.name}`,
          type: "holiday",
        }
      : fullAbsence
        ? {
            label:
              absence.absence_type_name ||
              absence.absence_type_code ||
              "Absence",
            type: "absence",
          }
        : null;
  }
  async function changeEmployee(value: string) {
    if(delegated||assignment||!await canDiscard())return;
    setEmployeeId(value);
    setProjectKey("");
    setLines(storedWeekLines(data,value,timeProjects(data,value,weekStart)[0]?.id??null,weekStart));
  }
  function adjacentWeek(offset:number){
    const day=dateAtNoon(weekStart);
    day.setDate(day.getDate()+offset*7);
    return toIsoDate(day);
  }
  const previousWeek=adjacentWeek(-1);
  const nextWeek=adjacentWeek(1);
  const firstAssignmentWeek=assignment?resourceTimeWeekContext(assignment.from,''):undefined;
  const canGoPrevious=!delegated&&(!assignment||staffingOwnTimeWeekAllowed(assignment,previousWeek));
  const canGoNext=!delegated&&(!assignment||staffingOwnTimeWeekAllowed(assignment,nextWeek));
  function loadWeek(monday:string,source:TimeData){
    setProjectKey(effectiveKey);
    setWeekStart(monday);
    if(!assignment)setEntryContext({week:monday,project:effectiveKey});
    setLines(project?storedWeekLines(source,employeeId,project.id??null,monday):emptyWeekLines(monday));
  }
  async function changeWeek(value: string) {
    const monday=resourceTimeWeekContext(value,'');
    if(delegated||!monday||(assignment&&!staffingOwnTimeWeekAllowed(assignment,monday))||!await canDiscard())return;
    loadWeek(monday,data);
  }
  function updateLine(index: number, field: keyof WeekLine, value: string) {
    setLines((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, [field]: value } : line,
      ),
    );
  }
  function requiresJustification(line:WeekLine){
    if(delegated)return line.date===delegated.day;
    const original=storedWeekLines(data,employeeId,project?.id??null,weekStart).find(row=>row.date===line.date);
    const amount=[line.avv,line.management,line.production,line.rework,line.training,line.intercontract,line.purchase,line.expense].some(value=>Number(value)>0);
    return !dayLock(line.date)&&unplanned(line.date)&&amount&&JSON.stringify(line)!==JSON.stringify(original);
  }
  async function refreshWeek(attempt:WeeklyTimeAttempt){
    const {mode,commands}=attempt;
    if(!onSaved||!onDraftSaved||!onSubmitted)return false;
    const refreshed=await onSaved();
    if(refreshed.organization.id!==data.organization.id||refreshed.selfEmployeeId!==employeeId)return false;
    if(assignment){
      const cursor={resource:assignment.employeeId,project:'project:'+assignment.projectId,timeAssignmentId:assignment.assignmentId,
       timeAssignmentFrom:assignment.from,timeAssignmentTo:assignment.to};
      const refreshedScope=refreshed.assignmentsAvailable
       ?staffingOwnTimeScope(staffingTimeContext(data.organization.id,cursor,refreshed.assignments),cursor,refreshed.selfEmployeeId,refreshed.projects):null;
      if(!staffingOwnTimeScopeMatches(assignment,refreshedScope))return false;
    }
    if(mode==='draft'){
      if(!resourceTimeWeeklyDraftReadback(data.organization.id,commands,refreshed.entries))return false;
      const references=weeklyDraftReferences(data.organization.id,employeeId,commands.map(command=>command.id),refreshed.entries);
      if(references.length!==commands.length)return false;
      onDraftSaved(references);
    }else{
      if(!resourceTimeWeeklySubmissionReadback(data.organization.id,commands,refreshed.entries))return false;
      onSubmitted(commands.map(command=>command.id));
    }
    setUnconfirmed(null);
    setSaveError('');
    if(mode==='next'){
      loadWeek(nextWeek,refreshed);
      setCommitted(false);
    }else onClose();
    return true;
  }

  const readbackError=(attempt:WeeklyTimeAttempt)=>attempt.acknowledged
   ?(english?'The server acknowledged the save. Verify the stored entries before editing again.':'Le serveur a accusé réception. Vérifiez les pointages enregistrés avant de modifier la saisie.')
   :(english?'The save could not be confirmed. Verify the stored entries before trying again.':'La sauvegarde n’a pas pu être confirmée. Vérifiez les pointages enregistrés avant de réessayer.');
  async function verifyWeekOnly(){
    if(!unconfirmed||!canVerifyWeek||pending.current)return;
    pending.current=true;setSaving(true);
    try{if(!await refreshWeek(unconfirmed))setSaveError(readbackError(unconfirmed));}
    catch{setSaveError(readbackError(unconfirmed));}
    finally{pending.current=false;setSaving(false);}
  }

  async function saveDelegated(){
    if(!delegated||pending.current||committed||!canSaveWeek)return;
    const line=lines[0];
    if(!delegatedAttempt&&(!line||lines.length!==1||line.date!==delegated.day||dayLock(line.date)))return;
    if(delegated.organizationId!==data.organization.id||delegated.employeeId===data.selfEmployeeId||
      employee?.id!==delegated.employeeId||project?.id!==delegated.projectId)return;
    const command=delegatedAttempt??delegatedTimeCommand(delegated,line,delegatedId);
    if(!command){setSaveError(english?'Enter up to 24 hours and a reason.':'Saisissez jusqu’à 24 heures et un motif.');return;}
    pending.current=true;
    setSaving(true);
    setSaveError('');
    try {
      if(!await delegatedTimePreflight(delegatedTimeRpc,data.organization.id,delegated)){
        setSaveError(scopeUnavailable);
        return;
      }
      const result=await saveDelegatedTimeCommand(delegatedTimeRpc,command);
      if(result==='saved'){
        setCommitted(true);
        onDelegatedSaved?.();
        onClose();
      }else if(result==='unconfirmed'){
        setDelegatedAttempt(command);
        setSaveError(english?'The save is unconfirmed. Retry the same request to verify the draft.':'L’enregistrement reste à confirmer. Réessayez la même demande pour vérifier le brouillon.');
      }else{
        setSaveError(english?'The server refused this draft. Check the authorized day and its existing entries.':'Le serveur a refusé le brouillon. Vérifiez le jour autorisé et les pointages existants.');
      }
    }finally{pending.current=false;setSaving(false);}
  }

  async function save(mode:'draft'|'next'|'submit') {
    if(delegated||pending.current||committed)return;
    if(!canSaveWeek){setSaveError(scopeUnavailable);return;}
    if(mode==='draft'&&!ownDraft){setSaveError(draftConflict);return;}
    if(mode==='next'&&!canGoNext)return;
    if (!employee || !project || projectClosed) {
      setSaveError(english?'Choose your resource and an accessible project or a non-project activity.':'Sélectionnez votre ressource et un projet accessible ou une activité hors projet.');
      return;
    }
    if(lines.some(line=>requiresJustification(line)&&!line.comments.trim())){
      setSaveError(missingJustification);return;
    }
    const originalLines=storedWeekLines(data,employeeId,project.id??null,weekStart);
    const changedLines=lines.filter(line=>JSON.stringify(line)!==JSON.stringify(originalLines.find(original=>original.date===line.date)));
    if(mode==='draft'&&changedLines.some(line=>dayLock(line.date)||!resourceTimeWeeklyDraftAllowed(
     data.organization.id,data.selfEmployeeId,employee.id,timeEditorEntry(data,employee.id,project.id??null,line.date),
    ))){setSaveError(draftConflict);return;}
    pending.current=true;setSaving(true);setSaveError('');
    let attempt:WeeklyTimeAttempt|null=null;
    try {
      const commands:TimeSaveCommand[]=[];
      const saveState=resourceTimeWeeklySaveState(mode,new Date().toISOString());
      for (const line of changedLines) {
        if (dayLock(line.date)) continue;
        const contract=resourceContractAt(employee,line.date,data.capacitySources.contracts);
        const rate=contract?.loaded_hourly_cost===null||contract?.loaded_hourly_cost===undefined?NaN:Number(contract.loaded_hourly_cost);
        const payloadHours = {
          avv_hours: isIc ? 0 : Number(line.avv || 0),
          management_hours: isIc ? 0 : Number(line.management || 0),
          production_hours: isIc ? 0 : Number(line.production || 0),
          rework_hours: isIc ? 0 : Number(line.rework || 0),
          training_hours: isIc ? 0 : Number(line.training || 0),
          intercontract_hours: isIc ? Number(line.intercontract || 0) : 0,
        };
        const totalHours = Object.values(payloadHours).reduce(
          (sum, value) => sum + value,
          0,
        );
        const purchase = isIc ? 0 : Number(line.purchase || 0);
        const expense = isIc ? 0 : Number(line.expense || 0);
        const existing=timeEditorEntry(data,employee.id,project.id??null,line.date);
        if((totalHours>0||purchase>0||expense>0)&&unplanned(line.date)&&!line.comments.trim())throw Error(missingJustification);
        if (!existing&&totalHours <= 0 && purchase <= 0 && expense <= 0) continue;
        const payload = {
          employee_id: employee.id,
          canonical_project_id: project.id || null,
          activity_date: line.date,
          activity_type: isIc ? "intercontract" : "project_delivery",
          project_number: project.code,
          project_designation: project.name,
          project_status: project.status || "active",
          project_start_date: project.start_date || null,
          project_end_date: project.end_date || null,
          ...payloadHours,
          loaded_hourly_rate: Number.isFinite(rate) ? rate : null,
          avv_cost: Number.isFinite(rate) ? payloadHours.avv_hours * rate : null,
          management_cost: Number.isFinite(rate) ? payloadHours.management_hours * rate : null,
          production_cost: Number.isFinite(rate) ? payloadHours.production_hours * rate : null,
          rework_cost: Number.isFinite(rate) ? payloadHours.rework_hours * rate : null,
          training_cost: Number.isFinite(rate) ? payloadHours.training_hours * rate : null,
          intercontract_cost: Number.isFinite(rate)
            ? payloadHours.intercontract_hours * rate
            : null,
          purchase_cost: purchase,
          expense_cost: expense,
          purchase_currency: existing?.purchase_currency||newMoneyCurrency||null,
          expense_currency: existing?.expense_currency||newMoneyCurrency||null,
          total_hours: totalHours,
          total_cost: Number.isFinite(rate) ? totalHours * rate + purchase + expense : null,
          week_number: Number(getWeekNumber(line.date)),
          month_number: dateAtNoon(line.date).getMonth() + 1,
          month_label: getFrenchMonth(line.date),
          comments: line.comments || null,
          description: line.comments || "Pointage hebdomadaire ONEPILOT.",
          ...saveState,
          archived_at: null,
        };
        const key=JSON.stringify([employee.id,project.id??null,line.date]);
        if(!existing&&!draftIds.current.has(key))draftIds.current.set(key,crypto.randomUUID());
        commands.push({id:existing?.id??draftIds.current.get(key)!,expected_updated_at:existing?.updated_at??null,values:payload});
      }
      if(!commands.length){
       setSaveError(english?'No modified time entries to save.':'Aucune saisie modifiée à enregistrer.');
       return;
      }
      attempt={mode,commands,acknowledged:false};
      setCommitted(true);
      try{
       const saved=await saveTimeEntries(data.organization.id,commands);
       attempt.acknowledged=resourceTimeDecisionConfirmed(commands.map(command=>command.id),saved);
      }catch{/* The transaction may have completed before the response was lost. */}
      if(!await refreshWeek(attempt)){
       setUnconfirmed(attempt);
       setSaveError(readbackError(attempt));
      }
    } catch {
      if(attempt){
       setUnconfirmed(attempt);
       setSaveError(readbackError(attempt));
      }else{
       setSaveError(english?'Check the entered values before saving.':'Vérifiez la saisie avant d’enregistrer.');
      }
    } finally {
      pending.current=false;setSaving(false);
    }
  }
  return (
    <><P6Drawer title={delegated?(english?'Enter a delegated historical draft':'Saisir un brouillon historique délégué'):(english?'Enter my weekly time':'Saisir ma semaine de pointage')} subtitle={delegated
      ?(english?'One day · the employee submits their draft':'Un jour · le collaborateur soumet son brouillon')
      :assignment
      ?(english?'Entry restricted to the selected assignment':'Saisie limitée à l’affectation sélectionnée')+` · ${formatP6Date(assignment.from,{locale:english?'en':'fr'})} – ${formatP6Date(assignment.to,{locale:english?'en':'fr'})}`
      :'Projets accessibles ou activité Intercontrat hors projet · saisie transactionnelle'} onClose={()=>void canDiscard().then(allowed=>{if(allowed)onClose();})} size="xl" expandable>
      <form id={formId} data-p6-form data-p6-form-dirty={dirty} aria-busy={saving} onSubmit={event=>{event.preventDefault();if(delegated){void saveDelegated();return;}const submitter=(event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;void save(submitter?.value==='next'?'next':'submit');}} className="space-y-4 dark:[color-scheme:dark]">
       {!canSaveWeek&&<p role="status" className="text-sm text-amber-800 dark:text-amber-200">{scopeUnavailable}</p>}
       <fieldset disabled={saving||committed||!!delegatedAttempt||!canSaveWeek} className="min-w-0 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {english?'Employee':'Ressource'}
              </span>
              <select
                required
                disabled={Boolean(delegated||assignment)}
                value={employeeId}
                onChange={(event) => void changeEmployee(event.target.value)}
                className={`${hrSelectClassName} mt-1 w-full`}
              >
                <option value="">{english?'Select an employee':'Sélectionner une ressource'}</option>
                {data.employees.filter(item=>item.id===(delegated?.employeeId??data.selfEmployeeId)).map((item) => (
                  <option key={item.id} value={item.id}>
                    {fullName(item)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {english?'Project number':'N° projet'}
              </span>
              <select
                aria-label={english?'Project number':'N° projet'}
                disabled={Boolean(delegated||assignment)}
                value={effectiveKey}
                onChange={(event) => {if(delegated||assignment)return;const key=event.target.value;void canDiscard().then(allowed=>{if(allowed){setProjectKey(key);setEntryContext({week:weekStart,project:key});setLines(storedWeekLines(data,employeeId,key==='activity:intercontract'?null:key,weekStart));}});}}
                className={`${hrSelectClassName} mt-1 w-full`}
              >
                {!project&&projectKey&&<option value={projectKey} disabled>Projet sélectionné non accessible</option>}
                {projects.map((item) => (
                  <option key={item.id??'activity:intercontract'} value={item.id??'activity:intercontract'}>
                    {item.code} · {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {english?'Project name':'Désignation'}
              </span>
              <input
                readOnly
                value={project?.name || ""}
                className={`${hrInputClassName} mt-1 w-full bg-slate-50`}
              />
            </label>
            <div className="min-w-0">
              <label htmlFor={formId+'-week'} className="text-xs font-bold text-slate-600 dark:text-slate-300">{english?'Week of':'Semaine du'}</label>
              <div className="mt-1 flex min-w-0 items-center gap-1">
                <P6Button aria-label={english?'Previous week':'Semaine précédente'} disabled={!canGoPrevious} onClick={()=>void changeWeek(previousWeek)}><ChevronLeft className="h-4 w-4"/></P6Button>
                <span className="min-w-0 flex-1"><P6DateInput id={formId+'-week'} aria-label={english?'Week of':'Semaine du'} value={weekStart} readOnly={Boolean(delegated)} min={firstAssignmentWeek} max={assignment?.to} onValueChange={value=>void changeWeek(value)} className={`${hrInputClassName} min-w-0 w-full`}/></span>
                <P6Button aria-label={english?'Next week':'Semaine suivante'} disabled={!canGoNext} onClick={()=>void changeWeek(nextWeek)}><ChevronRight className="h-4 w-4"/></P6Button>
              </div>
            </div>
            <div className="sm:col-span-2"><P6PropertyGrid columns={4} items={[{label:'Mois de début',value:<span className="whitespace-nowrap">{getFrenchMonth(weekStart)} {weekStart.slice(0,4)}</span>},{label:'Semaine ISO',value:'S'+getWeekNumber(weekStart)},{label:'Unité Temps',value:'Heures'},{label:'Période',value:formatDate(weekStart)+' – '+formatDate(weekDates(weekStart)[6])}]}/></div>
          </div>
          {!delegated&&!isIc&&project&&<P6Accordion title="Options achats et frais" open={costOptionsOpen} onOpenChange={setCostOptionsOpen}><label className="grid gap-2 text-xs sm:grid-cols-[auto_minmax(0,18rem)] sm:items-center">Devise des nouveaux achats/frais<select value={newMoneyCurrency} onChange={event=>setNewMoneyCurrency(event.target.value)} className={hrSelectClassName}><option value="">Non renseignée</option>{p6CurrencyOptions('').map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label><p className="mt-2 text-xs text-slate-500">Les devises déjà enregistrées sont conservées dans le détail. Le coût du travail vient uniquement du contrat daté.</p></P6Accordion>}
          {!delegated&&project&&lines.some(line=>resourceContractAt(employee??{id:''},line.date,data.capacitySources.contracts)?.loaded_hourly_cost==null)&&<p role="status" className="text-xs text-slate-600 dark:text-slate-300">Coût source non renseigné pour toute la période. Les heures restent saisissables ; aucun zéro ne remplace le coût absent.</p>}
          {!project?<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">Le projet sélectionné n’est plus accessible. Votre choix est conservé ; aucune activité ne le remplace. Choisissez un projet autorisé.</p>:projectClosed?<p role="status" className="text-sm">Ce projet est clos ou archivé. Sa sélection est conservée, mais aucune nouvelle saisie n’est permise.</p>:!delegated&&project.id&&lines.some(line=>(!assignment||staffingOwnTimeIncludesDay(assignment,line.date))&&unplanned(line.date))&&<p role="status" className="text-xs text-amber-800 dark:text-amber-200">Aucune affectation applicable sur certaines journées : justification requise par journée, puis validation indépendante. Le projet reste sélectionné sans droit supplémentaire.</p>}
          <div className="max-h-[360px] overflow-auto rounded-2xl border border-slate-200 dark:border-slate-700">
            <table aria-label="Saisie hebdomadaire en heures" className="min-w-[1200px] w-full border-separate border-spacing-0 bg-white text-xs dark:bg-slate-900">
              <thead className="sticky top-0 z-20 bg-slate-50 uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-200">
                <tr>
                  {[
                    "Jour",
                    "Date",
                    "Indisponibilité",
                    "AVV",
                    "Management",
                    "Production",
                    "Reprise",
                    "Formation",
                    "IC",
                    ...(!delegated?["Achats (montant)","Frais (montant)"]:[]),
                    "Total",
                    "Commentaires",
                  ].map((label, columnIndex) => (
                    <th
                      key={label}
                      className={`${columnIndex === 0 ? "sticky left-0 z-30" : ""} whitespace-nowrap border-b border-slate-200 bg-inherit px-3 py-3 text-left`}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lines.map((line, index) => {
                  const lock = dayLock(line.date);
                  const disabledProject = isIc;
                  const total = [
                    line.avv,
                    line.management,
                    line.production,
                    line.rework,
                    line.training,
                    line.intercontract,
                  ].reduce((sum, value) => sum + Number(value || 0), 0);
                  const field = (key: keyof WeekLine, disabled = false) => (
                    <input
                      aria-label={`${({avv:"AVV (h)",management:"Management (h)",production:"Production (h)",rework:"Reprise (h)",training:"Formation (h)",intercontract:"Intercontrat (h)",purchase:"Achats (montant)",expense:"Frais (montant)",comments:"Commentaire",date:"Date"})[key]} ${line.date}`}
                      type="number"
                      min="0"
                      max={key==='purchase'||key==='expense'?undefined:24}
                      step={key==='purchase'||key==='expense'?'0.01':'0.25'}
                      value={line[key]}
                      onChange={(event) =>
                        updateLine(index, key, event.target.value)
                      }
                      disabled={Boolean(lock) || disabled}
                      className={`${hrInputClassName} min-w-20 w-20 text-right disabled:bg-slate-100 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-400`}
                    />
                  );
                  return (
                    <tr
                      key={line.date}
                      className={
                        lock
                          ? "bg-slate-100 text-slate-400 dark:bg-slate-800/80"
                          : "hover:bg-indigo-50/40 dark:hover:bg-indigo-900/20"
                      }
                    >
                      <td className="sticky left-0 z-10 border-b border-slate-100 bg-inherit px-3 py-3 font-semibold dark:border-slate-700">
                        {getDayName(line.date)}
                      </td>
                      <td className="whitespace-nowrap border-b border-slate-100 px-3 py-2 dark:border-slate-700">
                        {formatDate(line.date)}
                      </td>
                      <td className="border-b border-slate-100 px-3 py-3 font-bold dark:border-slate-700">
                        {lock?.label || (unplanned(line.date)?'Hors affectation · justification requise':employee&&resourceCapacity(employee,line.date,line.date,data.capacitySources).capacity!==null?'Aucun blocage connu':'Capacité non renseignée')}
                      </td>
                      <td className="border-b border-slate-100 p-2 dark:border-slate-700">
                        {field("avv", disabledProject)}
                      </td>
                      <td className="border-b border-slate-100 p-2 dark:border-slate-700">
                        {field("management", disabledProject)}
                      </td>
                      <td className="border-b border-slate-100 p-2 dark:border-slate-700">
                        {field("production", disabledProject)}
                      </td>
                      <td className="border-b border-slate-100 p-2 dark:border-slate-700">
                        {field("rework", disabledProject)}
                      </td>
                      <td className="border-b border-slate-100 p-2 dark:border-slate-700">
                        {field("training", disabledProject)}
                      </td>
                      <td className="border-b border-slate-100 p-2 dark:border-slate-700">
                        {field("intercontract", !isIc)}
                      </td>
                      {!delegated&&<>
                        <td className="border-b border-slate-100 p-2 dark:border-slate-700">{field("purchase", disabledProject)}</td>
                        <td className="border-b border-slate-100 p-2 dark:border-slate-700">{field("expense", disabledProject)}</td>
                      </>}
                      <td className="border-b border-slate-100 px-3 py-3 font-semibold text-indigo-700 dark:border-slate-700 dark:text-indigo-300">
                        {formatHours(total)}
                      </td>
                      <td className="border-b border-slate-100 p-2 dark:border-slate-700">
                        <input
                          aria-label={`Commentaire ${line.date}`}
                          required={requiresJustification(line)}
                          maxLength={delegated?2000:undefined}
                          value={line.comments}
                          onChange={(event) =>
                            updateLine(index, "comments", event.target.value)
                          }
                          disabled={Boolean(lock)}
                          className={`${hrInputClassName} w-64 disabled:bg-slate-100`}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
       </fieldset>
       {saveError&&<p role="alert" className="rounded-lg border border-rose-300 p-3 text-sm text-rose-700 dark:text-rose-300">{saveError}</p>}
       {delegatedAttempt&&<P6Button type="button" disabled={!canSaveWeek||saving} loading={saving} onClick={()=>void saveDelegated()}>
        {english?'Retry the same draft':'Réessayer le même brouillon'}
       </P6Button>}
       {unconfirmed&&<P6Button type="button" disabled={!canVerifyWeek||saving} loading={saving} onClick={()=>void verifyWeekOnly()}>
        {english?'Verify saved time entries':'Vérifier les pointages enregistrés'}
       </P6Button>}
       <P6FormFooter formId={formId} onCancel={()=>void canDiscard().then(allowed=>{if(allowed)onClose();})} busy={saving} disabled={!canSaveForm}
        disabledReason={!canSaveWeek?scopeUnavailable:committed?(english?'Reload the saved period.':'Rechargez la période enregistrée.'):!dirty?(english?'No changes to save.':'Aucune modification à enregistrer.'):(english?'Choose an authorized resource and activity.':'Sélectionnez une ressource et une activité autorisées.')}
        saveLabel={delegated?(english?'Save as draft':'Enregistrer comme brouillon'):(english?'Submit and close':'Soumettre et fermer')} secondaryActions={!delegated&&<>
         {ownDraft&&<P6Button type="button" form={formId} disabled={!canSaveForm||saving} onClick={event=>{if(event.currentTarget.form?.reportValidity())void save('draft');}}>
          {english?'Save as draft':'Enregistrer comme brouillon'}
         </P6Button>}
         {canGoNext&&<P6Button type="submit" form={formId} name="action" value="next" disabled={!canSaveForm||saving}>{english?'Submit and open next week':'Soumettre et ouvrir la semaine suivante'}</P6Button>}
        </>}/>
      </form>
    </P6Drawer>{confirmation}</>
  );
}

type TimeRejectionDraft={summary:ProjectSummary;comment:string;reviewedRows?:TimeEntry[];confirmedRemainderCount?:number};

function ValidationsPanel({
  summaries,
  canonicalEntries,
  onView,
  onApprove,
  onReject,
  rejection,
  setRejection,
  rejectionFailed,
  refreshFailed,
  onRefresh,
  checking,
  loading,
  selfEmployeeId,
  canDecide,
}: {
  summaries: ProjectSummary[];
  canonicalEntries:TimeEntry[];
  selfEmployeeId:string|null;
  canDecide:boolean;
  onView: (summary: ProjectSummary) => void;
  onApprove: (summary: ProjectSummary) => void;
  onReject: (summary: ProjectSummary, comment: string) => Promise<void>;
  rejection:TimeRejectionDraft|null;
  setRejection:(draft:TimeRejectionDraft|null)=>void;
  rejectionFailed:boolean;
  refreshFailed:boolean;
  onRefresh:()=>void;
  checking:boolean;
  loading: boolean;
}) {
  const english=useP6SelectorLanguage()==='EN';
  const submitting=useRef(false);
  const {canDiscard,confirmation}=useP6CanonicalDirtyGuard(Boolean(rejection?.comment.trim()&&!rejection.confirmedRemainderCount),loading);
  const closeRejection=()=>{if(!submitting.current)void canDiscard().then(allowed=>{if(allowed)setRejection(null);});};
  const pending = summaries.flatMap(summary=>{
    const detailRows=summary.detailRows.filter(resourceTimeIsSubmitted);
    if(!detailRows.length)return [];
    const dates=detailRows.map(row=>row.activity_date).sort();
    return [{...summary,detailRows,firstDate:dates[0],lastDate:dates[dates.length-1],
      timeResourcesCount:new Set(detailRows.flatMap(row=>row.employee_id?[row.employee_id]:[])).size}];
  });
  const canApply=(summary:ProjectSummary,decision:'approved'|'rejected')=>{
    const count=resourceTimeDecisionRows(summary.detailRows,decision,selfEmployeeId).length;
    return !rejection&&canDecide&&count>0&&count<=timeValidationBatchLimit;
  };
  const currentRejection=pending.find(summary=>summary.id===rejection?.summary.id);
  const currentRows=currentRejection?resourceTimeDecisionRows(currentRejection.detailRows,'rejected',selfEmployeeId):[];
  const resumed=Boolean(rejection?.reviewedRows);
  const scopeValid=Boolean(!checking&&canDecide);
  const remainder=rejection&&(rejectionFailed||resumed)&&scopeValid
   ?resourceTimeRejectionRemainder(rejection.reviewedRows??rejection.summary.detailRows,currentRows,canonicalEntries,selfEmployeeId):null;
  const checkedRows=resumed
   ?(remainder?.rows??[]).filter(row=>rejection?.summary.detailRows.some(selected=>selected.id===row.id))
   :currentRows;
  const sameRejection=!!rejection&&resourceTimeSameDecisionRows(rejection.summary.detailRows,checkedRows);
  const offeredRows=resumed?checkedRows:remainder?.rows??[];
  const offeredRemainder=!!rejection&&rejectionFailed&&!sameRejection&&offeredRows.length>0;
  const rejectionReason=rejection?.confirmedRemainderCount?undefined:
   checking?(english?'Checking the time entries…':'Vérification des pointages…'):
   !canDecide?(english?'Current data or approval authority could not be verified.':'Les données actuelles ou l’autorisation de validation n’ont pas pu être vérifiées.'):
   !sameRejection?(english?'This batch has changed. Review the remaining entries before rejecting them.':'Ce lot a changé. Vérifiez les pointages restants avant de les refuser.'):undefined;
  function reviewRemainder(){
   if(!rejection||!offeredRemainder||!remainder||loading||submitting.current)return;
   setRejection({...rejection,reviewedRows:rejection.reviewedRows??rejection.summary.detailRows,summary:{...rejection.summary,detailRows:offeredRows}});
  }
  async function confirmRejection(){
   const comment=rejection?.comment.trim();
   if(!rejection||!comment||rejectionReason||rejection.confirmedRemainderCount||loading||submitting.current)return;
   submitting.current=true;
   try {
    await onReject(rejection.summary,comment);
    if(resumed)setRejection({...rejection,confirmedRemainderCount:rejection.summary.detailRows.length});
    else setRejection(null);
   } catch {
    // The mutation exposes the failure. Keep the reviewed batch and reason.
   } finally {
    submitting.current=false;
   }
  }

  const decisions = (summary: ProjectSummary) => (
    <details
      className="relative inline-flex"
      onClick={(event) => event.stopPropagation()}
    >
      <summary aria-label={`Décisions de validation ${summary.project_designation}`} className="inline-flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 [&::-webkit-details-marker]:hidden">
        <MoreHorizontal className="h-3.5 w-3.5" />
      </summary>
      <div className="absolute right-0 top-10 z-40 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => onView(summary)}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold text-sky-700 transition hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-900/30"
        >
          <Eye className="h-4 w-4" />
          Voir le détail
        </button>
        <button
          type="button"
          disabled={loading||checking||!canApply(summary,'approved')}
          title={canApply(summary,'approved')?undefined:'Aucune ligne approuvable ou lot supérieur à 62 lignes.'}
          onClick={() => onApprove(summary)}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50 dark:text-emerald-300 dark:hover:bg-emerald-900/30"
        >
          <CheckCircle2 className="h-4 w-4" />
          Valider
        </button>
        <button
          type="button"
          disabled={loading||checking||!canApply(summary,'rejected')}
          title={canApply(summary,'rejected')?undefined:'Aucune ligne refusable ou lot supérieur à 62 lignes.'}
          onClick={()=>{
            const detailRows=resourceTimeDecisionRows(summary.detailRows,'rejected',selfEmployeeId);
            setRejection({summary:{...summary,detailRows},comment:''});
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50 dark:text-rose-300 dark:hover:bg-rose-900/30"
        >
          <X className="h-4 w-4" />
          Refuser
        </button>
      </div>
    </details>
  );

return <><ResourceDataTable label="Validations indépendantes des pointages" rows={pending} contextKey="rh-time-validations" onSelect={onView} emptyTitle="Aucun pointage à valider" emptyDescription="Aucune ligne en attente dans le périmètre accessible." columns={[
 {key:'project',label:'Projet / activité',value:row=>row.project_designation,filter:{kind:'text'}},{key:'code',label:'Code',value:row=>row.project_number},
 {key:'from',label:'Début',value:row=>row.firstDate,render:row=>formatDate(row.firstDate),filter:{kind:'date'}},{key:'to',label:'Fin',value:row=>row.lastDate,render:row=>formatDate(row.lastDate),filter:{kind:'date'}},
 {key:'resourcesTime',label:'Ressources Temps',value:row=>row.timeResourcesCount,filter:{kind:'number'}},{key:'resources',label:'Ressources liées',value:row=>row.resourcesCount,filter:{kind:'number'}},{key:'hours',label:'Heures saisies',value:row=>projectTotals(row).hours,render:row=>formatHours(projectTotals(row).hours)},
 {key:'cost',label:'Coût valorisé',value:()=>null,render:row=><TimeMoneyValue entries={row.detailRows}/>,cellClassName:'text-right tabular-nums',badge:false},
 {key:'status',label:'État',value:()=> 'À valider',render:()=><HrStatusBadge status="submitted" label="À valider"/>}
 ]} actions={decisions}
 renderCard={row=><article className="space-y-3 rounded-lg border p-4"><div className="flex items-start justify-between gap-2"><h3 className="text-sm font-semibold">{row.project_number} · {row.project_designation}</h3>{decisions(row)}</div><p className="text-xs">{formatDate(row.firstDate)} → {formatDate(row.lastDate)} · {row.resourcesCount??"Non disponible"} ressources</p><p className="text-sm">{formatHours(projectTotals(row).hours)} · <TimeMoneyValue entries={row.detailRows}/></p><HrStatusBadge status="submitted" label="À valider"/></article>}
 legend="La décision serveur exige une autorité habilitée et indépendante de la personne. Les heures approuvées sont immuables."
 />
 {rejection&&<P6Drawer title={(english?'Reject time entries':'Refuser les pointages')+' · '+rejection.summary.project_number}
   subtitle={english?'Only the entries and versions reviewed when this drawer opened will be submitted.':'Seuls les pointages et versions contrôlés à l’ouverture de ce tiroir seront transmis.'}
   onClose={closeRejection} size="standard" footer={<>
    <P6Button disabled={loading} onClick={closeRejection}>{rejection.confirmedRemainderCount?(english?'Close':'Fermer'):(english?'Cancel':'Annuler')}</P6Button>
    {!rejection.confirmedRemainderCount&&<P6Button variant="danger" loading={loading} disabled={!rejection.comment.trim()||!!rejectionReason} disabledReason={rejectionReason} onClick={()=>void confirmRejection()}>{resumed?(english?'Confirm rejection of the remaining entries':'Confirmer le refus du reliquat'):(english?'Confirm rejection':'Confirmer le refus')}</P6Button>}
   </>}>
   <div className="space-y-3">
    <p>{english?'Entries in the batch':'Pointages du lot'} · {formatP6Number(rejection.summary.detailRows.length,{locale:english?'en':'fr'})}</p>
    {rejectionFailed&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{english?'The rejection was not confirmed. Your reason is preserved in this drawer. Check the current entries before trying again.':'Le refus n’a pas été confirmé. Votre motif est conservé dans ce tiroir. Vérifiez les pointages actuels avant de réessayer.'}</p>}
    {rejectionReason&&<p role="status" className="text-sm text-amber-800 dark:text-amber-200">{rejectionReason}</p>}
    {(rejectionFailed||resumed)&&<p role="status" className="text-sm text-amber-800 dark:text-amber-200">
     {remainder
      ?(english?'Entries from the original batch still requiring verification':'Pointages du lot initial à vérifier')+` · ${formatP6Number(remainder.unavailable+(resumed?remainder.rows.length-checkedRows.length:0),{locale:english?'en':'fr'})}`
      :(english?'The current status of the original batch could not be verified.':'L’état actuel du lot initial n’a pas pu être vérifié.')}
    </p>}
    {offeredRemainder&&remainder&&<P6Button disabled={loading} onClick={reviewRemainder}>
      {english?'Review remaining unchanged entries':'Examiner les pointages restants inchangés'} · {formatP6Number(offeredRows.length,{locale:english?'en':'fr'})}
    </P6Button>}
    {resumed&&!rejection.confirmedRemainderCount&&<ul className="list-disc space-y-1 pl-5 text-sm">
     {rejection.summary.detailRows.map(row=><li key={row.id}>{row.full_name} · {formatP6Date(row.activity_date,{locale:english?'en':'fr'})}</li>)}
    </ul>}
    {rejection.confirmedRemainderCount&&<p role="status" className="text-sm">{english?'Rejection confirmed only for the reviewed remaining entries.':'Refus confirmé pour le seul reliquat contrôlé.'}</p>}
    {refreshFailed&&<P6Button disabled={checking||loading} onClick={onRefresh}>{english?'Reload time entries':'Recharger les pointages'}</P6Button>}
    <label className="block text-sm">{english?'Reason and requested correction':'Motif et correction attendue'}
     <textarea className={hrInputClassName+' mt-2 min-h-24 w-full'} disabled={loading||Boolean(rejection.confirmedRemainderCount)} value={rejection.comment} onChange={event=>setRejection({...rejection,comment:event.target.value})}/>
    </label>
   </div>
  </P6Drawer>}
 {confirmation}
 </>;
}

function aggregateByMonth(entries: TimeEntry[],money:MoneyValuationContext) {
  const buckets=new Map<string,TimeEntry[]>();
  const map = new Map<string,{key:string;month:string;avv:number;management:number;production:number;rework:number;training:number;ic:number;purchase:number;expense:number}>();
  entries.forEach((entry) => {
      const date = dateAtNoon(entry.activity_date);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const row = map.get(key) || {
        key,
        month: `${getFrenchMonth(entry.activity_date)} ${date.getFullYear()}`,
        avv: 0,
        management: 0,
        production: 0,
        rework: 0,
        training: 0,
        ic: 0,
        purchase: 0,
        expense: 0,
      };
      row.avv += Number(entry.avv_hours || 0);
      row.management += Number(entry.management_hours || 0);
      row.production += Number(entry.production_hours || 0);
      row.rework += Number(entry.rework_hours || 0);
      row.training += Number(entry.training_hours || 0);
      row.ic += Number(entry.intercontract_hours || 0);
      row.purchase += Number(entry.purchase_cost || 0);
      row.expense += Number(entry.expense_cost || 0);
      map.set(key, row);buckets.set(key,[...(buckets.get(key)??[]),entry]);
    });
  return Array.from(map.values()).map(row=>({...row,key:String(row.key),month:String(row.month),purchase:timeMoneyNumeric(valueTimeScope(buckets.get(row.key)??[],money,'purchase').total_amount),expense:timeMoneyNumeric(valueTimeScope(buckets.get(row.key)??[],money,'expense').total_amount)})).sort((a,b)=>a.key.localeCompare(b.key));
}

function GraphsPanel({
  entries: filteredEntries,
  summaries,
}: {
  entries: TimeEntry[];
  summaries: ProjectSummary[];
}) {
  const english = useP6SelectorLanguage() === 'EN';
  const money = useTimeMoney();
  const entries = filteredEntries.filter((entry) => !isArchived(entry));
  if (entries.length === 0) {
    return <P6EmptyState
      title={english ? 'No active time entries to analyse' : 'Aucun pointage actif à analyser'}
      description={english ? 'Archived entries remain available in the time register.' : 'Les pointages archivés restent accessibles dans le registre.'}
    />;
  }
  const valuation = valueTimeScope(entries,money);
  const currency = money.reporting_currency ?? '';
  const monthly = aggregateByMonth(entries,money);
  const projects = summaries.filter((summary) => summary.detailRows.some((entry) => !isArchived(entry))).map((summary) => {
    const totals = projectTotals(summary);
    return {
      name: summary.activity_type==='intercontract'?'Intercontrat (hors projet)':summary.project_designation||summary.project_number,
      hours: totals.hours,
      cost: timeMoneyNumeric(valueTimeScope(summary.detailRows,money).total_amount),
      rework: totals.rework,
      training: totals.training,
      ic: totals.intercontract,
    };
  });
  const rubric = [
    {
      name: "AVV",
      value: entries.reduce((sum, row) => sum + Number(row.avv_hours || 0), 0),
    },
    {
      name: "Management",
      value: entries.reduce(
        (sum, row) => sum + Number(row.management_hours || 0),
        0,
      ),
    },
    {
      name: "Production",
      value: entries.reduce(
        (sum, row) => sum + Number(row.production_hours || 0),
        0,
      ),
    },
    {
      name: "Reprise",
      value: entries.reduce(
        (sum, row) => sum + Number(row.rework_hours || 0),
        0,
      ),
    },
    {
      name: "Formation",
      value: entries.reduce(
        (sum, row) => sum + Number(row.training_hours || 0),
        0,
      ),
    },
    {
      name: "IC",
      value: entries.reduce(
        (sum, row) => sum + Number(row.intercontract_hours || 0),
        0,
      ),
    },
  ];
  const exportSeries = [
    { key: "production", label: "Production", color: chartColors.emerald },
    { key: "avv", label: "AVV", color: chartColors.amber },
    { key: "management", label: "Management", color: chartColors.indigo },
    { key: "training", label: "Formation", color: chartColors.sky },
    { key: "ic", label: "Intercontrat", color: chartColors.slate },
    { key: "rework", label: "Reprise", color: chartColors.red },
  ];
  return (
    <div className="space-y-5"><p role="status" className="text-xs text-amber-700 dark:text-amber-300">{valuation.status==='REPORTING_NOT_CONFIGURED'?'Devise de reporting non configurée':valuation.status!=='COMPLETE'?'Consolidation incomplète · '+valuation.converted_count+'/'+valuation.total_count+' montants valorisés':currency+' · devise de reporting'}</p>
      <HrSectionCard
        icon={BarChart3}
        title="Analyse décisionnelle"
        description="Lecture consolidée des heures, coûts, projets, intercontrat, reprises, formations, achats et frais."
        right={
          <span className="whitespace-nowrap rounded-full border border-indigo-100 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm dark:border-indigo-900 dark:bg-slate-900 dark:text-indigo-300">
            {entries.length} lignes
          </span>
        }
      >
        <p className="text-sm text-slate-500 dark:text-slate-300">
          Les graphiques utilisent les données du périmètre filtré et peuvent
          être copiés ou agrandis comme sur Ressources.
        </p>
      </HrSectionCard>
      <P6ChartGrid>
        <ResourceTimeProjectHoursChart points={projects}
          title={english?'Hours by project':'Heures par projet'}
          description={english?'Time entries consolidated by project number.':'Volume total de pointages consolidé par numéro de projet.'}/>
        <HrChartCard
          title="Répartition par rubrique"
          description="AVV, management, production, reprise, formation et intercontrat."
          exportConfig={{
            type: "bar",
            data: rubric,
            nameKey: "name",
            series: [
              { key: "value", label: "Heures", color: chartColors.emerald },
            ],
            unit: " h",
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rubric}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar
                dataKey="value"
                name="Heures"
                fill={chartColors.emerald}
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </HrChartCard>
        <HrChartCard
          title="Évolution mensuelle des rubriques"
          description="Production, AVV, management, formation, IC et reprise avec les couleurs de référence."
          exportConfig={{
            type: "line",
            data: monthly,
            nameKey: "month",
            series: exportSeries,
            unit: " h",
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="production"
                name="Production"
                stroke={chartColors.emerald}
                strokeWidth={3}
              />
              <Line
                type="monotone"
                dataKey="avv"
                name="AVV"
                stroke={chartColors.amber}
                strokeWidth={3}
              />
              <Line
                type="monotone"
                dataKey="management"
                name="Management"
                stroke={chartColors.indigo}
                strokeWidth={3}
              />
              <Line
                type="monotone"
                dataKey="training"
                name="Formation"
                stroke={chartColors.sky}
                strokeWidth={3}
              />
              <Line
                type="monotone"
                dataKey="ic"
                name="IC"
                stroke={chartColors.slate}
                strokeWidth={3}
              />
              <Line
                type="monotone"
                dataKey="rework"
                name="Reprise"
                stroke={chartColors.red}
                strokeWidth={3}
              />
            </LineChart>
          </ResponsiveContainer>
        </HrChartCard>
        <HrChartCard
          title="Coûts par projet"
          description="Références de coût datées et figées dans les pointages, achats et frais recensés converties dans la devise de reporting selon la politique applicable ; distinctes du réel comptable."
          exportConfig={{
            type: "bar",
            data: projects.map(row=>({name:row.name,cost:row.cost})),
            nameKey: "name",
            series: [{ key: "cost", label: "Coût", color: chartColors.indigo }],
            unit: currency||'devise de reporting non configurée',
          }}
        >
          {projects.some(row=>row.cost!==null)?<ResponsiveContainer width="100%" height="100%">
            <BarChart data={projects}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar
                dataKey="cost"
                name={currency?'Coût ('+currency+')':'Coût non disponible'}
                fill={chartColors.indigo}
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>:<P6EmptyState title="Valorisation indisponible" description={valuation.status==='REPORTING_NOT_CONFIGURED'?'Devise de reporting non configurée.':'Règle ou taux de conversion manquant. Consultez le détail des coûts.'}/>}
        </HrChartCard>
        <HrChartCard
          title="Reprises par projet"
          description="Heures de reprise à analyser pour la qualité et la marge projet."
          exportConfig={{
            type: "bar",
            data: projects,
            nameKey: "name",
            series: [
              { key: "rework", label: "Reprise", color: chartColors.rose },
            ],
            unit: " h",
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={projects}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar
                dataKey="rework"
                name="Reprise"
                fill={chartColors.rose}
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </HrChartCard>
        <HrChartCard
          title="Formation par projet"
          description="Temps de formation déclaré, à rapprocher du plan de développement."
          exportConfig={{
            type: "bar",
            data: projects,
            nameKey: "name",
            series: [
              { key: "training", label: "Formation", color: chartColors.sky },
            ],
            unit: " h",
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={projects}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar
                dataKey="training"
                name="Formation"
                fill={chartColors.sky}
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </HrChartCard>
        <HrChartCard
          title="Intercontrat par projet"
          description="Suivi mensuel et annuel des heures non affectées à la production."
          exportConfig={{
            type: "bar",
            data: projects,
            nameKey: "name",
            series: [{ key: "ic", label: "IC", color: chartColors.slate }],
            unit: " h",
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={projects}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar
                dataKey="ic"
                name="IC"
                fill={chartColors.slate}
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </HrChartCard>
        <HrChartCard
          title="Achats et frais par mois"
          description="Dépenses hors coûts horaires, ventilées dans le total projet."
          exportConfig={{
            type: "line",
            data: monthly,
            nameKey: "month",
            series: [
              { key: "purchase", label: "Achats", color: chartColors.indigo },
              { key: "expense", label: "Frais", color: chartColors.amber },
            ],
            unit: currency||'devise de reporting non configurée',
          }}
        >
          {monthly.some(row=>row.purchase!==null||row.expense!==null)?<ResponsiveContainer width="100%" height="100%">
            <LineChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="purchase"
                name="Achats"
                stroke={chartColors.indigo}
                strokeWidth={3}
              />
              <Line
                type="monotone"
                dataKey="expense"
                name="Frais"
                stroke={chartColors.amber}
                strokeWidth={3}
              />
            </LineChart>
          </ResponsiveContainer>:<P6EmptyState title="Valorisation indisponible" description={valuation.status==='REPORTING_NOT_CONFIGURED'?'Devise de reporting non configurée.':'Règle ou taux de conversion manquant. Consultez le détail des coûts.'}/>}
        </HrChartCard>
      </P6ChartGrid>
    </div>
  );
}

const timeAlertLabel={
 en:{submitted:'Submitted for approval',draft:'Drafts and rejected entries','missing-cost':'Missing labour cost references'},
 fr:{submitted:'Soumis à validation',draft:'Brouillons et pointages refusés','missing-cost':'Références de coût de travail manquantes'},
};

function AlertsPanel({ entries,onOpen }: { entries: TimeEntry[];onOpen:(kind:TimeAlertKind)=>void }) {
  const english=useP6SelectorLanguage()==='EN';
  const locale=english?'en-GB':'fr-FR';
  const alerts=resourceTimeAlerts(entries,getHours,getRate);
  const {rows,active,worked}=alerts;
  const format=(value:number)=>new Intl.NumberFormat(locale).format(value);
  const hours=(value:number)=>active.length?`${format(value)} h`:'—';
  const open=(kind:TimeAlertKind,label:string)=>rows[kind].length>0&&<P6Button onClick={()=>onOpen(kind)}>{label}</P6Button>;
  const totals = active.reduce(
    (acc, row) => {
      acc.avv += Number(row.avv_hours || 0);
      acc.management += Number(row.management_hours || 0);
      acc.production += Number(row.production_hours || 0);
      acc.rework += Number(row.rework_hours || 0);
      acc.training += Number(row.training_hours || 0);
      acc.ic += Number(row.intercontract_hours || 0);
      return acc;
    },
    {
      avv: 0,
      management: 0,
      production: 0,
      rework: 0,
      training: 0,
      ic: 0,
    },
  );
  return (
    <HrSectionCard
      icon={Bell}
      title={english?'Time alerts':'Alertes Temps'}
      description={english?'Review submitted entries, drafts and missing cost references in the current scope.':'Contrôlez les pointages soumis, les brouillons et les références de coût du périmètre.'}
    >
      <GoldenAlertsShell>
        <GoldenBlock className="h-full" semantic="alert-summary" icon={Gauge} title={english?'Summary':'Synthèse'}>
          <div className="space-y-2">
            <P6BusinessAlert
              title={english?'Entered hours':'Heures saisies'}
              observed={active.length?`${format(active.reduce((sum,row)=>sum+getHours(row),0))} h`:(english?'No active time entries in this scope.':'Aucun pointage actif dans ce périmètre.')}
              tone="info"
            />
            <P6BusinessAlert
              title={english?'Labour cost coverage':'Couverture des coûts de travail'}
              observed={worked.length?`${format(worked.length-rows['missing-cost'].length)} / ${format(worked.length)} ${english?'entries with hours have a rate and currency.':'pointages avec heures disposent d’un tarif et d’une devise.'}`:(english?'No entry with hours can be assessed.':'Aucun pointage avec des heures à évaluer.')}
              tone={rows['missing-cost'].length?'risk':worked.length?'resolved':'info'}
              source={english?'Canonical time entries':'Pointages canoniques'}
              action={open('missing-cost',english?'View missing cost references':'Voir les références de coût manquantes')}
            />
          </div>
        </GoldenBlock>
        <GoldenBlock className="h-full" semantic="alert" icon={AlertTriangle} title={english?'Alerts':'Alertes'}>
          <div className="space-y-2">
            <P6BusinessAlert
              title={timeAlertLabel[english?'en':'fr'].submitted}
              observed={`${format(rows.submitted.length)} ${english?'entries submitted to the manager.':'pointages soumis au responsable.'}`}
              tone={rows.submitted.length?'warning':'info'}
              action={open('submitted',english?'View submitted entries':'Voir les pointages soumis')}
            />
            <P6BusinessAlert
              title={timeAlertLabel[english?'en':'fr'].draft}
              observed={`${format(rows.draft.length)} ${english?'entries awaiting completion and submission.':'pointages à compléter et à soumettre.'}`}
              tone="info"
              action={open('draft',english?'View drafts':'Voir les brouillons')}
            />
          </div>
        </GoldenBlock>
        <GoldenBlock className="h-full" semantic="recommendation" icon={Lightbulb} title={english?'Recommendations':'Recommandations'}>
          <div className="space-y-2">
            <P6BusinessAlert
              title={english?'Weekly close':'Clôture hebdomadaire'}
              observed={english?'Complete drafts or correct rejected time entries before submitting them for manager approval.':'Complétez les brouillons ou corrigez les pointages refusés avant de les soumettre au responsable.'}
              tone="info"
            />
            <P6BusinessAlert
              title={english?'Missing costs':'Coûts manquants'}
              observed={english?'Check the resource contract and rate currency before reconciling time with Finance.':'Vérifiez le contrat et la devise du tarif avant de rapprocher Temps et Finance.'}
              tone="info"
            />
          </div>
        </GoldenBlock>
      </GoldenAlertsShell>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <HrMetricCard meaning="context"
          icon={BriefcaseBusiness}
          label={english?'Presales':'AVV'}
          value={hours(totals.avv)}
          description={english?'Recorded presales hours.':'Avant-vente déclarée.'}
          accent="amber"
        />
        <HrMetricCard
          icon={Users}
          label="Management"
          value={hours(totals.management)}
          description={english?'Management and coordination.':'Pilotage et coordination.'}
          accent="indigo"
        />
        <HrMetricCard
          icon={CheckCircle2}
          label="Production"
          value={hours(totals.production)}
          description={english?'Recorded project production hours.':'Heures de production projet saisies.'}
          accent="emerald"
        />
        <HrMetricCard
          icon={AlertTriangle}
          label={english?'Rework':'Reprise'}
          value={hours(totals.rework)}
          description={english?'Review rework for quality and margin.':'Reprises à analyser pour la qualité et la marge.'}
          accent="rose"
        />
        <HrMetricCard
          icon={GraduationCap}
          label={english?'Training':'Formation'}
          value={hours(totals.training)}
          description={english?'Training and development.':'Formation et développement.'}
          accent="sky"
        />
        <HrMetricCard
          icon={Clock3}
          label={english?'Unassigned':'Intercontrat'}
          value={hours(totals.ic)}
          description={english?'Unassigned hours in this scope.':'Heures d’intercontrat du périmètre.'}
          accent="slate"
        />
        <HrMetricCard
          icon={Archive}
          label={english?'Purchases':'Achats'}
          value={active.length?<TimeMoneyValue entries={active} kind="purchase"/>:'—'}
          description={english?'Purchases recorded against projects.':'Achats déclarés sur projets.'}
          accent="indigo"
        />
        <HrMetricCard
          icon={Gauge}
          label={english?'Expenses':'Frais'}
          value={active.length?<TimeMoneyValue entries={active} kind="expense"/>:'—'}
          description={english?'Recorded business expenses.':'Frais professionnels déclarés.'}
          accent="amber"
        />
      </div>
    </HrSectionCard>
  );
}

type ResourceProjectSummary = {
  sourceEntries:TimeEntry[];
  moneyParts:ResourceMoneyPart[];purchaseParts:ResourceMoneyPart[];expenseParts:ResourceMoneyPart[];
  key: string;
  employee_id: string|null;
  employee_number?: string | null;
  full_name: string;
  project_number: TimeEntry['project_number'];
  project_designation: TimeEntry['project_designation'];
  avv: number;
  management: number;
  production: number;
  rework: number;
  training: number;
  intercontract: number;
  purchase: number;
  expense: number;
  totalHours: number;
  totalCost: number;
};

function buildResourceProjectSummaries(entries: TimeEntry[]) {
  const grouped = new Map<string, ResourceProjectSummary>();
  entries
    .filter((row) => !isArchived(row) && !row.is_availability_row)
    .forEach((row) => {
      const key = `${row.employee_id}:${resourceTimeProjectKey(row)}`;
      const current = grouped.get(key) || {
        key,
        sourceEntries:[] as TimeEntry[],
        employee_id: row.employee_id,
        employee_number: row.employee_number,
        full_name: row.full_name,
        project_number: row.project_number,
        project_designation: row.project_designation,
        avv: 0,
        management: 0,
        production: 0,
        rework: 0,
        training: 0,
        intercontract: 0,
        purchase: 0,
        expense: 0,
        totalHours: 0,
        totalCost: 0,
        moneyParts:[] as ResourceMoneyPart[],purchaseParts:[] as ResourceMoneyPart[],expenseParts:[] as ResourceMoneyPart[],
      };
      current.avv += Number(row.avv_hours || 0);
      current.management += Number(row.management_hours || 0);
      current.production += Number(row.production_hours || 0);
      current.rework += Number(row.rework_hours || 0);
      current.training += Number(row.training_hours || 0);
      current.intercontract += Number(row.intercontract_hours || 0);
      current.purchase += Number(row.purchase_cost || 0);
      current.expense += Number(row.expense_cost || 0);
      current.totalHours += getHours(row);
      current.sourceEntries.push(row);
      current.moneyParts.push(...resourceTimeMoneyParts(row));current.purchaseParts.push(...resourceTimeMoneyParts(row,'purchase'));current.expenseParts.push(...resourceTimeMoneyParts(row,'expense'));
      current.totalCost=resourceMoneySummary(current.moneyParts).single?.amount??NaN;
      grouped.set(key, current);
    });
  return Array.from(grouped.values()).sort(
    (a, b) =>
      a.full_name.localeCompare(b.full_name, "fr") ||
      (a.project_number??'').localeCompare(b.project_number??'', "fr"),
  );
}

const resourceSummaryExportColumns: (ExportColumn<ResourceProjectSummary>&{render?:(row:ResourceProjectSummary)=>ReactNode})[] = [
  { key: "resource", label: "Ressource", value: (row) => row.full_name },
  {
    key: "employee_number",
    label: "Matricule",
    value: (row) => row.employee_number,
  },
  {
    key: "project_number",
    label: "N° projet",
    value: (row) => row.project_number,
  },
  {
    key: "project_name",
    label: "Nom du projet",
    value: (row) => row.project_designation,
  },
  { key: "avv", label: "AVV (h)", value: (row) => row.avv },
  {
    key: "management",
    label: "Management (h)",
    value: (row) => row.management,
  },
  {
    key: "production",
    label: "Production (h)",
    value: (row) => row.production,
  },
  { key: "rework", label: "Reprise (h)", value: (row) => row.rework },
  {
    key: "training",
    label: "Formation (h)",
    value: (row) => row.training,
  },
  {
    key: "intercontract",
    label: "Intercontrat (h)",
    value: (row) => row.intercontract,
  },
  { key: "purchase", label: "Achats valorisés", value: () => null, render:(row:ResourceProjectSummary)=><TimeMoneyValue entries={row.sourceEntries} kind="purchase"/> },
  { key: "expense", label: "Frais valorisés", value: () => null, render:(row:ResourceProjectSummary)=><TimeMoneyValue entries={row.sourceEntries} kind="expense"/> },
  {
    key: "total_hours",
    label: "Total heures",
    value: (row) => row.totalHours,
  },
  {
    key: "total_cost",
    label: "Coût valorisé",
    value: () => null,
    render:(row:ResourceProjectSummary)=><TimeMoneyValue entries={row.sourceEntries}/>,
  },
];

function TimeSummariesPanel({ entries,selectedResourceId,onSelectedResourceIdChange }: { entries: TimeEntry[];selectedResourceId:string;onSelectedResourceIdChange:(value:string)=>void }) {
 const money=useTimeMoney();
  const rows = buildResourceProjectSummaries(entries);
  const resources = Array.from(
    rows.reduce((map, row) => {
      const current = map.get(row.employee_id) || {
        employee_id: row.employee_id,
        full_name: row.full_name,
        employee_number: row.employee_number,
        rows: [] as ResourceProjectSummary[],
      };
      current.rows.push(row);
      map.set(row.employee_id, current);
      return map;
    }, new Map<string|null, { employee_id: string|null; full_name: string; employee_number?: string | null; rows: ResourceProjectSummary[] }>())
      .values(),
  );
const consolidated=resources.map(resource=>({...resource,id:resource.employee_id??undefined,totalHours:resource.rows.reduce((sum,row)=>sum+row.totalHours,0),money:resourceMoneySummary(resource.rows.flatMap(row=>row.moneyParts)),sourceEntries:resource.rows.flatMap(row=>row.sourceEntries)}));
 const current=consolidated.find(resource=>resource.id===selectedResourceId);
 return <><ResourceDataTable label="Synthèse Temps par ressource" rows={consolidated} contextKey="rh-time-resource-summary" onSelect={row=>{if(row.id)onSelectedResourceIdChange(row.id);}} columns={[
 {key:'resource',label:'Ressource',value:row=>row.full_name,filter:{kind:'text'}},{key:'number',label:'Matricule',value:row=>row.employee_number},
 {key:'projects',label:'Projets / activités',value:row=>row.rows.length,filter:{kind:'number'}},{key:'hours',label:'Heures saisies',value:row=>row.totalHours,render:row=>formatHours(row.totalHours),filter:{kind:'number'}},
 {key:'cost',label:'Coût valorisé'+(money.reporting_currency?' ('+money.reporting_currency+')':''),value:row=>timeMoneyNumeric(valueTimeScope(row.sourceEntries,money).total_amount),render:row=><TimeMoneyValue entries={row.sourceEntries}/>,filter:{kind:'number'},cellClassName:'text-right tabular-nums',badge:false}
 ]} actions={({id,full_name})=>id?<P6ActionMenu label={full_name} onView={()=>onSelectedResourceIdChange(id)}/>:null}
 renderCard={row=><article className="space-y-3 rounded-lg border p-4"><h3 className="text-sm font-semibold">{row.full_name}</h3><p className="text-xs">{row.employee_number||'Matricule non renseigné'} · {row.rows.length} projets / activités</p><dl className="grid grid-cols-2 gap-3 text-xs"><div><dt>Heures saisies</dt><dd className="mt-1 font-medium">{formatHours(row.totalHours)}</dd></div><div><dt>Coûts de référence</dt><dd className="mt-1 font-medium"><TimeMoneyValue entries={row.sourceEntries}/></dd></div></dl>{row.id&&<P6Button onClick={()=>{if(row.id)onSelectedResourceIdChange(row.id);}}>Voir les projets et rubriques</P6Button>}</article>}
 legend="Consolidation des saisies par identifiants canoniques. Les rubriques et chaque projet restent accessibles dans le détail ; le réel approuvé est une mesure distincte."
 />
 {current&&<P6Drawer title={'Temps · '+current.full_name} subtitle={current.employee_number??'Ressource canonique'} onClose={()=>onSelectedResourceIdChange('')} size="xl" expandable><ResourceDataTable<ResourceProjectSummary & {id:string}> label="Projets et rubriques de la ressource" rows={current.rows.map(row=>({...row,id:row.key}))} columns={resourceSummaryExportColumns.map(column=>({...column,value:row=>{if(['purchase','expense','total_cost'].includes(column.key))return timeMoneyNumeric(valueTimeScope(row.sourceEntries,money,column.key==='purchase'?'purchase':column.key==='expense'?'expense':'total').total_amount);const value=column.value(row);return typeof value==='boolean'?String(value):value;}}))} exportConfig={{fileName:'rh_temps_ressource_projet'}} contextKey="rh-time-resource-projects"/></P6Drawer>}
 </>;
}

const exportColumns: ExportColumn<TimeEntry>[] = [
  {key:'cost_currency',label:'Devise coût de travail',value:row=>row.cost_currency??null},
  {key:'purchase_currency',label:'Devise achats',value:row=>row.purchase_currency??null},
  {key:'expense_currency',label:'Devise frais',value:row=>row.expense_currency??null},
  {
    key: "project_number",
    label: "N° projet",
    value: (row) => row.project_number,
  },
  {
    key: "project_designation",
    label: "Désignation projet",
    value: (row) => row.project_designation,
  },
  { key: "employee", label: "Ressource", value: (row) => row.full_name },
  {
    key: "employee_number",
    label: "Matricule",
    value: (row) => row.employee_number,
  },
  { key: "date", label: "Date", value: (row) => row.activity_date },
  { key: "day", label: "Jour", value: (row) => getDayName(row.activity_date) },
  {
    key: "week",
    label: "Semaine",
    value: (row) => getWeekNumber(row.activity_date),
  },
  {
    key: "month",
    label: "Mois",
    value: (row) => getFrenchMonth(row.activity_date),
  },
  {
    key: "hourly_cost",
    label: "Coût horaire chargé",
    value: (row) => Number.isFinite(getRate(row)) ? getRate(row) : "MANQUANT",
  },
  {
    key: "absence",
    label: "Absence / férié",
    value: (row) => row.absence_label,
  },
  { key: "avv_hours", label: "AVV (h)", value: (row) => row.avv_hours },
  {
    key: "management_hours",
    label: "Management (h)",
    value: (row) => row.management_hours,
  },
  {
    key: "production_hours",
    label: "Production (h)",
    value: (row) => row.production_hours,
  },
  {
    key: "rework_hours",
    label: "Reprise (h)",
    value: (row) => row.rework_hours,
  },
  {
    key: "training_hours",
    label: "Formation (h)",
    value: (row) => row.training_hours,
  },
  {
    key: "intercontract_hours",
    label: "Intercontrat (h)",
    value: (row) => row.intercontract_hours,
  },
  {
    key: "avv_cost",
    label: "AVV",
    value: (row) => rubricCost(row, "avv_cost", "avv_hours"),
  },
  {
    key: "management_cost",
    label: "Management",
    value: (row) => rubricCost(row, "management_cost", "management_hours"),
  },
  {
    key: "production_cost",
    label: "Production",
    value: (row) => rubricCost(row, "production_cost", "production_hours"),
  },
  {
    key: "rework_cost",
    label: "Reprise",
    value: (row) => rubricCost(row, "rework_cost", "rework_hours"),
  },
  {
    key: "training_cost",
    label: "Formation",
    value: (row) => rubricCost(row, "training_cost", "training_hours"),
  },
  {
    key: "intercontract_cost",
    label: "Intercontrat",
    value: (row) =>
      rubricCost(row, "intercontract_cost", "intercontract_hours"),
  },
  {
    key: "purchase_cost",
    label: "Achat",
    value: (row) => row.purchase_cost,
  },
  { key: "expense_cost", label: "Frais", value: (row) => row.expense_cost },
  {
    key: "total_hours",
    label: "Total pointage (h)",
    value: (row) => getHours(row),
  },
  { key: "total_cost", label: "Total source homogène", value: (row) => resourceTimeMoney([row]).single?.amount??null },
  {key:"source_total_currency",label:"Devise du total source",value:row=>resourceTimeMoney([row]).single?.currency??null},
  {
    key: "validation",
    label: "Validation N+1",
    value: (row) => statusLabel(row.validation_manager_status || row.status),
  },
  {
    key: "comments",
    label: "Commentaires",
    value: (row) => row.comments || row.description,
  },
];

export default function HrTimeActivitiesPage({
  params,
}: {
  params: Promise<PageParams>;
}) {
  const capabilities=useResourceCapabilities();
  const english=useP6SelectorLanguage()==='EN';
  const resourceContextCopy=resource360TimeCopy(english);
  const { orgId } = use(params);
  const {active,allowedModules,loading:tenantLoading,error:tenantError,switching:tenantSwitching,isFounder,canOpenDemo}=useP6Tenant();
  const search=useSearchParams();
  const projectDetailValues=search.getAll('timeProjectDetail');
  const demoProjection=nexaFounderScope(active?.id,isFounder&&canOpenDemo&&capabilities.canRead);
  const queryClient = useQueryClient();
  const [workspace,setWorkspace]=useWorkspaceQuery(timeWorkspaceDefaults);
  const filters:Filters=workspace;
  const setFilters=(next:Filters)=>{
    const resourcePeriodChanged=next.resource!==filters.resource||next.period!==filters.period;
    const assignmentScopeChanged=resourcePeriodChanged||next.project!==filters.project;
    if(assignmentScopeChanged){setDrawer(null);setDetailOpen(false);}
    setWorkspace({...next,...(assignmentScopeChanged?{...emptyAssignmentContext,...emptyTimeDetails}:{}),
      ...(resourcePeriodChanged?resource360TimeDefaults:{})});
  };
  const activeTab=(['entries','validations','graphs','alerts','summaries'].includes(workspace.tab)?workspace.tab:'entries') as TabKey;
  const setActiveTab=(tab:TabKey)=>setWorkspace({tab,timeAlert:'',timeAlertEntry:'',timeProjectDetail:''});
  const timeAlertValues=search.getAll('timeAlert');
  const timeAlertEntryValues=search.getAll('timeAlertEntry');
  const selectedAlert=activeTab==='alerts'&&timeAlertValues.length===1?timeAlertKind(timeAlertValues[0]):null;
  const closeTimeAlert=()=>setWorkspace({timeAlert:'',timeAlertEntry:''});

  const [detailOpen,setDetailOpen]=useState(false);
  const [rejection,setRejection]=useState<TimeRejectionDraft|null>(null);
  const archivePending=useRef(false);
  const [archive,setArchive]=useState<{summary:ProjectSummary; scope:string; stamp?:string; state:'review'|'pending'|'unconfirmed'|'conflict'|'refused'}|null>(null);
  const [archiveDismissed,setArchiveDismissed]=useState(false);
  const [archiveReceipt,setArchiveReceipt]=useState<{organizationId:string;count:number}|null>(null);
  const submissionPending=useRef(false);
  const [submission,setSubmission]=useState<{row:TimeEntry;submittedAt:string;state:'pending'|'unconfirmed'|'confirmed'|'unchanged';rejected:boolean}|null>(null);
  const [weeklyDraft,setWeeklyDraft]=useState<{organizationId:string;employeeId:string;assignment:StaffingOwnTimeScope|null}|null>(null);
  const [weeklyDraftReceipt,setWeeklyDraftReceipt]=useState<{
   organizationId:string;employeeId:string;assignment:StaffingOwnTimeScope|null;references:WeeklyDraftReference[];
  }|null>(null);
  const [weeklySubmissionReceipt,setWeeklySubmissionReceipt]=useState<{organizationId:string;assignment:StaffingOwnTimeScope;ids:string[]}|null>(null);
  const [drawer, setDrawer] = useState<{
    summary: ProjectSummary;
    mode: DrawerMode;
  } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  function clearTimePeriod(context:typeof emptyAssignmentContext|typeof resource360TimeDefaults){
    setDrawer(null);
    setDetailOpen(false);
    setWorkspace({...context,...emptyTimeDetails});
  }
  const query = useQuery({
    queryKey: ["hr-time-activities", orgId],
    queryFn: () => loadTimeData(orgId),
    enabled: !demoProjection,
  });
  const refresh = () =>
    void queryClient.invalidateQueries({
      queryKey: ["hr-time-activities", orgId],
    });
  const bulkStatusMutation = useMutation({
    mutationFn: async ({
      summary,
      status,
      comment,
    }: {
      summary: ProjectSummary;
      status: "approved"|"rejected"|"restore";
      comment?: string;
    }) => {
      if(!query.data||!capabilities.canWrite) throw Error('Autorisation d’écriture Temps requise.');
      if(status==='approved'||status==='rejected'){
        if(!capabilities.canValidate||!query.data.decisionScopeAvailable) throw Error('Autorisation de validation requise.');
        const rows=resourceTimeDecisionRows(summary.detailRows,status,query.data.selfEmployeeId);
        if(status==='rejected'&&(query.isError||query.isFetching||query.isPlaceholderData||tenantLoading||tenantSwitching||tenantError||
          active?.id!==query.data.organization.id||!allowedModules.includes('resources')||
          !resourceTimeSameDecisionRows(summary.detailRows,rows)||summary.organization_id!==query.data.organization.id))
          throw Error(english?'The reviewed time entries have changed or could not be verified.':'Les pointages contrôlés ont changé ou n’ont pas pu être vérifiés.');
        await decideTimeEntries(query.data.organization.id,rows,status,comment);
        return;
      }
      if(query.data.compatibilityNotices.length) throw Error('Autorisation d’écriture Temps requise.');
      await restoreTimeEntries(query.data.organization.id,summary.detailRows);
    },
    onSettled:()=>queryClient.invalidateQueries({queryKey:['hr-time-activities',orgId]}),
  });
  if(demoProjection)return <NexaFounderTimeRegister orgId={orgId} filters={filters} onChange={setFilters} view={activeTab} onViewChange={setActiveTab}
   detail={projectDetailValues.length===1?projectDetailValues[0]:null} onDetail={timeProjectDetail=>setWorkspace({timeProjectDetail})}/>;
  if (query.isLoading)
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm font-semibold text-slate-500 shadow-sm">
        Chargement...
      </div>
    );
  const canVerifySubmission=Boolean(!tenantLoading&&!tenantError&&!tenantSwitching&&active&&active.id===query.data?.organization.id&&
    (orgId===active.id||orgId===active.slug)&&allowedModules.includes('resources')&&capabilities.canRead);
  const alertSubmission=canVerifySubmission&&selectedAlert==='draft'&&timeAlertEntryValues.length===1&&submission?.row.id===timeAlertEntryValues[0]&&
    submission.row.organization_id===query.data?.organization.id?submission:null;
  const recoveringSubmission=Boolean(alertSubmission&&(alertSubmission.state==='pending'||alertSubmission.state==='unconfirmed'));
  const recoveringArchive=Boolean(canVerifySubmission&&archive&&archive.summary.organization_id===query.data?.organization.id&&activeTab==='entries'&&(archive.state==='pending'||archive.state==='unconfirmed'));
  const ownedWeeklyDraft=canVerifySubmission&&weeklyDraft?.organizationId===query.data?.organization.id&&weeklyDraft?.employeeId===query.data?.selfEmployeeId?weeklyDraft:null;
  const recoveringWeek=Boolean(ownedWeeklyDraft);
  if (!query.data||query.error&&!(rejection&&activeTab==='validations'&&rejection.summary.organization_id===query.data.organization.id)&&!recoveringSubmission&&!recoveringArchive&&!recoveringWeek) return <div className="space-y-4">
    <PageHeader title={english?'Time & activities':'Temps & activités'} subtitle={english?'Time entries and approvals in the Resources scope.':'Pointages et validations du périmètre Ressources.'}/>
    <P6EmptyState title={english?'Time entries unavailable':'Lecture des pointages indisponible'} description={english?'Reload the time entries to check their current status.':'Rechargez les pointages pour vérifier leur état actuel.'} action={<P6Button onClick={() => void query.refetch()}>{english?'Retry':'Réessayer'}</P6Button>}/>
  </div>;
  const data = query.data as TimeData;
  const readOnly = data.compatibilityNotices.length > 0;
  const viewCapabilities = readOnly||query.isError ? {...capabilities,canWrite:false,canValidate:false,canApprove:false} : capabilities;
  const reporting={...data.moneyContext,source_currency_filter:filters.currency==='all'?null:filters.currency};
  const assignmentRequested=Object.keys(emptyAssignmentContext).some(key=>search.has(key));
  const resourceContextRequested=Object.keys(resource360TimeDefaults).some(key=>search.has(key));
  const assignmentContextChecking=assignmentRequested&&(tenantLoading||query.isFetching||query.isPlaceholderData);
  const assignmentContext=!assignmentContextChecking&&assignmentRequested&&!resourceContextRequested&&!tenantSwitching&&!query.isError&&capabilities.canRead&&data.assignmentsAvailable&&!tenantLoading&&!tenantError&&active?.id===data.organization.id&&
    (orgId===active.id||orgId===active.slug)&&allowedModules.includes('resources')?staffingTimeContext(orgId,workspace,data.assignments,search):null;
  const resourceContextChecking=resourceContextRequested&&(tenantLoading||query.isFetching||query.isPlaceholderData);
  const resourceContext=resourceContextRequested&&!resourceContextChecking&&!assignmentRequested&&!tenantSwitching&&!query.isError&&capabilities.canRead&&active?.id===data.organization.id&&
    (orgId===active.id||orgId===active.slug)&&!tenantError&&allowedModules.includes('resources')
    ?resource360TimeContext(orgId,search,data.employees):null;
  const timeScopeAvailable=canVerifySubmission&&!query.isError&&(!assignmentRequested||Boolean(assignmentContext))&&(!resourceContextRequested||Boolean(resourceContext));
  const availabilityScope={
    resource:filters.resource,period:filters.period,
    from:assignmentContext?.from??resourceContext?.from,to:assignmentContext?.to??resourceContext?.to,
  };
  const selfEmployee=data.employees.find(employee=>employee.id===data.selfEmployeeId);
  const readableOwnAssignment=staffingOwnTimeScope(assignmentContext,workspace,selfEmployee?.id??null,data.projects);
  const ownAssignment=tenantSwitching||query.isError?null:readableOwnAssignment;
  const canWriteWeek=canVerifySubmission&&!query.isError&&viewCapabilities.canWrite&&data.weeklyAvailable;
  const canOpenWeek=canWriteWeek&&!!selfEmployee&&(!assignmentRequested||!!ownAssignment)&&timeScopeAvailable;
  const canVerifyWeek=!!ownedWeeklyDraft&&
    (ownedWeeklyDraft.assignment?staffingOwnTimeScopeMatches(ownedWeeklyDraft.assignment,readableOwnAssignment):!assignmentRequested);
  const canSaveWeek=canWriteWeek&&canVerifyWeek&&timeScopeAvailable;
  const draftWeekEntries=canVerifySubmission&&!query.isError&&!query.isFetching&&!query.isPlaceholderData&&
    weeklyDraftReceipt?.organizationId===data.organization.id&&weeklyDraftReceipt.employeeId===data.selfEmployeeId&&
    (weeklyDraftReceipt.assignment?staffingOwnTimeScopeMatches(weeklyDraftReceipt.assignment,ownAssignment):!assignmentRequested)
    ?currentWeeklyDraftRows(data.organization.id,weeklyDraftReceipt.employeeId,weeklyDraftReceipt.references,data.entries)
    :[];
  const submittedWeekEntries=canVerifySubmission&&!query.isError&&weeklySubmissionReceipt?.organizationId===data.organization.id&&
    staffingOwnTimeScopeMatches(weeklySubmissionReceipt.assignment,ownAssignment)
    ?data.entries.filter(row=>weeklySubmissionReceipt.ids.includes(row.id)&&row.organization_id===data.organization.id&&resourceTimeIsSubmitted(row))
    :[];
  const weekDisabledReason=!capabilities.canWrite
    ?(english?'Resources WRITE permission is required.':'L’autorisation Ressources/WRITE est requise.')
    :!data.weeklyAvailable
      ?(english?'The data required for weekly entry is unavailable.':'Les contrats, calendriers, absences ou affectations nécessaires à la semaine sont indisponibles.')
      :assignmentContextChecking||resourceContextChecking||tenantSwitching
        ?(english?'Checking the time scope…':'Vérification du périmètre Temps…')
        :!timeScopeAvailable
          ?(english?'The requested time scope could not be verified.':'Le périmètre Temps demandé n’a pas pu être vérifié.')
          :(english?'Weekly entry requires your own verified assignment on an open project.':'La saisie hebdomadaire exige votre propre affectation vérifiée sur un projet ouvert.');
  const entries = timeScopeAvailable?filterEntries(data.entries, filters,reporting)
   .filter(row=>!assignmentRequested||Boolean(assignmentContext&&row.activity_date>=assignmentContext.from&&row.activity_date<=assignmentContext.to))
   .filter(row=>!resourceContextRequested||Boolean(resourceContext&&row.employee_id===resourceContext.employeeId&&row.activity_date>=resourceContext.from&&row.activity_date<=resourceContext.to)):[];
  const reviewResourceId=resourceContext?.employeeId??(filters.resource==='all'?null:filters.resource);
  const reviewResources=data.employees.filter(employee=>!reviewResourceId||employee.id===reviewResourceId)
    .map(employee=>({id:employee.id,label:fullName(employee)}));
  const summaries = buildSummaries(entries, data.projects, data.assignmentsAvailable?data.assignments:null);
  const archiveScope=search.toString();
  const visibleArchive=canVerifySubmission&&archive&&archive.summary.organization_id===data.organization.id&&activeTab==='entries'&&(archive.scope===archiveScope||archive.state==='pending'||archive.state==='unconfirmed')?archive:null;
  const canArchiveTime=canVerifySubmission&&viewCapabilities.canWrite&&!query.isFetching&&!query.isPlaceholderData&&filters.status!=='archived'&&!bulkStatusMutation.isPending;
  const canStartArchive=canArchiveTime&&!visibleArchive&&archive?.state!=='pending';
  const liveArchive=visibleArchive?summaries.find(summary=>summary.id===visibleArchive.summary.id):null;
  const canConfirmArchive=Boolean(canArchiveTime&&liveArchive&&visibleArchive&&
   resourceTimeCanArchive(data.organization.id,liveArchive.detailRows)&&resourceTimeSameDecisionRows(visibleArchive.summary.detailRows,liveArchive.detailRows));

  function openArchive(summary:ProjectSummary){
   if(!canStartArchive||archivePending.current)return;
   setArchiveReceipt(null);
   setArchiveDismissed(false);
   setArchive({summary,scope:archiveScope,state:'review'});
  }

  async function verifyArchive(attempt:NonNullable<typeof archive>,stamp:string){
   const refreshed=await query.refetch();
   if(!refreshed.isSuccess||refreshed.data?.organization.id!==attempt.summary.organization_id)return false;
   if(!resourceTimeArchiveConfirmed(attempt.summary.organization_id,attempt.summary.detailRows,stamp,refreshed.data.entries))return false;
   setArchive(null);
   setArchiveReceipt({organizationId:attempt.summary.organization_id,count:attempt.summary.detailRows.length});
   return true;
  }

  async function submitArchive(){
   if(!visibleArchive||visibleArchive.state!=='review'||!canConfirmArchive||archivePending.current)return;
   archivePending.current=true;
   const stamp=new Date().toISOString();
   const attempt={...visibleArchive,stamp};
   setArchive({...attempt,state:'pending'});
   try{
    const result=await archiveTimeEntries(data.organization.id,attempt.summary.detailRows,stamp);
    if(result==='conflict'||result==='refused'){
     setArchive({...attempt,state:result});
     await query.refetch();
    }else if(!(await verifyArchive(attempt,stamp)))setArchive({...attempt,state:'unconfirmed'});
   }catch{setArchive(prev=>prev?.state==='pending'?{...attempt,state:'unconfirmed'}:prev);}
   finally{archivePending.current=false;}
  }

  function closeArchive(){
   if(archivePending.current)return;
   if(visibleArchive?.state==='unconfirmed')setArchiveDismissed(true);
   else setArchive(null);
  }

  async function verifyArchiveOnly(){
   if(!visibleArchive||visibleArchive.state!=='unconfirmed'||!visibleArchive.stamp||query.isFetching||archivePending.current)return;
   archivePending.current=true;
   const {stamp}=visibleArchive;
   setArchive({...visibleArchive,state:'pending'});
   try{if(!(await verifyArchive(visibleArchive,stamp)))setArchive(visibleArchive);}
   catch{setArchive(visibleArchive);}
   finally{archivePending.current=false;}
  }
  const projectDetailRequested=activeTab==='entries'&&projectDetailValues.length>0;
  const selectedTimeProject=projectDetailRequested&&capabilities.canRead?readTimeProjectDetail(summaries,projectDetailValues):null;
  const closeTimeProject=()=>setWorkspace({timeProjectDetail:''});
  const valuation=valueTimeScope(entries,reporting);
  const detailColumns:ExportColumn<TimeEntry>[]=[...exportColumns,
   {key:'reporting_cost',label:'Coût valorisé'+(valuation.currency?' ('+valuation.currency+')':''),value:row=>timeMoneyNumeric(valueTimeScope([row],reporting).total_amount)},
   {key:'reporting_currency',label:'Devise de reporting',value:()=>valuation.currency},
   {key:'valuation_coverage',label:'Couverture valorisation (%)',value:row=>{const value=valueTimeScope([row],reporting).coverage;return value===null?null:value*100;}},
   {key:'valuation_missing',label:'Montants incomplets',value:row=>valueTimeScope([row],reporting).missing_count},
  ];
  const alertEntries=selectedAlert?resourceTimeAlerts(entries,getHours,getRate).rows[selectedAlert]:null;
  const selectedAlertEntry=canVerifySubmission&&!query.isError&&!query.isPlaceholderData&&alertEntries
    ?resourceTimeAlertEntry(alertEntries,timeAlertEntryValues,data.organization.id):null;
  const canSubmitAlert=canVerifySubmission&&!query.isError&&!query.isFetching&&!query.isPlaceholderData&&capabilities.canWrite&&data.decisionScopeAvailable;
  const submissionTarget=selectedAlert==='draft'?selectedAlertEntry:null;
  const submissionIssue=submissionTarget?resourceTimeSubmissionIssue(submissionTarget,data.organization.id,data.selfEmployeeId):undefined;
  const submissionProject=submissionTarget&&submissionTarget.canonical_project_id?data.projects.find(project=>project.id===submissionTarget.canonical_project_id):undefined;
  const unavailableSubmissionProject=Boolean(submissionTarget&&submissionTarget.canonical_project_id&&(!submissionProject||resourceTimeProjectClosed(submissionProject)));
  async function refreshSubmission(row:TimeEntry,submittedAt:string,rejected:boolean,origin:string){
   const refreshed=await query.refetch();
   const outcome=refreshed.isSuccess&&refreshed.data?.organization.id===row.organization_id
    ?resourceTimeSubmissionReadback(row,submittedAt,refreshed.data.entries,rejected):'unknown';
   setSubmission({row,submittedAt,rejected,state:outcome==='unknown'?'unconfirmed':outcome});
   // Respect a filter, alert or page change made while the command was pending.
   if(outcome==='confirmed'&&window.location.href===origin){
    setWorkspace(submittedTimeAlertSelection(row.id,filters.status));
   }
  }
  async function submitSelectedAlert(){
   if(!submissionTarget||submissionIssue||unavailableSubmissionProject||!canSubmitAlert||submissionPending.current||
    alertSubmission&&(alertSubmission.state!=='unchanged'||alertSubmission.row.updated_at!==submissionTarget.updated_at))return;
   const row=submissionTarget;
   const origin=window.location.href;
   const submittedAt=new Date().toISOString();
   submissionPending.current=true;
   setSubmission({row,submittedAt,rejected:false,state:'pending'});
   let rejected=false;
   try{
    ({rejected}=await submitOwnTimeEntry(data.organization.id,data.selfEmployeeId,row,submittedAt));
   }catch{
    // A lost response does not tell us whether the transaction committed.
   }
   try{
    await refreshSubmission(row,submittedAt,rejected,origin);
   }catch{
    setSubmission({row,submittedAt,rejected,state:'unconfirmed'});
   }finally{submissionPending.current=false;}
  }
  async function verifyAlertSubmission(){
   if(!alertSubmission||submissionPending.current||!canVerifySubmission||query.isFetching)return;
   submissionPending.current=true;
   const {row,submittedAt,rejected}=alertSubmission;
   const origin=window.location.href;
   setSubmission({row,submittedAt,rejected,state:'pending'});
   try{await refreshSubmission(row,submittedAt,rejected,origin);}
   catch{setSubmission({row,submittedAt,rejected,state:'unconfirmed'});}
   finally{submissionPending.current=false;}
  }
  const canOpenProjectSource=!tenantLoading&&!tenantError&&capabilities.canRead&&active?.id===data.organization.id&&(orgId===active.id||orgId===active.slug)&&allowedModules.includes('projects');
  const assignmentReturnHref=assignmentContext&&(assignmentContext.returnModule!=='projects'||(!tenantSwitching&&canOpenProjectSource))?assignmentContext.returnHref:null;
  const timeProjectHref=selectedTimeProject&&canOpenProjectSource
    ?resourceTimeProjectSourceHref(orgId,data.organization.id,selectedTimeProject,data.projects):null;
  const alertProjectHref=selectedAlertEntry&&canOpenProjectSource
    ?resourceTimeProjectSourceHref(orgId,data.organization.id,selectedAlertEntry,data.projects):null;
  const clearTimeAlertEntry=()=>setWorkspace({timeAlertEntry:''});
  const timePeople=resourceTimeProjectPopulation(entries,[],null).enteredCount;
  const approvedActuals=resourceTimeEntries(entries);
  const actualHours=resourceRecordedTimeTotal(approvedActuals);
  const approvedActualDescription=actualHours===null&&approvedActuals.length>0
    ?staffingWorkloadCopy(english?'EN':'FR').invalidApprovedTime
    :english?'Recorded, dated and approved actuals only.':'Temps réel saisi, daté et approuvé.';
  const totals = summaries.reduce(
    (acc, summary) => {
      const value = projectTotals(summary);
      acc.hours += value.hours;
      acc.cost += value.cost;
      acc.pending += summary.detailRows.filter((row) =>
        !isArchived(row)&&["submitted"].includes(
          String(row.validation_manager_status || row.status),
        ),
      ).length;
      return acc;
    },
    { hours: 0, cost: 0, pending: 0 },
  );
  const tabs: Array<{
    key: TabKey;
    label: string;
    icon: ComponentType<{ className?: string }>;
    active: string;
    inactive: string;
  }> = [
    {
      key: "entries",
      label: english?"Time entries":"Pointages",
      icon: Clock3,
      active: "bg-indigo-600 text-white shadow-md shadow-indigo-100",
      inactive: "text-slate-500 hover:bg-indigo-50 hover:text-indigo-700",
    },
    {
      key: "validations",
      label: english?"Approvals":"Validations",
      icon: CheckCircle2,
      active: "bg-emerald-600 text-white shadow-md shadow-emerald-100",
      inactive: "text-slate-500 hover:bg-emerald-50 hover:text-emerald-700",
    },
    {
      key: "graphs",
      label: english?"Charts":"Graphiques",
      icon: BarChart3,
      active: "bg-amber-500 text-white shadow-md shadow-amber-100",
      inactive: "text-slate-500 hover:bg-amber-50 hover:text-amber-700",
    },
    {
      key: "alerts",
      label: english?"Alerts":"Alertes",
      icon: Bell,
      active: "bg-rose-600 text-white shadow-md shadow-rose-100",
      inactive: "text-slate-500 hover:bg-rose-50 hover:text-rose-700",
    },
    {
      key: "summaries",
      label: english?"Summaries":"Synthèses",
      icon: Users,
      active: "bg-sky-600 text-white shadow-md shadow-sky-100",
      inactive: "text-slate-500 hover:bg-sky-50 hover:text-sky-700",
    },
  ];
  return (
    <ResourceCapabilitiesProvider value={viewCapabilities}><TimeMoneyProvider value={reporting}><P6PageShell composition={{
      header:<P6PageHeader
        title={english?"Time & activities":"Temps & activités"}
        subtitle={english?"Weekly time entries, manager approvals, costs, absences, time between assignments and capacity.":"Pointages hebdomadaires, validations N+1, coûts, absences, intercontrat et capacité."}
        helpAction={<> <PageTutorial
              compact
              title={english?"Enter, review and analyse time":"Saisir, contrôler et analyser les temps"}
              description={english?"The selected scope brings together logged hours, approvals and measures derived from contracts, assignments and absences.":"Le périmètre relie les heures saisies, les validations et les mesures issues des contrats, affectations et absences."}
              steps={english? [
                {title:"Filter the register", description:"Open the analysis scope and select a period, resource or project. The KPIs and views use these filters. Open Detailed data for the underlying entries and their statuses."},
                {title:"Enter the week", description:"Select a resource, assignment and week. Enter time for working days according to the contract and calendar. Correct flagged fields or cancel before discarding the draft."},
                {title:"Review approvals", description:"Logged hours include entries awaiting approval. Approved actuals use confirmed decisions. Reviewers need approval rights and cannot approve their own entries."},
                {title:"Compare the analyses", description:"Use charts and summaries by resource, project or activity. Costs require a rate and source currency. Unavailable net capacity appears as unknown."},
                {title:"Check an error", description:"Open HR history after an approval decision. Time entry requires the underlying data, even when your role normally allows edits."},
              ]:[
                {title:"Filtrer le registre", description:"Ouvrez Périmètre d’analyse et choisissez la période, la ressource ou le projet. Les KPI et vues utilisent ce périmètre. Données détaillées donne accès aux rubriques et aux statuts des lignes."},
                {title:"Saisir la semaine", description:"Choisissez une ressource, une affectation et une semaine. Renseignez les jours applicables selon le contrat et le calendrier. Corrigez les champs signalés ou annulez avant d’abandonner le brouillon."},
                {title:"Contrôler les validations", description:"Les heures saisies comprennent les lignes en attente. Le réel approuvé se limite aux décisions confirmées. Le valideur doit disposer de l’autorisation requise et l’auto-validation est refusée."},
                {title:"Comparer les analyses", description:"Lisez les graphiques et les synthèses par ressource, projet ou activité. Les coûts exigent un tarif et une devise source. Une capacité nette indisponible ne vaut pas zéro."},
                {title:"Vérifier une erreur", description:"Consultez Historique RH après une décision. En consultation seule, la saisie reste indisponible quand les sources canoniques manquent, même si votre rôle autorise normalement l’écriture."},
              ]}
              recommendations={english? [
                "Filter by resource and week, compare logged and approved hours, then open Detailed data to find entries that need review.",
                "If a cost is missing, check the loaded hourly rate in Resources before reconciling Time and Finance.",
              ]:[
                "Exemple : filtrez sur une ressource et une semaine, comparez les heures pointées et approuvées, puis ouvrez Données détaillées pour retrouver les lignes à contrôler.",
                "Si le coût manque, vérifiez le coût horaire chargé dans Ressources avant de rapprocher le Temps et la Finance.",
              ]}
            /> </>} actions={<>
            <P6Button onClick={() => setHistoryOpen((current) => !current)}>
              <Clock3 className="h-4 w-4" />
              {english?"HR history":"Historique RH"}
            </P6Button>
            {timeScopeAvailable&&!query.isFetching&&!query.isPlaceholderData&&<ResourceWeeklyTimeReview
              organizationId={data.organization.id} resources={reviewResources} rows={entries.flatMap(row=>
                row.employee_id&&!row.is_availability_row?[{
                  id:row.id,organizationId:row.organization_id,resourceId:row.employee_id,date:row.activity_date,
                  project:row.project_designation||row.project_number,hours:row.total_hours,
                  status:isArchived(row)?'archived':row.validation_manager_status||row.status,
                }]:[]
              )}/>}
            {timeScopeAvailable&&viewCapabilities.canWrite&&!query.isPlaceholderData&&!assignmentRequested&&!resourceContextRequested&&!ownedWeeklyDraft&&<DelegatedTimeAction data={data} onSaved={refresh}/>}
            {timeScopeAvailable&&<P6Button onClick={()=>setDetailOpen(true)}>{english?'Detailed data':'Données détaillées'}</P6Button>}
            {assignmentReturnHref&&<Link className={goldenSecondaryButtonClassName} href={assignmentReturnHref} prefetch={false}>
             {assignmentContext?.returnModule==='projects'?(english?'Return to the Project assignment':'Revenir à l’affectation Projet'):(english?'Return to staffing assignment':'Revenir à l’affectation')}
            </Link>}
            {resourceContext&&<Link className={goldenSecondaryButtonClassName} href={resourceContext.returnHref} prefetch={false}>{resourceContextCopy.back}</Link>}
          </>} primaryAction={<P6Button variant="primary" onClick={() => {if(canOpenWeek&&selfEmployee){setWeeklyDraftReceipt(null);setWeeklySubmissionReceipt(null);setWeeklyDraft({organizationId:data.organization.id,employeeId:selfEmployee.id,assignment:ownAssignment});}}} disabled={!canOpenWeek} disabledReason={weekDisabledReason}>
              <Plus className="h-4 w-4" />
              {english?'Enter my weekly time':'Saisir ma semaine'}
            </P6Button>}
      />,
      form:<>
        {draftWeekEntries.length>0&&<div className="flex flex-wrap items-center gap-2 text-sm">
         <p role="status">{english?'Saved time drafts available for review':'Brouillons enregistrés à vérifier'} ({formatP6Number(draftWeekEntries.length,{locale:english?'en':'fr'})})</p>
         {draftWeekEntries.map(row=><P6Button key={row.id} onClick={()=>setWorkspace({...resource360TimeDefaults,...weeklyDraftAlertSelection(row)})}>
          {english?'View saved draft':'Voir le brouillon enregistré'} · {formatP6Date(row.activity_date,{locale:english?'en':'fr'})}
         </P6Button>)}
        </div>}
        {submittedWeekEntries.length>0&&<div className="flex flex-wrap items-center gap-2 text-sm">
         <p role="status">{english?'Time entries submitted for approval':'Pointages soumis à validation'} ({formatP6Number(submittedWeekEntries.length,{locale:english?'en':'fr'})})</p>
         {submittedWeekEntries.map(row=><P6Button key={row.id} onClick={()=>setWorkspace({tab:'alerts',timeProjectDetail:'',timeResourceSummary:'',search:'',period:'all',currency:'all',valuation:'all',coverage:'all',...resource360TimeDefaults,...submittedTimeAlertSelection(row.id,'submitted')})}>
          {english?'View submitted entry':'Voir le pointage soumis'} · {formatP6Date(row.activity_date,{locale:english?'en':'fr'})}
         </P6Button>)}
        </div>}
        {ownedWeeklyDraft&&<WeeklyTimeModal
          data={data}
          assignment={ownedWeeklyDraft.assignment}
          canSaveWeek={canSaveWeek}
          canVerifyWeek={canVerifyWeek}
          onClose={() => setWeeklyDraft(null)}
          onDraftSaved={references=>setWeeklyDraftReceipt({organizationId:data.organization.id,employeeId:ownedWeeklyDraft.employeeId,assignment:ownedWeeklyDraft.assignment,references})}
          onSubmitted={ids=>{if(ownedWeeklyDraft.assignment)setWeeklySubmissionReceipt({organizationId:data.organization.id,assignment:ownedWeeklyDraft.assignment,ids});}}
          onSaved={async()=>{const result=await query.refetch();if(result.error||!result.data)throw Error('TIME_WEEK_REFRESH_FAILED');return result.data;}}
        />}
      </>,
      kpis:timeScopeAvailable?<P6KpiGrid>
        <HrMetricCard
          label={english?"Logged hours":"Heures pointées"}
          value={formatP6Metric(totals.hours,{unit:"hours",precision:2,locale:english?"en":"fr"})}
          description={english?"Logged hours include time awaiting approval.":"Les heures saisies incluent les pointages en attente de validation."}
          icon={Clock3}
          accent="indigo"
        />
        <HrMetricCard meaning="context" label={english?"Approved actuals":"Réel approuvé"} value={formatP6Metric(actualHours,{unit:"hours",precision:2,locale:english?"en":"fr"})} description={approvedActualDescription} icon={CheckCircle2} accent="sky"/>
        <HrMetricCard label={english?"Valued cost":"Coût valorisé"} value={formatConvertedMoney(valuation,english?'en-GB':'fr-FR')} description={valuation.status==='REPORTING_NOT_CONFIGURED'?(english?'Reporting currency not configured':'Devise de reporting non configurée'):valuation.currency+' · '+valuation.converted_count+'/'+valuation.total_count+(english?' amounts valued':' montants valorisés')} icon={BriefcaseBusiness} accent="amber"/>
        <HrMetricCard meaning="review"
          label={english?"Awaiting approval":"À valider"}
          value={formatP6Number(totals.pending,{locale:english?"en":"fr"})}
          description={english?"Time entries submitted for manager approval.":"Pointages soumis au contrôle du responsable."}
          icon={CalendarClock}
          accent="rose"
        />
      </P6KpiGrid>:null,
      scope:timeScopeAvailable?<TimeFilters
        data={data}
        value={filters}
        onChange={setFilters}
        resultCount={entries.length}
      />:null,
      selector:<><BusinessWorkflowNav/><P6WorkflowSelector label={english?"Time workspace":"Espace Temps"} items={tabs} value={activeTab} onChange={setActiveTab}/></>,
    }}>
      {!timeScopeAvailable&&!assignmentRequested&&!resourceContextRequested&&<p className="text-sm" role="status">
        {tenantLoading||tenantSwitching?(english?'Checking the time scope…':'Vérification du périmètre Temps…'):(english?'The current time scope is unavailable.':'Le périmètre Temps courant est indisponible.')}
      </p>}
      {assignmentRequested&&<div className="flex flex-wrap items-center gap-2 text-sm" role="status">
        <span>{assignmentContextChecking||tenantSwitching?(english?'Checking the assignment period…':'Vérification de la période d’affectation…'):assignmentContext?(english?'Assignment period':'Période de l’affectation')+` · ${formatP6Date(assignmentContext.from,{locale:english?'en':'fr'})} – ${formatP6Date(assignmentContext.to,{locale:english?'en':'fr'})}`:(english?'The assignment context could not be verified.':'Le contexte de l’affectation n’a pas pu être vérifié.')}</span>
        <P6Button onClick={()=>clearTimePeriod(emptyAssignmentContext)}>{english?'Clear assignment period':'Retirer la période d’affectation'}</P6Button>
      </div>}
      {resourceContextRequested&&(resourceContextChecking||tenantSwitching
       ? <p role="status" className="text-sm">{resourceContextCopy.checking}</p>
       : resourceContext
       ? <P6CoverageNotice title={resourceContextCopy.period} action={<P6Button onClick={()=>clearTimePeriod(resource360TimeDefaults)}>{resourceContextCopy.clear}</P6Button>}>
          {formatP6Date(resourceContext.from,{locale:english?'en':'fr'})} → {formatP6Date(resourceContext.to,{locale:english?'en':'fr'})}
         </P6CoverageNotice>
       : <P6CoverageNotice title={resourceContextCopy.unavailable} tone="warning" action={<P6Button onClick={()=>clearTimePeriod(resource360TimeDefaults)}>{resourceContextCopy.clear}</P6Button>}>{resourceContextCopy.unavailableDetail}</P6CoverageNotice>)}
      {bulkStatusMutation.isError&&(!rejection||activeTab!=='validations'||bulkStatusMutation.variables?.status!=='rejected')&&<p role="alert" className="rounded-lg border border-rose-300 p-3 text-sm text-rose-700 dark:text-rose-300">{bulkStatusMutation.error instanceof Error?bulkStatusMutation.error.message:'Décision non confirmée. Relisez les pointages avant de réessayer.'}</p>}
      {readOnly && <p role="status" className="rounded-lg border border-amber-300 p-3 text-sm text-amber-800 dark:border-amber-900 dark:text-amber-200">Certaines actions et mesures exigent des sources supplémentaires. <details className="mt-1"><summary>Détail des sources</summary>{data.compatibilityNotices.join(" ")}</details></p>}
      {timeScopeAvailable&&detailOpen&&<P6Drawer title="Temps · données détaillées" subtitle="Saisies canoniques du périmètre filtré. Le statut distingue saisi et réel approuvé." onClose={()=>setDetailOpen(false)} size="xl" expandable><ResourceDataTable<TimeEntry> label="Toutes les rubriques Temps" rows={entries} columns={detailColumns.map(column=>({...column,value:row=>{const value=column.value(row);return typeof value==='boolean'?String(value):value;}}))} exportConfig={{fileName:"rh_temps_activites_detail",sheetName:"Temps et activités",columns:detailColumns}} contextKey="rh-time-all-data"/></P6Drawer>}


      {historyOpen && (
        <ResourceAuditPanel organizationId={data.organization.id} employeeId={filters.resource==='all'?undefined:filters.resource}/>
      )}

      <p className="text-xs text-slate-600 dark:text-slate-300">{summaries.length} projet(s) ou activité(s) · {timePeople??'Non renseigné'} ressource(s) ayant pointé.</p>
      {canVerifySubmission&&activeTab==='entries'&&archiveReceipt?.organizationId===data.organization.id&&<p role="status" className="text-sm">
       {english?'Archived time entries':'Pointages archivés'} ({formatP6Number(archiveReceipt.count,{locale:english?'en':'fr'})})
      </p>}
      {visibleArchive&&archiveDismissed&&<div className="flex flex-wrap items-center gap-2" role="status">
       <span>{english?'Archive status is pending verification.':'L’état de l’archivage reste à vérifier.'}</span>
       <P6Button onClick={()=>{setDrawer(null);setArchiveDismissed(false);}}>{english?'Open archive status':'Ouvrir l’état de l’archivage'}</P6Button>
      </div>}
      {visibleArchive&&!archiveDismissed&&<P6Drawer title={english?'Archive time entries':'Archiver les pointages'} subtitle={visibleArchive.summary.project_designation} size="small"
       onClose={closeArchive}
       footer={<div className="flex flex-wrap justify-end gap-2">
        <P6Button disabled={visibleArchive.state==='pending'} onClick={closeArchive}>{visibleArchive.state==='review'?(english?'Cancel':'Annuler'):(english?'Close':'Fermer')}</P6Button>
        {visibleArchive.state==='review'&&<P6Button variant="primary" disabled={!canConfirmArchive} onClick={()=>void submitArchive()}>{english?'Confirm archive':'Confirmer l’archivage'}</P6Button>}
        {visibleArchive.state==='unconfirmed'&&<P6Button disabled={query.isFetching} onClick={()=>void verifyArchiveOnly()}>{english?'Check status':'Vérifier l’état'}</P6Button>}
       </div>}>
       <p className="text-sm">{english?'Time entries in this selection':'Pointages dans cette sélection'} ({formatP6Number(visibleArchive.summary.detailRows.length,{locale:english?'en':'fr'})})</p>
       {visibleArchive.state==='review'&&!canConfirmArchive&&<p role="alert" className="text-sm">{english?'The selection has changed or could not be verified. Reopen the current group.':'La sélection a changé ou n’a pas pu être vérifiée. Rouvrez le groupe actuel.'}</p>}
       {visibleArchive.state==='pending'&&<p role="status" className="text-sm">{english?'Checking the saved status…':'Vérification de l’état enregistré…'}</p>}
       {visibleArchive.state==='unconfirmed'&&<p role="alert" className="text-sm">{english?'Archive status could not be confirmed. Check the saved status before trying again.':'Archivage non confirmé. Vérifiez l’état enregistré avant de réessayer.'}</p>}
       {visibleArchive.state==='conflict'&&<p role="alert" className="text-sm">{english?'At least one entry has changed. Reopen the register and review the current entries.':'Au moins un pointage a changé. Rouvrez le registre et contrôlez les lignes actuelles.'}</p>}
       {visibleArchive.state==='refused'&&<p role="alert" className="text-sm">{english?'The archive was refused. Check the entries and your permissions.':'L’archivage a été refusé. Vérifiez les pointages et vos autorisations.'}</p>}
      </P6Drawer>}
      {timeScopeAvailable&&activeTab === "entries" && <ProjectsTable summaries={summaries} onView={summary=>setWorkspace({timeProjectDetail:summary.id})} onEdit={viewCapabilities.canWrite?summary=>{closeTimeProject();setDrawer({summary,mode:'edit'});}:undefined} onArchive={canStartArchive?openArchive:undefined} onRestore={viewCapabilities.canWrite&&filters.status==='archived'&&!bulkStatusMutation.isPending?summary=>bulkStatusMutation.mutate({summary,status:'restore'}):undefined}/>}
      {(!visibleArchive||archiveDismissed)&&!drawer&&selectedTimeProject&&<ProjectDrawer key={selectedTimeProject.id} summary={selectedTimeProject} data={data} availabilityScope={availabilityScope} mode="view" projectHref={timeProjectHref} onClose={closeTimeProject} onSaved={refresh}/>}
      {timeScopeAvailable&&!drawer&&projectDetailRequested&&!selectedTimeProject&&!assignmentContextChecking&&!resourceContextChecking&&<P6EmptyState title={english?'Time entry group unavailable':'Groupe de pointages indisponible'} description={english?'This group could not be found in the current time register scope.':'Ce groupe est introuvable dans le périmètre actuel des pointages.'} action={<P6Button onClick={closeTimeProject}>{english?'Back to the time register':'Revenir au registre des pointages'}</P6Button>}/>}
      {(timeScopeAvailable||Boolean(rejection))&&activeTab === "validations" && (
        <ValidationsPanel
          summaries={summaries}
          canonicalEntries={data.entries}
          onView={(summary) => setDrawer({ summary, mode: "view" })}
          onApprove={(summary) =>
            bulkStatusMutation.mutate({ summary, status: "approved" })
          }
          onReject={async(summary,comment)=>{await bulkStatusMutation.mutateAsync({summary,status:'rejected',comment});}}
          rejection={rejection?.summary.organization_id===data.organization.id?rejection:null}
          setRejection={next=>{if(!next||next.summary.id!==rejection?.summary.id)bulkStatusMutation.reset();setRejection(next);}}
          rejectionFailed={bulkStatusMutation.isError&&bulkStatusMutation.variables?.status==='rejected'}
          refreshFailed={query.isError}
          onRefresh={()=>void query.refetch()}
          checking={query.isFetching||query.isPlaceholderData||tenantLoading||tenantSwitching}
          loading={bulkStatusMutation.isPending}
          selfEmployeeId={data.selfEmployeeId}
          canDecide={Boolean(!query.isError&&capabilities.canWrite&&capabilities.canValidate&&data.decisionScopeAvailable&&!tenantError&&active?.id===data.organization.id&&allowedModules.includes('resources'))}
        />
      )}
      {timeScopeAvailable&&activeTab === "graphs" && (
        <GraphsPanel entries={entries} summaries={summaries} />
      )}
      {timeScopeAvailable&&activeTab === "alerts" && <AlertsPanel entries={entries} onOpen={timeAlert=>setWorkspace({timeAlert,timeAlertEntry:''})}/>}
      {(timeScopeAvailable||recoveringSubmission)&&selectedAlert&&alertEntries&&<P6Drawer title={timeAlertLabel[english?'en':'fr'][selectedAlert]} onClose={closeTimeAlert} size="xl" expandable>
        {timeAlertEntryValues.length>0?<section className="space-y-4">
         {alertSubmission?.state==='confirmed'&&<div className="space-y-2">
          <p role="status" className="text-sm font-semibold">{english?'Time entry submitted for approval.':'Pointage soumis à validation.'}</p>
          <P6Button onClick={()=>setWorkspace(submittedTimeAlertSelection(alertSubmission.row.id,filters.status))}>
           {english?'View the submitted entry':'Voir le pointage soumis'}
          </P6Button>
         </div>}
         {alertSubmission?.state==='unconfirmed'&&<div className="space-y-2"><p role="alert" className="text-sm">{english?'Submission could not be confirmed. Check the stored entry before submitting again.':'La soumission n’a pas pu être confirmée. Relisez le pointage enregistré avant de le soumettre de nouveau.'}</p><P6Button onClick={()=>void verifyAlertSubmission()} disabled={!canVerifySubmission||query.isFetching}>{english?'Verify submission':'Vérifier la soumission'}</P6Button></div>}
         {alertSubmission?.state==='unchanged'&&<p role="status" className="text-sm">{english?'The stored entry is unchanged. You can review it and submit again.':'Le pointage enregistré est inchangé. Vous pouvez le vérifier et le soumettre de nouveau.'}</p>}
         {selectedAlertEntry?<P6PropertyGrid columns={2} items={[
          ...(selectedAlert==='submitted'?[{label:english?'Status':'État',value:<HrStatusBadge status="submitted" label={timeAlertLabel[english?'en':'fr'].submitted}/>}]:[]),
          {label:'Date',value:formatP6Date(selectedAlertEntry.activity_date,{locale:english?'en':'fr'})},
          {label:english?'Resource':'Ressource',value:selectedAlertEntry.full_name},
          {label:english?'Project':'Projet',value:selectedAlertEntry.canonical_project_id&&!data.projects.some(project=>project.id===selectedAlertEntry.canonical_project_id)?(english?'Source project unavailable':'Projet source indisponible'):selectedAlertEntry.project_designation||selectedAlertEntry.project_number||(english?'Not provided':'Non renseigné')},
          {label:english?'Hours':'Heures',value:formatP6Metric(getHours(selectedAlertEntry),{unit:"hours",precision:2,locale:english?'en':'fr'})},
          {label:english?'Hourly rate':'Taux horaire',value:formatP6Number(getRate(selectedAlertEntry),{precision:2,locale:english?'en':'fr'})},
          {label:english?'Cost currency':'Devise de coût',value:selectedAlertEntry.cost_currency?.trim()||(english?'Not provided':'Non renseignée')},
         ]}/>:alertSubmission?null:<P6EmptyState title={english?'Time entry unavailable':'Pointage indisponible'} description={english?'The requested time entry is outside the current alert scope.':'Le pointage demandé est indisponible dans le périmètre de cette alerte.'}/>}
         {submissionTarget&&submissionTarget.employee_id===data.selfEmployeeId&&(submissionIssue||unavailableSubmissionProject)&&<p role="status" className="text-sm">
          {submissionIssue==='locked'?(english?'This time entry is finalized, archived or already under review.':'Ce pointage est finalisé, archivé ou déjà en validation.'):
           submissionIssue==='empty'?(english?'Enter hours or a recorded purchase or expense before submitting.':'Renseignez les heures ou un achat ou frais avant de soumettre.'):
           submissionIssue==='version'?(english?'The saved version must be verified before submitting.':'La version enregistrée doit être vérifiée avant la soumission.'):
           (english?'The source project must be available and open before submitting.':'Le projet source doit être accessible et ouvert avant la soumission.')}
         </p>}
         {submissionTarget?.validation_manager_status==='rejected'&&submissionTarget.manager_rejection_reason&&<p className="whitespace-pre-wrap text-sm"><strong>{english?'Rejection reason':'Motif du refus'} </strong>{submissionTarget.manager_rejection_reason}</p>}
         {submissionTarget&&submissionTarget.employee_id===data.selfEmployeeId&&!submissionIssue&&!unavailableSubmissionProject&&
          (!alertSubmission||alertSubmission.state==='pending'||alertSubmission.state==='unchanged')&&<P6Button variant="primary"
           loading={alertSubmission?.state==='pending'} disabled={!canSubmitAlert} onClick={()=>void submitSelectedAlert()}>
           {submissionTarget.validation_manager_status==='rejected'?(english?'Resubmit for approval':'Soumettre de nouveau à validation'):(english?'Submit for approval':'Soumettre à validation')}
          </P6Button>}
         {alertProjectHref&&<Link className={goldenSecondaryButtonClassName} href={alertProjectHref} prefetch={false}>{english?'Open source project':'Ouvrir le projet source'}</Link>}
         <P6Button onClick={clearTimeAlertEntry}>{english?'Back to matching entries':'Revenir aux pointages concernés'}</P6Button>
        </section>:<ResourceDataTable label={timeAlertLabel[english?'en':'fr'][selectedAlert]} rows={alertEntries} canCopy={false} canExport={false} columns={[
          {key:'date',label:'Date',value:row=>row.activity_date,render:row=>formatP6Date(row.activity_date,{locale:english?'en':'fr'})},
          {key:'employee',label:english?'Resource':'Ressource',value:row=>row.full_name},
          {key:'project',label:english?'Project':'Projet',value:row=>row.project_designation||row.project_number},
          {key:'hours',label:english?'Hours':'Heures',value:getHours},
          {key:'currency',label:english?'Cost currency':'Devise de coût',value:row=>row.cost_currency??null},
        ]} actions={row=><P6Button onClick={()=>setWorkspace({timeAlertEntry:row.id})}>{english?'View time entry':'Voir le pointage'}</P6Button>} emptyTitle={english?'No matching entries':'Aucun pointage correspondant'}/>}
        <P6Button onClick={closeTimeAlert}>{english?'Back to alerts':'Revenir aux alertes'}</P6Button>
      </P6Drawer>}
      {timeScopeAvailable&&activeTab === "summaries" && <><TimeMoneySourceTable entries={entries}/><TimeSummariesPanel entries={entries} selectedResourceId={workspace.timeResourceSummary} onSelectedResourceIdChange={timeResourceSummary=>setWorkspace({timeResourceSummary})}/></>}
      {timeScopeAvailable&&drawer && (
        <ProjectDrawer
          summary={drawer.summary}
          data={data}
          mode={drawer.mode}
          availabilityScope={availabilityScope}
          onClose={() => setDrawer(null)}
          onSaved={refresh}
        />
      )}
    </P6PageShell></TimeMoneyProvider></ResourceCapabilitiesProvider>
  );
}

/** Source breakdown only. Reporting conversion belongs to the governed Finance contract. */
function TimeMoneySourceTable({entries}:{entries:TimeEntry[]}){
 const summary=groupSourceMoney(timeMoneySources(entries));
 const rows=summary.groups.map(group=>({id:group.currency,currency:group.currency,amount:group.amount_decimal,count:group.count}));
 return <ResourceDataTable label="Coûts sources par devise" rows={rows} contextKey="rh-time-money-sources" columns={[
  {key:'currency',label:'Devise source',value:row=>row.currency,filter:{kind:'text'}},
  {key:'amount',label:'Montant source',value:row=>timeMoneyNumeric(row.amount)??row.amount,render:row=>formatConvertedMoney({total_amount:row.amount,currency:row.currency,status:'COMPLETE'}),filter:{kind:'number'},cellClassName:'text-right tabular-nums',badge:false},
   {key:'count',label:'Montants sources',value:row=>row.count,filter:{kind:'number'}},
 ]} legend={`${summary.unknown} montant(s) incomplet(s). Sources datées conservées ; pas de total consolidé sans devise de reporting et taux attestés.`}/>;
}
