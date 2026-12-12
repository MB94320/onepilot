"use client";
import {ResourceWorkPatternContext} from "./ResourceWorkPatternContext";
import {referenceOptionLabel} from "@/lib/p6-ui/referenceOptionLabel";
import {P6DateInput} from "@/components/p6/P6DateInput";
import {resourceRateFraction} from '@/lib/hr/resourceContracts';
import {missingResourceRpc} from '@/lib/hr/resourceSourceCompatibility';
import {useAuth} from '@/lib/AuthContext';
import {resourceWeekReference} from '@/lib/hr/resourceWeekReference';
import {ResourceFormShell} from './ResourceFormShell';
import {GoldenFormSection,goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Info} from '@/components/p6/P6Primitives';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {p6Typography} from '@/lib/p6-ui/typography';
import {ResourceLeaveFields} from './ResourceLeaveFields';
import {resourceLeaveFormValues} from '@/lib/hr/resourceLeaveReferences';

import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useMutation,
  useQuery,
} from "@tanstack/react-query";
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

import {resourceContractInputError, createdResourceId, resourcePatternForSave,resourceCommandError } from "@/lib/hr/resourceContracts";

const supabase = createClient();

type HrMemberFormProps = {
  organizationId: string;
  isOpen: boolean;
  onClose: () => void;
  onCreated: (employeeId: string) => void | Promise<void>;
};

type FormTab =
  | "identity"
  | "contract"
  | "preview";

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

const resourceCreationReferencesRpc='p6one_hr_resource_creation_references';

async function loadCreationSitesAndSchedules(organizationId:string) {
  const projection=await supabase.rpc(resourceCreationReferencesRpc as never,{p_organization_id:organizationId} as never);
  if (!projection.error) {
    const source=projection.data as {organizationId?:unknown;sites?:ReferenceItem[];workSchedules?:WorkSchedule[]}|null;
    if (source?.organizationId!==organizationId || !Array.isArray(source.sites) || !Array.isArray(source.workSchedules))
      throw new Error('Les références de création ne correspondent pas à cette organisation.');
    return {sites:source.sites,workSchedules:source.workSchedules};
  }
  if (!missingResourceRpc(projection.error,resourceCreationReferencesRpc)) throw new Error(projection.error.message);
  const [sites,schedules]=await Promise.all([
    (supabase.from("hr_sites" as never) as any)
      .select("id, code, name")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("name"),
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
  ]);
  if (sites.error || schedules.error) throw new Error((sites.error ?? schedules.error)!.message);
  return {sites:(sites.data??[]) as ReferenceItem[],workSchedules:(schedules.data??[]) as WorkSchedule[]};
}

