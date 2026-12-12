"use client";
import {Resource360} from './Resource360';
import {formatResourceMoney} from '@/lib/hr/resourceMoney';
import Image from 'next/image';
import {P6Button,P6Drawer} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import type {HrEmployeeEditTarget} from './HrEmployeeEditForm';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";

import {
  type ComponentType,
  type ReactNode,
  useMemo,
  useState,
} from "react";
import {
  BadgeEuro,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Clock3,
  ContactRound,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Users,
} from "lucide-react";

import {
  type HrDirectoryEmployee,
} from "@/components/hr/HrDirectory";

type DrawerTab =
  | "delivery"
  | "identity"
  | "contract"
  | "costs";

type HrEmployeeDrawerProps = {
  employee: HrDirectoryEmployee | null;
  organizationId: string;
  isOpen: boolean;
  onClose: () => void;

  onEdit?: (employee: HrDirectoryEmployee, target: HrEmployeeEditTarget) => void;
};

type InfoItemProps = {
  label: string;
  value: ReactNode;
  description?: string;
};

function formatDate(
  value: string | null | undefined,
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

function formatText(
  value:
    | string
    | null
    | undefined,
) {
  const normalizedValue =
    value?.trim();

  return normalizedValue &&
    normalizedValue.length > 0
    ? normalizedValue
    : "Non renseigné";
}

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


function getEmployeeSite(employee: HrDirectoryEmployee) {
  return employee.site_free_text || employee.site_name;
}

function getEmployeeDepartment(employee: HrDirectoryEmployee) {
  return employee.department_free_text || employee.department_name;
}

function getEmployeeJob(employee: HrDirectoryEmployee) {
  return employee.job_free_text || employee.job_name;
}

function getEmployeeFunction(employee: HrDirectoryEmployee) {
  return employee.function_free_text || employee.function_name;
}

function getStatusLabel(
  status: string,
) {
  const labels: Record<string, string> =
    {
      draft: "Brouillon",
      preboarding:
        "Pré-intégration",
      probation:
        "Période d’essai",
      active: "Actif",
      notice_period: "Préavis",
      suspended: "Suspendu",
      departed: "Sorti",
    };

  return labels[status] ?? status;
}

function getCompensationModeLabel(
  value:
    | string
    | null
    | undefined,
) {
  const labels: Record<string, string> =
    {
      salary: "Salarié",
      daily_rate: "Freelance au TJM",
      hourly_rate:
        "Prestataire horaire",
      fixed_fee: "Forfait",
    };

  return value
    ? labels[value] ?? value
    : "Non renseigné";
}

function InfoItem({
  label,
  value,
  description,
}: InfoItemProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <p className="text-[10px] font-black uppercase tracking-wide text-slate-400">
        {label}
      </p>

      <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
        {value}
      </div>

      {description && (
        <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
          {description}
        </p>
      )}
    </div>
  );
}

function DrawerSection({
  title,
  description,
  icon: Icon,
  children,
  accent = "indigo",
}: {
  title: string;
  description: string;
  icon: ComponentType<{
    className?: string;
    strokeWidth?: number;
  }>;
  children: ReactNode;
  accent?:
    | "indigo"
    | "emerald"
    | "violet"
    | "amber"
    | "cyan";
}) {
  const iconClasses = {
    indigo:
      "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
    emerald:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    violet:
      "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
    amber:
      "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    cyan:
      "bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300",
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <div className="flex items-start gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-50/80 via-white to-white px-5 py-4 dark:border-slate-800 dark:from-slate-900/70 dark:via-slate-950 dark:to-slate-950">
        <div
          className={`rounded-xl p-2.5 ${iconClasses[accent]}`}
        >
          <Icon
            className="h-4 w-4"
            strokeWidth={1.9}
          />
        </div>

        <div>
          <h3 className="text-sm font-black text-slate-950 dark:text-white">
            {title}
          </h3>

          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
            {description}
          </p>
        </div>
      </div>

      <div className="grid gap-4 p-5 sm:grid-cols-2">
        {children}
      </div>
    </section>
  );
}

