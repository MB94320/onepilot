"use client";
import Link from 'next/link';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {documentCataloguePath} from '@/lib/business/documentReferences';
import {useResourceCapabilities} from './ResourceCapabilities';
import {HrContractAmendmentForm,useHrContractAmendmentContext} from './HrContractAmendmentForm';
import {resourceCanPlanNotice,resourceEmploymentExitChanged,resourceEmploymentExitConfirmed,resourceEmploymentExitIssue} from '@/lib/hr/resourceEmploymentLifecycle';
import {ResourceWorkPatternContext} from "./ResourceWorkPatternContext";
import {referenceOptionLabel} from "@/lib/p6-ui/referenceOptionLabel";
import {P6DateInput} from "@/components/p6/P6DateInput";
import {resourceContractFormChanged,resourceContractEditPayload,resourceContractTypeChanged} from '@/lib/hr/resourceEditPatch';
import {resourceRateFraction} from '@/lib/hr/resourceContracts';
import {resourceWeekReference} from '@/lib/hr/resourceWeekReference';
import {ResourceFormShell} from './ResourceFormShell';
import {GoldenFormSection,goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Button,P6Info} from '@/components/p6/P6Primitives';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {p6Typography} from '@/lib/p6-ui/typography';
import {ResourceLeaveFields} from './ResourceLeaveFields';
import {resourceLeaveFormValues} from '@/lib/hr/resourceLeaveReferences';
import {resourceEmploymentDatesError,resourceEmploymentDatesPatch,resourceContractInputError,resourcePatternForEditor,resourceContractPatternPatch,resourceCommandError} from "@/lib/hr/resourceContracts";

import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  AlertCircle,
  BadgeEuro,
  BriefcaseBusiness,
  Building2,
  Check,
  ContactRound,
  FileText,
  Home,
  Loader2,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";

import HrCompensationFields, {
  type EmployerChargeProfile,
  type HrCompensationValue,
} from "@/components/hr/HrCompensationFields";
import HrWeeklyWorkPatternFields, {
  calculateWeeklyWorkPatternSummary,
  createUnspecifiedWeeklyWorkPattern,
  type WeeklyWorkPatternSummary,
  type WeeklyWorkPatternValue,
} from "@/components/hr/HrWeeklyWorkPatternFields";
import {
  searchFrenchCitiesByPostalCode,
  type FranceAddressSuggestion,
} from "@/lib/geo/franceAddress";
import { createClient } from "@/lib/supabase/client";
import {useAuth} from "@/lib/AuthContext";

const supabase = createClient();

type HrEmployeeEditFormProps = {
  employeeId: string | null;
  organizationId: string;
  isOpen: boolean;
  initialTab?: HrEmployeeEditTarget;
  onClose: () => void;
  onUpdated: () => void | Promise<void>;
};

export type HrEmployeeEditTarget = "identity" | "contract";
type FormTab = HrEmployeeEditTarget | "preview";

type ReferenceItem = {
  id: string;
  code: string;
  name: string;
};

type ContractType = ReferenceItem & {
  employment_category: string;
  employment_status: string;
  default_probation_months: number | null;
  default_notice_months: number | null;
};

type WorkSchedule = ReferenceItem & {
  schedule_type: string;
  weekly_hours: number | null;
  annual_working_days: number | null;
  monday_hours?: number | null;
  tuesday_hours?: number | null;
  wednesday_hours?: number | null;
  thursday_hours?: number | null;
  friday_hours?: number | null;
  saturday_hours?: number | null;
  sunday_hours?: number | null;
};

type EmployeeReference = {
  id: string;
  full_name: string;
  employee_number: string;
};

type ReferenceData = {
  sites: ReferenceItem[];
  departments: ReferenceItem[];
  jobs: ReferenceItem[];
  functions: ReferenceItem[];
  managers: EmployeeReference[];
  contractTypes: ContractType[];
  workSchedules: WorkSchedule[];
  chargeProfiles: EmployerChargeProfile[];
};

type EmployeeRecord = Record<string, any> & {
  arrival_date?: string | null;
  departure_date?: string | null;
  id: string;
  organization_id: string;
};

type ContractAmendmentReference={contract_id:string;effective_on:string;activity_rate:number;document_id:string;version_id:string};

type ContractRecord = Record<string, any> & {
  id: string;
  employee_id: string;
  organization_id: string;
};

type FormData = {
  title: string;
  firstName: string;
  lastName: string;
  preferredName: string;

  birthDate: string;
  birthCity: string;
  birthCountryCode: string;

  professionalEmail: string;
  personalEmail: string;
  professionalPhone: string;
  personalPhone: string;

  addressLine1: string;
  addressLine2: string;
  postalCode: string;
  city: string;
  region: string;
  countryCode: string;

  siteId: string;
  siteFreeText: string;
  departmentId: string;
  departmentFreeText: string;
  jobId: string;
  jobFreeText: string;
  functionId: string;
  functionFreeText: string;
  managerId: string;

  arrivalDate: string;
  departureDate: string;
  experienceYears: string;
  employmentStatus: string;
  comments: string;

  contractTypeId: string;
  workScheduleId: string;
  contractStartDate: string;
  contractEndDate: string;
  contractEmploymentStatus: string;
  workingTimeType: string;
  activityRatePercent: string;

  probationStartDate: string;
  probationEndDate: string;
  probationDurationMonths: string;
  probationRenewable: boolean;
  noticeDurationMonths: string;

  contractStatus: string;
  contractComments: string;

  weeklyPattern: WeeklyWorkPatternValue;
  compensation: HrCompensationValue;

  leaveAcquisitionStartMonth: string;
  paidLeaveAnnualEntitlement: string;
  rttEmployerAnnualEntitlement: string;
  rttEmployeeAnnualEntitlement: string;
  leaveProrataOnArrival: boolean|null;
  leaveProrataOnDeparture: boolean|null;
  leaveCarryoverAllowed: boolean|null;
  maximumLeaveCarryover: string;
};

const initialCompensation: HrCompensationValue = {
  costCurrency: "",
  compensationMode: "salary",
  employerChargeProfileId: "",
  employerChargeRatePercent: "",
  annualGrossSalary: "",
  externalDailyRate: "",
  externalHourlyRate: "",
  externalOverheadRatePercent: "",
  dailyWorkingHours: "",
  weeklyHours: "",
  annualWorkingDays: "",
};

type CompensationModeValue =
  HrCompensationValue["compensationMode"];

function normalizeCompensationMode(
  value: unknown,
): CompensationModeValue {
  if (
    value === "salary" ||
    value === "daily_rate" ||
    value === "hourly_rate"
  ) {
    return value;
  }

  return "salary";
}

const inputClassName =
  goldenInputClassName;

const selectClassName =
  goldenInputClassName;

const textareaClassName =
  "min-h-28 w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50 disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-white dark:focus:border-indigo-600 dark:focus:ring-indigo-950 dark:disabled:bg-slate-900";

function createInitialFormData(): FormData {
  return {
    title: "",
    firstName: "",
    lastName: "",
    preferredName: "",

    birthDate: "",
    birthCity: "",
    birthCountryCode: "",

    professionalEmail: "",
    personalEmail: "",
    professionalPhone: "",
    personalPhone: "",

    addressLine1: "",
    addressLine2: "",
    postalCode: "",
    city: "",
    region: "",
    countryCode: "",

    siteId: "",
    siteFreeText: "",
    departmentId: "",
    departmentFreeText: "",
    jobId: "",
    jobFreeText: "",
    functionId: "",
    functionFreeText: "",
    managerId: "",

    arrivalDate: "",
    departureDate: "",
    experienceYears: "",
    employmentStatus: "active",
    comments: "",

    contractTypeId: "",
    workScheduleId: "",
    contractStartDate: "",
    contractEndDate: "",
    contractEmploymentStatus: "non_cadre",
    workingTimeType: "full_time",
    activityRatePercent: "100",

    probationStartDate: "",
    probationEndDate: "",
    probationDurationMonths: "",
    probationRenewable: false,
    noticeDurationMonths: "",

    contractStatus: "active",
    contractComments: "",

    weeklyPattern: createUnspecifiedWeeklyWorkPattern(),

    compensation: {
      ...initialCompensation,
    },

    ...resourceLeaveFormValues(null),
  };
}

function emptyToNull(value: string) {
  const normalizedValue = value.trim();

  return normalizedValue.length > 0
    ? normalizedValue
    : null;
}

