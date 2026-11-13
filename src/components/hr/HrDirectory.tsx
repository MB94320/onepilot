"use client";

import {
  useRef,
  useState,
} from "react";
import {
  BriefcaseBusiness,
  Building2,
  Mail,
  MapPin,
  Phone,
} from "lucide-react";

import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import type {ExportColumn} from '@/components/ui/DataExportMenu';
import {P6SemanticBadge,P6ActionMenu} from '@/components/p6/P6Primitives';
import {semanticEntry} from '@/lib/business/taxonomies';
import {useResourceCapabilities} from './ResourceCapabilities';
import {formatResourceMoney} from '@/lib/hr/resourceMoney';

export type HrDirectoryEmployee = {
  id: string;
  organization_id?: string;
  employee_number: string;

  first_name: string;
  last_name: string;
  full_name: string;

  professional_email: string | null;
  professional_phone: string | null;
  photo_url: string | null;

  arrival_date: string | null;
  departure_date?: string | null;

  employment_status: string;
  is_active: boolean;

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
  primary_contract_id?:string|null;
  cost_currency?:string|null;
  annual_gross_salary?: number | null;
  external_daily_rate?: number | null;
  external_hourly_rate?: number | null;
  gross_hourly_rate?: number | null;
  loaded_hourly_cost?: number | null;
  loaded_daily_cost?: number | null;
};

type MaybePromise =
  | void
  | Promise<void>;

type EmployeeAction = (
  employee: HrDirectoryEmployee,
) => MaybePromise;

type HrDirectoryProps = {
  employees: HrDirectoryEmployee[];
  exportColumns?:ExportColumn<HrDirectoryEmployee>[];
  totalCount?: number;

  onEmployeeClick?: (
    employee: HrDirectoryEmployee,
  ) => void;

  onEdit?: EmployeeAction;
  onArchive?: EmployeeAction;
  onRestore?: EmployeeAction;
  searchControl?:{value:string;onChange:(value:string)=>void};
};

type ActionMenuProps = {
  employee: HrDirectoryEmployee;

  onView?: (
    employee: HrDirectoryEmployee,
  ) => void;

  onEdit?: EmployeeAction;
  onArchive?: EmployeeAction;
  onRestore?: EmployeeAction;
};


function getPreferredText(
  freeText: string | null | undefined,
  referenceText: string | null | undefined,
) {
  const normalizedFreeText = freeText?.trim();

  if (normalizedFreeText) {
    return normalizedFreeText;
  }

  return referenceText?.trim() || null;
}

export function getEmployeeSite(employee: HrDirectoryEmployee) {
  return getPreferredText(employee.site_free_text, employee.site_name);
}

export function getEmployeeDepartment(employee: HrDirectoryEmployee) {
  return getPreferredText(
    employee.department_free_text,
    employee.department_name,
  );
}

export function getEmployeeJob(employee: HrDirectoryEmployee) {
  return getPreferredText(employee.job_free_text, employee.job_name);
}

export function getEmployeeFunction(employee: HrDirectoryEmployee) {
  return getPreferredText(
    employee.function_free_text,
    employee.function_name,
  );
}

function formatDate(
  value: string | null,
) {
  if (!value) {
    return "Non renseignée";
  }

  return new Intl.DateTimeFormat(
    "fr-FR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    },
  ).format(new Date(value));
}

const formatCurrency=formatResourceMoney;

function getInitials(
  employee: HrDirectoryEmployee,
) {
  const firstInitial =
    employee.first_name
      ?.trim()
      .charAt(0) ?? "";

  const lastInitial =
    employee.last_name
      ?.trim()
      .charAt(0) ?? "";

  return (
    `${firstInitial}${lastInitial}`.toUpperCase() ||
    "NA"
  );
}

