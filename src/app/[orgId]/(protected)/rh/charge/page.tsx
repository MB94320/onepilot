"use client";
import {formatP6Date,formatP6Metric} from '@/lib/p6-ui/formatters';
import {loadStaffingData,type ClientRecord,type ProjectRecord,type ProjectOverview,type EmployeeOverview,type SkillMatch} from '@/lib/hr/resourceStaffingData';

import {ResourceKpiCard} from '@/components/hr/ResourceKpiCard';
import {resourceRecordedActual,resourceCapacityBalance,resourceProjectParticipants} from '@/lib/hr/resourceWorkloadPresentation';
import {ResourceProjectionIncomplete,resourceProjectWorkloadScope} from '@/lib/hr/resourceProjectWorkloadScope';
import {resourceLocalizedWorkloadSeries,resourceWorkloadChartCopy,resourceReconstructedCapacity,resourceWorkloadCapacityDisplay} from '@/lib/hr/resourceWorkloadChart';
import P6IconButton from '@/components/p6/P6IconButton';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useResourceCapabilities} from "@/components/hr/ResourceCapabilities";
import {ChevronLeft as WorkloadPreviousIcon,ChevronRight as WorkloadNextIcon,Plus} from 'lucide-react';
import {ResourceWorkloadViewControls} from '@/components/hr/ResourceWorkloadViewControls';
import {ResourcePresalesForecast} from '@/components/hr/ResourcePresalesForecast';
import {ResourceWorkloadPlot} from '@/components/hr/ResourceWorkloadPlot';
import Link from 'next/link';
import {goldenDatasetSelectClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';


import {ResourceStaffingAssignments} from '@/components/hr/ResourceStaffingAssignments';
import {ResourceStaffingNeeds} from '@/components/hr/ResourceStaffingNeeds';
import {ResourceStaffingSimulation} from '@/components/hr/ResourceStaffingSimulation';
import {staffingSimulationRoster} from '@/lib/hr/resourceStaffingSimulation';
import {ResourceStaffingCandidates} from '@/components/hr/ResourceStaffingCandidates';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {nexaFounderScope} from '@/lib/hr/nexaFounderRecords';
import {NexaCapacityWorkspace} from '@/components/hr/NexaCapacityWorkspace';
import {clearStaffingCandidateAssignment,readStaffingCandidateNeed,resolveStaffingCandidateNeed,staffingCandidateNeedDefaults,staffingCandidateNeedBackHref,staffingCandidateNeedMatches,staffingCandidateNeedPeriodMatches,readStaffingCandidateAssignment,resolveStaffingCandidateAssignment,staffingCandidateMatches,staffingCandidateCommitments,type staffingCandidateScope} from '@/lib/hr/resourceStaffingCandidates';
import {ResourceWorkforceAlerts} from '@/components/hr/ResourceWorkforceAlerts';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {ResourceHistoryAction} from "@/components/hr/ResourceAuditPanel";
import {resourceStaffingDemandCoverage,resourceStaffingWorkloadCoverage} from '@/lib/hr/resourceStaffing';
import {resourceWorkforce} from '@/lib/hr/resourceWorkforce';
import {ResourceCapacityPanel} from '@/components/hr/ResourceCapacityPanel';

import {
  use,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  CheckCircle2,
  Loader2,
  Target,
  TrendingUp,
  UsersRound,
  Zap,
} from "lucide-react";

import {
  type ExportColumn,
} from "@/components/hr/ResourceDataExportMenu";
import {ResourceDataTable} from "@/components/hr/ResourceDataTable";
import {P6CoverageNotice,P6EmptyState,P6Drawer,P6Button,P6SemanticBadge,P6FilterBar,P6PageHeader,P6PageShell} from "@/components/p6/P6Primitives";
import PageHelp from "@/components/ui/PageHelp";
import {staffingConsolidatedStatus,staffingCoverageCopy,staffingScopeCopy,staffingSecondaryCopy,staffingProjectCoverageState,staffingWorkflowHelp,staffingWorkloadCopy} from '@/lib/hr/staffingNeedCopy';

import {resourceActualLoad,resourceAssignedLoad,resourceWorkload,resourceCapacity} from '@/lib/projects/resourceWorkloadEngine';
import {type ResourceWorkloadUnit} from '@/lib/hr/resourceWorkloadUnits';
import {resourceComparableWorkload} from '@/lib/hr/resourceComparableWorkload';
import {resourceAnalysisPeriod,resourceDayDrilldown,resourceDayDrilldownSourceWindow,resourceMoveCustomPeriod,resourcePeriodModes,type ResourcePeriodMode} from '@/lib/hr/resourceAnalysisPeriod';
import {ResourceChartCard} from '@/components/hr/ResourceChartCard';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {staffingCapacityReturnHref,staffingDailyAssignmentsHref,staffingNeedCapacityReturnHref,staffingRecordId,staffingScopeSelection,staffingViewSelection} from '@/lib/hr/staffingRecordNavigation';
import {useSearchParams} from 'next/navigation';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import { addDays } from "@/lib/projects/resourceWorkloadEngine";



type PageParams = {
  orgId: string;
};



























type StaffingTab =
  | "needs"
  | "assignments"
  | "overview"
  | "employees"
  | "projects"
  | "skills"
  | "alerts";



type PeriodValue =
  | "4"
  | "8"
  | "12"
  | "26"
  | "52";

type WorkloadGranularity =
  | "day"
  | "week"
  | "month"
  | "quarter"
  | "year";

type WorkloadDisplayUnit = ResourceWorkloadUnit;

type ScopeFilters = {
  capacityState: 'all'|'known'|'unknown';
  search: string;
  clientId: string;
  projectId: string;
  employeeId: string;
  projectStatus: string;
  site: string;
  department: string;
  periodWeeks: PeriodValue;
  granularity: WorkloadGranularity;
};


type WorkloadPoint = {
  comparablePopulation?:number;excludedPopulation?:number;excludedAssignedHours?:number|null;forecastComparable?:boolean;assignmentComparable?:boolean;totalCapacity?:number|null;totalAssigned?:number|null;
  periodFrom?:string;
  periodTo?:string;
  conversionNotes?: string[];
  plannedDemandHours?:number;
  planCoverage?:number;
  population?:number;
  planningNotes?:string[];
  periodKey: string;
  label: string;
  subLabel: string;
  axisLabel: string;
  isCurrentPeriod: boolean;
  workingDays: number;
  grossCapacityHours: number;
  absenceHours: number;
  capacityHours: number;
  plannedHours: number;
  actualHours: number;
  actualRecordedHours: number;
  actualCoverage: number;
  workloadPeakHours: number;
  varianceHours: number;
  remainingCapacityHours: number;
  overloadHours: number;
  overloadRange: [number, number] | null;
  absenceBreakdown: string;
  plannedTaceRate: number;
  actualTaceRate: number;
  utilizationRate: number;
};


type ProjectResourceSummary = {
  projectId: string;
  resourceNames: string[];
};

type ExportRow = {
  type: string;
  name: string;
  code: string;
  status: string;
  client: string;
  project: string;
  site: string;
  department: string;
  job: string;
  plannedHours: string;
  requestedHours: string;
  actualHours: string;
  remainingHours: string;
  capacityOrCoverage: string;
  loadedHourlyCost: string;
  loadedDailyCost: string;
  marginOrMatch: string;
};

const initialFilters: ScopeFilters = {
  capacityState: 'all',
  search: "",
  clientId: "all",
  projectId: "all",
  employeeId: "all",
  projectStatus: "all",
  site: "all",
  department: "all",
  periodWeeks: "12",
  granularity: "week",
};

const chargeWorkspaceDefaults={...initialFilters,tab:'overview',projectView:'table',offset:'0',periodMode:'legacy',periodFrom:'',periodTo:'',sourceFrom:'',sourceTo:'',unit:'hours',staffingNeedId:'',staffingNeedScope:'',staffingAssignmentId:'',capacityAssignmentId:'',capacityNeedId:'',...staffingCandidateNeedDefaults,...clearStaffingCandidateAssignment};
type WorkloadPeriodView=Pick<typeof chargeWorkspaceDefaults,'granularity'|'periodMode'|'periodFrom'|'periodTo'|'offset'|'sourceFrom'|'sourceTo'>;
const chargeWorkspaceAliases={capacityState:'charge_capacity_source',search:'charge_search',clientId:'charge_client',projectId:'projectId',employeeId:'charge_resource',projectStatus:'charge_status',site:'charge_site',department:'charge_department',periodWeeks:'charge_horizon',granularity:'charge_scale',tab:'charge_view',projectView:'charge_project_view',offset:'charge_offset',periodMode:'charge_period',periodFrom:'charge_from',periodTo:'charge_to',sourceFrom:'charge_source_from',sourceTo:'charge_source_to',unit:'charge_unit'};

const selectClassName = goldenDatasetSelectClassName;
function periodIso(value:Date){return `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`;}




const exportColumnLabels = {
  type: ['Type', 'Type'],
  name: ['Nom', 'Name'],
  code: ['Référence / matricule', 'Reference / employee number'],
  status: ['Statut', 'Status'],
  client: ['Client', 'Client'],
  project: ['Projet / besoin', 'Project / need'],
  site: ['Site', 'Site'],
  department: ['Service', 'Department'],
  job: ['Métier / fonction', 'Job / function'],
  plannedHours: ['Charge affectée', 'Assigned workload'],
  requestedHours: ['Charge demandée', 'Requested workload'],
  actualHours: ['Réel approuvé recensé', 'Recorded approved time'],
  remainingHours: ['Reste à staffer', 'Remaining staffing demand'],
  capacityOrCoverage: ['Occupation / couverture', 'Utilization / coverage'],
  loadedHourlyCost: ['Coût horaire chargé', 'Loaded hourly cost'],
  loadedDailyCost: ['Coût journalier chargé', 'Loaded daily cost'],
  marginOrMatch: ['Taux de correspondance', 'Skill match rate'],
} satisfies Record<keyof ExportRow, readonly [string, string]>;

function formatCurrency(value: number | null | undefined,currency?:string|null,locale:'en'|'fr'='fr') {
  if(value===null||value===undefined||!Number.isFinite(value))return locale==='en'?'Not provided':'Non renseigné';
  const formatLocale=locale==='en'?'en-GB':'fr-FR';
  const missingCurrency=`${new Intl.NumberFormat(formatLocale,{maximumFractionDigits:2}).format(value)} · ${locale==='en'?'currency not provided':'devise non renseignée'}`;
  if(!currency||!/^\w{3}$/.test(currency))return missingCurrency;
  try{return new Intl.NumberFormat(formatLocale,{style:'currency',currency,maximumFractionDigits:2}).format(value);}catch{return missingCurrency;}
}

function startOfWeek(date: Date) {
  const nextDate = new Date(date);
  const day = nextDate.getDay();
  const diff = nextDate.getDate() - day + (day === 0 ? -6 : 1);

  nextDate.setDate(diff);
  nextDate.setHours(0, 0, 0, 0);

  return nextDate;
}


function startOfMonth(date: Date) {
  const nextDate = new Date(date);
  nextDate.setDate(1);
  nextDate.setHours(0, 0, 0, 0);
  return nextDate;
}

function startOfYear(date: Date) {
  const nextDate = new Date(date);
  nextDate.setMonth(0, 1);
  nextDate.setHours(0, 0, 0, 0);
  return nextDate;
}

function addMonths(date: Date, months: number) {
  const nextDate = new Date(date);
  nextDate.setMonth(nextDate.getMonth() + months);
  return nextDate;
}

function addYears(date: Date, years: number) {
  const nextDate = new Date(date);
  nextDate.setFullYear(nextDate.getFullYear() + years);
  return nextDate;
}

function endOfMonth(date: Date) {
  const nextDate = new Date(date);
  nextDate.setMonth(nextDate.getMonth() + 1, 0);
  nextDate.setHours(0, 0, 0, 0);
  return nextDate;
}

function endOfYear(date: Date) {
  const nextDate = new Date(date);
  nextDate.setMonth(11, 31);
  nextDate.setHours(0, 0, 0, 0);
  return nextDate;
}

function getMonthLabel(date: Date) {
  return new Intl.DateTimeFormat("fr-FR", {
    month: "short",
    year: "numeric",
  }).format(date);
}

function getYearLabel(date: Date) {
  return new Intl.DateTimeFormat("fr-FR", {
    year: "numeric",
  }).format(date);
}







function isVisibleWorkday(date: Date) {
  // A Saturday/Sunday may be a scheduled working day. Calendar labels must not
  // erase it before the employee's actual work pattern is evaluated.
  return Number.isFinite(date.getTime());
}






function getWeekKey(date: Date) {
  const year = date.getFullYear();
  const firstDay = new Date(year, 0, 1);
  const pastDays = Math.floor(
    (date.getTime() - firstDay.getTime()) / 86400000,
  );
  const weekNumber = Math.ceil((pastDays + firstDay.getDay() + 1) / 7);

  return `${year}-S${String(weekNumber).padStart(2, "0")}`;
}

function getWeekLabel(date: Date) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
  }).format(date);
}

