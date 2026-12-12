"use client";
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {P6Button,P6CoverageNotice,P6Drawer,P6EmptyState} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {hasCompleteHrOverview,readHrVisibleHeadcount,type HrVisibleHeadcount} from '@/lib/hr/hrOverviewCoverage';
import {HrOverviewQualityAlerts} from './HrOverviewQualityAlerts';
import {ResourceDataTable} from './ResourceDataTable';
import {hrOverviewAlertFindings} from '@/lib/hr/hrOverviewAlerts';
import {ResourceDecisionSummary} from '@/components/hr/ResourceDecisionSummary';
import {ResourceKpiCard} from '@/components/hr/ResourceKpiCard';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";

import { use, useMemo } from "react";
import dynamic from "next/dynamic";
import {ResourceChartCard} from '@/components/hr/ResourceChartCard';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CircleAlert,
  Clock3,
  Gauge,
  MapPin,
  Settings2,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import {Bar,BarChart,CartesianGrid,ResponsiveContainer} from 'recharts';
import {P6ChartTooltip as Tooltip,P6ChartXAxis as XAxis,P6ChartYAxis as YAxis} from '@/components/p6/P6ChartFormatting';

import PageHeader from "@/components/ui/PageHeader";
import PageTutorial from "@/components/ui/PageTutorial";
import { createClient } from "@/lib/supabase/client";
import type { HrDirectoryEmployee } from "@/components/hr/HrDirectory";
import HrDirectoryFilters, {
  type HrDirectoryFiltersValue,
} from "@/components/hr/HrDirectoryFilters";

const supabase = createClient();
const Resource360=dynamic(()=>import("./Resource360").then(module=>module.Resource360));

type PageParams = {
  orgId: string;
};

type Organization = {
  id: string;
  name: string;
  slug: string;
};

type HrSettings = {
  id: string;
  organization_id: string;

  default_country_code: string | null;
  default_currency: string | null;
  default_locale: string | null;
  default_timezone: string | null;

  default_weekly_hours: number | null;
  default_working_days_per_week: number | null;
  default_annual_working_days: number | null;
  default_daily_hours: number | null;
};

type HrEmployeeOverview = {
  id: string;

  employee_number: string | null;
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;

  professional_email: string | null;
  professional_phone: string | null;

  arrival_date: string | null;
  employment_status: string | null;
  is_active: boolean | null;

  site_name: string | null;
  site_free_text?: string | null;
  department_name: string | null;
  department_free_text?: string | null;
  job_name: string | null;
  job_free_text?: string | null;
  function_name: string | null;
  function_free_text?: string | null;
  manager_name: string | null;
  contract_type_name: string | null;
  work_schedule_name: string | null;

  compensation_mode?: string | null;
  annual_gross_salary?: number | null;
  external_daily_rate?: number | null;
  external_hourly_rate?: number | null;
  gross_hourly_rate?: number | null;
  loaded_hourly_cost?: number | null;
  loaded_daily_cost?: number | null;
};

type HrSafeDirectoryEmployee = Pick<HrEmployeeOverview,
  "id" | "employee_number" | "first_name" | "last_name" | "employment_status" | "is_active">;

type HrOverviewData = {
  safeDirectory: HrSafeDirectoryEmployee[];
  organization: Organization;
  settings: HrSettings | null;
  employees: HrEmployeeOverview[];
  scopedHeadcount: HrVisibleHeadcount | null;
};

type PageTab =
  | "overview"
  | "analytics"
  | "quality";


type Accent =
  | "indigo"
  | "emerald"
  | "violet"
  | "amber"
  | "rose"
  | "cyan";

type DistributionItem = {
  name: string;
  value: number;
};

const initialFilters: HrDirectoryFiltersValue = {
  search: "",
  status: "all",
  site: "all",
  department: "all",
  contract: "all",
};

const statusLabels: Record<string, string> = {
  active: "Actif",
  probation: "Période d’essai",
  preboarding: "Pré-intégration",
  notice_period: "Préavis",
  departed: "Sorti",
  inactive: "Inactif",
  archived: "Archivé",
};

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}


function getEmployeeSite(employee: HrEmployeeOverview) {
  return employee.site_free_text || employee.site_name;
}

function getEmployeeDepartment(employee: HrEmployeeOverview) {
  return employee.department_free_text || employee.department_name;
}