function getStatusDefinition(
  status: string,
) {
  const definitions: Record<
    string,
    {
      label: string;
      classes: string;
    }
  > = {
    draft: {
      label: "Brouillon",
      classes:
        "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:ring-slate-600",
    },

    preboarding: {
      label: "Pré-intégration",
      classes:
        "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-900",
    },

    probation: {
      label: "Période d’essai",
      classes:
        "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-900",
    },

    active: {
      label: "Actif",
      classes:
        "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-900",
    },

    notice_period: {
      label: "Préavis",
      classes:
        "bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:ring-orange-900",
    },

    suspended: {
      label: "Suspendu",
      classes:
        "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-900",
    },

    departed: {
      label: "Sorti",
      classes:
        "bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-700/70 dark:text-slate-300 dark:ring-slate-600",
    },

    archived: {
      label: "Archivé",
      classes:
        "bg-slate-200 text-slate-700 ring-slate-300 dark:bg-slate-700 dark:text-slate-300 dark:ring-slate-600",
    },
  };

  return (
    (Object.hasOwn(definitions,status)?definitions[status]:undefined) ?? {
      label: 'Non renseigné',
      classes:
        "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:ring-slate-600",
    }
  );
}

function getCompensationSummary(
  employee: HrDirectoryEmployee,
) {
  if (
    employee.compensation_mode ===
    "daily_rate"
  ) {
    return {
      label: "TJM",
      value: formatCurrency(
        employee.external_daily_rate,employee.cost_currency,
      ),
    };
  }

  if (
    employee.compensation_mode ===
    "hourly_rate"
  ) {
    return {
      label: "Taux horaire",
      value: formatCurrency(
        employee.external_hourly_rate,employee.cost_currency,
      ),
    };
  }

  if (
    employee.compensation_mode ===
    "salary"
  ) {
    return {
      label: "Salaire annuel",
      value: formatCurrency(
        employee.annual_gross_salary,employee.cost_currency,
      ),
    };
  }

  return {
    label: "Coût",
    value: formatCurrency(
      employee.loaded_daily_cost,employee.cost_currency,
    ),
  };
}

function isEmployeeArchived(
  employee: HrDirectoryEmployee,
) {
  return (
    employee.employment_status ===
      "archived"
  );
}

function StatusBadge({
  status,
}: {
  status: string;
}) {
  const definition =
    getStatusDefinition(status);

  return <P6SemanticBadge label={definition.label} tone={semanticEntry(status)?.tone??'neutral'}/>;
}

function ArchivedBadge({compact=false}:{compact?:boolean}) { return <P6SemanticBadge label="Archivé" tone="neutral" data-compact={compact||undefined}/>; }