function getWeekNumberLabel(date: Date) {
  return getWeekKey(date).split("-")[1] ?? "";
}

function getMonthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getYearKey(date: Date) {
  return String(date.getFullYear());
}

function getDayLabel(date: Date) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
  }).format(date);
}



function getUniqueValues(
  employees: EmployeeOverview[],
  field: "site_name" | "department_name",
) {
  return Array.from(
    new Set(
      employees
        .map((employee) => employee[field])
        .filter((value): value is string => Boolean(value?.trim())),
    ),
  ).sort((firstValue, secondValue) =>
    firstValue.localeCompare(secondValue, "fr", {
      sensitivity: "base",
    }),
  );
}






function getPeriodDefinitions(
  granularity: WorkloadGranularity,
  periodWeeks: PeriodValue,
  offset: number,
) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const weekCount = Number(periodWeeks),todayWeek=startOfWeek(today),weeksBefore=Math.floor(weekCount/2),firstWeek=addDays(todayWeek,(offset-weeksBefore)*7);
  if(granularity==='quarter'){
    const period=resourceAnalysisPeriod({mode:'custom',from:periodIso(firstWeek),to:periodIso(addDays(firstWeek,weekCount*7-1)),today:periodIso(today),offset:0,scale:'quarter'});
    return period.buckets.map(bucket=>{const start=new Date(bucket.from+'T12:00:00'),end=new Date(bucket.to+'T12:00:00'),label='T'+(Math.floor(start.getMonth()/3)+1)+' '+start.getFullYear();return {key:bucket.from,start,end,label,subLabel:formatP6Date(bucket.from)+' → '+formatP6Date(bucket.to),axisLabel:label,isCurrentPeriod:bucket.from<=periodIso(today)&&bucket.to>=periodIso(today)};});
  }

  if (granularity === "day") {
    const centerDay = addDays(today, offset);
    const startWindow = addDays(centerDay, -7);
    const endWindow = addDays(centerDay, 7);
    const periods: Array<{
      key: string;
      start: Date;
      end: Date;
      label: string;
      subLabel: string;
      axisLabel: string;
      isCurrentPeriod: boolean;
    }> = [];
    let cursor = new Date(startWindow);

    while (cursor.getTime() <= endWindow.getTime()) {
      if (isVisibleWorkday(cursor)) {
        const weekdayLabel = new Intl.DateTimeFormat("fr-FR", {
          weekday: "short",
        }).format(cursor);
        periods.push({
          key: cursor.toISOString().slice(0, 10),
          start: new Date(cursor),
          end: new Date(cursor),
          label: getDayLabel(cursor),
          subLabel: weekdayLabel,
          axisLabel: `${getDayLabel(cursor)}|${weekdayLabel}`,
          isCurrentPeriod: cursor.getTime() === today.getTime(),
        });
      }
      cursor = addDays(cursor, 1);
    }

    return periods;
  }

  if (granularity === "month") {
    const currentMonth = addMonths(startOfMonth(today), offset);
    const firstMonth = addMonths(currentMonth, -3);

    return Array.from({ length: 7 }).map((_, index) => {
      const start = addMonths(firstMonth, index);
      const end = endOfMonth(start);
      return {
        key: getMonthKey(start),
        start,
        end,
        label: getMonthLabel(start),
        subLabel: "",
        axisLabel: getMonthLabel(start),
        isCurrentPeriod: start.getFullYear() === today.getFullYear() && start.getMonth() === today.getMonth(),
      };
    });
  }

  if (granularity === "year") {
    const currentYear = addYears(startOfYear(today), offset);
    const firstYear = addYears(currentYear, -1);

    return Array.from({ length: 3 }).map((_, index) => {
      const start = addYears(firstYear, index);
      const end = endOfYear(start);
      return {
        key: getYearKey(start),
        start,
        end,
        label: getYearLabel(start),
        subLabel: "",
        axisLabel: getYearLabel(start),
        isCurrentPeriod: start.getFullYear() === today.getFullYear(),
      };
    });
  }


  return Array.from({ length: weekCount }).map((_, index) => {
    const start = addDays(firstWeek, index * 7);
    const end = addDays(start, 6);
    const label = getWeekLabel(start);
    const subLabel = getWeekNumberLabel(start);
    return {
      key: getWeekKey(start),
      start,
      end,
      label,
      subLabel,
      axisLabel: `${label}|${subLabel}`,
      isCurrentPeriod: start.getTime() === todayWeek.getTime(),
    };
  });
}






function MetricCard(props:Parameters<typeof ResourceKpiCard>[0]){return <ResourceKpiCard {...props}/>;}


function ScopePanel({
  filters,
  legacyPeriod,
  onChange,
  clients,
  projects,
  employees,
  resultCount,
  totalCount,
}: {
  filters: ScopeFilters;
  legacyPeriod: boolean;
  onChange: (filters: ScopeFilters) => void;
  clients: ClientRecord[];
  projects: ProjectRecord[];
  employees: EmployeeOverview[];
  resultCount: number;
  totalCount: number;
}) {
  const language=useP6SelectorLanguage();
  const copy=staffingScopeCopy(language);
  const projectStatuses=[...new Set(projects.map(project=>project.status).filter(Boolean))];
  if(filters.projectStatus!=='all'&&!projectStatuses.includes(filters.projectStatus))projectStatuses.push(filters.projectStatus);
  const sites = getUniqueValues(employees, "site_name");
  const departments = getUniqueValues(employees, "department_name");

  const hasActiveFilters =
    filters.search.trim().length > 0 ||
    filters.clientId !== "all" ||
    filters.projectId !== "all" ||
    filters.employeeId !== "all" ||
    filters.projectStatus !== "all" ||
    filters.site !== "all" ||
    filters.department !== "all" ||
    filters.capacityState !== "all" ||
    filters.periodWeeks !== "12" ||
    filters.granularity !== "week";

  function updateFilter<K extends keyof ScopeFilters>(
    field: K,
    value: ScopeFilters[K],
  ) {
    onChange({
      ...filters,
      [field]: value,
    });
  }

  function resetFilters() {
    onChange(initialFilters);
  }

  return (
    <P6FilterBar search={filters.search} onSearch={search=>updateFilter("search",search)} resultCount={resultCount} totalCount={totalCount} active={hasActiveFilters} onReset={resetFilters}>
<select
            aria-label={copy.client}
            value={filters.clientId}
            onChange={(event) =>
              updateFilter("clientId", event.target.value)
            }
            className={selectClassName}
          >
            <option value="all">
              {copy.allClients}
            </option>

            {clients.map((client) => (
              <option
                key={client.id}
                value={client.id}
              >
                {client.name}
              </option>
            ))}
          </select><select
            aria-label={copy.project}
            value={filters.projectId}
            onChange={(event) =>
              updateFilter("projectId", event.target.value)
            }
            className={selectClassName}
          >
            <option value="all">
              {copy.allProjects}
            </option>

            {projects.map((project) => (
              <option
                key={project.id}
                value={project.id}
              >
                {project.code} · {project.name}
              </option>
            ))}
          </select><select
            aria-label={copy.resource}
            value={filters.employeeId}
            onChange={(event) =>
              updateFilter("employeeId", event.target.value)
            }
            className={selectClassName}
          >
            <option value="all">
              {copy.allResources}
            </option>

            {employees.map((employee) => (
              <option
                key={employee.employee_id}
                value={employee.employee_id}
              >
                {employee.employee_number} · {employee.full_name}
              </option>
            ))}
          </select><select
            aria-label={copy.status}
            value={filters.projectStatus}
            onChange={(event) =>
              updateFilter("projectStatus", event.target.value)
            }
            className={selectClassName}
          >
            <option value="all">
              {copy.allStatuses}
            </option>
            {projectStatuses.map(status=>(
              <option key={status} value={status}>{staffingConsolidatedStatus(status,language==='EN').label}</option>
            ))}
          </select><select
            aria-label={copy.site}
            value={filters.site}
            onChange={(event) =>
              updateFilter("site", event.target.value)
            }
            className={selectClassName}
          >
            <option value="all">
              {copy.allSites}
            </option>

            {sites.map((site) => (
              <option
                key={site}
                value={site}
              >
                {site}
              </option>
            ))}
          </select><select
            aria-label={copy.department}
            value={filters.department}
            onChange={(event) =>
              updateFilter("department", event.target.value)
            }
            className={selectClassName}
          >
            <option value="all">
              {copy.allDepartments}
            </option>

            {departments.map((department) => (
              <option
                key={department}
                value={department}
              >
                {department}
              </option>
            ))}
          </select><select
            aria-label={copy.horizon}
            disabled={!legacyPeriod}
            title={!legacyPeriod?copy.calendarOverridesHorizon:undefined}
            value={filters.periodWeeks}
            onChange={(event) =>
              updateFilter("periodWeeks", event.target.value as PeriodValue)
            }
            className={selectClassName}
          >
            <option value="4">
              {copy.weeks4}
            </option>
            <option value="8">
              {copy.weeks8}
            </option>
            <option value="12">
              {copy.weeks12}
            </option>
            <option value="26">
              {copy.weeks26}
            </option>
            <option value="52">
              {copy.months12}
            </option>
          </select><select
            aria-label={copy.scale}
            value={filters.granularity}
            onChange={(event) =>
              updateFilter(
                "granularity",
                event.target.value as WorkloadGranularity,
              )
            }
            className={selectClassName}
          >
            <option value="day">
              {copy.day}
            </option>
            <option value="week">
              {copy.week}
            </option>
            <option value="month">
              {copy.month}
            </option>
            <option value="quarter">{copy.quarter}</option>
            <option value="year">
              {copy.year}
            </option>
          </select>
      <select aria-label={copy.capacitySource} className={selectClassName} value={filters.capacityState} onChange={event=>updateFilter('capacityState',event.target.value==='known'?'known':event.target.value==='unknown'?'unknown':'all')}><option value="all">{copy.allCapacity}</option><option value="known">{copy.knownCapacity}</option><option value="unknown">{copy.unknownCapacity}</option></select>
    </P6FilterBar>
  );
}