function getEmployeeJob(employee: HrEmployeeOverview) {
  return employee.job_free_text || employee.job_name;
}

function getEmployeeFunction(employee: HrEmployeeOverview) {
  return employee.function_free_text || employee.function_name;
}

function isBlank(
  value: string | null | undefined,
) {
  return (
    !value ||
    value.trim().length === 0
  );
}

function hasCompensation(
  employee: HrEmployeeOverview,
) {
  return Boolean(
      (
        employee.annual_gross_salary !==
          null &&
        employee.annual_gross_salary !==
          undefined
      ) ||
      (
        employee.external_daily_rate !==
          null &&
        employee.external_daily_rate !==
          undefined
      ) ||
      (
        employee.external_hourly_rate !==
          null &&
        employee.external_hourly_rate !==
          undefined
      ) ||
      (
        employee.gross_hourly_rate !==
          null &&
        employee.gross_hourly_rate !==
          undefined
      ) ||
      (
        employee.loaded_hourly_cost !==
          null &&
        employee.loaded_hourly_cost !==
          undefined
      ) ||
      (
        employee.loaded_daily_cost !==
          null &&
        employee.loaded_daily_cost !==
          undefined
      ),
  );
}

function getStatusLabel(
  status: string | null,
) {
  if (!status) {
    return "Non renseigné";
  }

  return (
    statusLabels[status] ??
    status
  );
}

function formatPercentage(
  value: number|null,
) {
  if(value===null||!Number.isFinite(value))return 'Non disponible';
  return new Intl.NumberFormat(
    "fr-FR",
    {
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    },
  ).format(value);
}



function createDistribution(
  employees: HrEmployeeOverview[],
  getValue: (
    employee: HrEmployeeOverview,
  ) => string | null | undefined,
  emptyLabel: string,
): DistributionItem[] {
  const totals =
    new Map<string, number>();

  employees.forEach((employee) => {
    const rawValue =
      getValue(employee);

    const label =
      rawValue &&
      rawValue.trim().length > 0
        ? rawValue.trim()
        : emptyLabel;

    totals.set(
      label,
      (totals.get(label) ?? 0) +
        1,
    );
  });

  return Array.from(
    totals.entries(),
  )
    .map(([name, value]) => ({
      name,
      value,
    }))
    .sort((first, second) => {
      if (
        first.name === emptyLabel
      ) {
        return 1;
      }

      if (
        second.name === emptyLabel
      ) {
        return -1;
      }

      return (
        second.value -
        first.value
      );
    });
}

async function resolveOrganization(
  slugOrId: string,
): Promise<Organization> {
  const query = (
    supabase.from(
      "organizations" as never,
    ) as any
  ).select("id, name, slug");

  const { data, error } =
    isUuid(slugOrId)
      ? await query
          .eq("id", slugOrId)
          .limit(1)
          .maybeSingle()
      : await query
          .eq("slug", slugOrId)
          .limit(1)
          .maybeSingle();

  if (error) {
    throw new Error(
      `Impossible d’identifier l’organisation : ${error.message}`,
    );
  }

  if (!data?.id) {
    throw new Error(
      "L’organisation demandée est introuvable.",
    );
  }

  return data as Organization;
}