function numberOrNull(value: string) {
  const normalizedValue = value.trim().replace(",", ".");

  if (normalizedValue.length === 0) {
    return null;
  }

  const parsedValue = Number(normalizedValue);

  return Number.isFinite(parsedValue)
    ? parsedValue
    : null;
}

function formatNumber(value: number) {
  if(!Number.isFinite(value))return 'Non renseigné';
  return new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

function toInputString(value: unknown) {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value);
}

function toInputDate(value: unknown) {
  if (typeof value !== "string" || value.length === 0) {
    return "";
  }

  return value.slice(0, 10);
}

function toPercentString(value: unknown, fallback: string) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }

  if (value <= 1) {
    return String(Math.round(value * 10000) / 100);
  }

  return String(value);
}

function toRateString(value: unknown, fallback: string) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }

  if (value <= 1) {
    return String(Math.round(value * 10000) / 100);
  }

  return String(value);
}

function cleanChargeProfiles(
  profiles: EmployerChargeProfile[],
) {
  const seen = new Set<string>();

  return profiles.filter((profile) => {
    const normalizedName = profile.name
      .trim()
      .toLowerCase();

    const normalizedCode = profile.code
      .trim()
      .toLowerCase();

    if (
      normalizedName === "saisie manuelle" ||
      normalizedCode === "manual" ||
      normalizedCode === "saisie_manuelle"
    ) {
      return false;
    }

    if (seen.has(profile.id)) {
      return false;
    }

    seen.add(profile.id);

    return true;
  });
}

function buildWeeklyPatternFromWorkSchedule(schedule: WorkSchedule,currentPattern: WeeklyWorkPatternValue):WeeklyWorkPatternValue {
  if(currentPattern.fullTimeReference?.sourceScheduleId===schedule.id)return currentPattern;
  return {...currentPattern,fullTimeReference:resourceWeekReference(schedule)};
}


function buildWeeklyPatternFromContract(contract:ContractRecord|null):WeeklyWorkPatternValue{
 return resourcePatternForEditor(contract?.weekly_work_pattern)??resourcePatternForEditor(contract?.weekly_pattern)??createUnspecifiedWeeklyWorkPattern();
}

function keepExistingColumnsOnly(
  record: Record<string, unknown>,
  payload: Record<string, unknown>,
) {
  const finalPayload: Record<string, unknown> = {};

  Object.entries(payload).forEach(([key, value]) => {
    if (key in record) {
      finalPayload[key] = value;
    }
  });

  if ("updated_at" in record) {
    finalPayload.updated_at = new Date().toISOString();
  }

  return finalPayload;
}

async function loadReferenceData(
  organizationId: string,
  employeeId: string,
): Promise<ReferenceData> {
  const [
    sitesResult,
    departmentsResult,
    jobsResult,
    functionsResult,
    managersResult,
    contractTypesResult,
    workSchedulesResult,
    chargeProfilesResult,
  ] = await Promise.all([
    (supabase.from("hr_sites" as never) as any)
      .select("id, code, name")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("name"),

    (supabase.from("hr_departments" as never) as any)
      .select("id, code, name")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("name"),

    (supabase.from("hr_jobs" as never) as any)
      .select("id, code, name")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("name"),

    (supabase.from("hr_functions" as never) as any)
      .select("id, code, name")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("name"),

    (supabase.from("hr_employee_overview" as never) as any)
      .select("id, full_name, employee_number")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .neq("id", employeeId)
      .order("full_name"),

    (supabase.from("hr_contract_types" as never) as any)
      .select(
        `
          id,
          code,
          name,
          employment_category,
          employment_status,
          default_probation_months,
          default_notice_months
        `,
      )
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("display_order"),

    (supabase.from("hr_work_schedules" as never) as any)
      .select(
        `
          id,
          code,
          name,
          schedule_type,
          weekly_hours,
          annual_working_days,
          monday_hours,
          tuesday_hours,
          wednesday_hours,
          thursday_hours,
          friday_hours,
          saturday_hours,
          sunday_hours
        `,
      )
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("name"),

    (supabase.from("hr_employer_charge_profiles" as never) as any)
      .select(
        `
          id,
          code,
          name,
          charge_rate,
          is_default
        `,
      )
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("display_order"),
  ]);

  const firstError = [
    sitesResult.error,
    departmentsResult.error,
    jobsResult.error,
    functionsResult.error,
    managersResult.error,
    contractTypesResult.error,
    workSchedulesResult.error,
    chargeProfilesResult.error,
  ].find(Boolean);

  if (firstError) {
    throw new Error(firstError.message);
  }

  return {
    sites: (sitesResult.data ?? []) as ReferenceItem[],
    departments: (departmentsResult.data ?? []) as ReferenceItem[],
    jobs: (jobsResult.data ?? []) as ReferenceItem[],
    functions: (functionsResult.data ?? []) as ReferenceItem[],
    managers: (managersResult.data ?? []) as EmployeeReference[],
    contractTypes: (contractTypesResult.data ?? []) as ContractType[],
    workSchedules: (workSchedulesResult.data ?? []) as WorkSchedule[],
    chargeProfiles: cleanChargeProfiles(
      (chargeProfilesResult.data ?? []) as EmployerChargeProfile[],
    ),
  };
}