function CanonicalWorkloadChartPanel({data,projectScoped=false,granularity,displayUnit,onDisplayUnitChange,periodControls,periodDetails,expanded,onExpandedChange,onPreviousPeriod,onNextPeriod,onReset,simulationAction,onDayZoom,onRestorePeriod,dayAssignmentsHref}: {
 data:WorkloadPoint[];projectScoped?:boolean;periodOffset:number;granularity:WorkloadGranularity;displayUnit:WorkloadDisplayUnit;onDisplayUnitChange:(unit:WorkloadDisplayUnit)=>void;
 periodControls:ReactNode;periodDetails?:ReactNode;expanded:boolean;onExpandedChange:(expanded:boolean)=>void;
 onPreviousPeriod:()=>void;onNextPeriod:()=>void;onReset:()=>void;simulationAction?:ReactNode;
 onDayZoom:(from:string,to:string)=>boolean;onRestorePeriod?:()=>void;dayAssignmentsHref?:(date:string)=>string|null;
}) {
 const chartLanguage=useP6SelectorLanguage(),english=chartLanguage==='EN',locale=english?'en':'fr';
 const copy=resourceWorkloadChartCopy(english);
 const coverageCopy=staffingCoverageCopy(chartLanguage);
 const workloadCopy=staffingWorkloadCopy(chartLanguage);
 const [chart,setChart]=useWorkspaceQuery({hidden:'',focus:'deltas',scenario:'both',approved:'0',shape:'combined'},{hidden:'charge_series',focus:'charge_focus',scenario:'charge_scenario',approved:'charge_approved',shape:'charge_shape'});
 const shape=chart.shape==='bars'||chart.shape==='lines'?chart.shape:'combined';
 const [coverageOpen,setCoverageOpen]=useState(false);
 const finite=(value:number)=>Number.isFinite(value)?value:null;
 const today=periodIso(new Date());
 const unitLabel=copy.unitLabels[displayUnit];
 const capacityTotalLabel=`Total capacité complet (${unitLabel})`;
 const assignedTotalLabel=`Total affecté complet (${unitLabel})`;
 const observations=data.map(point=>resourceReconstructedCapacity(finite(point.capacityHours),point.periodFrom??'',point.periodTo??'',today,english));
 const rows=data.map((point,index)=>({name:formatP6Date(point.periodFrom,{locale})+' → '+formatP6Date(point.periodTo,{locale}),from:point.periodFrom??'',to:point.periodTo??'',capacity:finite(point.capacityHours),observedCapacity:observations[index].value,planned:finite(point.plannedDemandHours??NaN),assigned:finite(point.plannedHours),actual:finite(point.actualRecordedHours),available:finite(point.remainingCapacityHours),overload:finite(point.overloadHours),forecastComparable:point.forecastComparable===false?0:1,assignmentComparable:point.assignmentComparable===false?0:1,'Ressources calculables':point.comparablePopulation??point.population??0,'Ressources du périmètre':point.population??0,[capacityTotalLabel]:point.totalCapacity??null,[assignedTotalLabel]:point.totalAssigned??null,'Affecté hors comparaison (h)':point.excludedAssignedHours??null}));
 const todayPoint=data.findIndex(point=>point.periodFrom&&point.periodTo&&point.periodFrom<=today&&point.periodTo>=today);
 const series=resourceLocalizedWorkloadSeries(english);
 const hidden=chart.hidden.split(',').filter(key=>series.some(item=>item.key===key));
 const toggle=(key:string)=>key==='actual'?setChart({approved:chart.approved==='1'?'0':'1'}):setChart({hidden:hidden.includes(key)?hidden.filter(item=>item!==key).join(','):[...hidden,key].join(',')});
 const conversionNotes=[...new Set(data.flatMap(point=>point.conversionNotes??[]))];
 const planningNotes=[...new Set(data.flatMap(point=>point.planningNotes??[]))];

 const partial=data.some(point=>(point.excludedPopulation??0)>0);
 const coverage=[...new Set(data.map(point=>`${point.comparablePopulation??point.population??0}/${point.population??0}`))].join(' · ');
 const displayValue=(value:unknown,unit:string=unitLabel)=>typeof value==='number'&&Number.isFinite(value)?new Intl.NumberFormat(english?'en-GB':'fr-FR',{maximumFractionDigits:3}).format(value)+' '+(unit===unitLabel?copy.unitShort[displayUnit]:unit):copy.unavailable;
 const config={type:'line' as const,data:rows,nameKey:'name',unit:unitLabel,series,columnLabels:{
  name:copy.period,'Ressources calculables':copy.known,'Ressources du périmètre':copy.population,
  [capacityTotalLabel]:`${copy.totalCapacity} (${unitLabel})`,[assignedTotalLabel]:`${copy.totalAssigned} (${unitLabel})`,
  'Affecté hors comparaison (h)':copy.excluded,
 }};
 const zoomLabel=english?'View by day':'Voir les jours';
 const assignmentsLabel=english?'View day assignments':'Voir les affectations du jour';
 const sourcePrecision=english
  ?'Assignments are dated by day. Hours describe volumes.'
  :'Les affectations sont datées au jour. Les heures indiquent des volumes.';
 const controls=<div className="space-y-2" data-p6-workload-controls>
  {partial&&<P6CoverageNotice title={coverageCopy.partialComparison} tone="warning">{coverageCopy.comparison(coverage)}</P6CoverageNotice>}
  {chart.focus==='deltas'&&<p className="text-xs text-slate-600 dark:text-slate-300">{copy.explainDelta}</p>}

 </div>;
 return <div className="space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <p className="text-xs text-slate-600 dark:text-slate-300">{projectScoped?copy.scoped:copy.portfolio} {copy.partialSources}</p>
   {onRestorePeriod&&<P6Button onClick={onRestorePeriod}>{english?'Back to previous period':'Revenir à la période précédente'}</P6Button>}
  </div>
  <ResourceChartCard expanded={expanded} onExpandedChange={onExpandedChange} primaryControls={<ResourceWorkloadViewControls scenario={chart.scenario==='forecast'?'forecast':chart.scenario==='actual'?'actual':'both'} focus={chart.focus==='deltas'?'deltas':'loads'} unit={displayUnit} representation={{shape,onShape:shape=>setChart({shape})}} onScenario={scenario=>setChart({scenario})} onFocus={focus=>setChart({focus})} onUnit={onDisplayUnitChange} periodControls={periodControls} periodDetails={periodDetails} navigation={<div role="group" aria-label={copy.navigation} className="flex items-center gap-2"><P6IconButton label={copy.previous} tooltip={copy.previous} onClick={onPreviousPeriod}><WorkloadPreviousIcon aria-hidden className="h-4 w-4"/></P6IconButton><P6Button onClick={onReset}>{copy.today}</P6Button><P6IconButton label={copy.next} tooltip={copy.next} onClick={onNextPeriod}><WorkloadNextIcon aria-hidden className="h-4 w-4"/></P6IconButton></div>}/>} compactSummary readoutActions={<>{simulationAction}<P6Button variant="ghost" onClick={()=>setCoverageOpen(true)}>{copy.planActual}</P6Button></>} title={workloadCopy.chartTitle} description={[partial?copy.partial:null,unitLabel,copy.conversion,copy.unitDetails[displayUnit]].filter(Boolean).join(' · ')} config={config} controls={controls} detailFields={['Ressources calculables','Ressources du périmètre',capacityTotalLabel,assignedTotalLabel,'Affecté hors comparaison (h)']} summaryValueFormat={displayValue}>
   <ResourceWorkloadPlot rows={rows} shape={shape} periodScale={granularity} focus={chart.focus==='deltas'?'deltas':'loads'} scenario={chart.scenario==='forecast'?'forecast':chart.scenario==='actual'?'actual':'both'} showApproved={chart.approved==='1'} hidden={hidden} todayIndex={todayPoint} formatValue={displayValue} onToggleSeries={toggle}/>
  </ResourceChartCard>
  {coverageOpen&&<P6Drawer title={copy.planActual} subtitle={copy.datedSources} onClose={()=>setCoverageOpen(false)} size="large" expandable>
   <div className="space-y-3">
    {granularity==='day'&&<p className="text-sm">{sourcePrecision}</p>}
    <ResourceDataTable label={copy.measures} minWidthClassName="min-w-[580px]" rows={data.map(point=>({
     id:point.periodKey,from:point.periodFrom??'',to:point.periodTo??'',
     period:formatP6Date(point.periodFrom,{locale})+' → '+formatP6Date(point.periodTo,{locale}),
     planned:`${point.planCoverage??0}/${point.population??0}`,actual:`${point.actualCoverage}/${point.population??0}`,
     comparable:`${point.comparablePopulation??0}/${point.population??0}`,totalCapacity:point.totalCapacity??null,
     totalAssigned:point.totalAssigned??null,excludedHours:point.excludedAssignedHours??null,
    }))} columns={[
     {key:'period',label:copy.period,value:row=>row.period},{key:'comparable',label:copy.known,value:row=>row.comparable},
     {key:'planned',label:copy.withPlan,value:row=>row.planned},{key:'actual',label:copy.withActual,value:row=>row.actual},
     {key:'totalCapacity',label:config.columnLabels[capacityTotalLabel],value:row=>row.totalCapacity},
     {key:'totalAssigned',label:config.columnLabels[assignedTotalLabel],value:row=>row.totalAssigned},
     {key:'excludedHours',label:config.columnLabels['Affecté hors comparaison (h)'],value:row=>row.excludedHours},
    ]} actions={row=>{
     if(!row.from||!row.to)return null;
     if(granularity!=='day')return <P6Button onClick={()=>{if(onDayZoom(row.from,row.to))setCoverageOpen(false);}}>{zoomLabel}</P6Button>;
     const href=row.from===row.to?dayAssignmentsHref?.(row.from):null;
     return href?<Link href={href} prefetch={false} className={goldenSecondaryButtonClassName}>{assignmentsLabel}</Link>:null;
    }}/>
    {conversionNotes.map(note=><p key={note} className="text-xs text-amber-800 dark:text-amber-200">{note}</p>)}
    {planningNotes.map(note=><p key={note} className="text-xs text-slate-600 dark:text-slate-300">{note}</p>)}
   </div>
  </P6Drawer>}
  <details className="text-xs"><summary className="cursor-pointer text-slate-600 dark:text-slate-300">{copy.sourceDetails}</summary>{[...new Set(observations.flatMap(item=>item.reason?[item.reason]:[]))].map(reason=><p key={reason} className="mt-2 text-amber-800 dark:text-amber-200">{series.find(item=>item.key==='observedCapacity')?.label} · {reason}</p>)}<dl className="mt-3 grid gap-3 md:grid-cols-2">{series.map(item=><div key={item.key}><dt className="font-medium">{item.label}</dt><dd>{item.source} {item.calculation} {copy.unit} {unitLabel}. {copy.conversion}</dd></div>)}</dl></details>
 </div>;
}