async function loadHrOverviewData(
  slugOrId: string,
): Promise<HrOverviewData> {
  const organization =
    await resolveOrganization(
      slugOrId,
    );

  const [
    employeesResult,
    employeeFreeFieldsResult,
    settingsResult,
    headcountResult,
  ] = await Promise.all([
    (
      supabase.from(
        "hr_employee_overview" as never,
      ) as any
    )
      .select("*", {count:"exact"})
      .eq(
        "organization_id",
        organization.id,
      )
      .order("last_name", {
        ascending: true,
      })
      .order("first_name", {
        ascending: true,
      }),

    (
      supabase.from(
        "hr_employees" as never,
      ) as any
    )
      .select("id, site_free_text, department_free_text, job_free_text, function_free_text", {count:"exact"})
      .eq(
        "organization_id",
        organization.id,
      ),

    (
      supabase.from(
        "hr_settings" as never,
      ) as any
    )
      .select("*")
      .eq(
        "organization_id",
        organization.id,
      )
      .maybeSingle(),
    supabase.from("p6_hr_visible_headcount" as never)
      .select("total,active,probation,departures").eq("organization_id",organization.id).maybeSingle(),
  ]);

  if (employeesResult.error) {
    throw new Error(
      `Impossible de charger les données RH : ${employeesResult.error.message}`,
    );
  }

  if (employeeFreeFieldsResult.error) {
    throw new Error(
      `Impossible de charger les rattachements libres : ${employeeFreeFieldsResult.error.message}`,
    );
  }

  if (!hasCompleteHrOverview(employeesResult, employeeFreeFieldsResult)) {
    throw new Error("HR_OVERVIEW_INCOMPLETE");
  }

  if (settingsResult.error) {
    throw new Error(
      `Impossible de charger les paramètres RH : ${settingsResult.error.message}`,
    );
  }

  let safeDirectory: HrSafeDirectoryEmployee[] = [];
  if (employeesResult.data.length === 0) {
    const {data: directory, count, error: directoryError} = await supabase.from("p6_hr_safe_directory" as never)
      .select("id,employee_number,first_name,last_name,employment_status,is_active", {count:"exact"})
      .eq("organization_id", organization.id).order("last_name").order("first_name");
    const scopedDirectory = (directory ?? []) as HrSafeDirectoryEmployee[];
    if (!directoryError && count === scopedDirectory.length) safeDirectory = scopedDirectory;
  }

  return {
    organization,
    safeDirectory,
    scopedHeadcount: headcountResult.error ? null : readHrVisibleHeadcount(headcountResult.data),

    settings:
      (
        settingsResult.data as
          | HrSettings
          | null
      ) ?? null,

    employees:
      ((employeesResult.data ?? []) as HrEmployeeOverview[]).map((employee) => {
        const freeFields = ((employeeFreeFieldsResult.data ?? []) as any[]).find(
          (item) => item.id === employee.id,
        );

        return {
          ...employee,
          ...(freeFields ?? {}),
        };
      }),
  };
}

function MetricCard(props:Parameters<typeof ResourceKpiCard>[0]){return <ResourceKpiCard {...props}/>;}

function PanelHeader({
  icon: Icon,
  title,
  description,
  accent,
}: {
  icon: React.ComponentType<{
    className?: string;
    strokeWidth?: number;
  }>;

  title: string;
  description: string;
  accent: Accent;
}) {
  const styles: Record<
    Accent,
    string
  > = {
    indigo:
      "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",

    emerald:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",

    violet:
      "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",

    amber:
      "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",

    rose:
      "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",

    cyan:
      "bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300",
  };

  return (
    <div className="flex items-start gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-50/80 via-white to-white px-5 py-4 dark:border-slate-800 dark:from-slate-900/70 dark:via-slate-950 dark:to-slate-950">
      <div
        className={`rounded-xl p-2.5 ${styles[accent]}`}
      >
        <Icon
          className="h-4 w-4"
          strokeWidth={1.9}
        />
      </div>

      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
          {title}
        </h2>

        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
          {description}
        </p>
      </div>
    </div>
  );
}

function SettingsValue({
  label,
  value,
  suffix,
}: {
  label: string;

  value:
    | string
    | number
    | null
    | undefined;

  suffix?: string;
}) {
  const hasValue =
    value !== null &&
    value !== undefined &&
    String(value).trim().length >
      0;

  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <dt className="text-sm text-slate-500 dark:text-slate-400">
        {label}
      </dt>

      <dd className="text-right text-sm font-semibold text-slate-900 dark:text-white">
        {hasValue
          ? `${value}${suffix ? ` ${suffix}` : ""}`
          : "Non renseigné"}
      </dd>
    </div>
  );
}

function SummaryCard({title,description,value,icon,progress}:{title:string;description:string;value:number|string;icon:React.ComponentType<{className?:string;strokeWidth?:number}>;accent:Accent;progress?:number}){
 return <div className="min-w-0 space-y-2"><ResourceKpiCard label={title} value={value} description={description} icon={icon}/>{progress!==undefined&&Number.isFinite(progress)&&<progress aria-label={title} className="h-1.5 w-full accent-indigo-600" value={Math.max(0,Math.min(100,progress))} max={100}/>}</div>;
}