async function loadReferenceData(
  organizationId: string,
): Promise<ReferenceData> {
  const [
    creationReferences,
    departmentsResult,
    jobsResult,
    functionsResult,
    managersResult,
    contractTypesResult,
    chargeProfilesResult,
  ] = await Promise.all([
    loadCreationSitesAndSchedules(organizationId),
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
    departmentsResult.error,
    jobsResult.error,
    functionsResult.error,
    managersResult.error,
    contractTypesResult.error,
    chargeProfilesResult.error,
  ].find(Boolean);

  if (firstError) {
    throw new Error(firstError.message);
  }

  return {
    sites: creationReferences.sites,
    departments: (departmentsResult.data ?? []) as ReferenceItem[],
    jobs: (jobsResult.data ?? []) as ReferenceItem[],
    functions: (functionsResult.data ?? []) as ReferenceItem[],
    managers: (managersResult.data ?? []) as EmployeeReference[],
    contractTypes: (contractTypesResult.data ?? []) as ContractType[],
    workSchedules: creationReferences.workSchedules,
    chargeProfiles: cleanChargeProfiles(
      (chargeProfilesResult.data ?? []) as EmployerChargeProfile[],
    ),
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

export default function HrMemberForm({
  organizationId,
  isOpen,
  onClose,
  onCreated,
}: HrMemberFormProps) {
  const [
    activeTab,
    setActiveTab,
  ] = useState<FormTab>("identity");

  const [
    formData,
    setFormData,
  ] = useState<FormData>(() => createInitialFormData());

  const [
    successMessage,
    setSuccessMessage,
  ] = useState("");

  const [
    addressSuggestions,
    setAddressSuggestions,
  ] = useState<FranceAddressSuggestion[]>([]);

  const [
    isAddressLoading,
    setIsAddressLoading,
  ] = useState(false);

  const actorId=useAuth().rawUser?.id;
  const {
    data: references,
    isLoading: referencesLoading,
    error: referencesError,
  } = useQuery({
    queryKey: [
      "hr-member-form-references",
      organizationId,
      actorId,
    ],
    queryFn: () =>
      loadReferenceData(organizationId),
    enabled:
      isOpen &&
      Boolean(organizationId && actorId),
  });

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

  const createRequestId = useRef<string | null>(null);
  const confirmedResource = useRef<string | null>(null);
  const createMemberMutation = useMutation({
    mutationFn: async () => {
      if(confirmedResource.current)throw Error('RH_CREATE_CONFIRMED_REFRESH_REQUIRED');
      const compensation =
        formData.compensation;

      const {
        data,
        error,
      } = (await supabase.rpc(
        "create_hr_employee_with_contract" as never,
        {
          target_organization_id:
            organizationId,
          resource_payload: {
            request_id: (createRequestId.current ??= crypto.randomUUID()),
            employee: {
            site_free_text: emptyToNull(formData.siteFreeText),
            department_free_text: emptyToNull(formData.departmentFreeText),
            job_free_text: emptyToNull(formData.jobFreeText),
            function_free_text: emptyToNull(formData.functionFreeText),
          },
            contract: {
            cost_currency: emptyToNull(compensation.costCurrency),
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
            weekly_hours:
              Number.isFinite(weeklyPatternSummary.weeklyHours)
                ? weeklyPatternSummary.weeklyHours
                : numberOrNull(compensation.weeklyHours),
            daily_working_hours:
              Number.isFinite(weeklyPatternSummary.averageDailyHours)
                ? weeklyPatternSummary.averageDailyHours
                : numberOrNull(compensation.dailyWorkingHours),
            weekly_pattern:
              resourcePatternForSave(formData.weeklyPattern),
            weekly_work_pattern:
              resourcePatternForSave(formData.weeklyPattern),
          },
          },

          employee_first_name:
            formData.firstName.trim(),

          employee_last_name:
            formData.lastName.trim(),

          employee_title:
            emptyToNull(formData.title),

          employee_preferred_name:
            emptyToNull(formData.preferredName),

          employee_birth_date:
            emptyToNull(formData.birthDate),

          employee_birth_city:
            emptyToNull(formData.birthCity),

          employee_birth_country_code:
            emptyToNull(formData.birthCountryCode),

          employee_professional_email:
            emptyToNull(formData.professionalEmail),

          employee_personal_email:
            emptyToNull(formData.personalEmail),

          employee_professional_phone:
            emptyToNull(formData.professionalPhone),

          employee_personal_phone:
            emptyToNull(formData.personalPhone),

          employee_address_line_1:
            emptyToNull(formData.addressLine1),

          employee_address_line_2:
            emptyToNull(formData.addressLine2),

          employee_postal_code:
            emptyToNull(formData.postalCode),

          employee_city:
            emptyToNull(formData.city),

          employee_region:
            emptyToNull(formData.region),

          employee_country_code:
            emptyToNull(formData.countryCode),

          employee_site_id:
            emptyToNull(formData.siteId),

          employee_department_id:
            emptyToNull(formData.departmentId),

          employee_job_id:
            emptyToNull(formData.jobId),

          employee_function_id:
            emptyToNull(formData.functionId),

          employee_manager_id:
            emptyToNull(formData.managerId),

          employee_arrival_date:
            emptyToNull(formData.arrivalDate),

          employee_experience_years:
            numberOrNull(formData.experienceYears),

          employee_employment_status:
            formData.employmentStatus,

          employee_comments:
            emptyToNull(formData.comments),

          contract_type_id_value:
            emptyToNull(formData.contractTypeId),

          work_schedule_id_value:
            emptyToNull(formData.workScheduleId),

          contract_start_date:
            emptyToNull(formData.contractStartDate),

          contract_end_date:
            emptyToNull(formData.contractEndDate),

          contract_employment_status:
            formData.contractEmploymentStatus,

          contract_working_time_type:
            formData.workingTimeType,

          contract_activity_rate:
            resourceRateFraction(formData.activityRatePercent),

          contract_weekly_hours:
            Number.isFinite(weeklyPatternSummary.weeklyHours)
              ? weeklyPatternSummary.weeklyHours
              : numberOrNull(compensation.weeklyHours),

          contract_annual_working_days:
            numberOrNull(compensation.annualWorkingDays),

          contract_daily_working_hours:
            Number.isFinite(weeklyPatternSummary.averageDailyHours)
              ? weeklyPatternSummary.averageDailyHours
              : numberOrNull(compensation.dailyWorkingHours),

          contract_compensation_mode:
            compensation.compensationMode,

          contract_annual_gross_salary:
            compensation.compensationMode === "salary"
              ? numberOrNull(compensation.annualGrossSalary)
              : null,

          contract_employer_charge_profile_id:
            compensation.compensationMode === "salary"
              ? emptyToNull(compensation.employerChargeProfileId)
              : null,

          contract_employer_charge_rate:
            compensation.compensationMode === "salary"
              ? resourceRateFraction(compensation.employerChargeRatePercent)
              : 0,

          contract_external_daily_rate:
            compensation.compensationMode === "daily_rate"
              ? numberOrNull(compensation.externalDailyRate)
              : null,

          contract_external_hourly_rate:
            compensation.compensationMode === "hourly_rate"
              ? numberOrNull(compensation.externalHourlyRate)
              : null,

          contract_external_overhead_rate:
            compensation.compensationMode === "daily_rate" ||
            compensation.compensationMode === "hourly_rate"
              ? resourceRateFraction(compensation.externalOverheadRatePercent)
              : 0,

          contract_probation_start_date:
            emptyToNull(formData.probationStartDate),

          contract_probation_end_date:
            emptyToNull(formData.probationEndDate),

          contract_probation_duration_months:
            numberOrNull(formData.probationDurationMonths),

          contract_probation_renewable:
            formData.probationRenewable,

          contract_notice_duration_months:
            numberOrNull(formData.noticeDurationMonths),

          contract_status:
            formData.contractStatus,

          contract_comments:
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
        } as never,
      )) as any;

      if (error) {
        throw new Error(error.message);
      }

      confirmedResource.current=createdResourceId(data);

      return data;
    },

    onSuccess: async () => {
      setSuccessMessage(
        "Le collaborateur et son contrat ont été créés.",
      );

      setFormData(createInitialFormData());
      setAddressSuggestions([]);
      setActiveTab("identity");

      const employeeId=confirmedResource.current;
      if(!employeeId)throw Error('RH_CREATE_CONFIRMED_REFRESH_REQUIRED');
      try { await onCreated(employeeId); } catch { throw Error('RH_CREATE_CONFIRMED_REFRESH_REQUIRED'); }
      createRequestId.current = null;
      confirmedResource.current = null;
    },
  });

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    setFormData(createInitialFormData());
    setActiveTab("identity");
    setSuccessMessage("");
    setAddressSuggestions([]);
    createMemberMutation.reset();
  }, [isOpen]);

  useEffect(() => {
    if (!references) {
      return;
    }

    const defaultProfile =
      references.chargeProfiles.find(
        (profile) => profile.is_default,
      );

    if (!defaultProfile) {
      return;
    }

    setFormData((currentValue) => {
      if (
        currentValue.compensation
          .employerChargeProfileId
      ) {
        return currentValue;
      }

      return {
        ...currentValue,
        compensation: {
          ...currentValue.compensation,
          employerChargeProfileId:
            defaultProfile.id,
          employerChargeRatePercent:
            String(
              Number(
                defaultProfile.charge_rate,
              ) * 100,
            ),
        },
      };
    });
  }, [references]);

  useEffect(() => {
    if (!selectedContractType) {
      return;
    }

    setFormData((currentValue) => {
      let compensationMode:
        HrCompensationValue["compensationMode"] =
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
            : "",

        noticeDurationMonths:
          selectedContractType.default_notice_months !== null
            ? String(
                selectedContractType.default_notice_months,
              )
            : "",

        compensation: {
          ...currentValue.compensation,
          compensationMode,
        },
      };
    });
  }, [selectedContractType]);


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

        if (suggestions.length === 1) {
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
  }, [formData.postalCode, formData.countryCode]);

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

  const contractInputError=resourceContractInputError(formData.contractStartDate,formData.contractEndDate,formData.activityRatePercent,true);
  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    setSuccessMessage("");

    if (
      formData.firstName.trim().length === 0 ||
      formData.lastName.trim().length === 0
    ) {
      setActiveTab("identity");
      return;
    }

    if(contractInputError){setActiveTab('contract');return;}

    createMemberMutation.mutate();
  }

  function handleClose() {
    if (createMemberMutation.isPending) {
      return;
    }

    setFormData(createInitialFormData());
    setAddressSuggestions([]);
    setActiveTab("identity");
    setSuccessMessage("");
    createMemberMutation.reset();
    onClose();
  }


  if (!isOpen) {
    return null;
  }

  return (
    <ResourceFormShell title="Nouvelle ressource" description="Identité, rattachement et conditions de travail de la ressource." onClose={handleClose} onSubmit={handleSubmit} dirty={JSON.stringify(formData)!==JSON.stringify(createInitialFormData())} busy={createMemberMutation.isPending} valid={!!formData.firstName.trim()&&!!formData.lastName.trim()&&!contractInputError} disabledReason={contractInputError??undefined} submitLabel="Créer la ressource" context={<ResourceWorkPatternContext summary={weeklyPatternSummary} issue={contractInputError}/>}>
      <FormTabs activeTab={activeTab} onChange={setActiveTab}/>
      <div className="space-y-4">
            {referencesLoading ? (
              <div className="flex min-h-72 items-center justify-center">
                <div className="text-center">
                  <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-600" />

                  <p className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-300">
                    Chargement des référentiels RH...
                  </p>
                </div>
              </div>
            ) : referencesError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900/60 dark:bg-rose-950/30">
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />

                  <div>
                    <p className="text-sm font-black text-rose-700 dark:text-rose-300">
                      Impossible de charger le formulaire
                    </p>

                    <p className="mt-1 text-sm text-rose-700 dark:text-rose-300">
                      {referencesError instanceof Error
                        ? referencesError.message
                        : "Une erreur inconnue est survenue."}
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

                {createMemberMutation.error && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900/60 dark:bg-rose-950/30">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />

                      <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                        {resourceCommandError(createMemberMutation.error)}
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
                            updateField(
                              "title",
                              event.target.value,
                            )
                          }
                          className={selectClassName}
                        >
                          <option value="">
                            Non renseignée
                          </option>
                          <option value="Madame">
                            Madame
                          </option>
                          <option value="Monsieur">
                            Monsieur
                          </option>
                          <option value="Autre">
                            Autre
                          </option>
                        </select>
                      </Field>

                      <Field label="Nom d’usage">
                        <input
                          value={formData.preferredName}
                          onChange={(event) =>
                            updateField(
                              "preferredName",
                              event.target.value,
                            )
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field
                        label="Prénom"
                        required
                      >
                        <input
                          value={formData.firstName}
                          onChange={(event) =>
                            updateField(
                              "firstName",
                              event.target.value,
                            )
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field
                        label="Nom"
                        required
                      >
                        <input
                          value={formData.lastName}
                          onChange={(event) =>
                            updateField(
                              "lastName",
                              event.target.value,
                            )
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Date de naissance">
                        <P6DateInput aria-label="Date de naissance"

                          value={formData.birthDate}
                          onValueChange={value =>
                            updateField(
                              "birthDate",
                              value,
                            )
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Ville de naissance">
                        <input
                          value={formData.birthCity}
                          onChange={(event) =>
                            updateField(
                              "birthCity",
                              event.target.value,
                            )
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
                            updateField(
                              "addressLine1",
                              event.target.value,
                            )
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Adresse ligne 2">
                        <input
                          value={formData.addressLine2}
                          onChange={(event) =>
                            updateField(
                              "addressLine2",
                              event.target.value,
                            )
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
                              updateField(
                                "postalCode",
                                event.target.value,
                              )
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
                            updateField(
                              "city",
                              event.target.value,
                            )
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
                            updateField(
                              "region",
                              event.target.value,
                            )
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
                            updateField(
                              "professionalEmail",
                              event.target.value,
                            )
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
                            updateField(
                              "professionalPhone",
                              event.target.value,
                            )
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
                            updateField(
                              "personalEmail",
                              event.target.value,
                            )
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
                            updateField(
                              "personalPhone",
                              event.target.value,
                            )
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
                            updateField(
                              "siteId",
                              event.target.value,
                            )
                          }
                          className={selectClassName}
                        >
                          <option value="">
                            Non renseigné
                          </option>

                          {references?.sites.map((item) => (
                            <option
                              key={item.id}
                              value={item.id}
                            >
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
                            updateField(
                              "departmentId",
                              event.target.value,
                            )
                          }
                          className={selectClassName}
                        >
                          <option value="">
                            Non renseigné
                          </option>

                          {references?.departments.map((item) => (
                            <option
                              key={item.id}
                              value={item.id}
                            >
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
                            updateField(
                              "jobId",
                              event.target.value,
                            )
                          }
                          className={selectClassName}
                        >
                          <option value="">
                            Non renseigné
                          </option>

                          {references?.jobs.map((item) => (
                            <option
                              key={item.id}
                              value={item.id}
                            >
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
                            updateField(
                              "functionId",
                              event.target.value,
                            )
                          }
                          className={selectClassName}
                        >
                          <option value="">
                            Non renseignée
                          </option>

                          {references?.functions.map((item) => (
                            <option
                              key={item.id}
                              value={item.id}
                            >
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
                            updateField(
                              "managerId",
                              event.target.value,
                            )
                          }
                          className={selectClassName}
                        >
                          <option value="">
                            Aucun manager
                          </option>

                          {references?.managers.map((manager) => (
                            <option
                              key={manager.id}
                              value={manager.id}
                            >
                              {manager.full_name} — {manager.employee_number}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Date d’arrivée">
                        <P6DateInput aria-label="Date d’arrivée"

                          value={formData.arrivalDate}
                          onValueChange={value => {
                            updateField(
                              "arrivalDate",
                              value,
                            );

                            if (!formData.contractStartDate) {
                              updateField(
                                "contractStartDate",
                                value,
                              );
                            }

                            if (!formData.probationStartDate) {
                              updateField(
                                "probationStartDate",
                                value,
                              );
                            }
                          }}
                          className={inputClassName}
                        />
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
                            updateField(
                              "experienceYears",
                              event.target.value,
                            )
                          }
                          className={inputClassName}
                          placeholder="Ex. 5"
                        />
                      </Field>

                      <Field label="Statut collaborateur">
                        <select
                          value={formData.employmentStatus}
                          onChange={(event) =>
                            updateField(
                              "employmentStatus",
                              event.target.value,
                            )
                          }
                          className={selectClassName}
                        >
                          <option value="draft">
                            Brouillon
                          </option>
                          <option value="preboarding">
                            Pré-intégration
                          </option>
                          <option value="probation">
                            Période d’essai
                          </option>
                          <option value="active">
                            Actif
                          </option>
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
                            updateField(
                              "contractTypeId",
                              event.target.value,
                            )
                          }
                          className={selectClassName}
                        >
                          <option value="">
                            Type non renseigné
                          </option>

                          {references?.contractTypes.map((item) => (
                            <option
                              key={item.id}
                              value={item.id}
                            >
                              {referenceOptionLabel(item)}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Rythme de référence">
                        <select
                          value={formData.workScheduleId}
                          onChange={(event) =>
                            updateField(
                              "workScheduleId",
                              event.target.value,
                            )
                          }
                          className={selectClassName}
                        >
                          <option value="">
                            Non renseigné
                          </option>

                          {references?.workSchedules
                            .filter(
                              (item) =>
                                item.schedule_type !== "annual_days",
                            )
                            .map((item) => (
                              <option
                                key={item.id}
                                value={item.id}
                              >
                                {item.name}
                              </option>
                            ))}
                        </select>
                      </Field>

                      <Field label="Début du contrat" required>
                        <P6DateInput aria-label="Début du contrat"

                          value={formData.contractStartDate}
                          onValueChange={value =>
                            updateField(
                              "contractStartDate",
                              value,
                            )
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Fin du contrat">
                        <P6DateInput aria-label="Fin du contrat"

                          value={formData.contractEndDate}
                          onValueChange={value =>
                            updateField(
                              "contractEndDate",
                              value,
                            )
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Temps de travail">
                        <select
                          value={formData.workingTimeType}
                          onChange={(event) =>
                            handleWorkingTimeTypeChange(
                              event.target.value,
                            )
                          }
                          className={selectClassName}
                        >
                          <option value="full_time">
                            Temps plein
                          </option>
                          <option value="part_time">
                            Temps partiel
                          </option>
                          <option value="annual_days">
                            Forfait jours
                          </option>
                          <option value="custom">
                            Personnalisé
                          </option>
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
                            updateField(
                              "activityRatePercent",
                              event.target.value,
                            )
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Début période d’essai">
                        <P6DateInput aria-label="Début période d’essai"

                          value={formData.probationStartDate}
                          onValueChange={value =>
                            updateField(
                              "probationStartDate",
                              value,
                            )
                          }
                          className={inputClassName}
                        />
                      </Field>

                      <Field label="Fin période d’essai">
                        <P6DateInput aria-label="Fin période d’essai"

                          value={formData.probationEndDate}
                          onValueChange={value =>
                            updateField(
                              "probationEndDate",
                              value,
                            )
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
                            updateField(
                              "noticeDurationMonths",
                              event.target.value,
                            )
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
                              updateField(
                                "probationRenewable",
                                event.target.checked,
                              )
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
                        selectedWorkSchedule?.name ??
                        "rythme non renseigné"
                      }
                      referenceWeeklyHours={
                        selectedWorkSchedule?.weekly_hours ??
                        null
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
                            updateField(
                              "compensation",
                              compensation,
                            )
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
                        value={
                          selectedContractType?.name ??
                          "Non renseigné"
                        }
                        description="Type de contrat sélectionné."
                        accent="violet"
                      />

                      <SummaryCard
                        label="Heures hebdo"
                        value={`${formatNumber(
                          weeklyPatternSummary.weeklyHours,
                        )} h`}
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
                              updateField(
                                "comments",
                                event.target.value,
                              )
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
                              updateField(
                                "contractComments",
                                event.target.value,
                              )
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