function ProjectTable({projects,resourcesByProjectId}:{projects:ProjectOverview[];resourcesByProjectId:Map<string,ProjectResourceSummary>}){
 const language=useP6SelectorLanguage(),english=language==='EN',locale=english?'en':'fr';
 const copy=staffingSecondaryCopy(language);
 const rows=projects.map(project=>({...project,id:project.project_id,resourceNames:resourcesByProjectId.get(project.project_id)?.resourceNames??[]}));
 const status=(row:ProjectOverview)=>staffingConsolidatedStatus(row.project_status,english);
 const coverage=(row:ProjectOverview)=>{
  const state=staffingProjectCoverageState(row.requested_hours,row.staffing_coverage_rate);
  return state==='measured'?formatP6Metric(row.staffing_coverage_rate*100,{unit:'percent',locale,precision:1}):copy[state];
 };
 const badge=(row:ProjectOverview)=><P6SemanticBadge label={status(row).label} tone={status(row).tone} semanticValue={row.project_status}/>;
 const hours=(value:number|null)=>formatP6Metric(value,{unit:'hours',locale,precision:2});
 return <ResourceDataTable label={copy.projectTable} contextKey="rh-project-coverage" rows={rows} legend={copy.projectLegend}
  columns={[
   {key:'code',label:copy.code,value:row=>row.project_code,filter:{kind:'text'}},
   {key:'name',label:copy.project,value:row=>row.project_name,filter:{kind:'text'}},
   {key:'status',label:copy.status,value:row=>status(row).label,render:badge,filter:{kind:'status'}},
   {key:'resources',label:copy.assignedResources,value:row=>row.resourceNames.join(', ')||copy.noResources,filter:{kind:'text'}},
   {key:'needs',label:copy.needs,value:row=>row.staffing_need_count,filter:{kind:'number'}},
   {key:'requested',label:copy.requested,value:row=>row.requested_hours,filter:{kind:'number'}},
   {key:'assigned',label:copy.assigned,value:row=>row.assigned_hours,filter:{kind:'number'}},
   {key:'remaining',label:copy.remaining,value:row=>row.remaining_to_staff_hours,filter:{kind:'number'}},
   {key:'coverage',label:copy.coverage,value:coverage},
  ]}
  renderCard={row=><article className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
   <div className="flex flex-wrap items-start justify-between gap-2">
    <div><h3 className="text-sm font-semibold">{row.project_name}</h3><p className="text-xs text-slate-500">{row.project_code}</p></div>
    {badge(row)}
   </div>
   <p className="break-words text-xs">{row.resourceNames.join(', ')||copy.noResources}</p>
   <dl className="grid grid-cols-2 gap-3 text-xs">{[
    [copy.needs,row.staffing_need_count],[copy.requested,hours(row.requested_hours)],[copy.assigned,hours(row.assigned_hours)],
    [copy.remaining,hours(row.remaining_to_staff_hours)],[copy.coverage,coverage(row)],
   ].map(([label,value])=><div key={String(label)}><dt className="text-slate-500">{label}</dt><dd className="mt-1 font-medium">{value}</dd></div>)}</dl>
  </article>}
 />;
}

function SkillMatchPanel({matches,currency}:{matches:(SkillMatch&{qualification:ReturnType<typeof staffingCandidateScope>})[];currency:string|null}){
 const language=useP6SelectorLanguage(),locale=language==='EN'?'en':'fr';
 const copy=staffingSecondaryCopy(language);
 return <ResourceDataTable label={copy.skillsTable} contextKey="rh-staffing-reference-costs"
  rows={matches.map(match=>({...match,id:match.staffing_need_id+':'+match.employee_id}))}
  columns={[
   {key:'resource',label:copy.resource,value:row=>row.full_name,filter:{kind:'text'}},
   {key:'number',label:copy.employeeNumber,value:row=>row.employee_number,secondary:true},
   {key:'need',label:copy.need,value:row=>row.staffing_need_title,filter:{kind:'text'}},
   {key:'function',label:copy.job,value:row=>row.function_name||row.job_name||null},
   {key:'department',label:copy.department,value:row=>row.department_name,secondary:true},
   {key:'skills',label:copy.validatedSkills,value:row=>row.qualification.required&&row.qualification.matched!==null
    ?row.qualification.matched+'/'+row.qualification.required:copy.missingRequirements},
   {key:'coverage',label:copy.skillCoverage,value:row=>row.qualification.rate,render:row=>row.qualification.rate===null
    ?copy.notCalculable:formatP6Metric(row.qualification.rate*100,{unit:'percent',locale,precision:1})},
   {key:'hours',label:copy.needHours,value:row=>row.qualification.demand,filter:{kind:'number'}},
   {key:'hourCost',label:copy.hourCost,value:row=>row.loaded_hourly_cost,render:row=>formatCurrency(row.loaded_hourly_cost,currency,locale),secondary:true},
   {key:'dayCost',label:copy.dayCost,value:row=>row.loaded_daily_cost,render:row=>formatCurrency(row.loaded_daily_cost,currency,locale)},
  ]}
  legend={copy.skillsLegend}
 />;
}