function DrawerTabs({activeTab,onChange}:{activeTab:DrawerTab;onChange:(tab:DrawerTab)=>void}){
 return <P6WorkflowSelector label="Vue de la ressource" value={activeTab} onChange={onChange} items={[{key:'delivery',label:'Vue 360'},{key:'identity',label:'Identité'},{key:'contract',label:'Contrat & temps'},{key:'costs',label:'Coûts sources'}]}/>;
}

function SummaryCard({
  label,
  value,
  description,
  accent = "indigo",
}: {
  label: string;
  value: string;
  description: string;
  accent?:
    | "indigo"
    | "emerald"
    | "violet"
    | "amber"
    | "cyan";
}) {
  const classes = {
    indigo:
      "border-indigo-100 bg-indigo-50/60 text-indigo-700 dark:border-indigo-900/50 dark:bg-indigo-950/20 dark:text-indigo-300",
    emerald:
      "border-emerald-100 bg-emerald-50/60 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-300",
    violet:
      "border-violet-100 bg-violet-50/60 text-violet-700 dark:border-violet-900/50 dark:bg-violet-950/20 dark:text-violet-300",
    amber:
      "border-amber-100 bg-amber-50/60 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-300",
    cyan:
      "border-cyan-100 bg-cyan-50/60 text-cyan-700 dark:border-cyan-900/50 dark:bg-cyan-950/20 dark:text-cyan-300",
  };

  return (
    <article
      className={`rounded-2xl border p-4 shadow-sm ${classes[accent]}`}
    >
      <p className="text-[10px] font-black uppercase tracking-wide opacity-80">
        {label}
      </p>

      <p className="mt-2 text-xl font-black">
        {value}
      </p>

      <p className="mt-2 text-xs leading-5 opacity-80">
        {description}
      </p>
    </article>
  );
}