type DistributionCardProps={title:string;description:string;data:DistributionItem[];icon:React.ComponentType<{className?:string;strokeWidth?:number}>;accent:Accent};
function PieDistributionCard({title,description,data}:DistributionCardProps){
 return <ResourceChartCard title={title} description={description} config={{type:'donut',data,nameKey:'name',series:[{key:'value',label:'Ressources',color:'#6366f1'}],unit:'ressources'}}>{null}</ResourceChartCard>;
}
function BarDistributionCard({title,description,data}:DistributionCardProps){
 return <ResourceChartCard title={title} description={description} config={{type:'bar',data,nameKey:'name',series:[{key:'value',label:'Ressources',color:'#6366f1'}],unit:'ressources'}}><ResponsiveContainer width="100%" height="100%"><BarChart data={data} layout="vertical" margin={{top:16,right:48,left:8,bottom:12}}><CartesianGrid stroke="var(--p6-table-border)" horizontal={false}/><XAxis type="number" allowDecimals={false} tick={{fill:'var(--p6-table-text)',fontSize:11}}/><YAxis type="category" dataKey="name" width={160} tick={{fill:'var(--p6-table-text)',fontSize:11}}/><Tooltip/><Bar dataKey="value" name="Ressources" fill="#6366f1" radius={[0,6,6,0]}/></BarChart></ResponsiveContainer></ResourceChartCard>;
}