function EmployeeAvatar({
  employee,
  size = "default",
}: {
  employee: HrDirectoryEmployee;
  size?: "default" | "small";
}) {
  const sizeClass =
    size === "small"
      ? "h-10 w-10 text-xs"
      : "h-12 w-12 text-sm";

  if (employee.photo_url) {
    return (
      <img
        src={employee.photo_url}
        alt={employee.full_name}
        className={`${sizeClass} shrink-0 rounded-2xl object-cover ring-2 ring-white dark:ring-slate-800`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 font-black text-white shadow-sm`}
    >
      {getInitials(employee)}
    </div>
  );
}

function ActionMenu({employee,onView,onEdit,onArchive,onRestore}:ActionMenuProps) {
 const pending=useRef(false),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);
 async function execute(action:EmployeeAction) {
  if(pending.current)return;
  pending.current=true;setBusy(true);setError(null);
  try {await action(employee);} catch {setError('Opération non confirmée. Actualisez la fiche avant de réessayer.');}
  finally {pending.current=false;setBusy(false);}
 }
 return <div onClick={event=>event.stopPropagation()} className="inline-flex min-w-0 flex-col items-end gap-1" aria-busy={busy}>
  {busy?<span role="status" className="text-xs text-slate-500">Opération en cours…</span>:<P6ActionMenu label={employee.full_name} archived={isEmployeeArchived(employee)} onView={onView?()=>onView(employee):undefined} onEdit={onEdit?()=>void execute(onEdit):undefined} onArchive={onArchive?()=>void execute(onArchive):undefined} onReactivate={onRestore?()=>void execute(onRestore):undefined}/>}
  {error&&<span role="alert" className="max-w-56 text-xs text-rose-700 dark:text-rose-300">{error}</span>}
 </div>;
}


function EmployeeCard({
  employee,
  onView,
  onEdit,
  onArchive,
  onRestore,
}: {
  employee: HrDirectoryEmployee;

  onView?: (
    employee: HrDirectoryEmployee,
  ) => void;

  onEdit?: EmployeeAction;
  onArchive?: EmployeeAction;
  onRestore?: EmployeeAction;
}) {
  const compensation =
    getCompensationSummary(employee);

  const archived =
    isEmployeeArchived(employee);

  return (
    <article
      onClick={
        onView
          ? () => onView(employee)
          : undefined
      }
      className={`group relative overflow-visible rounded-2xl border shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
        archived
          ? "border-slate-200 bg-slate-50 opacity-80 hover:border-slate-300 dark:border-slate-600/60 dark:bg-slate-700/70 dark:hover:border-slate-600"
          : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-600/60 dark:bg-slate-700/70 dark:hover:border-slate-600"
      } ${
        onView
          ? "cursor-pointer"
          : ""
      }`}
    >
      <div className="p-5">
        <div className="flex items-start gap-4">
          <EmployeeAvatar
            employee={employee}
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate text-base font-black text-slate-950 dark:text-slate-100">
                  {employee.full_name}
                </h3>

                <p className="mt-1 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  {employee.employee_number ||
                    "Matricule non renseigné"}
                </p>
              </div>

              <div className="flex shrink-0 items-start gap-2">
                <StatusBadge
                  status={
                    employee.employment_status
                  }
                />

                {archived && (
                  <ArchivedBadge />
                )}

                <ActionMenu
                  employee={employee}
                  onView={onView}
                  onEdit={onEdit}
                  onArchive={onArchive}
                  onRestore={onRestore}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 space-y-2.5">
          <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
            <BriefcaseBusiness className="h-4 w-4 shrink-0 text-violet-500" />

            <span className="truncate">
              {getEmployeeFunction(employee) ||
                getEmployeeJob(employee) ||
                "Fonction non renseignée"}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
            <Building2 className="h-4 w-4 shrink-0 text-sky-500" />

            <span className="truncate">
              {getEmployeeDepartment(employee) ||
                "Service non renseigné"}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
            <MapPin className="h-4 w-4 shrink-0 text-rose-500" />

            <span className="truncate">
              {getEmployeeSite(employee) ||
                "Site non renseigné"}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
            <Mail className="h-4 w-4 shrink-0 text-emerald-500" />

            <span className="truncate">
              {employee.professional_email ||
                "Email non renseigné"}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
            <Phone className="h-4 w-4 shrink-0 text-indigo-500" />

            <span className="truncate">
              {employee.professional_phone ||
                "Téléphone non renseigné"}
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 dark:border-slate-600/60">
          <div className="rounded-xl bg-white/70 p-3 dark:bg-slate-700/70">
            <p className="text-[10px] font-black uppercase tracking-wide text-slate-400">
              Contrat
            </p>

            <p className="mt-1 truncate text-xs font-bold text-slate-700 dark:text-slate-300">
              {employee.contract_type_name ||
                "—"}
            </p>
          </div>

          <div className="rounded-xl bg-white/70 p-3 dark:bg-slate-700/70">
            <p className="text-[10px] font-black uppercase tracking-wide text-slate-400">
              Rythme
            </p>

            <p className="mt-1 truncate text-xs font-bold text-slate-700 dark:text-slate-300">
              {employee.work_schedule_name ||
                "—"}
            </p>
          </div>

          <div className="rounded-xl bg-white/70 p-3 dark:bg-slate-700/70">
            <p className="text-[10px] font-black uppercase tracking-wide text-slate-400">
              {compensation.label}
            </p>

            <p className="mt-1 truncate text-xs font-bold text-slate-700 dark:text-slate-300">
              {compensation.value}
            </p>
          </div>

          <div className="rounded-xl bg-white/70 p-3 dark:bg-slate-700/70">
            <p className="text-[10px] font-black uppercase tracking-wide text-slate-400">
              Arrivée
            </p>

            <p className="mt-1 truncate text-xs font-bold text-slate-700 dark:text-slate-300">
              {formatDate(
                employee.arrival_date,
              )}
            </p>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function HrDirectory({employees,totalCount,onEmployeeClick,onEdit,onArchive,onRestore,searchControl,exportColumns}:HrDirectoryProps) {
 const {canExport}=useResourceCapabilities();
 return <P6DataTable label="Registre des ressources" rows={employees} contextKey="rh-resources" searchControl={searchControl && {...searchControl, rowsAlreadyFiltered:true}}
  canCopy={canExport} canExport={canExport} exportConfig={{fileName:'p6one-ressources',sheetName:'Ressources',columns:exportColumns}}
  legend={`Identité, organisation et contrat canoniques · ${employees.length} ressource(s) sur ${totalCount??employees.length}. Les mesures de capacité/charge sont datées dans Staffing & capacité.`}
  columns={[
   {key:'number',label:'Matricule',value:row=>row.employee_number,filter:{kind:'text'}},
   {key:'name',label:'Nom complet',value:row=>row.full_name,filter:{kind:'text'}},
   {key:'status',label:'Statut',value:row=>getStatusDefinition(row.employment_status).label,render:row=><StatusBadge status={row.employment_status}/>,filter:{kind:'status'}},
   {key:'function',label:'Fonction',value:getEmployeeFunction,filter:{kind:'text'}},
   {key:'department',label:'Service',value:getEmployeeDepartment,filter:{kind:'text'}},
   {key:'site',label:'Site',value:getEmployeeSite,filter:{kind:'text'}},
   {key:'contract',label:'Type de contrat',value:row=>row.contract_type_name,filter:{kind:'text'},secondary:true},
   {key:'schedule',label:'Rythme de référence',value:row=>row.work_schedule_name,secondary:true},
   {key:'email',label:'E-mail professionnel',value:row=>row.professional_email,filter:{kind:'text'},secondary:true},
   {key:'phone',label:'Téléphone professionnel',value:row=>row.professional_phone,secondary:true},
   {key:'manager',label:'Manager',value:row=>row.manager_name,secondary:true},
   {key:'arrival',label:'Arrivée',value:row=>row.arrival_date,render:row=>formatDate(row.arrival_date),filter:{kind:'date'},secondary:true},
   {key:'departure',label:'Départ',value:row=>row.departure_date??null,render:row=>formatDate(row.departure_date??null),filter:{kind:'date'},secondary:true},
   {key:'cost',label:'Coût horaire chargé',value:row=>row.loaded_hourly_cost??null,render:row=>formatCurrency(row.loaded_hourly_cost,row.cost_currency),secondary:true},
   {key:'cost_currency',label:'Devise contractuelle',value:row=>row.cost_currency??null,filter:{kind:'text'},secondary:true},
  ]}
  onSelect={onEmployeeClick}
  actions={employee=><ActionMenu employee={employee} onView={onEmployeeClick} onEdit={onEdit} onArchive={onArchive} onRestore={onRestore}/>}
  renderCard={employee=><EmployeeCard employee={employee} onView={onEmployeeClick} onEdit={onEdit} onArchive={onArchive} onRestore={onRestore}/>}
  emptyTitle="Aucune ressource" emptyDescription="Aucune ressource ne correspond au périmètre sélectionné. Les données absentes ne deviennent pas des valeurs nulles de charge."
 />;
}