export default function HrEmployeeDrawer({
  employee,
  organizationId,
  isOpen,
  onClose,
  onEdit,
}: HrEmployeeDrawerProps) {
  const english=useP6SelectorLanguage()==='EN';
  const [
    activeTab,
    setActiveTab,
  ] =
    useState<DrawerTab>(
      "delivery",
    );

  const compensationMode =
    useMemo(
      () =>
        getCompensationModeLabel(
          employee?.compensation_mode,
        ),
      [employee],
    );

  if (
    !isOpen ||
    !employee
  ) {
    return null;
  }

  const formatCurrency=(value:unknown)=>formatResourceMoney(value,employee.cost_currency);

  const editTarget=activeTab==='contract'?'contract':'identity';
  const editLabel=editTarget==='contract'
    ?english?'Open the contract form':'Ouvrir le formulaire du contrat'
    :english?'Edit resource':'Modifier la fiche';
  return (
    <P6Drawer title={employee.full_name} subtitle="Ressource 360 · identité, contrat, capacité, compétences et historique canoniques" onClose={onClose} size="xl" expandable
      actions={onEdit&&<P6Button variant="primary" onClick={()=>onEdit(employee,editTarget)}>{editLabel}</P6Button>}>
        <div className="mb-4 flex items-center gap-3 text-sm">
          {employee.photo_url?<Image src={employee.photo_url} alt={employee.full_name} width={40} height={40} unoptimized className="h-10 w-10 rounded-lg object-cover"/>:<span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{getInitials(employee)}</span>}
          <span>{employee.employee_number||(english?'Employee number unavailable':'Matricule non renseigné')}{!onEdit&&(english?' · read-only':' · lecture seule')}</span>
        </div>

        <DrawerTabs
          activeTab={activeTab}
          onChange={setActiveTab}
        />

        <div className="flex-1 overflow-y-auto p-5">
          <div className="space-y-5">
            {activeTab==='delivery'&&<Resource360 key={employee.id} organizationId={organizationId} employeeId={employee.id}/>}
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryCard
                label="Matricule"
                value={
                  employee.employee_number ||
                  "Non renseigné"
                }
                description="Identifiant RH de référence."
                accent="indigo"
              />

              <SummaryCard
                label="Statut"
                value={getStatusLabel(
                  employee.employment_status,
                )}
                description="État actuel de la fiche collaborateur."
                accent={
                  employee.is_active
                    ? "emerald"
                    : "amber"
                }
              />

              <SummaryCard
                label="Type de contrat"
                value={formatText(
                  employee.contract_type_name,
                )}
                description="Type de contrat actif ou principal."
                accent="violet"
              />

              <SummaryCard
                label="Coût jour"
                value={formatCurrency(
                  employee.loaded_daily_cost,
                )}
                description="Coût journalier chargé exploitable."
                accent="cyan"
              />
            </section>

            {activeTab ===
              "identity" && (
              <>
                <DrawerSection
                  title="Identité"
                  description="Informations principales visibles dans l’annuaire et les workflows RH."
                  icon={ContactRound}
                  accent="indigo"
                >
                  <InfoItem
                    label="Nom complet"
                    value={
                      employee.full_name
                    }
                  />

                  <InfoItem
                    label="Matricule"
                    value={
                      employee.employee_number ||
                      "Non renseigné"
                    }
                  />

                  <InfoItem
                    label="Prénom"
                    value={formatText(
                      employee.first_name,
                    )}
                  />

                  <InfoItem
                    label="Nom"
                    value={formatText(
                      employee.last_name,
                    )}
                  />
                </DrawerSection>

                <DrawerSection
                  title="Contact"
                  description="Coordonnées professionnelles disponibles pour les échanges et notifications."
                  icon={Users}
                  accent="emerald"
                >
                  <InfoItem
                    label="Email professionnel"
                    value={
                      employee.professional_email ? (
                        <a
                          href={`mailto:${employee.professional_email}`}
                          className="inline-flex items-center gap-2 text-indigo-700 hover:underline dark:text-indigo-300"
                        >
                          <Mail className="h-4 w-4" />
                          {
                            employee.professional_email
                          }
                        </a>
                      ) : (
                        "Non renseigné"
                      )
                    }
                  />

                  <InfoItem
                    label="Téléphone professionnel"
                    value={
                      employee.professional_phone ? (
                        <a
                          href={`tel:${employee.professional_phone}`}
                          className="inline-flex items-center gap-2 text-indigo-700 hover:underline dark:text-indigo-300"
                        >
                          <Phone className="h-4 w-4" />
                          {
                            employee.professional_phone
                          }
                        </a>
                      ) : (
                        "Non renseigné"
                      )
                    }
                  />
                </DrawerSection>

                <DrawerSection
                  title="Rattachement"
                  description="Positionnement de la ressource dans l’architecture RH."
                  icon={Building2}
                  accent="violet"
                >
                  <InfoItem
                    label="Site"
                    value={
                      <span className="inline-flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-rose-500" />
                        {formatText(
                          getEmployeeSite(employee),
                        )}
                      </span>
                    }
                  />

                  <InfoItem
                    label="Service"
                    value={formatText(
                      getEmployeeDepartment(employee),
                    )}
                  />

                  <InfoItem
                    label="Métier"
                    value={formatText(
                      getEmployeeJob(employee),
                    )}
                  />

                  <InfoItem
                    label="Fonction"
                    value={formatText(
                      getEmployeeFunction(employee),
                    )}
                  />

                  <InfoItem
                    label="Manager N+1"
                    value={formatText(
                      employee.manager_name,
                    )}
                  />
                </DrawerSection>
              </>
            )}

            {activeTab ===
              "contract" && (
              <>
                <DrawerSection
                  title="Contrat"
                  description="Contrat, statut, date d’arrivée et rythme de référence."
                  icon={BriefcaseBusiness}
                  accent="amber"
                >
                  <InfoItem
                    label="Type de contrat"
                    value={formatText(
                      employee.contract_type_name,
                    )}
                  />

                  <InfoItem
                    label="Rythme de travail"
                    value={formatText(
                      employee.work_schedule_name,
                    )}
                  />

                  <InfoItem
                    label="Date d’arrivée"
                    value={
                      <span className="inline-flex items-center gap-2">
                        <CalendarDays className="h-4 w-4 text-indigo-500" />
                        {formatDate(
                          employee.arrival_date,
                        )}
                      </span>
                    }
                  />

                  <InfoItem
                    label="Statut RH"
                    value={getStatusLabel(
                      employee.employment_status,
                    )}
                  />

                  <InfoItem
                    label="Fiche active"
                    value={
                      employee.is_active
                        ? "Oui"
                        : "Non"
                    }
                  />
                </DrawerSection>

                <DrawerSection
                  title="Temps de travail"
                  description="Base utilisée par les absences, la capacité et les coûts lorsqu’elle est disponible."
                  icon={Clock3}
                  accent="cyan"
                >
                  <InfoItem
                    label="Rythme"
                    value={formatText(
                      employee.work_schedule_name,
                    )}
                  />

                  <InfoItem
                    label="Taux horaire brut"
                    value={formatCurrency(
                      employee.gross_hourly_rate,
                    )}
                  />

                  <InfoItem
                    label="Taux horaire chargé"
                    value={formatCurrency(
                      employee.loaded_hourly_cost,
                    )}
                  />

                  <InfoItem
                    label="Coût journalier chargé"
                    value={formatCurrency(
                      employee.loaded_daily_cost,
                    )}
                  />
                </DrawerSection>
              </>
            )}

            {activeTab ===
              "costs" && (
              <>
                <DrawerSection
                  title="Rémunération et coûts"
                  description="Synthèse économique utilisée par les projets, le staffing et la finance."
                  icon={BadgeEuro}
                  accent="emerald"
                >
                  <InfoItem
                    label="Mode de rémunération"
                    value={compensationMode}
                  />

                  <InfoItem
                    label="Salaire brut annuel"
                    value={formatCurrency(
                      employee.annual_gross_salary,
                    )}
                  />

                  <InfoItem
                    label="TJM d’achat"
                    value={formatCurrency(
                      employee.external_daily_rate,
                    )}
                  />

                  <InfoItem
                    label="Taux horaire externe"
                    value={formatCurrency(
                      employee.external_hourly_rate,
                    )}
                  />

                  <InfoItem
                    label="Taux horaire brut"
                    value={formatCurrency(
                      employee.gross_hourly_rate,
                    )}
                  />

                  <InfoItem
                    label="Taux horaire chargé"
                    value={formatCurrency(
                      employee.loaded_hourly_cost,
                    )}
                  />

                  <InfoItem
                    label="Coût journalier chargé"
                    value={formatCurrency(
                      employee.loaded_daily_cost,
                    )}
                  />
                </DrawerSection>

                <section className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" />

                    <div>
                      <p className="text-sm font-black text-indigo-900 dark:text-indigo-200">
                        Lecture seule
                      </p>

                      <p className="mt-1 text-xs leading-5 text-indigo-700 dark:text-indigo-300">
                        {english?'Changes to authorized fields are made in the resource form.':'Les modifications des champs autorisés se font dans le formulaire de la ressource.'}
                      </p>
                    </div>
                  </div>
                </section>
              </>
            )}
          </div>
        </div>

        <footer className="flex items-center justify-end gap-3 border-t border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-950">


          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-900"
          >
            {english?'Close':'Fermer'}
          </button>
        </footer>
    </P6Drawer>
  );
}