export default function HrOverviewPage({
  params,
}: {
  params: Promise<PageParams>;
}) {
  const { orgId } = use(params);
  const router = useRouter();
  const english = useP6SelectorLanguage() === "EN";

  const [context,setContext]=useWorkspaceQuery({...initialFilters,tab:'overview',resource:''},{search:'rh.search',status:'rh.status',site:'rh.site',department:'rh.department',contract:'rh.contract',tab:'rh.tab',resource:'rh.resource'});
  const activeTab:PageTab=context.tab==='analytics'||context.tab==='quality'?context.tab:'overview';
  const setActiveTab=(tab:PageTab)=>setContext({tab});
  const filters:HrDirectoryFiltersValue=context;
  const setFilters=(next:HrDirectoryFiltersValue)=>setContext(next);

  const {
    data,
    isLoading,
    isFetching,
    refetch,
    error,
  } = useQuery({
    queryKey: [
      "hr-overview",
      orgId,
    ],

    queryFn: () =>
      loadHrOverviewData(orgId),

    enabled: Boolean(orgId),
  });
  const safeResource=data?.safeDirectory.find(person=>person.id===context.resource);

  

  const filteredEmployees =
    useMemo(() => {
      if (!data) {
        return [];
      }

      const normalizedSearch =
        filters.search
          .trim()
          .toLowerCase();

      return data.employees.filter(
        (employee) => {
          const searchableContent = [
            employee.full_name,
            employee.employee_number,
            employee.professional_email,
            employee.professional_phone,
            getEmployeeSite(employee),
            getEmployeeDepartment(employee),
            getEmployeeJob(employee),
            getEmployeeFunction(employee),
            employee.manager_name,
            employee.contract_type_name,
            employee.work_schedule_name,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

          const matchesSearch =
            normalizedSearch.length ===
              0 ||
            searchableContent.includes(
              normalizedSearch,
            );

          const matchesStatus =
            filters.status === "all" ||
            employee.employment_status ===
              filters.status;

          const matchesSite =
            filters.site === "all" ||
            getEmployeeSite(employee) ===
              filters.site;

          const matchesDepartment =
            filters.department ===
              "all" ||
            getEmployeeDepartment(employee) ===
              filters.department;

          const matchesContract =
            filters.contract ===
              "all" ||
            employee.contract_type_name ===
              filters.contract;

          return (
            matchesSearch &&
            matchesStatus &&
            matchesSite &&
            matchesDepartment &&
            matchesContract
          );
        },
      );
    }, [
      data,
      filters,
    ]);

  const qualityFindings=useMemo(()=>hrOverviewAlertFindings(filteredEmployees),[filteredEmployees]);

  const metrics = useMemo(() => {
    const employees =
      filteredEmployees;

    const totalEmployees =
      employees.length;

    const activeEmployees =
      employees.filter(
        (employee) =>
          employee.is_active !==
            false &&
          [
            "active",
            "probation",
            "preboarding",
          ].includes(
            employee.employment_status ??
              "",
          ),
      ).length;

    const probationEmployees =
      employees.filter(
        (employee) =>
          employee.employment_status ===
          "probation",
      ).length;

    const departures =
      employees.filter(
        (employee) =>
          employee.employment_status ===
            "notice_period" ||
          employee.employment_status ===
            "departed",
      ).length;

    const missingCost =
      employees.filter(
        (employee) =>
          !hasCompensation(employee),
      ).length;

    const requiredFieldsPerEmployee =
      8;

    const completedFields =
      employees.reduce(
        (total, employee) =>
          total +
          [
            !isBlank(
              employee.first_name,
            ) &&
              !isBlank(
                employee.last_name,
              ),

            !isBlank(
              employee.professional_email,
            ),

            !isBlank(
              employee.professional_phone,
            ),

            !isBlank(
              getEmployeeSite(employee),
            ),

            !isBlank(
              getEmployeeDepartment(employee),
            ),

            !isBlank(
              employee.contract_type_name,
            ),

            !isBlank(
              employee.work_schedule_name,
            ),

            hasCompensation(
              employee,
            ),
          ].filter(Boolean)
            .length,
        0,
      );

    const completionRate =
      totalEmployees > 0
        ? (
            completedFields /
            (
              totalEmployees *
              requiredFieldsPerEmployee
            )
          ) *
          100
        : null;

    return {
      totalEmployees,
      activeEmployees,
      probationEmployees,
      departures,

      missingCost,

      completionRate,

      totalAlerts:qualityFindings.length+missingCost,
    };
  }, [filteredEmployees,qualityFindings]);

  const distributions =
    useMemo(() => {
      return {
        statuses:
          createDistribution(
            filteredEmployees,

            (employee) =>
              getStatusLabel(
                employee.employment_status,
              ),

            "Non renseigné",
          ),

        sites:
          createDistribution(
            filteredEmployees,

            (employee) =>
              getEmployeeSite(employee),

            "Site non renseigné",
          ),

        departments:
          createDistribution(
            filteredEmployees,

            (employee) =>
              getEmployeeDepartment(employee),

            "Service non renseigné",
          ),

        jobs:createDistribution(filteredEmployees,getEmployeeJob,english?'Job not provided':'Métier non renseigné'),
        contracts:
          createDistribution(
            filteredEmployees,

            (employee) =>
              employee.contract_type_name,

            "Type de contrat non renseigné",
          ),
      };
    }, [filteredEmployees,english]);

  const overviewTitle = english ? "HR overview" : "Vue d’ensemble RH";

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={overviewTitle}
          subtitle={english ? "Loading HR figures and data quality." : "Chargement des indicateurs et de la qualité des données RH."}
          flush
        />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({
            length: 4,
          }).map((_, index) => (
            <div
              key={index}
              className="h-[106px] animate-pulse rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={overviewTitle}
          subtitle={english ? "Headcount and HR data quality." : "Pilotage des effectifs et de la qualité des données RH."}
          flush
        />

        <div role="alert">
          <P6EmptyState
            title={english ? "HR figures unavailable" : "Indicateurs RH indisponibles"}
            description={error instanceof Error && error.message === "HR_OVERVIEW_INCOMPLETE"
              ? (english ? "The visible directory and HR overview do not cover the same records." : "L’annuaire visible et la synthèse RH ne couvrent pas les mêmes fiches.")
              : (english ? "An HR source could not be read." : "Une source RH n’a pas pu être lue.")}
            action={<P6Button loading={isFetching} onClick={()=>void refetch()}>
              {english ? "Retry loading" : "Réessayer la lecture"}
            </P6Button>}
          />
        </div>
      </div>
    );
  }

  const settings =
    data.settings;
  const hasVisibleEmployees = data.employees.length > 0;
  const scopedHeadcount = data.scopedHeadcount && data.scopedHeadcount.total > data.employees.length
    ? data.scopedHeadcount : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={activeTab === 'analytics' ? (english ? 'HR analytics' : 'Analyses RH') : activeTab === 'quality' ? (english ? 'HR alerts' : 'Alertes RH') : overviewTitle}
        subtitle={english
          ? `Headcount, structure, capacity and HR data quality for ${data.organization.name}.`
          : `Effectifs, structure, capacité et qualité des données RH de ${data.organization.name}.`}
        flush
        helpAction={<> <PageTutorial
        compact
        title="Piloter les ressources humaines"
        description="Cette page consolide les effectifs, les statuts, les rattachements, les contrats, la capacité de travail et les principales anomalies de qualité des données."
        objectives={[
          "Disposer d’une lecture immédiate des effectifs et des mouvements.",
          "Identifier les périodes d’essai et les départs à anticiper.",
          "Analyser la répartition des collaborateurs dans l’organisation.",
          "Repérer les informations manquantes qui limitent les processus RH, projets et finance.",
        ]}
        steps={[
          {
            title:
              "Définir le périmètre",

            description:
              "Utilise la recherche et les filtres pour cibler les collaborateurs à analyser.",
          },

          {
            title:
              "Consulter les indicateurs",

            description:
              "Les KPI sont recalculés automatiquement selon le périmètre affiché.",
          },

          {
            title:
              "Analyser les répartitions",

            description:
              "L’onglet Analyses présente les statuts, sites, services et types de contrat.",
          },

          {
            title:
              "Contrôler la qualité",

            description:
              "La vue Alertes RH montre les informations manquantes et permet d’ouvrir les fiches concernées.",
          },

          {
            title:
              "Vérifier la capacité",

            description:
              "La vue d’ensemble reprend les paramètres réellement enregistrés dans hr_settings.",
          },
        ]}
        analyses={[
          {
            title:
              "Structure des effectifs",

            description:
              "Répartition par statut, contrat, service et site.",
          },

          {
            title:
              "Qualité des données",

            description:
              "Complétude des rattachements, coordonnées, contrats, managers, rythmes de travail et coûts.",
          },

          {
            title:
              "Capacité théorique",

            description:
              "Paramètres de temps de travail utilisés par le staffing et les coûts.",
          },
        ]}
        recommendations={[
          "Corriger en priorité les coûts, contrats et rattachements manquants.",
          "Conserver un manager identifié pour chaque collaborateur actif.",
          "Compléter les rythmes de travail avant les analyses de capacité.",
          "Maintenir les paramètres hr_settings cohérents avec les règles de l’organisation.",
        ]}
      /> </>} actions={<>
        <P6Button variant="primary" onClick={()=>router.push("/"+encodeURIComponent(orgId)+"/rh/ressources")}>
          <Users aria-hidden className="h-3.5 w-3.5"/>{english ? "View resources" : "Voir les ressources"}
        </P6Button>
      </>}
      />

      
      

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard meaning="context"
          label={scopedHeadcount ? (english ? "Authorised headcount" : "Effectif du périmètre autorisé")
            : (english ? "Total headcount" : "Effectif total")}
          value={scopedHeadcount?.total ?? (hasVisibleEmployees ? metrics.totalEmployees : "—")}
          description={scopedHeadcount ? (english ? "Aggregate provided by the HR reporting source." : "Agrégat fourni par la source de reporting RH.")
            : (english ? "Authorised HR records matching the current filters." : "Fiches RH autorisées correspondant aux filtres actifs.")}
          icon={Users}
          accent="indigo"
        />

        <MetricCard meaning="completed"
          label={english ? "Active employees" : "Collaborateurs actifs"}
          value={scopedHeadcount?.active ?? (hasVisibleEmployees ? metrics.activeEmployees : "—")}
          description={english ? "Active, preboarding and probation records." : "Actifs, pré-intégrations et périodes d’essai."}
          icon={UserCheck}
          accent="emerald"
        />

        <MetricCard meaning="in_progress"
          label={english ? "Probation periods" : "Périodes d’essai"}
          value={scopedHeadcount?.probation ?? (hasVisibleEmployees ? metrics.probationEmployees : "—")}
          description={english ? "Probation reviews and upcoming deadlines." : "Suivis et échéances à anticiper."}
          icon={CalendarClock}
          accent="amber"
        />

        <MetricCard meaning="volume"
          label={english ? "Departures" : "Départs"}
          value={scopedHeadcount?.departures ?? (hasVisibleEmployees ? metrics.departures : "—")}
          description={english ? "Employees on notice or already departed." : "Préavis et collaborateurs sortis."}
          icon={UserX}
          accent="rose"
        />
      </section>
      {data.safeDirectory.length > 0 ? (
        <section className="space-y-4">
          <P6CoverageNotice title={english ? "Limited HR directory" : "Annuaire RH limité"}>
            {english ? "This view shows authorised names, references and employment statuses. Detailed profiles, analytics and data-quality checks require their own permissions."
              : "Cette vue affiche les noms, références et statuts autorisés. Les fiches détaillées, les analyses et les contrôles de qualité exigent leurs propres habilitations."}
          </P6CoverageNotice>
          <ResourceDataTable
            label={english ? "Authorised HR directory" : "Annuaire RH autorisé"}
            contextKey="hr-safe-directory"
            rows={data.safeDirectory}
            pageSize={15}
            actions={person=><P6Button variant="ghost" onClick={()=>setContext({resource:person.id})}>{english?"Resource 360":"Ressource 360"}</P6Button>}
            columns={[
              {key:"reference",label:english?"Reference":"Référence",value:person=>person.employee_number??"—"},
              {key:"name",label:english?"Employee":"Collaborateur",value:person=>
                [person.first_name,person.last_name].filter(Boolean).join(" ")||"—"},
              {key:"status",label:english?"Status":"Statut",value:person=>english
                ? ({active:"Active",probation:"Probation",preboarding:"Preboarding",notice_period:"Notice period",departed:"Departed",inactive:"Inactive",archived:"Archived"} as Record<string,string>)[person.employment_status??""]??"—"
                : getStatusLabel(person.employment_status)},
            ]}
          />
          {safeResource&&
            <P6Drawer title={safeResource.employee_number??(english?"Resource":"Ressource")}
              size="large" expandable onClose={()=>setContext({resource:""})}>
              <Resource360 key={safeResource.id} organizationId={data.organization.id} employeeId={safeResource.id}/>
            </P6Drawer>
          }
        </section>
      ) : scopedHeadcount ? (
        <P6CoverageNotice title={english ? "Aggregate view" : "Vue agrégée"}>
          {english ? "Detailed filters and charts require access to the underlying HR records."
            : "Les filtres et graphiques détaillés nécessitent l’accès aux fiches RH sources."}
        </P6CoverageNotice>
      ) : <>
<HrDirectoryFilters
            employees={
              data.employees as HrDirectoryEmployee[]
            }
            value={filters}
            onChange={setFilters}
            resultCount={filteredEmployees.length}
          />
<P6WorkflowSelector<PageTab> label={english?"HR workspace":"Espace RH"} value={activeTab} onChange={setActiveTab} items={[{key:'overview',label:english?'Overview':'Synthèse RH'},{key:'analytics',label:english?'Analytics':'Analyses'},{key:'quality',label:english?'HR alerts':'Alertes RH'}]}/>

      {hasVisibleEmployees ? (
        <>
          


          {activeTab ===
            "overview" && (
            <div className="space-y-5">
              <ResourceDecisionSummary organizationReference={orgId} employeeIds={filteredEmployees.map(person=>person.id)}/>
              <section className="grid gap-5 xl:grid-cols-2">
                <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
                  <PanelHeader
                    icon={Gauge}
                    title="Paramètres de capacité"
                    description="Références organisationnelles enregistrées ; elles ne remplacent pas le contrat et le calendrier applicables."
                    accent="indigo"
                  />

                  {settings ? (
                    <div className="grid gap-4 p-5 sm:grid-cols-2">
                      <MetricCard meaning="context"
                        label="Durée hebdomadaire"
                        value={
                          settings.default_weekly_hours !==
                            null
                            ? `${Number(
                                settings.default_weekly_hours,
                              )} h`
                            : "—"
                        }
                        description="Temps de travail hebdomadaire de référence."
                        icon={Clock3}
                        accent="indigo"
                      />

                      <MetricCard meaning="context"
                        label="Jours par semaine"
                        value={
                          settings.default_working_days_per_week ??
                          "—"
                        }
                        description="Nombre de jours travaillés chaque semaine."
                        icon={CalendarClock}
                        accent="emerald"
                      />

                      <MetricCard meaning="context"
                        label="Base annuelle"
                        value={
                          settings.default_annual_working_days !==
                            null
                            ? `${settings.default_annual_working_days} j`
                            : "—"
                        }
                        description="Nombre annuel de jours travaillés."
                        icon={BadgeCheck}
                        accent="violet"
                      />

                      <MetricCard meaning="context"
                        label="Durée journalière"
                        value={
                          settings.default_daily_hours !==
                            null
                            ? `${Number(
                                settings.default_daily_hours,
                              )} h`
                            : "—"
                        }
                        description="Référence organisationnelle ; le moteur applique le contrat et le calendrier datés."
                        icon={Clock3}
                        accent="amber"
                      />
                    </div>
                  ) : (
                    <div className="p-5">
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
                        <div className="flex items-start gap-3">
                          <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />

                          <div>
                            <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                              Paramètres RH absents
                            </p>

                            <p className="mt-1 text-xs leading-5 text-amber-700 dark:text-amber-300">
                              Aucun enregistrement hr_settings n’a été trouvé pour cette organisation.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </article>

                <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
                  <PanelHeader
                    icon={Building2}
                    title="Paramètres régionaux"
                    description="Configuration générale appliquée à l’organisation."
                    accent="violet"
                  />

                  {settings ? (
                    <dl className="divide-y divide-slate-100 px-5 dark:divide-slate-800">
                      <SettingsValue
                        label="Pays"
                        value={
                          settings.default_country_code
                        }
                      />

                      <SettingsValue
                        label="Devise"
                        value={
                          settings.default_currency
                        }
                      />

                      <SettingsValue
                        label="Langue"
                        value={
                          settings.default_locale
                        }
                      />

                      <SettingsValue
                        label="Fuseau horaire"
                        value={
                          settings.default_timezone
                        }
                      />
                    </dl>
                  ) : (
                    <div className="px-5 py-10 text-center">
                      <Settings2 className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-700" />

                      <p className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-300">
                        Aucun paramètre régional
                      </p>

                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Les paramètres régionaux ne sont pas renseignés.
                      </p>
                    </div>
                  )}
                </article>
              </section>

              <section className="grid gap-5 lg:grid-cols-2">
                <SummaryCard
                  title="Complétude"
                  description="Identité, coordonnées, rattachement, contrat, rythme de travail et coûts."
                  value={metrics.completionRate===null?'Non disponible':`${formatPercentage(metrics.completionRate)} %`}
                  icon={BadgeCheck}
                  accent="emerald"
                  progress={
                    metrics.completionRate??undefined
                  }
                />

                <SummaryCard
                  title="Alertes détectées"
                  description="Une même fiche peut contenir plusieurs informations manquantes."
                  value={
                    metrics.totalAlerts
                  }
                  icon={CircleAlert}
                  accent="amber"
                />

                <SummaryCard
                  title="Périmètre analysé"
                  description={`Sur un total de ${data.employees.length} collaborateur(s) enregistré(s).`}
                  value={
                    filteredEmployees.length
                  }
                  icon={
                    BriefcaseBusiness
                  }
                  accent="indigo"
                />
              </section>
            </div>
          )}

          {activeTab ===
            "analytics" && (
            <P6ChartGrid>
              <PieDistributionCard
                title="Répartition par statut"
                description="Situation administrative et opérationnelle des collaborateurs."
                data={
                  distributions.statuses
                }
                icon={UserCheck}
                accent="indigo"
              />

              <PieDistributionCard
                title="Répartition par contrat"
                description="Poids des différents types de contrats dans l’effectif."
                data={
                  distributions.contracts
                }
                icon={
                  BriefcaseBusiness
                }
                accent="violet"
              />

              <BarDistributionCard
                title="Répartition par site"
                description="Effectifs présents dans chaque implantation de l’organisation."
                data={
                  distributions.sites
                }
                icon={MapPin}
                accent="emerald"
              />

              <BarDistributionCard
                title="Répartition par service"
                description="Effectifs rattachés aux différents services et départements."
                data={
                  distributions.departments
                }
                icon={Building2}
                accent="amber"
              />
              <BarDistributionCard
                title={english?'Headcount by job':'Répartition par métier'}
                description={english?'Visible HR records grouped by their recorded job.':'Fiches RH visibles, regroupées par métier enregistré.'}
                data={distributions.jobs}
                icon={BriefcaseBusiness}
                accent="violet"
              />
            </P6ChartGrid>
          )}

          {activeTab === "quality" && <HrOverviewQualityAlerts
           findings={qualityFindings}
           missingCost={metrics.missingCost}
           complete={metrics.completionRate}
           people={filteredEmployees.length}
           organizationReference={orgId}
          />}

        </>
      ) : (
        <P6EmptyState
          title={english ? "No HR records visible" : "Aucune fiche RH visible"}
          description={english
            ? "No HR records are visible to this session. The organisation’s headcount cannot be confirmed."
            : "Cette session ne voit aucune fiche RH. L’effectif de l’organisation reste à confirmer."}
        />
      )}
      </>}
    </div>
  );
}