async function loadGovernedEditor(organizationId:string,employeeId:string) {
  const result=await supabase.rpc("p6one_hr_contract_editor_read" as never,{
    p_organization_id:organizationId,p_employee_id:employeeId,
  } as never);
  if(result.error){
    if(result.status===404&&result.error.code==="PGRST202"&&
      /function\s+(?:public\.)?p6one_hr_contract_editor_read\s*\(/i.test(result.error.message))return null;
    throw Error("La fiche et ses conditions contractuelles ne sont pas accessibles dans votre périmètre.");
  }
  const value=result.data as {organizationId:string;employeeId:string;employee:EmployeeRecord;contract:ContractRecord|null;references:ReferenceData;amendmentAvailable?:boolean;amendments?:ContractAmendmentReference[]}|null;
  if(value?.organizationId!==organizationId||value.employeeId!==employeeId||value.employee?.organization_id!==organizationId||
    value.employee.id!==employeeId||value.contract!==null&&(value.contract?.organization_id!==organizationId||value.contract.employee_id!==employeeId)||
    !value.references||["sites","departments","jobs","functions","managers","contractTypes","workSchedules","chargeProfiles"]
      .some(key=>!Array.isArray(value.references[key as keyof ReferenceData]))){
    throw Error("La fiche ou ses références n’ont pas pu être confirmées. Rechargez la page.");
  }
  return {...value,references:{...value.references,chargeProfiles:cleanChargeProfiles(value.references.chargeProfiles)}};
}

async function loadEmployeeData(
  organizationId: string,
  employeeId: string,
) {
  const [employeeResult, contractResult] = await Promise.all([
    (supabase.from("hr_employees" as never) as any)
      .select("*")
      .eq("organization_id", organizationId)
      .eq("id", employeeId)
      .single(),

    (supabase.from("hr_employee_contracts" as never) as any)
      .select("*")
      .eq("organization_id", organizationId)
      .eq("employee_id", employeeId)
      .order("is_primary", {
        ascending: false,
      })
      .order("created_at", {
        ascending: false,
      })
      .limit(1)
      .maybeSingle(),
  ]);

  if (employeeResult.error) {
    throw new Error(employeeResult.error.message);
  }

  if (contractResult.error) {
    throw new Error(contractResult.error.message);
  }

  if (!employeeResult.data) {
    throw new Error("La fiche collaborateur est introuvable.");
  }

  return {
    employee: employeeResult.data as EmployeeRecord,
    contract: (contractResult.data ?? null) as ContractRecord | null,
  };
}

function buildFormDataFromRecords(
  employee: EmployeeRecord,
  contract: ContractRecord | null,
): FormData {
  const weeklyPattern = buildWeeklyPatternFromContract(contract);
  const weeklyPatternSummary =
    calculateWeeklyWorkPatternSummary(weeklyPattern);

  return {
    title: toInputString(employee.title),
    firstName: toInputString(employee.first_name),
    lastName: toInputString(employee.last_name),
    preferredName: toInputString(employee.preferred_name),

    birthDate: toInputDate(employee.birth_date),
    birthCity: toInputString(employee.birth_city),
    birthCountryCode:
      toInputString(employee.birth_country_code),

    professionalEmail: toInputString(employee.professional_email),
    personalEmail: toInputString(employee.personal_email),
    professionalPhone: toInputString(employee.professional_phone),
    personalPhone: toInputString(employee.personal_phone),

    addressLine1:
      toInputString(employee.address_line_1) ||
      toInputString(employee.address_line1),
    addressLine2:
      toInputString(employee.address_line_2) ||
      toInputString(employee.address_line2),
    postalCode: toInputString(employee.postal_code),
    city: toInputString(employee.city),
    region: toInputString(employee.region),
    countryCode: toInputString(employee.country_code),

    siteId: toInputString(employee.site_id),
    siteFreeText: toInputString(employee.site_free_text),
    departmentId: toInputString(employee.department_id),
    departmentFreeText: toInputString(employee.department_free_text),
    jobId: toInputString(employee.job_id),
    jobFreeText: toInputString(employee.job_free_text),
    functionId: toInputString(employee.function_id),
    functionFreeText: toInputString(employee.function_free_text),
    managerId: toInputString(employee.manager_employee_id),

    arrivalDate: toInputDate(employee.arrival_date),
    departureDate: toInputDate(employee.departure_date),
    experienceYears: toInputString(employee.experience_years),
    employmentStatus: toInputString(employee.employment_status) || "active",
    comments:
      toInputString(employee.comments) ||
      toInputString(employee.notes) ||
      toInputString(employee.internal_notes),

    contractTypeId: toInputString(contract?.contract_type_id),
    workScheduleId: toInputString(contract?.work_schedule_id),
    contractStartDate: toInputDate(contract?.start_date),
    contractEndDate: toInputDate(contract?.end_date),
    contractEmploymentStatus:
      toInputString(contract?.employment_status) ||
      toInputString(contract?.contract_employment_status) ||
      "non_cadre",
    workingTimeType:
      toInputString(contract?.working_time_type) ||
      toInputString(contract?.work_time_type) ||
      "full_time",
    activityRatePercent: toPercentString(contract?.activity_rate, ""),

    probationStartDate: toInputDate(contract?.probation_start_date),
    probationEndDate: toInputDate(contract?.probation_end_date),
    probationDurationMonths: toInputString(contract?.probation_duration_months),
    probationRenewable: Boolean(contract?.probation_renewable),
    noticeDurationMonths: toInputString(contract?.notice_duration_months),

    contractStatus:
      toInputString(contract?.status) ||
      toInputString(contract?.contract_status) ||
      "active",
    contractComments:
      toInputString(contract?.comments) ||
      toInputString(contract?.contract_comments),

    weeklyPattern,

    compensation: {
      costCurrency: toInputString(contract?.cost_currency),
      compensationMode: normalizeCompensationMode(
        contract?.compensation_mode,
      ),
      employerChargeProfileId: toInputString(
        contract?.employer_charge_profile_id,
      ),
      employerChargeRatePercent: toRateString(
        contract?.employer_charge_rate,
        "",
      ),
      annualGrossSalary: toInputString(contract?.annual_gross_salary),
      externalDailyRate: toInputString(contract?.external_daily_rate),
      externalHourlyRate: toInputString(contract?.external_hourly_rate),
      externalOverheadRatePercent: toRateString(
        contract?.external_overhead_rate,
        "",
      ),
      dailyWorkingHours:
        toInputString(contract?.daily_working_hours) ||
        (Number.isFinite(weeklyPatternSummary.averageDailyHours)?String(weeklyPatternSummary.averageDailyHours):""),
      weeklyHours:
        toInputString(contract?.weekly_hours) ||
        (Number.isFinite(weeklyPatternSummary.weeklyHours)?String(weeklyPatternSummary.weeklyHours):""),
      annualWorkingDays: toInputString(contract?.annual_working_days),
    },

    ...resourceLeaveFormValues(contract),
  };
}

function FieldLabel({
  children,
  required = false,
}: {
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <span className={'mb-1 block '+p6Typography.label}>
      {children}

      {required && (
        <span className="ml-1 text-rose-500">
          *
        </span>
      )}
    </span>
  );
}

function Field({
  label,
  required = false,
  description,
  children,
}: {
  label: string;
  required?: boolean;
  description?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <FieldLabel required={required}>
        {label}
      </FieldLabel>

      {children}

      {description && (
        <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
          {description}
        </p>
      )}
    </label>
  );
}

function FormSection({title,description,children}: {
  title: string;
  description: string;
  icon: React.ComponentType<{
    className?: string;
    strokeWidth?: number;
  }>;
  children: ReactNode;
  accent?:
    | "indigo"
    | "violet"
    | "emerald"
    | "amber"
    | "cyan";
}) {
 return <GoldenFormSection title={title} description={description}>{children}</GoldenFormSection>;
}

function FormTabs({activeTab,onChange}:{activeTab:FormTab;onChange:(tab:FormTab)=>void}){
 return <P6WorkflowSelector label="Section de la fiche ressource" value={activeTab} onChange={onChange} items={[{key:"identity",label:"Identité & organisation"},{key:"contract",label:"Contrat & temps"},{key:"preview",label:"Synthèse"}]}/>;
}

function SummaryCard({label,value,description}: {
  label: string;
  value: string;
  description: string;
  accent?:
    | "indigo"
    | "emerald"
    | "amber"
    | "violet"
    | "cyan";
}) {
 return <article className="min-w-0 space-y-1"><P6Info label={label} value={value}/><p className="text-xs text-slate-500 dark:text-slate-400">{description}</p></article>;
}

export default function HrEmployeeEditForm(props:HrEmployeeEditFormProps) {
  const account=useAuth().rawUser?.id;
  if(!account||!props.isOpen)return null;
  return <ScopedHrEmployeeEditForm key={JSON.stringify([props.organizationId,props.employeeId,account])} {...props}/>;
}

function ScopedHrEmployeeEditForm({
  employeeId,
  organizationId,
  isOpen,
  initialTab = "identity",
  onClose,
  onUpdated,
}: HrEmployeeEditFormProps) {
  const english=useP6SelectorLanguage()==='EN';
  const [amendmentOpen,setAmendmentOpen]=useState(false);
  const [exitReadbackRequired,setExitReadbackRequired]=useState(false);
  const amendmentQuery=useHrContractAmendmentContext(organizationId,employeeId,isOpen===true);
  const amendmentContext=amendmentQuery.data?.role==='deposit'?amendmentQuery.data:null;
  const [amendments,setAmendments]=useState<ContractAmendmentReference[]>([]);
  const amendmentAuthority=useResourceCapabilities();
  const [
    activeTab,
    setActiveTab,
  ] = useState<FormTab>(initialTab);

  const [
    formData,
    setFormData,
  ] = useState<FormData>(() => createInitialFormData());

  const [
    references,
    setReferences,
  ] = useState<ReferenceData | null>(null);

  const [
    loadedEmployee,
    setLoadedEmployee,
  ] = useState<EmployeeRecord | null>(null);

  const [
    loadedContract,
    setLoadedContract,
  ] = useState<ContractRecord | null>(null);

  const [
    successMessage,
    setSuccessMessage,
  ] = useState("");

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  const [
    isLoading,
    setIsLoading,
  ] = useState(false);

  const [
    isSaving,
    setIsSaving,
  ] = useState(false);

  const [
    addressSuggestions,
    setAddressSuggestions,
  ] = useState<FranceAddressSuggestion[]>([]);

  const [
    isAddressLoading,
    setIsAddressLoading,
  ] = useState(false);


  const selectedContractType = useMemo(
    () =>
      references?.contractTypes.find(
        (item) =>
          item.id === formData.contractTypeId,
      ) ?? null,
    [references, formData.contractTypeId],
  );

  const selectedWorkSchedule = useMemo(
    () =>
      references?.workSchedules.find(
        (item) =>
          item.id === formData.workScheduleId,
      ) ?? null,
    [references, formData.workScheduleId],
  );

  const weeklyPatternSummary = useMemo(
    () =>
      calculateWeeklyWorkPatternSummary(
        formData.weeklyPattern,
      ),
    [formData.weeklyPattern],
  );

  async function loadData() {
    if (!employeeId || !organizationId) {
      return;
    }

    try {
      setIsLoading(true);
      setErrorMessage("");
      setSuccessMessage("");

      const governed=await loadGovernedEditor(organizationId,employeeId);
      const [referenceData,employeeData]=governed
        ?[governed.references,governed]
        :await Promise.all([loadReferenceData(organizationId,employeeId),loadEmployeeData(organizationId,employeeId)]);

      const nextFormData = buildFormDataFromRecords(
        employeeData.employee,
        employeeData.contract,
      );

      setReferences(referenceData);
      setLoadedEmployee(employeeData.employee);
      setLoadedContract(employeeData.contract);
      setAmendments(governed?.amendments??[]);
      setFormData(nextFormData);
      setAddressSuggestions([]);
      setActiveTab("identity");
    } catch (error: unknown) {
      if (
        typeof error === "object" &&
        error !== null &&
        "message" in error &&
        typeof error.message === "string"
      ) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage(
          "Impossible de charger la fiche collaborateur.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (isOpen && employeeId) {
      void loadData();
    }
  }, [isOpen, employeeId, organizationId]);

  useEffect(() => {
    if (!selectedContractType || !loadedEmployee || !resourceContractTypeChanged(selectedContractType.id,loadedContract?.contract_type_id)) {
      return;
    }

    setFormData((currentValue) => {
      let compensationMode: CompensationModeValue =
        currentValue.compensation.compensationMode;

      if (
        [
          "freelance",
          "subcontractor",
        ].includes(
          selectedContractType.employment_category,
        )
      ) {
        compensationMode = "daily_rate";
      } else if (
        [
          "employee",
          "intern",
          "apprentice",
        ].includes(
          selectedContractType.employment_category,
        )
      ) {
        compensationMode = "salary";
      }

      return {
        ...currentValue,

        contractEmploymentStatus:
          selectedContractType.employment_status ||
          currentValue.contractEmploymentStatus,

        probationDurationMonths:
          selectedContractType.default_probation_months !== null
            ? String(
                selectedContractType.default_probation_months,
              )
            : currentValue.probationDurationMonths,

        noticeDurationMonths:
          selectedContractType.default_notice_months !== null
            ? String(
                selectedContractType.default_notice_months,
              )
            : currentValue.noticeDurationMonths,

        compensation: {
          ...currentValue.compensation,
          compensationMode,
        },
      };
    });
  }, [selectedContractType,loadedEmployee,loadedContract]);


  useEffect(() => {
    const postalCode =
      formData.postalCode.trim();

    if (
      formData.countryCode !== "FR" ||
      !/^\d{5}$/.test(postalCode)
    ) {
      setAddressSuggestions([]);
      return;
    }

    let isCancelled = false;

    async function loadCities() {
      setIsAddressLoading(true);

      try {
        const suggestions =
          await searchFrenchCitiesByPostalCode(postalCode);

        if (isCancelled) {
          return;
        }

        setAddressSuggestions(suggestions);

        if (
          suggestions.length === 1 &&
          formData.city.trim().length === 0
        ) {
          const suggestion =
            suggestions[0];

          setFormData((currentValue) => ({
            ...currentValue,
            city: suggestion.city,
            region: suggestion.region,
            countryCode: suggestion.countryCode,
          }));
        }
      } finally {
        if (!isCancelled) {
          setIsAddressLoading(false);
        }
      }
    }

    void loadCities();

    return () => {
      isCancelled = true;
    };
  }, [
    formData.postalCode,
    formData.countryCode,
  ]);


  function updateField<K extends keyof FormData>(field: K,value: FormData[K]) {
    setFormData(current => {
      if(field==='workScheduleId'){
        const schedule=references?.workSchedules.find(row=>row.id===value);
        return {...current,workScheduleId:String(value),weeklyPattern:schedule?buildWeeklyPatternFromWorkSchedule(schedule,current.weeklyPattern):{...current.weeklyPattern,fullTimeReference:null}};
      }
      return {...current,[field]:value};
    });
  }

  function applyAddressSuggestion(
    suggestion: FranceAddressSuggestion,
  ) {
    setFormData((currentValue) => ({
      ...currentValue,
      postalCode: suggestion.postalCode,
      city: suggestion.city,
      region: suggestion.region,
      countryCode: suggestion.countryCode,
    }));
  }

  function handleWorkingTimeTypeChange(value: string) {
    // Changing the contract category is not a request to erase its dated hours.
    setFormData(current => ({...current,workingTimeType:value}));
  }

  function handleWeeklyPatternChange(
    weeklyPattern: WeeklyWorkPatternValue,
    summary: WeeklyWorkPatternSummary,
  ) {
    const referenceWeeklyHours = weeklyPattern.fullTimeReference
      ? Object.values(weeklyPattern.fullTimeReference.dailyHours).reduce((sum,hours)=>sum+hours,0)
      : NaN;

    const activityRate =
      Number.isFinite(summary.weeklyHours)&&referenceWeeklyHours>0
        ? Math.min(
            100,
            Math.round((summary.weeklyHours / referenceWeeklyHours) * 100_000) / 1_000,
          )
        : NaN;

    setFormData((currentValue) => ({
      ...currentValue,
      weeklyPattern,
      activityRatePercent:
        Number.isFinite(activityRate)?String(activityRate):currentValue.activityRatePercent,
      compensation: {
        ...currentValue.compensation,
        weeklyHours:
          Number.isFinite(summary.weeklyHours)?String(summary.weeklyHours):"",
        dailyWorkingHours:
          summary.averageDailyHours > 0
            ? String(summary.averageDailyHours)
            : currentValue.compensation.dailyWorkingHours,
      },
    }));
  }

  function handleClose() {
    if (isSaving) {
      return;
    }

    setFormData(createInitialFormData());
    setReferences(null);
    setLoadedEmployee(null);
    setExitReadbackRequired(false);
    setLoadedContract(null);
    setAddressSuggestions([]);
    setActiveTab("identity");
    setSuccessMessage("");
    setErrorMessage("");
    onClose();
  }

  const originalForm=loadedEmployee?buildFormDataFromRecords(loadedEmployee,loadedContract):null;
  const dirty=!!originalForm&&JSON.stringify(formData)!==JSON.stringify(originalForm);
  const exit={departureDate:formData.departureDate,status:formData.employmentStatus};
  const today=new Date().toLocaleDateString('en-CA');
  const exitIssue=resourceEmploymentExitIssue(loadedEmployee??{},exit,today);
  const employmentPeriodError=resourceEmploymentDatesError(loadedEmployee??{},formData.arrivalDate,formData.departureDate)
   ??(exitIssue==='departure-required'
    ?english?'Enter the last working date before marking the resource as departed.':'Renseignez le dernier jour de mobilisation avant de passer la ressource à Sorti.'
    :exitIssue==='departure-future'
     ?english?'Keep the planned departure date and use the notice period until it takes effect.':'Conservez la date de départ prévue et utilisez le préavis jusqu’à sa prise d’effet.'
     :null);
  const contractInputError=employmentPeriodError??resourceContractInputError(formData.contractStartDate,formData.contractEndDate,formData.activityRatePercent,!!loadedContract);
  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    setSuccessMessage("");
    setErrorMessage("");

    if (
      formData.firstName.trim().length === 0 ||
      formData.lastName.trim().length === 0
    ) {
      setActiveTab("identity");
      setErrorMessage("Le prénom et le nom sont obligatoires.");
      return;
    }

    if(!dirty||exitReadbackRequired)return;
    if(contractInputError){setActiveTab(employmentPeriodError?'identity':'contract');setErrorMessage(contractInputError);return;}

    if (!employeeId || !loadedEmployee) {
      setErrorMessage("La fiche collaborateur est introuvable.");
      return;
    }

    let committed=false;
    try {
      setIsSaving(true);

      const compensation =
        formData.compensation;
      const savedPatterns=resourceContractPatternPatch(formData.weeklyPattern,loadedContract?.weekly_work_pattern,loadedContract?.weekly_pattern);

      const employeePayload =
        keepExistingColumnsOnly(
          loadedEmployee,
          {
            title: emptyToNull(formData.title),
            preferred_name:
              emptyToNull(formData.preferredName),

            first_name:
              formData.firstName.trim(),
            last_name:
              formData.lastName.trim(),

            birth_date:
              emptyToNull(formData.birthDate),
            birth_city:
              emptyToNull(formData.birthCity),
            birth_country_code:
              emptyToNull(formData.birthCountryCode),

            professional_email:
              emptyToNull(formData.professionalEmail),
            personal_email:
              emptyToNull(formData.personalEmail),
            professional_phone:
              emptyToNull(formData.professionalPhone),
            personal_phone:
              emptyToNull(formData.personalPhone),

            address_line_1:
              emptyToNull(formData.addressLine1),
            address_line_2:
              emptyToNull(formData.addressLine2),
            address_line1:
              emptyToNull(formData.addressLine1),
            address_line2:
              emptyToNull(formData.addressLine2),

            postal_code:
              emptyToNull(formData.postalCode),
            city:
              emptyToNull(formData.city),
            region:
              emptyToNull(formData.region),
            country_code:
              emptyToNull(formData.countryCode),

            site_id:
              emptyToNull(formData.siteId),
            department_id:
              emptyToNull(formData.departmentId),
            job_id:
              emptyToNull(formData.jobId),
            function_id:
              emptyToNull(formData.functionId),
            site_free_text:
              emptyToNull(formData.siteFreeText),
            department_free_text:
              emptyToNull(formData.departmentFreeText),
            job_free_text:
              emptyToNull(formData.jobFreeText),
            function_free_text:
              emptyToNull(formData.functionFreeText),
            manager_employee_id:
              emptyToNull(formData.managerId),

            ...resourceEmploymentDatesPatch(loadedEmployee??{},formData.arrivalDate,formData.departureDate),
            experience_years:
              numberOrNull(formData.experienceYears),
            employment_status:
              formData.employmentStatus,
            comments:
              emptyToNull(formData.comments),
            notes:
              emptyToNull(formData.comments),
            internal_notes:
              emptyToNull(formData.comments),
          },
        );

      const changes = {
        first_name: formData.firstName.trim(),
        last_name: formData.lastName.trim(),

        professional_email:
          formData.professionalEmail.trim() || null,

        professional_phone:
          formData.professionalPhone.trim() || null,

        ...resourceEmploymentDatesPatch(loadedEmployee??{},formData.arrivalDate,formData.departureDate),

        employment_status:
          formData.employmentStatus,

        site_id:
          emptyToNull(formData.siteId),

        department_id:
          emptyToNull(formData.departmentId),

        job_id:
          emptyToNull(formData.jobId),

        function_id:
          emptyToNull(formData.functionId),
        site_free_text:
          emptyToNull(formData.siteFreeText),
        department_free_text:
          emptyToNull(formData.departmentFreeText),
        job_free_text:
          emptyToNull(formData.jobFreeText),
        function_free_text:
          emptyToNull(formData.functionFreeText),

        manager_id:
          emptyToNull(formData.managerId),

        contract_type_id:
          emptyToNull(formData.contractTypeId),

        work_schedule_id:
          emptyToNull(formData.workScheduleId),

        contract_start_date:
          emptyToNull(formData.contractStartDate),

        contract_end_date:
          emptyToNull(formData.contractEndDate),

        activity_rate:
          resourceRateFraction(formData.activityRatePercent),

        weekly_hours:
          Number.isFinite(weeklyPatternSummary.weeklyHours)
            ? weeklyPatternSummary.weeklyHours
            : numberOrNull(compensation.weeklyHours),

        daily_working_hours:
          Number.isFinite(weeklyPatternSummary.averageDailyHours)
            ? weeklyPatternSummary.averageDailyHours
            : numberOrNull(compensation.dailyWorkingHours),

        compensation_mode:
          compensation.compensationMode,

        annual_gross_salary:
          compensation.compensationMode === "salary"
            ? numberOrNull(compensation.annualGrossSalary)
            : null,

        employer_charge_profile_id:
          compensation.compensationMode === "salary"
            ? emptyToNull(compensation.employerChargeProfileId)
            : null,

        employer_charge_rate:
          compensation.compensationMode === "salary"
            ? resourceRateFraction(compensation.employerChargeRatePercent)
            : 0,

        external_daily_rate:
          compensation.compensationMode === "daily_rate"
            ? numberOrNull(compensation.externalDailyRate)
            : null,

        external_hourly_rate:
          compensation.compensationMode === "hourly_rate"
            ? numberOrNull(compensation.externalHourlyRate)
            : null,

        external_overhead_rate:
          compensation.compensationMode === "daily_rate" ||
          compensation.compensationMode === "hourly_rate"
            ? resourceRateFraction(compensation.externalOverheadRatePercent)
            : 0,
      };

      let contractPayload: Record<string, unknown> = {};

      if (loadedContract) {
        contractPayload =
          keepExistingColumnsOnly(
            loadedContract,
            {
              cost_currency: emptyToNull(compensation.costCurrency),
              contract_type_id:
                emptyToNull(formData.contractTypeId),
              work_schedule_id:
                emptyToNull(formData.workScheduleId),

              start_date:
                emptyToNull(formData.contractStartDate),
              end_date:
                emptyToNull(formData.contractEndDate),

              employment_status:
                formData.contractEmploymentStatus,
              contract_employment_status:
                formData.contractEmploymentStatus,

              working_time_type:
                formData.workingTimeType,
              work_time_type:
                formData.workingTimeType,

              activity_rate:
                resourceRateFraction(formData.activityRatePercent),

              weekly_hours:
                Number.isFinite(weeklyPatternSummary.weeklyHours)
                  ? weeklyPatternSummary.weeklyHours
                  : numberOrNull(compensation.weeklyHours),

              annual_working_days:
                numberOrNull(compensation.annualWorkingDays),

              daily_working_hours:
                Number.isFinite(weeklyPatternSummary.averageDailyHours)
                  ? weeklyPatternSummary.averageDailyHours
                  : numberOrNull(compensation.dailyWorkingHours),

              compensation_mode:
                compensation.compensationMode,

              annual_gross_salary:
                compensation.compensationMode === "salary"
                  ? numberOrNull(compensation.annualGrossSalary)
                  : null,

              employer_charge_profile_id:
                compensation.compensationMode === "salary"
                  ? emptyToNull(compensation.employerChargeProfileId)
                  : null,

              employer_charge_rate:
                compensation.compensationMode === "salary"
                  ? resourceRateFraction(compensation.employerChargeRatePercent)
                  : 0,

              external_daily_rate:
                compensation.compensationMode === "daily_rate"
                  ? numberOrNull(compensation.externalDailyRate)
                  : null,

              external_hourly_rate:
                compensation.compensationMode === "hourly_rate"
                  ? numberOrNull(compensation.externalHourlyRate)
                  : null,

              external_overhead_rate:
                compensation.compensationMode === "daily_rate" ||
                compensation.compensationMode === "hourly_rate"
                  ? resourceRateFraction(compensation.externalOverheadRatePercent)
                  : 0,

              probation_start_date:
                emptyToNull(formData.probationStartDate),
              probation_end_date:
                emptyToNull(formData.probationEndDate),
              probation_duration_months:
                numberOrNull(formData.probationDurationMonths),
              probation_renewable:
                formData.probationRenewable,
              notice_duration_months:
                numberOrNull(formData.noticeDurationMonths),

              status:
                formData.contractStatus,
              contract_status:
                formData.contractStatus,

              weekly_pattern:
                savedPatterns.weekly_pattern,
              weekly_work_pattern:
                savedPatterns.weekly_work_pattern,

              leave_acquisition_start_month:
                numberOrNull(formData.leaveAcquisitionStartMonth),
              paid_leave_annual_entitlement:
                numberOrNull(formData.paidLeaveAnnualEntitlement),
              rtt_annual_entitlement:
                numberOrNull(formData.rttEmployerAnnualEntitlement),
              rtt_employer_annual_entitlement:
                numberOrNull(formData.rttEmployerAnnualEntitlement),
              rtt_employee_annual_entitlement:
                numberOrNull(formData.rttEmployeeAnnualEntitlement),
              leave_prorata_on_arrival:
                formData.leaveProrataOnArrival,
              leave_prorata_on_departure:
                formData.leaveProrataOnDeparture,
              leave_carryover_allowed:
                formData.leaveCarryoverAllowed,
              maximum_leave_carryover:
                numberOrNull(formData.maximumLeaveCarryover),

              comments:
                emptyToNull(
                  [
                    formData.contractComments,
                    `Rythme hebdomadaire détaillé : ${formatNumber(
                      weeklyPatternSummary.weeklyHours,
                    )} h / semaine ; ${formatNumber(weeklyPatternSummary.workedDays)} jour(s) travaillé(s) ; moyenne ${formatNumber(
                      weeklyPatternSummary.averageDailyHours,
                    )} h / jour travaillé.`,
                    `Répartition : lundi ${formatNumber(
                      weeklyPatternSummary.mondayHours,
                    )} h, mardi ${formatNumber(
                      weeklyPatternSummary.tuesdayHours,
                    )} h, mercredi ${formatNumber(
                      weeklyPatternSummary.wednesdayHours,
                    )} h, jeudi ${formatNumber(
                      weeklyPatternSummary.thursdayHours,
                    )} h, vendredi ${formatNumber(
                      weeklyPatternSummary.fridayHours,
                    )} h, samedi ${formatNumber(
                      weeklyPatternSummary.saturdayHours,
                    )} h, dimanche ${formatNumber(
                      weeklyPatternSummary.sundayHours,
                    )} h.`,
                  ]
                    .filter(Boolean)
                    .join("\n"),
                ),

            },
          );

      }

      const editable = (payload: Record<string, unknown>) => Object.fromEntries(Object.entries(payload).filter(([key]) => !["updated_at", "updated_by"].includes(key)));
      const contractChanged=!!originalForm&&resourceContractFormChanged(formData,originalForm);
      const write=resourceContractEditPayload(changes,editable(contractPayload),contractChanged);
      const result = await supabase.rpc("update_hr_employee_with_contract" as never, {
        target_employee_id: employeeId,
        changes: {...write.changes, employee_patch: editable(employeePayload), contract_patch: write.contractPatch,
          expected_employee_updated_at: loadedEmployee.updated_at,
          expected_contract_id: loadedContract?.id??null,
          ...(loadedContract ? {expected_contract_updated_at: loadedContract.updated_at} : {})},
      } as never);
      if (result.error) throw new Error(result.error.message);
      const returned = Array.isArray(result.data) ? result.data[0] : result.data;
      if (!returned || (returned as {employee_id?: string}).employee_id !== employeeId) throw new Error("La sauvegarde n’a pas confirmé la ressource attendue.");
      committed=true;
      if(resourceEmploymentExitChanged(loadedEmployee,exit)){
        setExitReadbackRequired(true);
        const readback=await supabase.from('hr_employees').select('id,organization_id,departure_date,employment_status,updated_at')
          .eq('organization_id',organizationId).eq('id',employeeId).maybeSingle();
        if(readback.error||!resourceEmploymentExitConfirmed({organizationId,employeeId,expectedVersion:loadedEmployee.updated_at},exit,readback.data)){
          setErrorMessage(english?'The saved departure could not be verified. Reload the resource before trying again.':'Le départ enregistré n’a pas pu être vérifié. Rechargez la fiche avant de réessayer.');
          return;
        }
        setExitReadbackRequired(false);
      }

      setSuccessMessage(
        contractChanged?"La fiche collaborateur et son contrat ont été mis à jour.":"La fiche ressource a été mise à jour. Le contrat est conservé.",
      );

      await onUpdated();

      window.setTimeout(() => {
        handleClose();
      }, 600);
    } catch(error:unknown){
      const governedTerms=error instanceof Error&&['RH_AMENDMENT_SUPERSEDED_CONTRACT','RH_AMENDMENT_ISSUED_TERMS_REQUIRE_NEW_VERSION'].includes(error.message);
      if(governedTerms){
        setErrorMessage(english?'The dated terms are protected. Use the amendment workflow for contractual changes.':'Les conditions datées sont protégées. Utilisez le parcours d’avenant pour les modifier.');
        return;
      }
      setErrorMessage(committed?'La sauvegarde est confirmée, mais l’affichage n’a pas pu être actualisé. Rechargez la fiche avant toute nouvelle modification.':resourceCommandError(error));
    } finally {
      setIsSaving(false);
    }
  }

  if (!isOpen) {
    return null;
  }

  if(amendmentContext&&amendmentOpen&&loadedContract&&employeeId){
    const schedule=references?.workSchedules.find(row=>row.id===loadedContract.work_schedule_id);
    const pattern=buildWeeklyPatternFromContract(loadedContract);
    const reference=schedule?resourceWeekReference(schedule):null;
    return <HrContractAmendmentForm key={amendmentContext.versionId} organizationId={organizationId} employeeId={employeeId}
      context={amendmentContext} refresh={()=>amendmentQuery.refetch()}
      contract={{updatedAt:String(loadedContract.updated_at),activityRate:formData.activityRatePercent,
        startDate:formData.contractStartDate,endDate:formData.contractEndDate,pattern:{...pattern,fullTimeReference:reference}}}
      onClose={()=>setAmendmentOpen(false)}
      onSaved={async()=>{await onUpdated();await loadData();setActiveTab('contract');setAmendmentOpen(false);
        setSuccessMessage(english?'The amendment was recorded.':'L’avenant a été enregistré.');}}/>;
  }
  return (
    <ResourceFormShell title="Modifier la ressource" description="Identité, rattachement et conditions de travail de la ressource." onClose={handleClose} onSubmit={handleSubmit} dirty={dirty} busy={isSaving} valid={dirty&&!exitReadbackRequired&&!!formData.firstName.trim()&&!!formData.lastName.trim()&&!contractInputError} disabledReason={exitReadbackRequired?(english?'Reload the resource before editing again.':'Rechargez la fiche avant toute nouvelle modification.'):!dirty?'Aucune modification à enregistrer.':contractInputError??undefined} submitLabel="Enregistrer les modifications" context={<ResourceWorkPatternContext summary={weeklyPatternSummary} issue={contractInputError}/>}>
      <FormTabs activeTab={activeTab} onChange={setActiveTab}/>
      {activeTab==='contract'&&loadedContract&&<>
       {amendmentContext&&amendmentContext.contractId===loadedContract.id&&!amendmentContext.current?.registered&&
        amendmentAuthority.canApprove&&loadedContract.amendment_head===true&&['active','signed'].includes(loadedContract.status)&&
        <P6Button type="button" onClick={()=>setAmendmentOpen(true)} disabled={dirty||isLoading||isSaving}
          disabledReason={english?'Save changes to the record before starting an amendment.':'Enregistrez les modifications en cours avant de préparer un avenant.'}>
           {amendmentContext.current?(english?'Resume the amendment':'Reprendre l’avenant'):(english?'Prepare an amendment':'Préparer un avenant')}
        </P6Button>}
       {amendments.length>0&&<GoldenFormSection title={english?'Recorded amendments':'Avenants enregistrés'}
        description={english?'Effective dates and the exact approved document versions.':'Dates d’effet et versions documentaires approuvées.'}>
        <ul className="space-y-2 text-sm">{amendments.map(row=><li key={row.contract_id}>
          <time dateTime={row.effective_on}>{row.effective_on}</time> · {Math.round(row.activity_rate*1000)/10}% ·
          {' '}<Link className="underline" href={documentCataloguePath(organizationId,row.document_id)+'&ged_version='+encodeURIComponent(row.version_id)} prefetch={false}>
            {english?'Open document version':'Ouvrir la version GED'}
          </Link>
        </li>)}</ul>
       </GoldenFormSection>}
      </>}
      <div className="space-y-4">
            {isLoading ? (
              <div className="flex min-h-72 items-center justify-center">
                <div className="text-center">
                  <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-600" />

                  <p className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-300">
                    Chargement de la fiche...
                  </p>
                </div>
              </div>
            ) : errorMessage && !loadedEmployee ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900/60 dark:bg-rose-950/30">
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />

                  <div>
                    <p className="text-sm font-black text-rose-700 dark:text-rose-300">
                      Impossible de charger le formulaire
                    </p>

                    <p className="mt-1 text-sm text-rose-700 dark:text-rose-300">
                      {errorMessage}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {successMessage && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                    <div className="flex items-start gap-3">
                      <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />

                      <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                        {successMessage}
                      </p>
                    </div>
                  </div>
                )}

                {errorMessage && loadedEmployee && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900/60 dark:bg-rose-950/30">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />

                      <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                        {errorMessage}
                      </p>
                    </div>
                  </div>
                )}

                {activeTab === "identity" && (
                  <>
                    <FormSection
                      title="Identité"
                      description="Informations principales utilisées dans l’annuaire, les contrats et les workflows RH."
                      icon={ContactRound}
                      accent="indigo"
                    >
                      <Field label="Civilité">
                        <select
                          value={formData.title}
                          onChange={(event) =>
                            updateField("title", event.target.value)
                          }
                          className={selectClassName}
                        >
                          <option value="">Non renseignée</option>
                          <option value="Madame">Madame</option>
                          <option value="Monsieur">Monsieur</option>
                          <option value="Autre">Autre</option>
                        </select>
                      </Field>

                      <Field label="Nom d’usage">
                        <input
                          value={formData.preferredName}
                          onChange={(event) =>
                            updateField("preferredName", event.target.value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Prénom" required>
                        <input
                          value={formData.firstName}
                          onChange={(event) =>
                            updateField("firstName", event.target.value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Nom" required>
                        <input
                          value={formData.lastName}
                          onChange={(event) =>
                            updateField("lastName", event.target.value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Date de naissance">
                        <P6DateInput aria-label="Date de naissance"

                          value={formData.birthDate}
                          onValueChange={value =>
                            updateField("birthDate", value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Ville de naissance">
                        <input
                          value={formData.birthCity}
                          onChange={(event) =>
                            updateField("birthCity", event.target.value)
                          }
                          className={inputClassName}
                        />
                      </Field>
                    </FormSection>

                    <FormSection
                      title="Adresse"
                      description="Adresse administrative de la ressource. En France, le code postal peut proposer automatiquement la ville et la région."
                      icon={Home}
                      accent="cyan"
                    >
                      <Field label="Adresse ligne 1">
                        <input
                          value={formData.addressLine1}
                          onChange={(event) =>
                            updateField("addressLine1", event.target.value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Adresse ligne 2">
                        <input
                          value={formData.addressLine2}
                          onChange={(event) =>
                            updateField("addressLine2", event.target.value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field
                        label="Code postal"
                        description="Saisis 5 chiffres pour rechercher automatiquement les communes françaises."
                      >
                        <div className="relative">
                          <input
                            inputMode="numeric"
                            autoComplete="postal-code"
                            value={formData.postalCode}
                            onChange={(event) =>
                              updateField("postalCode", event.target.value)
                            }
                            className={`${inputClassName} pr-10`}
                            placeholder="75008"
                          />

                          <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
                            {isAddressLoading ? (
                              <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
                            ) : (
                              <Search className="h-4 w-4 text-slate-400" />
                            )}
                          </div>
                        </div>
                      </Field>

                      <Field label="Ville">
                        <input
                          value={formData.city}
                          onChange={(event) =>
                            updateField("city", event.target.value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      {addressSuggestions.length > 1 && (
                        <div className="sm:col-span-2">
                          <Field label="Commune proposée">
                            <select
                              value=""
                              onChange={(event) => {
                                const suggestion =
                                  addressSuggestions.find(
                                    (item) =>
                                      item.label === event.target.value,
                                  );

                                if (suggestion) {
                                  applyAddressSuggestion(suggestion);
                                }
                              }}
                              className={selectClassName}
                            >
                              <option value="">
                                Choisir une commune
                              </option>

                              {addressSuggestions.map((suggestion) => (
                                <option
                                  key={suggestion.label}
                                  value={suggestion.label}
                                >
                                  {suggestion.label}
                                </option>
                              ))}
                            </select>
                          </Field>
                        </div>
                      )}

                      <Field label="Région">
                        <input
                          value={formData.region}
                          onChange={(event) =>
                            updateField("region", event.target.value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Pays">
                        <input
                          value={formData.countryCode}
                          onChange={(event) =>
                            updateField(
                              "countryCode",
                              event.target.value.toUpperCase(),
                            )
                          }
                          className={inputClassName}
                          placeholder="FR"
                        />
                      </Field>
                    </FormSection>

                    <FormSection
                      title="Contact"
                      description="Coordonnées professionnelles et personnelles nécessaires aux échanges et notifications."
                      icon={Users}
                      accent="emerald"
                    >
                      <Field label="Email professionnel">
                        <input
                          type="email"
                          autoComplete="email"
                          value={formData.professionalEmail}
                          onChange={(event) =>
                            updateField("professionalEmail", event.target.value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Téléphone professionnel">
                        <input
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          value={formData.professionalPhone}
                          onChange={(event) =>
                            updateField("professionalPhone", event.target.value)
                          }
                          className={inputClassName}
                          placeholder="+33 6 00 00 00 00"
                        />
                      </Field>

                      <Field label="Email personnel">
                        <input
                          type="email"
                          autoComplete="email"
                          value={formData.personalEmail}
                          onChange={(event) =>
                            updateField("personalEmail", event.target.value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Téléphone personnel">
                        <input
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          value={formData.personalPhone}
                          onChange={(event) =>
                            updateField("personalPhone", event.target.value)
                          }
                          className={inputClassName}
                          placeholder="+33 6 00 00 00 00"
                        />
                      </Field>
                    </FormSection>

                    <FormSection
                      title="Rattachement"
                      description="Site, service, métier, fonction et manager N+1 issus de l’architecture RH."
                      icon={Building2}
                      accent="violet"
                    >
                      <Field
                        label="Site"
                        description="Liste issue du référentiel Architecture RH."
                      >
                        <select
                          value={formData.siteId}
                          onChange={(event) =>
                            updateField("siteId", event.target.value)
                          }
                          className={selectClassName}
                        >
                          <option value="">Non renseigné</option>

                          {references?.sites.map((item) => (
                            <option key={item.id} value={item.id}>
                              {referenceOptionLabel(item)}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <Field
                        label="Site libre"
                        description="Optionnel : utile si le site n’existe pas encore dans le référentiel."
                      >
                        <input
                          type="text"
                          value={formData.siteFreeText}
                          onChange={(event) =>
                            updateField("siteFreeText", event.target.value)
                          }
                          className={inputClassName}
                          placeholder="Ex. Lyon Part-Dieu, télétravail UE…"
                        />
                      </Field>

                      <Field
                        label="Service"
                        description="Liste issue du référentiel Architecture RH."
                      >
                        <select
                          value={formData.departmentId}
                          onChange={(event) =>
                            updateField("departmentId", event.target.value)
                          }
                          className={selectClassName}
                        >
                          <option value="">Non renseigné</option>

                          {references?.departments.map((item) => (
                            <option key={item.id} value={item.id}>
                              {referenceOptionLabel(item)}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <Field
                        label="Service libre"
                        description="Optionnel : utile si le service n’existe pas encore dans le référentiel."
                      >
                        <input
                          type="text"
                          value={formData.departmentFreeText}
                          onChange={(event) =>
                            updateField("departmentFreeText", event.target.value)
                          }
                          className={inputClassName}
                          placeholder="Ex. Relation client, production…"
                        />
                      </Field>

                      <Field
                        label="Métier"
                        description="Liste issue du référentiel Architecture RH."
                      >
                        <select
                          value={formData.jobId}
                          onChange={(event) =>
                            updateField("jobId", event.target.value)
                          }
                          className={selectClassName}
                        >
                          <option value="">Non renseigné</option>

                          {references?.jobs.map((item) => (
                            <option key={item.id} value={item.id}>
                              {referenceOptionLabel(item)}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <Field
                        label="Métier libre"
                        description="Optionnel : utile si le métier n’existe pas encore dans le référentiel."
                      >
                        <input
                          type="text"
                          value={formData.jobFreeText}
                          onChange={(event) =>
                            updateField("jobFreeText", event.target.value)
                          }
                          className={inputClassName}
                          placeholder="Ex. Consultant en affectation, PMO…"
                        />
                      </Field>

                      <Field
                        label="Fonction"
                        description="Liste issue du référentiel Architecture RH."
                      >
                        <select
                          value={formData.functionId}
                          onChange={(event) =>
                            updateField("functionId", event.target.value)
                          }
                          className={selectClassName}
                        >
                          <option value="">Non renseignée</option>

                          {references?.functions.map((item) => (
                            <option key={item.id} value={item.id}>
                              {referenceOptionLabel(item)}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <Field
                        label="Fonction libre"
                        description="Optionnel : utile si la fonction n’existe pas encore dans le référentiel."
                      >
                        <input
                          type="text"
                          value={formData.functionFreeText}
                          onChange={(event) =>
                            updateField("functionFreeText", event.target.value)
                          }
                          className={inputClassName}
                          placeholder="Ex. Directeur de production, responsable RH, PMO transverse…"
                        />
                      </Field>

                      <Field label="Manager N+1">
                        <select
                          value={formData.managerId}
                          onChange={(event) =>
                            updateField("managerId", event.target.value)
                          }
                          className={selectClassName}
                        >
                          <option value="">Aucun manager</option>

                          {references?.managers.map((manager) => (
                            <option key={manager.id} value={manager.id}>
                              {manager.full_name} — {manager.employee_number}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Date d’arrivée">
                        <P6DateInput aria-label="Date d’arrivée"

                          value={formData.arrivalDate}
                          onValueChange={value => {
                            updateField("arrivalDate", value);

                            if (!formData.contractStartDate) {
                              updateField("contractStartDate", value);
                            }

                            if (!formData.probationStartDate) {
                              updateField("probationStartDate", value);
                            }
                          }}
                          className={inputClassName}
                        />
                      </Field>

                      <Field label={english?'Departure date':'Date de départ'} description={english?'Last day counted in contractual capacity. Access is managed in Administration.':'Dernier jour compté dans la capacité contractuelle. Les accès se gèrent dans Administration.'}>
                        <P6DateInput aria-label="Date de départ" aria-invalid={!!employmentPeriodError} aria-describedby={employmentPeriodError?"rh-resource-employment-period-error":undefined}  min={formData.arrivalDate||undefined} value={formData.departureDate} onValueChange={value =>updateField("departureDate",value)} className={inputClassName}/>
                        {employmentPeriodError&&<p id="rh-resource-employment-period-error" role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">{employmentPeriodError}</p>}
                        {resourceCanPlanNotice(formData.arrivalDate,exit,today)&&
                         <P6Button type="button" variant="secondary" disabled={isSaving||exitReadbackRequired}
                          onClick={()=>updateField('employmentStatus','notice_period')}>
                          {english?'Prepare the notice period':'Préparer le préavis'}
                         </P6Button>}
                      </Field>

                      <Field
                        label="Expérience"
                        description="Nombre d’années d’expérience professionnelle."
                      >
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={formData.experienceYears}
                          onChange={(event) =>
                            updateField("experienceYears", event.target.value)
                          }
                          className={inputClassName}
                          placeholder="Ex. 5"
                        />
                      </Field>

                      <Field label="Statut collaborateur">
                        <select
                          value={formData.employmentStatus}
                          onChange={(event) =>
                            updateField("employmentStatus", event.target.value)
                          }
                          className={selectClassName}
                        >
                          <option value="draft">Brouillon</option>
                          <option value="preboarding">Pré-intégration</option>
                          <option value="probation">Période d’essai</option>
                          <option value="active">Actif</option>
                          <option value="notice_period">Préavis</option>
                          <option value="suspended">Suspendu</option>
                          <option value="departed">Sorti</option>
                          <option value="archived">Archivé</option>
                        </select>
                      </Field>
                    </FormSection>
                  </>
                )}

                {activeTab === "contract" && (
                  <>
                    <FormSection
                      title="Contrat"
                      description="Type de contrat, temps de travail, dates, période d’essai, préavis et statut contractuel."
                      icon={BriefcaseBusiness}
                      accent="amber"
                    >
                      <Field label="Type de contrat">
                        <select
                          value={formData.contractTypeId}
                          onChange={(event) =>
                            updateField("contractTypeId", event.target.value)
                          }
                          className={selectClassName}
                        >
                          <option value="">Type non renseigné</option>

                          {references?.contractTypes.map((item) => (
                            <option key={item.id} value={item.id}>
                              {referenceOptionLabel(item)}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Rythme de référence">
                        <select
                          value={formData.workScheduleId}
                          onChange={(event) =>
                            updateField("workScheduleId", event.target.value)
                          }
                          className={selectClassName}
                        >
                          <option value="">Non renseigné</option>

                          {references?.workSchedules
                            .filter((item) => item.schedule_type !== "annual_days")
                            .map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.name}
                              </option>
                            ))}
                        </select>
                      </Field>

                      <Field label="Début du contrat" required>
                        <P6DateInput aria-label="Début du contrat"

                          value={formData.contractStartDate}
                          onValueChange={value =>
                            updateField("contractStartDate", value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Fin du contrat">
                        <P6DateInput aria-label="Fin du contrat"

                          value={formData.contractEndDate}
                          onValueChange={value =>
                            updateField("contractEndDate", value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Temps de travail">
                        <select
                          value={formData.workingTimeType}
                          onChange={(event) =>
                            handleWorkingTimeTypeChange(event.target.value)
                          }
                          className={selectClassName}
                        >
                          <option value="full_time">Temps plein</option>
                          <option value="part_time">Temps partiel</option>
                          <option value="annual_days">Forfait jours</option>
                          <option value="custom">Personnalisé</option>
                        </select>
                      </Field>

                      <Field label="Taux d’activité (%)" required>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={formData.activityRatePercent}
                          onChange={(event) =>
                            updateField("activityRatePercent", event.target.value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Début période d’essai">
                        <P6DateInput aria-label="Début période d’essai"

                          value={formData.probationStartDate}
                          onValueChange={value =>
                            updateField("probationStartDate", value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Fin période d’essai">
                        <P6DateInput aria-label="Fin période d’essai"

                          value={formData.probationEndDate}
                          onValueChange={value =>
                            updateField("probationEndDate", value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Durée période d’essai">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={formData.probationDurationMonths}
                          onChange={(event) =>
                            updateField(
                              "probationDurationMonths",
                              event.target.value,
                            )
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Durée préavis">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={formData.noticeDurationMonths}
                          onChange={(event) =>
                            updateField("noticeDurationMonths", event.target.value)
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <div className="sm:col-span-2">
                        <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={formData.probationRenewable}
                            onChange={(event) =>
                              updateField("probationRenewable", event.target.checked)
                            }
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                          />

                          La période d’essai peut être renouvelée
                        </label>
                      </div>
                    </FormSection>

                    <HrWeeklyWorkPatternFields
                      value={formData.weeklyPattern}
                      workingTimeType={formData.workingTimeType}
                      referenceLabel={
                        selectedWorkSchedule?.name ?? "rythme non renseigné"
                      }
                      referenceWeeklyHours={
                        selectedWorkSchedule?.weekly_hours ?? null
                      }
                      onChange={handleWeeklyPatternChange}
                    />


                    <ResourceLeaveFields value={formData} onChange={(field,value)=>setFormData(current=>({...current,[field]:value}))}/>

                    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
                      <div className="flex items-start gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-50/80 via-white to-white px-5 py-4 dark:border-slate-800 dark:from-slate-900/70 dark:via-slate-950 dark:to-slate-950">
                        <div className="rounded-xl bg-emerald-100 p-2.5 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                          <BadgeEuro
                            className="h-4 w-4"
                            strokeWidth={1.9}
                          />
                        </div>

                        <div>
                          <h3 className="text-sm font-black text-slate-950 dark:text-white">
                            Rémunération et coût
                          </h3>

                          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                            Base utilisée par les projets, le staffing, la capacité et les analyses financières.
                          </p>
                        </div>
                      </div>

                      <div className="p-5">
                        <HrCompensationFields
                          value={formData.compensation}
                          activityRatePercent={formData.activityRatePercent}
                          chargeProfiles={references?.chargeProfiles ?? []}
                          onChange={(compensation) =>
                            updateField("compensation", compensation)
                          }
                        />
                      </div>
                    </section>
                  </>
                )}

                {activeTab === "preview" && (
                  <>
                    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                      <SummaryCard
                        label="Collaborateur"
                        value={
                          [
                            formData.firstName,
                            formData.lastName,
                          ]
                            .filter(Boolean)
                            .join(" ") ||
                          "Non renseigné"
                        }
                        description="Identité principale de la fiche."
                        accent="indigo"
                      />

                      <SummaryCard
                        label="Contrat"
                        value={selectedContractType?.name ?? "Non renseigné"}
                        description="Type de contrat sélectionné."
                        accent="violet"
                      />

                      <SummaryCard
                        label="Heures hebdo"
                        value={`${formatNumber(weeklyPatternSummary.weeklyHours)} h`}
                        description="Total issu de la semaine de travail."
                        accent="emerald"
                      />

                      <SummaryCard
                        label="Taux activité"
                        value={`${formData.activityRatePercent || "0"} %`}
                        description="Prorata appliqué aux coûts salariés."
                        accent="cyan"
                      />
                    </section>

                    <FormSection
                      title="Commentaires"
                      description="Informations complémentaires conservées dans la fiche collaborateur et le contrat."
                      icon={FileText}
                      accent="indigo"
                    >
                      <div className="sm:col-span-2">
                        <Field label="Commentaires collaborateur">
                          <textarea
                            value={formData.comments}
                            onChange={(event) =>
                              updateField("comments", event.target.value)
                            }
                            className={textareaClassName}
                          />
                        </Field>
                      </div>

                      <div className="sm:col-span-2">
                        <Field label="Commentaires contrat">
                          <textarea
                            value={formData.contractComments}
                            onChange={(event) =>
                              updateField("contractComments", event.target.value)
                            }
                            className={textareaClassName}
                          />
                        </Field>
                      </div>
                    </FormSection>

                    <section className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20">
                      <div className="flex items-start gap-3">
                        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" />

                        <div>
                          <p className="text-sm font-black text-indigo-900 dark:text-indigo-200">
                            Points de vigilance
                          </p>

                          <p className="mt-1 text-xs leading-5 text-indigo-700 dark:text-indigo-300">
                            La capacité utilise le contrat daté, le calendrier applicable et les absences approuvées. Les références locales de congés ne déclenchent aucun calcul réglementaire automatique.
                          </p>
                        </div>
                      </div>
                    </section>
                  </>
                )}
              </div>
            )}
          </div>
    </ResourceFormShell>
  );
}