export default function StaffingCapacityPage({
  params,
}: {
  params: Promise<PageParams>;
  searchParams: Promise<{projectId?:string}>;
}) {
  const { orgId } = use(params);
  const searchParams=useSearchParams();
  const tenant=useP6Tenant();
  const language=useP6SelectorLanguage();
  const english=language==='EN';
  const coverageCopy=staffingCoverageCopy(language);
  const workloadCopy=staffingWorkloadCopy(language);
  const chartCopy=resourceWorkloadChartCopy(english);
  const workloadNumber=new Intl.NumberFormat(english?'en-GB':'fr-FR',{maximumFractionDigits:1});
  const workloadHours=(value:number|null)=>value!==null&&Number.isFinite(value)?workloadNumber.format(value)+' h':null;
  const workloadRate=(value:number|null)=>value!==null&&Number.isFinite(value)?workloadNumber.format(value*100)+' %':null;
  const staffingTitle=english?'Staffing and capacity':'Staffing & capacité';
  const [consolidatedOpen,setConsolidatedOpen]=useState(false);
  const [workloadExpanded,setWorkloadExpanded]=useState(false);
  const [workspace,setWorkspace]=useWorkspaceQuery(chargeWorkspaceDefaults,chargeWorkspaceAliases);
  // A presentation-only URL change (legend, curve, workspace view) must not
  // invalidate all dated capacity calculations for the complete workforce.
  const filters=useMemo<ScopeFilters>(()=>({capacityState:workspace.capacityState==='known'?'known':workspace.capacityState==='unknown'?'unknown':'all',search:workspace.search,clientId:workspace.clientId,projectId:workspace.projectId,employeeId:workspace.employeeId,projectStatus:workspace.projectStatus,site:workspace.site,department:workspace.department,periodWeeks:['4','8','12','26','52'].includes(workspace.periodWeeks)?workspace.periodWeeks as PeriodValue:'12',granularity:['day','week','month','quarter','year'].includes(workspace.granularity)?workspace.granularity as WorkloadGranularity:'week'}),[workspace.capacityState,workspace.search,workspace.clientId,workspace.projectId,workspace.employeeId,workspace.projectStatus,workspace.site,workspace.department,workspace.periodWeeks,workspace.granularity]);
  const activeTab=(['overview','employees','projects','skills','alerts','assignments','needs'].includes(workspace.tab)?workspace.tab:'overview') as StaffingTab;
  const resourceCapabilities=useResourceCapabilities();
  const [createRequest,setCreateRequest]=useState<"needs"|"assignments"|null>(null);
  const [dayZoom,setDayZoom]=useState<{daily:{from:string;to:string};previous:WorkloadPeriodView}|null>(null);
  const setFilters=(next:ScopeFilters)=>{
    if(next.projectId!==filters.projectId||next.employeeId!==filters.employeeId)setCreateRequest(null);
    setWorkspace({...next,...staffingScopeSelection(filters,next),
      ...(next.projectId!==filters.projectId?staffingCandidateNeedDefaults:{}),
      ...(next.projectId!==filters.projectId||next.employeeId!==filters.employeeId?clearStaffingCandidateAssignment:{})});
  };
  const setActiveTab=(tab:StaffingTab)=>{setCreateRequest(null);setWorkspace({tab,...staffingViewSelection(activeTab,tab,workspace.staffingNeedScope),...(tab==='skills'?{}:staffingCandidateNeedDefaults),...clearStaffingCandidateAssignment});};
  const requestCreate=(tab:"needs"|"assignments")=>{setCreateRequest(tab);setWorkspace({tab,...staffingViewSelection(activeTab,tab,''),...staffingCandidateNeedDefaults,...clearStaffingCandidateAssignment});};

  const rawOffset=Number(workspace.offset);
  const periodOffset=Number.isInteger(rawOffset)&&Math.abs(rawOffset)<=52?rawOffset:0;
  const setPeriodOffset=(value:number|((current:number)=>number))=>setWorkspace({offset:String(typeof value==='function'?value(periodOffset):value)});

  const displayUnit:WorkloadDisplayUnit=['hours','days','fte'].includes(workspace.unit)?workspace.unit as WorkloadDisplayUnit:'hours';
  const setDisplayUnit=(unit:WorkloadDisplayUnit)=>setWorkspace({unit});
  const periodMode:ResourcePeriodMode=resourcePeriodModes.includes(workspace.periodMode as ResourcePeriodMode)?workspace.periodMode as ResourcePeriodMode:'legacy';
  const [analysisToday]=useState(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
  const selectedPeriod=useMemo(()=>periodMode==='legacy'?null:resourceAnalysisPeriod({mode:periodMode,today:analysisToday,offset:periodOffset,scale:filters.granularity,from:workspace.periodFrom,to:workspace.periodTo}),[periodMode,analysisToday,periodOffset,filters.granularity,workspace.periodFrom,workspace.periodTo]);
  const analysisPeriods=useMemo(()=>selectedPeriod?selectedPeriod.buckets.map(bucket=>({key:bucket.from,start:new Date(bucket.from+'T12:00:00'),end:new Date(bucket.to+'T12:00:00'),label:new Intl.DateTimeFormat('fr-FR',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(bucket.from+'T12:00:00')),subLabel:bucket.from===bucket.to?'':`→ ${bucket.to}`,axisLabel:bucket.from,isCurrentPeriod:bucket.from<=analysisToday&&bucket.to>=analysisToday})):getPeriodDefinitions(filters.granularity,filters.periodWeeks,periodOffset),[selectedPeriod,filters.granularity,filters.periodWeeks,periodOffset,analysisToday]);
  const resourceFrom=analysisPeriods.length?periodIso(analysisPeriods[0].start):'';
  const resourceTo=analysisPeriods.length?periodIso(analysisPeriods[analysisPeriods.length-1].end):'';
  const sourceWindow=periodMode==='custom'&&filters.granularity==='day'&&periodOffset===0
   ?resourceDayDrilldownSourceWindow({from:resourceFrom,to:resourceTo},{from:workspace.sourceFrom,to:workspace.sourceTo}):null;
  const sourceFrom=sourceWindow?.from??resourceFrom,sourceTo=sourceWindow?.to??resourceTo;
  const canRestorePeriod=Boolean(dayZoom&&workspace.granularity==='day'&&workspace.periodMode==='custom'&&workspace.offset==='0'&&
   workspace.periodFrom===dayZoom.daily.from&&workspace.periodTo===dayZoom.daily.to);
  function openDailyWorkload(from:string,to:string){
   const daily=resourceDayDrilldown(from,to);
   if(!daily||!resourceDayDrilldownSourceWindow(daily,{from:sourceFrom,to:sourceTo}))return false;
   setDayZoom({daily,previous:{granularity:filters.granularity,periodMode,
    periodFrom:workspace.periodFrom,periodTo:workspace.periodTo,offset:workspace.offset,sourceFrom:workspace.sourceFrom,sourceTo:workspace.sourceTo}});
   setWorkspace({granularity:'day',periodMode:'custom',periodFrom:daily.from,periodTo:daily.to,offset:'0',sourceFrom,sourceTo});
   return true;
  }
  function restoreWorkloadPeriod(){
   if(!dayZoom||!canRestorePeriod)return;
   setWorkspace(dayZoom.previous);
   setDayZoom(null);
  }
  function navigatePeriod(direction:-1|0|1){
    if(periodMode!=='custom'){setPeriodOffset(value=>direction===0?0:value+direction);return;}
    const next=resourceMoveCustomPeriod(selectedPeriod?.from||workspace.periodFrom,selectedPeriod?.to||workspace.periodTo,analysisToday,direction);
    if(!next.error)setWorkspace({periodFrom:next.from,periodTo:next.to,offset:'0'});
  }

  const {
    data,
    isLoading,
    error,
    isFetching,
    isPlaceholderData,
    refetch:refetchStaffing,
  } = useQuery({
    queryKey: ["staffing-capacity", orgId,sourceFrom,sourceTo],
    queryFn: () => loadStaffingData(orgId,sourceFrom&&sourceTo?{from:sourceFrom,to:sourceTo}:undefined),
    enabled: Boolean(orgId)&&resourceCapabilities.canRead,
  });
  const capacityContextReady=Boolean(data&&!error&&!isFetching&&!isPlaceholderData&&resourceCapabilities.canRead);
  const capacityAssignmentRequested=activeTab==='employees'&&searchParams.has('capacityAssignmentId');
  const capacityAssignmentId=capacityAssignmentRequested?staffingRecordId(workspace.capacityAssignmentId):null;
  const capacityAssignment=capacityAssignmentId?data?.assignments.find(row=>staffingRecordId(row.id)===capacityAssignmentId):undefined;
  const assignmentReturnHref=capacityContextReady&&capacityAssignment&&data&&periodOffset===0&&!selectedPeriod?.error
    ?staffingCapacityReturnHref(orgId,capacityAssignment,new URLSearchParams(searchParams.toString()),data.needs):null;
  const assignedCapacityEmployeeId=assignmentReturnHref?capacityAssignment?.employee_id:undefined;
  const needReturnHref=capacityContextReady&&activeTab==='employees'&&workspace.capacityNeedId&&data
    ?staffingNeedCapacityReturnHref(orgId,data.needs,new URLSearchParams(searchParams.toString())):null;

  const filteredProjects = useMemo(() => {
    if (!data) {
      return [];
    }

    const search = filters.search.trim().toLowerCase();

    return data.projects.filter((project) => {
      const client =
        data.clients.find((item) => item.id === project.client_id) ?? null;

      const matchesClient =
        filters.clientId === "all" ||
        project.client_id === filters.clientId;

      const matchesProject =
        filters.projectId === "all" ||
        project.id === filters.projectId;

      const matchesStatus =
        filters.projectStatus === "all" ||
        project.status === filters.projectStatus;

      const matchesSearch =
        search.length === 0 ||
        [
          project.name,
          project.code,
          project.status,
          project.priority,
          client?.name,
          client?.code,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(search);

      return (
        matchesClient &&
        matchesProject &&
        matchesStatus &&
        matchesSearch
      );
    });
  }, [data, filters]);

  const filteredProjectIds = useMemo(
    () => new Set(filteredProjects.map((project) => project.id)),
    [filteredProjects],
  );

  const filteredAssignments = useMemo(() => {
    if (!data) {
      return [];
    }

    return data.assignments.filter((assignment) => {
      const matchesProject = filteredProjectIds.has(assignment.project_id);

      const matchesEmployee =
        filters.employeeId === "all" ||
        assignment.employee_id === filters.employeeId;

      return (
        matchesProject &&
        matchesEmployee &&
        ["planned", "confirmed", "active"].includes(
          assignment.assignment_status,
        )
      );
    });
  }, [data, filteredProjectIds, filters.employeeId]);

  const {projectScope,projectionIncomplete}=useMemo(()=>{
    if(!data||!resourceFrom||!resourceTo||(filters.projectId==='all'&&filters.clientId==='all'&&filters.projectStatus==='all')){
      return {projectScope:null,projectionIncomplete:false};
    }
    try {
      const employeeId=filters.employeeId==='all'?undefined:filters.employeeId;
      if(employeeId&&!data.employeeOverview.some(employee=>employee.employee_id===employeeId))throw new ResourceProjectionIncomplete();
      const projectScope=resourceProjectWorkloadScope({projectIds:[...filteredProjectIds],employeeId,startDate:resourceFrom,endDate:resourceTo,measurementDate:analysisToday,people:data.resourcePeople,sources:data.capacitySources,assignments:data.assignments,timeEntries:data.timeEntries,taskPlans:data.taskPlans});
      return {projectScope,projectionIncomplete:false};
    } catch(error) {
      if(!(error instanceof ResourceProjectionIncomplete))throw error;
      return {projectScope:null,projectionIncomplete:true};
    }
  },[data,resourceFrom,resourceTo,filters.projectId,filters.clientId,filters.projectStatus,filters.employeeId,filteredProjectIds,analysisToday]);
  const scopedEntries=useMemo(()=>projectScope?.entries??data?.timeEntries??[],[projectScope,data]);
  const scopedTaskPlans=projectScope?.taskPlans??data?.taskPlans;
  const filteredEmployeeIds=useMemo(()=>{const ids=new Set(projectScope?projectScope.people.map(person=>person.id):data?.employeeOverview.map(person=>person.employee_id)??[]);if(assignedCapacityEmployeeId)ids.add(assignedCapacityEmployeeId);return filters.employeeId==='all'?ids:new Set(ids.has(filters.employeeId)?[filters.employeeId]:[]);},[data,projectScope,filters.employeeId,assignedCapacityEmployeeId]);

  const filteredEmployees = useMemo(() => {
    if (!data) {
      return [];
    }

    const search = filters.search.trim().toLowerCase();

    return data.employeeOverview.filter((employee) => {
      const matchesEmployee =
        filters.employeeId === "all" ||
        employee.employee_id === filters.employeeId;

      const matchesEligibleEmployee =
        filteredEmployeeIds.has(employee.employee_id);

      const matchesSite =
        filters.site === "all" ||
        employee.site_name === filters.site;

      const matchesDepartment =
        filters.department === "all" ||
        employee.department_name === filters.department;

      const matchesSearch =
        search.length === 0 ||
        [
          employee.full_name,
          employee.employee_number,
          employee.site_name,
          employee.department_name,
          employee.job_name,
          employee.function_name,
          employee.manager_name,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(search)||filteredAssignments.some(assignment=>assignment.employee_id===employee.employee_id);

      if(!(matchesEmployee&&matchesEligibleEmployee&&matchesSite&&matchesDepartment&&matchesSearch))return false;
      if(filters.capacityState==='all')return true;
      if(!analysisPeriods.length)return false;
      const person=data.resourcePeople.find(row=>row.id===employee.employee_id)??{id:employee.employee_id};
      const measured=resourceCapacity(person,periodIso(analysisPeriods[0].start),periodIso(analysisPeriods[analysisPeriods.length-1].end),data.capacitySources);
      return filters.capacityState==='known'?measured.capacity!==null:measured.capacity===null;
    });
  }, [data, filters, filteredEmployeeIds,filteredAssignments,analysisPeriods]);

  const filteredEmployeeIdSet = useMemo(
    () => new Set(filteredEmployees.map((employee) => employee.employee_id)),
    [filteredEmployees],
  );

  const filteredProjectOverview = useMemo(() => {
    if (!data) {
      return [];
    }

    return data.projectOverview.filter((project) =>
      filteredProjectIds.has(project.project_id),
    );
  }, [data, filteredProjectIds]);

  const candidateCommitments=useMemo(()=>data?staffingCandidateCommitments(data.organization.id,data.assignmentNeedLinksAvailable?data.assignments:null):null,[data]);
  const candidateNeedRequest=activeTab==='skills'?readStaffingCandidateNeed(searchParams):{requested:false,scope:null};
  const candidateNeedTenantReady=Boolean(capacityContextReady&&!tenant.loading&&!tenant.switching&&!tenant.error&&
   tenant.active&&tenant.active.id===data?.organization.id&&(orgId===tenant.active.id||orgId===tenant.active.slug)&&tenant.allowedModules.includes('resources'));
  const canInspectDayAssignments=candidateNeedTenantReady&&filteredProjectIds.has(filters.projectId)&&
   filteredEmployees.some(person=>person.employee_id===filters.employeeId);
  const candidateNeed=candidateNeedRequest.requested&&candidateNeedTenantReady&&data
   ?resolveStaffingCandidateNeed(candidateNeedRequest.scope,data.needs,data.projects,data.organization.id):null;
  const candidateNeedReady=Boolean(candidateNeed&&selectedPeriod&&!selectedPeriod.error&&staffingCandidateNeedPeriodMatches(searchParams,candidateNeed)&&selectedPeriod.from===candidateNeed.start_date&&selectedPeriod.to===candidateNeed.end_date);
  const candidateNeedBack=candidateNeed?staffingCandidateNeedBackHref(orgId,candidateNeed,new URLSearchParams(searchParams.toString())):null;
  const candidateNeedBackAction=candidateNeedBack
   ?<Link href={candidateNeedBack} prefetch={false} className={goldenSecondaryButtonClassName}>{english?'Back to the staffing need':'Revenir à la fiche du besoin'}</Link>
   :null;
  const filteredSkillMatches = useMemo(() => {
    if (!data) {
      return [];
    }

    const matches=staffingCandidateMatches(data.skillMatches.filter((match) => {
      const matchesProject =
        filteredProjectIds.has(match.project_id);

      const matchesEmployee =
        filters.employeeId === "all" ||
        match.employee_id === filters.employeeId;

      return matchesProject && matchesEmployee;
    }),data.needs,data.organization.id,candidateCommitments);
    return candidateNeedRequest.requested?staffingCandidateNeedMatches(matches,candidateNeedReady?candidateNeed:null,data.organization.id):matches;
  }, [data, filteredProjectIds, filters.employeeId,candidateNeedRequest.requested,candidateNeedReady,candidateNeed,candidateCommitments]);

  const scenarioPeople=useMemo(()=>{
   if(!data||activeTab!=='overview')return [];
   const candidates=staffingSimulationRoster({
    candidates:filteredSkillMatches,roster:data.employeeOverview,people:data.resourcePeople,
    organizationId:data.organization.id,site:filters.site,department:filters.department,
   });
   if(filters.capacityState==='all')return candidates;
   if(!resourceFrom||!resourceTo)return [];
   return candidates.filter(person=>{
    const measured=resourceCapacity(person,resourceFrom,resourceTo,data.capacitySources);
    return filters.capacityState==='known'?measured.capacity!==null:measured.capacity===null;
   });
  },[activeTab,data,filteredSkillMatches,filters.site,filters.department,filters.capacityState,resourceFrom,resourceTo]);
  const scenarioNeeds=useMemo(()=>new Map((data?.needs??[]).map(need=>[need.id,[need.code,need.title].filter(Boolean).join(' · ')])),[data]);
  const candidateResourceId=activeTab==='skills'&&!candidateNeedRequest.requested?staffingRecordId(filters.employeeId):null;
  const candidatePeriod=useMemo(()=>({from:resourceFrom,to:resourceTo}),[resourceFrom,resourceTo]);
  const candidateRequest=activeTab==='assignments'?readStaffingCandidateAssignment(searchParams):{requested:false,scope:null};
  const candidateAssignmentScope=data&&!isPlaceholderData&&resourceCapabilities.canRead
    ?resolveStaffingCandidateAssignment(candidateRequest.scope,filteredSkillMatches,data.organization.id):null;
  const resourcesByProjectId=useMemo(()=>data?resourceProjectParticipants(filteredAssignments,data.employeeOverview):new Map<string,ProjectResourceSummary>(),[data,filteredAssignments]);

  const workloadData = useMemo<WorkloadPoint[]>(() => {
    if (!data) {
      return [];
    }

    const periods = analysisPeriods;

    return periods.map((period) => {
      const iso=(date:Date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
      const measured=filteredEmployees.map(employee=>{
        const person=data.resourcePeople.find(row=>row.id===employee.employee_id)??{id:employee.employee_id};
        return resourceWorkload(person,iso(period.start),iso(period.end),data.capacitySources,data.assignments,scopedEntries);
      });
      // Preserve neutral unknowns through legacy numeric presentation. The
      // canonical chart receives nulls, never NaN or fabricated zero values.
      const sum=(key:'gross'|'absence'|'capacity'|'assigned'|'actual')=>!measured.length||measured.some(row=>row[key]===null)?NaN:measured.reduce((total,row)=>total+(row[key]??0),0);
      const workingDays=NaN; // no generic five-day/FTE denominator
      const grossCapacityHours=sum('gross'),absenceHours=sum('absence'),capacityHours=sum('capacity');
      const allAssignedHours=sum('assigned'),assignedForScope=projectScope?filteredEmployees.map(employee=>resourceWorkload(data.resourcePeople.find(row=>row.id===employee.employee_id)??{id:employee.employee_id},iso(period.start),iso(period.end),data.capacitySources,projectScope.selectedAssignments,[]).assigned):measured.map(row=>row.assigned);
      const plannedHours=!assignedForScope.length||assignedForScope.some(value=>value===null)?NaN:assignedForScope.reduce<number>((total,value)=>total+(value??0),0),actualHours=sum('actual');
      const recorded=resourceRecordedActual(scopedEntries,new Set(filteredEmployees.map(employee=>employee.employee_id)),iso(period.start),iso(period.end));
      const workloadPeakHours = plannedHours;
      const overloadHours = !measured.length||measured.some(row=>row.overload===null)?NaN:measured.reduce((total,row)=>total+(row.overload??0),0);
      const overloadRange =
        overloadHours > 0
          ? ([capacityHours, workloadPeakHours] as [number, number])
          : null;
      const remainingCapacityHours = resourceCapacityBalance(capacityHours,allAssignedHours)??NaN;
      const utilizationRate = capacityHours > 0 ? plannedHours / capacityHours : NaN;
      const plannedTaceRate = utilizationRate;
      const actualTaceRate = capacityHours > 0 ? actualHours / capacityHours : NaN;

      return {
        periodKey: period.key,
        label: period.label,
        subLabel: period.subLabel,
        axisLabel: period.axisLabel,
        isCurrentPeriod: period.isCurrentPeriod,
        workingDays,
        // Keep precision through period aggregation; format only at display/export.
        // Rounding 190 h / 6 weeks to 31.7 before summing invented 0.2 h.
        grossCapacityHours,
        absenceHours,
        capacityHours,
        plannedHours,
        actualHours,
        actualRecordedHours:recorded.hours??NaN,
        actualCoverage:recorded.coverage,
        workloadPeakHours,
        varianceHours: plannedHours - actualHours,
        remainingCapacityHours,
        overloadHours,
        overloadRange,
        absenceBreakdown: 'Absences approuvées selon le calendrier et le rythme applicables ; charge affectée distincte du réel.',
        plannedTaceRate,
        actualTaceRate,
        utilizationRate,
      };
    });
  }, [
    data,
    filteredEmployees,
    analysisPeriods,scopedEntries,projectScope,
  ]);

  const comparableWorkloadData=useMemo(()=>!data?[]:analysisPeriods.map(period=>resourceComparableWorkload({people:filteredEmployees.map(employee=>data.resourcePeople.find(row=>row.id===employee.employee_id)??{id:employee.employee_id}),from:periodIso(period.start),to:periodIso(period.end),sources:data.capacitySources,assignments:data.assignments,selectedAssignments:projectScope?.selectedAssignments,entries:scopedEntries,taskPlans:scopedTaskPlans})),[data,analysisPeriods,filteredEmployees,scopedEntries,scopedTaskPlans,projectScope]);
  const capacityAbsencesMissing=data?.capacitySources.absencesAvailable===false;
  const displayWorkloadData=useMemo(()=>analysisPeriods.map((period,index)=>{
    const sums=comparableWorkloadData[index]?.[displayUnit],point=workloadData[index];
    if(!sums)return point;
    // Show complete measures even when conversion leaves no common population. Comparisons still require the same measured people.
    const assignedHours=capacityAbsencesMissing?sums.totals.assigned:(sums.assigned??sums.totals.assigned);
    return {...point,periodFrom:periodIso(period.start),periodTo:periodIso(period.end),capacityHours:resourceWorkloadCapacityDisplay(sums.capacity,sums.totals.capacity,!capacityAbsencesMissing)??NaN,assignmentComparable:!capacityAbsencesMissing&&sums.capacity!==null&&sums.assigned!==null,plannedDemandHours:sums.plannedRecorded??NaN,planCoverage:sums.planCoverage,population:sums.totalPopulation,comparablePopulation:sums.comparablePopulation,excludedPopulation:sums.excludedPopulation,excludedAssignedHours:sums.excludedAssignedHours,forecastComparable:sums.forecastComparable,totalCapacity:sums.totals.capacity,totalAssigned:sums.totals.assigned,planningNotes:sums.planningReasons,plannedHours:assignedHours??NaN,actualHours:sums.actual??NaN,actualRecordedHours:sums.actualRecorded??NaN,actualCoverage:sums.actualCoverage,remainingCapacityHours:sums.availability??NaN,overloadHours:sums.overload??NaN,conversionNotes:[...sums.reasons,...sums.conversionReasons]};
  }),[displayUnit,analysisPeriods,comparableWorkloadData,capacityAbsencesMissing,workloadData]);
  const workforceRows=useMemo(()=>data&&resourceFrom&&resourceTo?filteredEmployees.map(employee=>({...employee,id:employee.employee_id,...resourceWorkforce({...data.resourcePeople.find(row=>row.id===employee.employee_id),id:employee.employee_id,is_active:employee.is_active,employment_status:employee.employment_status},resourceFrom,resourceTo,data.capacitySources,data.assignments,scopedEntries)})):[],[data,filteredEmployees,resourceFrom,resourceTo,scopedEntries]);
  const observedActual=useMemo(()=>resourceRecordedActual(scopedEntries,filteredEmployeeIdSet,resourceFrom,resourceTo),[scopedEntries,filteredEmployeeIdSet,resourceFrom,resourceTo]);
  const observedActualHours=observedActual.hours??NaN;

  const workloadCoverage=resourceStaffingWorkloadCoverage(comparableWorkloadData.map(point=>point.hours),capacityAbsencesMissing);
  const demandCoverage=resourceStaffingDemandCoverage(filteredProjectOverview);
  const totalAssignedByPeriod=comparableWorkloadData.map(point=>point.hours.totals.assigned);
  const assignedTotal=totalAssignedByPeriod.length&&totalAssignedByPeriod.every(value=>value!==null)
    ?totalAssignedByPeriod.reduce<number>((sum,value)=>sum+(value??0),0):null;
  const assignedDisplay=assignedTotal??workloadCoverage.assigned;
  const comparison=useMemo(()=>{
    if(!data||activeTab!=="overview")return {variance:NaN,comparable:0,total:0};
    let variance=0,comparable=0,total=0;
    const assignments=projectScope?.selectedAssignments??data.assignments;
    const people=new Map(data.resourcePeople.map(person=>[person.id,person]));
    for(const period of analysisPeriods){
      const from=periodIso(period.start),end=periodIso(period.end),to=end<analysisToday?end:analysisToday;
      if(from>to)continue;
      const entries=scopedEntries.filter(entry=>entry.entry_date>=from&&entry.entry_date<=to);
      total+=filteredEmployees.length;
      const recorded=new Set(entries.map(entry=>entry.employee_id));
      for(const employee of filteredEmployees){
        if(!recorded.has(employee.employee_id))continue;
        const actual=resourceActualLoad(employee.employee_id,from,to,entries).actual;
        const assigned=resourceAssignedLoad(people.get(employee.employee_id)??{id:employee.employee_id},from,to,assignments,data.capacitySources);
        if(actual===null||assigned===null)continue;
        variance+=assigned-actual;
        comparable++;
      }
    }
    return {variance:comparable?variance:NaN,comparable,total};
  },[data,activeTab,projectScope,analysisPeriods,analysisToday,filteredEmployees,scopedEntries]);
  const coverageText=capacityAbsencesMissing?workloadCopy.missingAbsences:workloadCoverage.total
    ?workloadCopy.resourcePeriods(workloadCoverage.comparable,workloadCoverage.total):workloadCopy.emptyPeople;

  const exportColumns = useMemo<ExportColumn<ExportRow>[]>(() =>
    (Object.keys(exportColumnLabels) as (keyof ExportRow)[]).map(key => ({
      key, label: exportColumnLabels[key][english ? 1 : 0],
      value: row => key==='status'?staffingConsolidatedStatus(row.status,english).label:row[key],
    })), [english]);

  const exportRows = useMemo<ExportRow[]>(() => {
    if (!data) {
      return [];
    }

    const locale = english ? 'en' : 'fr';
    const measureUnavailable = english ? 'Measure unavailable' : 'Mesure non disponible';
    const hours = (value: number | null | undefined) => value == null || !Number.isFinite(value)
      ? measureUnavailable
      : formatP6Metric(value, {unit:'hours', locale, precision:2});
    const ratio = (value: number | null | undefined) => value == null || !Number.isFinite(value)
      ? measureUnavailable
      : formatP6Metric(value * 100, {unit:'percent', locale, precision:1});
    const peopleById = new Map(data.resourcePeople.map(row => [row.id, row]));
    const workforceById = new Map(workforceRows.map(row => [row.id, row]));
    const projectRows = filteredProjectOverview.map((project) => {
      const rawProject =
        data.projects.find((item) => item.id === project.project_id) ?? null;

      const client =
        data.clients.find((item) => item.id === rawProject?.client_id) ?? null;

      return {
        type: english ? "Project" : "Projet",
        name: project.project_name,
        code: project.project_code,
        status: project.project_status,
        client: client?.name ?? "—",
        project: project.project_name,
        site: "—",
        department: "—",
        job: "—",
        plannedHours: hours(project.assigned_hours),
        requestedHours: hours(project.requested_hours),
        actualHours: "—",
        remainingHours: hours(project.remaining_to_staff_hours),
        capacityOrCoverage: ratio(project.staffing_coverage_rate),
        loadedHourlyCost: "—",
        loadedDailyCost: "—",
        marginOrMatch: "—",
      };
    });

    const employeeRows = filteredEmployees.map((employee) => {
      const measured = workforceById.get(employee.employee_id);
      const person = peopleById.get(employee.employee_id) ?? {id:employee.employee_id};
      const assigned = projectScope && resourceFrom && resourceTo
        ? resourceAssignedLoad(person, resourceFrom, resourceTo, projectScope.selectedAssignments, data.capacitySources)
        : measured?.assigned;
      return {
        type: english ? "Resource" : "Ressource",
        name: employee.full_name,
        code: employee.employee_number,
        status: employee.employment_status,
        client: "—",
        project: projectScope ? "—" : `${employee.assigned_project_count} ${english ? "project(s)" : "projet(s)"}`,
        site: employee.site_name ?? "—",
        department: employee.department_name ?? "—",
        job: employee.function_name || employee.job_name || "—",
        plannedHours: hours(assigned),
        requestedHours: "—",
        actualHours: hours(measured?.actual),
        remainingHours: "—",
        capacityOrCoverage: ratio(measured?.utilization),
        loadedHourlyCost: formatCurrency(employee.loaded_hourly_cost,data.settings?.default_currency,locale),
        loadedDailyCost: formatCurrency(employee.loaded_daily_cost,data.settings?.default_currency,locale),
        marginOrMatch: "—",
      };
    });

    const skillRows = filteredSkillMatches.map((match) => ({
      type: english ? "Recommendation" : "Recommandation",
      name: match.full_name,
      code: match.employee_number,
      status: "matching",
      client: "—",
      project: match.staffing_need_title,
      site: "—",
      department: match.department_name ?? "—",
      job: match.function_name || match.job_name || "—",
      plannedHours: "—",
      requestedHours: hours(match.qualification.demand),
      actualHours: "—",
      remainingHours: hours(match.remaining),
      capacityOrCoverage: match.qualification.required&&match.qualification.matched!==null
        ?`${match.qualification.matched}/${match.qualification.required}`:'—',
      loadedHourlyCost: formatCurrency(match.loaded_hourly_cost,data.settings?.default_currency,locale),
      loadedDailyCost: formatCurrency(match.loaded_daily_cost,data.settings?.default_currency,locale),
      marginOrMatch: match.qualification.rate===null?'—':ratio(match.qualification.rate),
    }));

    return [...projectRows, ...employeeRows, ...skillRows];
  }, [
    data,
    filteredProjectOverview,
    filteredEmployees,
    filteredSkillMatches,
    english,
    workforceRows,
    projectScope,
    resourceFrom,
    resourceTo,
  ]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <P6PageHeader title={staffingTitle} />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-[106px] animate-pulse rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>

        <div className="flex min-h-72 items-center justify-center rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
          <div className="text-center">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-600" />
            <p className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-300">
              {english?'Loading staffing…':'Chargement du staffing…'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data || projectionIncomplete) {
    const showScopedDemoCapacity=error&&!data&&nexaFounderScope(
      tenant.active?.id,tenant.isFounder&&tenant.canOpenDemo&&resourceCapabilities.canRead,
    )&&(orgId===tenant.active?.id||orgId===tenant.active?.slug);
    return <div className="space-y-6">
      <P6PageHeader title={staffingTitle} />
      <P6EmptyState
        title={english?'Staffing data unavailable':'Données Staffing indisponibles'}
        description={projectionIncomplete
          ? (english?'Some staffing records in the filtered projects have no resolvable resource. Totals and exports are unavailable for these filters.':'Certaines affectations, tâches ou feuilles de temps des projets filtrés ne peuvent pas être rattachées à une ressource. Les totaux et exports sont indisponibles pour ces filtres.')
          : (english?'Could not load the staffing sources for this organisation.':'Les sources Staffing n’ont pas pu être chargées pour cette organisation.')}
        action={<div className="flex flex-wrap gap-2">
          <P6Button disabled={isFetching} onClick={()=>void refetchStaffing()}>{english?'Retry':'Réessayer'}</P6Button>
          {projectionIncomplete&&<P6Button variant="secondary" onClick={()=>setFilters({...filters,projectId:'all',clientId:'all',projectStatus:'all'})}>
            {english?'Clear project filters':'Retirer les filtres projet'}
          </P6Button>}
        </div>}
      />
      {showScopedDemoCapacity&&<NexaCapacityWorkspace orgId={orgId} view="staffing" embedded/>}
    </div>;
  }

  return (
    <P6PageShell composition={{
      header: <P6PageHeader title={staffingTitle}
        description={english?`Workload, capacity and staffing decisions for ${data.organization.name}.`:`Plan de charge, capacité et arbitrages pour ${data.organization.name}.`}
        helpAction={<PageHelp title={staffingTitle} content={staffingWorkflowHelp(language)}/>}
        primaryAction={activeTab==="overview"&&resourceCapabilities.canWrite&&<P6Button variant="primary" onClick={()=>requestCreate("assignments")}><Plus aria-hidden className="h-4 w-4"/>{english?'New assignment':'Nouvelle affectation'}</P6Button>} actions={<>
<P6Button onClick={()=>setConsolidatedOpen(true)}>{english?'Consolidated data':'Données consolidées'}</P6Button>
{(activeTab==="overview"||activeTab==="needs"||activeTab==="assignments")&&<ResourceHistoryAction organizationId={data.organization.id} employeeId={activeTab==="assignments"&&filters.employeeId!=="all"?filters.employeeId:undefined} entityTypes={activeTab==="needs"?["staffing_need","staffing_need_skill"]:activeTab==="assignments"?["assignment"]:["staffing_need","staffing_need_skill","assignment"]} subtitle={workloadCopy.history}/>}
{activeTab==="overview"&&resourceCapabilities.canWrite&&<P6Button onClick={()=>requestCreate("needs")}><Plus aria-hidden className="h-4 w-4"/>{english?'New staffing need':'Nouveau besoin'}</P6Button>}
</>}
      />,
      kpis: <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard meaning="context" available={workloadCoverage.capacity!==null}
          label={workloadCopy.capacity}
          value={workloadHours(workloadCoverage.capacity)}
          description={coverageText}
          icon={UsersRound}
          accent="indigo"
          formula={workloadCopy.capacityFormula}
        />

        <MetricCard meaning="context" available={assignedDisplay!==null}
          label={assignedTotal===null&&assignedDisplay!==null?workloadCopy.comparableAssigned:workloadCopy.assigned}
          value={workloadHours(assignedDisplay)}
          description={[projectScope?workloadCopy.projected:workloadCopy.allCommitments,
            assignedTotal===null?workloadCopy.unavailableScope:null,
            workloadCoverage.assigned!==null&&workloadCoverage.comparable<workloadCoverage.total
              ?workloadCopy.comparableHours(workloadNumber.format(workloadCoverage.assigned)+' h',workloadCoverage.comparable,workloadCoverage.total):null,
          ].filter(Boolean).join(" ")}
          icon={BarChart3}
          accent="emerald"
          formula={workloadCopy.assignedFormula}
        />

        <MetricCard meaning="context" available={Number.isFinite(observedActualHours)}
          label={workloadCopy.actual}
          value={workloadHours(observedActualHours)}
          description={observedActual.hours===null&&observedActual.coverage>0
            ?workloadCopy.invalidApprovedTime
            :workloadCopy.reportedPeople(observedActual.coverage,observedActual.population)}
          icon={CheckCircle2}
          accent="amber"
          formula={projectScope?workloadCopy.actualProjectFormula:workloadCopy.actualAllFormula}
        />

        <MetricCard meaning={(demandCoverage.remaining??0)>0?'missing':'volume'} available={demandCoverage.remaining!==null}
          label={workloadCopy.demand}
          value={workloadHours(demandCoverage.remaining)}
          description={workloadCopy.remainingProjects(demandCoverage.remainingProjects,demandCoverage.totalProjects)}
          icon={Target}
          accent="rose"
          formula={workloadCopy.demandFormula}
        />
      </section>,
      scope: <ScopePanel
        legacyPeriod={periodMode==='legacy'}
        filters={filters}
        onChange={setFilters}
        clients={data.clients}
        projects={data.projects}
        employees={data.employeeOverview}
        resultCount={filteredProjectOverview.length + filteredEmployees.length}
        totalCount={data.projectOverview.length + data.employeeOverview.length}
      />,
      selector: <P6WorkflowSelector<StaffingTab> label={english?"Staffing workspace":"Espace Staffing"} value={activeTab} onChange={setActiveTab} items={[
        {key:"overview",label:english?"Overview and workload":"Synthèse & charge"},
        {key:"needs",label:english?"Staffing needs":"Besoins"},
        {key:"assignments",label:english?"Assignments":"Affectations"},
        {key:"employees",label:english?"Resources and capacity":"Ressources & capacité"},
        {key:"projects",label:english?"Project coverage":"Couverture projets"},
        {key:"skills",label:english?"Skills and candidates":"Compétences & candidats"},
        {key:"alerts",label:english?"Alerts":"Alertes"},
      ]}/>,
    }}>
      {consolidatedOpen&&<P6Drawer title={english?"Staffing · consolidated data":"Staffing · données consolidées"}
        subtitle={english
          ? "Resource hours follow the selected dates and projects. Resource utilization includes all commitments. Project coverage spans the full periods of open needs."
          : "Les heures des ressources suivent les dates et projets filtrés. Leur occupation inclut tous les engagements. La couverture projet porte sur les périodes complètes des besoins ouverts."} onClose={()=>setConsolidatedOpen(false)} size="xl" expandable><ResourceDataTable<ExportRow & {id:string}> label={english?"Consolidated staffing data":"Données consolidées Staffing"} rows={exportRows.map((row,index)=>({...row,id:row.type+'-'+index}))} columns={exportColumns.map(column=>({...column,value:row=>{const value=column.value(row);return typeof value==='boolean'?String(value):value;},
          render:column.key==='status'?row=>{
            const status=staffingConsolidatedStatus(row.status,english);
            return <P6SemanticBadge label={status.label} tone={status.tone} semanticValue={row.status}/>;
          }:undefined}))} exportConfig={{fileName:`staffing_capacite_${data.organization.slug}`,sheetName:english?"Staffing capacity":"Staffing capacité",columns:exportColumns}} contextKey="rh-staffing-consolidated"/></P6Drawer>}

      {data.sourceNotices.length>0&&<P6CoverageNotice title={coverageCopy.sources} tone="warning">
        {data.sourceNotices.map(notice=><p key={notice}>{coverageCopy[notice]}</p>)}
      </P6CoverageNotice>}
      {activeTab==='needs'&&<ResourceStaffingNeeds key={filters.projectId} openCreateOnMount={createRequest==="needs"} orgId={orgId} organizationId={data.organization.id} projectId={filters.projectId} onChanged={()=>void refetchStaffing()}/>}

      {activeTab==='assignments'&&<ResourceStaffingAssignments key={`${filters.projectId}/${filters.employeeId}/${selectedPeriod?.from??''}/${selectedPeriod?.to??''}`} openCreateOnMount={createRequest==="assignments"} orgId={orgId} organizationId={data.organization.id} employeeId={filters.employeeId} projectId={filters.projectId} period={selectedPeriod} candidateRequested={candidateRequest.requested} candidateScope={candidateAssignmentScope} candidateChecking={isFetching||isLoading||Boolean(error)} onClearPeriod={()=>setWorkspace({periodMode:'legacy',periodFrom:'',periodTo:'',offset:'0',...clearStaffingCandidateAssignment})} onChanged={()=>void refetchStaffing()}/>}
      {activeTab === "overview" && (
        <div className="space-y-5">
          {filters.projectId==='all'&&filters.clientId==='all'&&filters.employeeId==='all'&&<ResourcePresalesForecast orgId={orgId} from={resourceFrom} to={resourceTo}/>}
          <CanonicalWorkloadChartPanel projectScoped={projectScope!==null}
            data={displayWorkloadData} expanded={workloadExpanded} onExpandedChange={setWorkloadExpanded}
            periodOffset={periodOffset}
            granularity={filters.granularity}
            displayUnit={displayUnit}
            onDisplayUnitChange={setDisplayUnit}
            periodControls={<label className="flex min-w-0 items-center gap-2 text-xs">{chartCopy.period}<select aria-label={chartCopy.period} className={goldenDatasetSelectClassName+' max-w-[13rem]' } value={periodMode} onChange={event=>setWorkspace({periodMode:event.target.value,offset:'0'})}>{Object.entries(chartCopy.periodModes).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>}
            periodDetails={periodMode==='custom'||selectedPeriod?.error?<div className="flex min-w-0 flex-wrap items-center gap-3">{periodMode==='custom'&&<><label className="flex min-w-0 items-center gap-2 text-xs"><span className="shrink-0">{chartCopy.from}</span><P6DateInput aria-label={chartCopy.from} className={goldenDatasetSelectClassName+' w-[10.5rem] max-w-full'} value={selectedPeriod?.from||workspace.periodFrom} onValueChange={value=>setWorkspace({periodFrom:value,periodTo:selectedPeriod?.to||workspace.periodTo,offset:'0'})}/></label><label className="flex min-w-0 items-center gap-2 text-xs"><span className="shrink-0">{chartCopy.to}</span><P6DateInput aria-label={chartCopy.to} className={goldenDatasetSelectClassName+' w-[10.5rem] max-w-full'} value={selectedPeriod?.to||workspace.periodTo} onValueChange={value=>setWorkspace({periodTo:value,periodFrom:selectedPeriod?.from||workspace.periodFrom,offset:'0'})}/></label></>}{selectedPeriod?.error?<p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{english?chartCopy.invalidPeriod:selectedPeriod.error}</p>:null}</div>:undefined}
            onDayZoom={openDailyWorkload}
            onRestorePeriod={canRestorePeriod?restoreWorkloadPeriod:undefined}
            dayAssignmentsHref={canInspectDayAssignments?date=>staffingDailyAssignmentsHref(orgId,filters.projectId,filters.employeeId,date):undefined}
            simulationAction={candidateNeedTenantReady?<ResourceStaffingSimulation
              key={`${data.organization.id}:${resourceFrom}:${resourceTo}`} organizationId={data.organization.id}
              candidates={filteredSkillMatches} people={scenarioPeople} period={candidatePeriod}
              sources={data.capacitySources} assignments={data.assignments} needsByReference={scenarioNeeds}
            />:undefined}
            onPreviousPeriod={() => navigatePeriod(-1)}
            onNextPeriod={() => navigatePeriod(1)}
            onReset={() => navigatePeriod(0)}
          />

          <section className="grid gap-4 md:grid-cols-4">
            <MetricCard meaning="context" available={demandCoverage.coverage!==null}
              label={workloadCopy.coverage}
              value={workloadRate(demandCoverage.coverage)??workloadCopy.notApplicable}
              description={workloadCopy.coveredProjects(demandCoverage.coveredProjects,demandCoverage.totalProjects)}
              icon={CheckCircle2}
              accent="sky"
              formula={workloadCopy.coverageFormula}
            />

            <MetricCard meaning="context" available={workloadCoverage.occupation!==null}
              label={workloadCopy.occupation}
              value={workloadRate(workloadCoverage.occupation)}
              description={coverageText}
              icon={TrendingUp}
              accent="indigo"
              formula={workloadCopy.occupationFormula}
            />

            <MetricCard meaning={(workloadCoverage.overload??0)>0?'critical':'volume'} available={workloadCoverage.overload!==null}
              label={workloadCopy.overload}
              value={workloadHours(workloadCoverage.overload)}
              description={workloadCopy.allCommitments+" "+coverageText}
              icon={Zap}
              accent={(workloadCoverage.overload??0) > 0 ? "rose" : "emerald"}
              formula={workloadCopy.overloadFormula}
            />

            <MetricCard meaning="context" available={Number.isFinite(comparison.variance)}
              label={workloadCopy.actualVariance}
              value={workloadHours(comparison.variance)}
              description={workloadCopy.comparedActual(comparison.comparable,comparison.total)}
              icon={BarChart3}
              accent="amber"
              formula={workloadCopy.varianceFormula}
            />
          </section>
        </div>
      )}

      {activeTab === "employees" && (
        <ResourceCapacityPanel rows={workforceRows} from={resourceFrom} to={resourceTo} organizationReference={data.organization.slug??data.organization.id} assignmentReturnHref={assignmentReturnHref} needReturnHref={needReturnHref} onClearUnavailableAssignment={capacityContextReady&&capacityAssignmentRequested&&!assignmentReturnHref?()=>setWorkspace({capacityAssignmentId:'',capacityNeedId:''}):undefined}/>
      )}

      {activeTab === "projects" && <ProjectTable projects={filteredProjectOverview} resourcesByProjectId={resourcesByProjectId}/>}

      {activeTab==='skills'&&candidateNeedRequest.requested&&(!candidateNeedReady
       ?<P6EmptyState title={isFetching||tenant.loading||tenant.switching?(english?'Checking the staffing need…':'Vérification du besoin…'):(english?'Staffing need scope unavailable':'Périmètre du besoin indisponible')}
         description={english?'The current organization, project, need and need dates must match before candidates can be shown.':'Le tenant actif, le projet, le besoin et les dates du besoin doivent correspondre pour afficher les candidats.'}
         action={<div className="flex flex-wrap gap-2">{candidateNeedBackAction}<P6Button onClick={()=>setWorkspace(staffingCandidateNeedDefaults)}>{english?'Clear the need filter':'Retirer le filtre du besoin'}</P6Button></div>}/>
       :<P6CoverageNotice title={english?'Candidates for this staffing need':'Candidats de ce besoin'} action={candidateNeedBackAction}>
         <p>{candidateNeed?.id?data.needs.find(need=>need.id===candidateNeed.id)?.title:null} · {formatP6Date(candidateNeed?.start_date,{locale:english?'en':'fr'})} → {formatP6Date(candidateNeed?.end_date,{locale:english?'en':'fr'})}</p>
        </P6CoverageNotice>)}
      {activeTab === "skills" && (!candidateNeedRequest.requested||candidateNeedReady) && (
<div className="space-y-5"><ResourceStaffingCandidates matches={filteredSkillMatches} orgId={orgId} organizationId={data.organization.id} contextReady={capacityContextReady} period={candidatePeriod} resourceId={candidateResourceId} projects={filteredProjects} profiles={data.staffingProfiles} people={data.employeeOverview.map(employee=>({...data.resourcePeople.find(row=>row.id===employee.employee_id),id:employee.employee_id,is_active:employee.is_active,employment_status:employee.employment_status}))} sources={data.capacitySources} assignments={data.assignments} actual={data.timeEntries}/><SkillMatchPanel matches={filteredSkillMatches} currency={data.settings?.default_currency??null}/></div>
      )}

      {activeTab === "alerts" && (
        <ResourceWorkforceAlerts rows={workforceRows} projects={filteredProjectOverview} organizationReference={data.organization.slug??data.organization.id} from={resourceFrom} to={resourceTo}/>
      )}
    </P6PageShell>
  );
}
