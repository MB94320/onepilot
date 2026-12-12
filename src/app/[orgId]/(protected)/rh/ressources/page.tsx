"use client";

import {
  use,
  useMemo,
  useState,
} from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { AlertCircle, Bell, CalendarClock, UserCheck, UserPlus, Users, UserX } from "lucide-react";

import HrDecisionDashboard, {
  HrDecisionInsightPanels,
} from "@/components/hr/HrDecisionDashboard";
import HrDirectory, {
  type HrDirectoryEmployee,
} from "@/components/hr/HrDirectory";
import HrDirectoryFilters, {
  type HrDirectoryFiltersValue,
} from "@/components/hr/HrDirectoryFilters";
import HrEmployeeDrawer from "@/components/hr/HrEmployeeDrawer";
import HrEmployeeEditForm, {type HrEmployeeEditTarget} from "@/components/hr/HrEmployeeEditForm";
import HrMemberForm from "@/components/hr/HrMemberForm";
import {
  type ExportColumn,
} from "@/components/ui/DataExportMenu";
import {ResourceKpiCard} from "@/components/hr/ResourceKpiCard";
import {ResourceDataTable} from "@/components/hr/ResourceDataTable";
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {P6Button,P6SemanticBadge,P6ActionMenu,P6Loading,P6PageHeader,P6PageShell} from "@/components/p6/P6Primitives";
import {BusinessWorkflowNav} from "@/components/layout/BusinessLocalNav";
import PageHeader from "@/components/ui/PageHeader";
import PageTutorial from "@/components/ui/PageTutorial";
import { createClient } from "@/lib/supabase/client";

import { useWorkspaceQuery } from "@/components/p6/useWorkspaceQuery";
import { resourceWorkspaceDefaults, resourceWorkspaceAliases, resourceWorkspace, resourceAuditPresentation, type ResourceAuditRow } from "@/lib/hr/resourceContracts";
import {useResourceCapabilities} from '@/components/hr/ResourceCapabilities';
import {resourceDirectoryCurrencies} from '@/lib/hr/resourceDirectoryCurrency';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {NexaFounderResourceDirectory} from '@/components/hr/NexaFounderRecordViews';
import {nexaFounderScope} from '@/lib/hr/nexaFounderRecords';

const supabase = createClient();

type PageParams = {
  orgId: string;
};

type Organization = {
  id: string;
  name: string;
  slug: string;
};

type MembersData = {
  organization: Organization;
  employees: HrDirectoryEmployee[];
};

type HrAuditEvent = {
  id: string;
  organization_id: string;
  entity_type: string | null;
  entity_id: string | null;
  action: string | null;
  title: string | null;
  description: string | null;
  actor_name: string | null;
  created_at: string | null;
};

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function formatExportDate(value: string | null) {
  if (!value) {
    return "";
  }

  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}

function formatDisplayDate(value: string | null | undefined) {
  if (!value) {
    return "Date non renseignée";
  }

  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatExportNumber(value: number | null | undefined) {
  return value ?? null;
}

function getCompensationModeLabel(value: string | null | undefined) {
  const labels: Record<string, string> = {
    salary: "Salaire",
    daily_rate: "TJM",
    hourly_rate: "Taux horaire",
    fixed_fee: "Forfait",
  };

  return value ? labels[value] ?? value : "";
}

function getStatusLabel(value: string | null | undefined) {
  const labels: Record<string, string> = {
    draft: "Brouillon",
    preboarding: "Pré-intégration",
    probation: "Période d’essai",
    active: "Actif",
    notice_period: "Préavis",
    suspended: "Suspendu",
    departed: "Sorti",
    archived: "Archivé",
  };

  return value ? labels[value] ?? value : "Non renseigné";
}

function getAuditActionLabel(value: string | null | undefined) {
  const labels: Record<string, string> = {
    created: "Création",
    updated: "Modification",
    archived: "Archivage",
    restored: "Réactivation",
    deleted: "Suppression",
    CREATE: "Création",
    UPDATE: "Modification",
    ARCHIVE: "Archivage",
    RESTORE: "Réactivation",
    DELETE: "Suppression",
  };

  return value ? labels[value] ?? value : "Événement";
}


async function resolveOrganization(slugOrId: string): Promise<Organization> {
  const query = supabase.from("organizations").select(
    "id, name, slug",
  );

  const { data, error } = isUuid(slugOrId)
    ? await query.eq("id", slugOrId).limit(1).maybeSingle()
    : await query.eq("slug", slugOrId).limit(1).maybeSingle();

  if (error) {
    throw new Error(
      `Impossible d’identifier l’organisation : ${error.message}`,
    );
  }

  if (!data?.id) {
    throw new Error("L’organisation demandée est introuvable.");
  }

  return data as Organization;
}

async function loadMembersData(slugOrId: string): Promise<MembersData> {
  const organization = await resolveOrganization(slugOrId);

  const rows = await resourcePagedCollection(
    (from, to) => supabase.from("hr_employee_overview")
      .select("*", { count: "exact" })
      .eq("organization_id", organization.id)
      .order("last_name")
      .order("first_name")
      .order("id")
      .range(from, to),
    row => row.id ?? "",
  );
  const employees = rows as HrDirectoryEmployee[];
  const contracts=employees.some(row=>row.primary_contract_id)?await resourcePagedCollection(
    (from,to)=>supabase.from('hr_employee_contracts').select('id,organization_id,employee_id,cost_currency',{count:'exact'}).eq('organization_id',organization.id).order('id').range(from,to),
    row=>row.id,
  ):[];
  return {organization,employees:resourceDirectoryCurrencies(employees,contracts)};
}

async function loadHrAuditHistory(
  organizationId: string,
): Promise<HrAuditEvent[]> {
  const { data, error } = await supabase.from("hr_employee_audit_history" as never)
    .select("id,organization_id,employee_id,entity_type,entity_id,action,performed_by_name,performed_at")
    .eq("organization_id", organizationId)
    .order("performed_at", { ascending: false })
    .limit(25);
  if (error) throw new Error("Historique RH indisponible. Aucun historique local ne remplace la trace serveur.");
  return ((data ?? []) as unknown as ResourceAuditRow[]).map(row => resourceAuditPresentation(row));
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

const employeeExportColumns: ExportColumn<HrDirectoryEmployee>[] = [
  {
    key: "id",
    label: "ID collaborateur",
    value: (employee) => employee.id,
  },
  {
    key: "organization_id",
    label: "ID organisation",
    value: (employee) => employee.organization_id,
  },
  {
    key: "employee_number",
    label: "Matricule",
    value: (employee) => employee.employee_number,
  },
  {
    key: "last_name",
    label: "Nom",
    value: (employee) => employee.last_name,
  },
  {
    key: "first_name",
    label: "Prénom",
    value: (employee) => employee.first_name,
  },
  {
    key: "full_name",
    label: "Nom complet",
    value: (employee) => employee.full_name,
  },
  {
    key: "employment_status",
    label: "Statut",
    value: (employee) => getStatusLabel(employee.employment_status),
  },
  {
    key: "professional_email",
    label: "Email professionnel",
    value: (employee) => employee.professional_email,
  },
  {
    key: "professional_phone",
    label: "Téléphone professionnel",
    value: (employee) => employee.professional_phone,
  },
  {
    key: "site_name",
    label: "Site",
    value: (employee) => getEmployeeSite(employee),
  },
  {
    key: "department_name",
    label: "Service",
    value: (employee) => getEmployeeDepartment(employee),
  },
  {
    key: "job_name",
    label: "Métier",
    value: (employee) => getEmployeeJob(employee),
  },
  {
    key: "function_name",
    label: "Fonction",
    value: (employee) => getEmployeeFunction(employee),
  },
  {
    key: "site_reference",
    label: "Site référentiel",
    value: (employee) => employee.site_name,
  },
  {
    key: "site_free_text",
    label: "Site libre",
    value: (employee) => employee.site_free_text,
  },
  {
    key: "department_reference",
    label: "Service référentiel",
    value: (employee) => employee.department_name,
  },
  {
    key: "department_free_text",
    label: "Service libre",
    value: (employee) => employee.department_free_text,
  },
  {
    key: "job_reference",
    label: "Métier référentiel",
    value: (employee) => employee.job_name,
  },
  {
    key: "job_free_text",
    label: "Métier libre",
    value: (employee) => employee.job_free_text,
  },
  {
    key: "function_reference",
    label: "Fonction référentiel",
    value: (employee) => employee.function_name,
  },
  {
    key: "function_free_text",
    label: "Fonction libre",
    value: (employee) => employee.function_free_text,
  },
  {
    key: "manager_name",
    label: "Manager N+1",
    value: (employee) => employee.manager_name,
  },
  {
    key: "contract_type_name",
    label: "Type de contrat",
    value: (employee) => employee.contract_type_name,
  },
  {
    key: "work_schedule_name",
    label: "Rythme de travail",
    value: (employee) => employee.work_schedule_name,
  },
  {
    key: "arrival_date",
    label: "Date d’arrivée",
    value: (employee) => formatExportDate(employee.arrival_date),
  },
  {
    key: "departure_date",
    label: "Date de sortie",
    value: (employee) => formatExportDate(employee.departure_date ?? null),
  },
  {
    key: "compensation_mode",
    label: "Mode de rémunération",
    value: (employee) => getCompensationModeLabel(employee.compensation_mode),
  },
  {
    key: "annual_gross_salary",
    label: "Salaire brut annuel",
    value: (employee) => formatExportNumber(employee.annual_gross_salary),
  },
  {
    key: "external_daily_rate",
    label: "TJM d’achat",
    value: (employee) => formatExportNumber(employee.external_daily_rate),
  },
  {
    key: "external_hourly_rate",
    label: "Taux horaire externe",
    value: (employee) => formatExportNumber(employee.external_hourly_rate),
  },
  {
    key: "gross_hourly_rate",
    label: "Taux horaire brut",
    value: (employee) => formatExportNumber(employee.gross_hourly_rate),
  },
  {
    key: "loaded_hourly_cost",
    label: "Taux horaire chargé",
    value: (employee) => formatExportNumber(employee.loaded_hourly_cost),
  },
  {
    key: "loaded_daily_cost",
    label: "Coût journalier chargé",
    value: (employee) => formatExportNumber(employee.loaded_daily_cost),
  },
  {key:'cost_currency',label:'Devise du contrat de référence',value:employee=>employee.cost_currency??null},
];

function MetricCard(props:Parameters<typeof ResourceKpiCard>[0]){return <ResourceKpiCard {...props}/>;}


function AuditHistoryPanel({events,onClose}:{events:HrAuditEvent[];onClose:()=>void}){
 return <ResourceDataTable label="Historique des ressources" rows={events} contextKey="rh-directory-history" canCopy={false} canExport={false} toolbarActions={<P6Button onClick={onClose}>Fermer l’historique</P6Button>} columns={[
 {key:'date',label:'Date',value:row=>row.created_at,render:row=>formatDisplayDate(row.created_at),filter:{kind:'date'}},
 {key:'action',label:'Action',value:row=>getAuditActionLabel(row.action),filter:{kind:'text'}},
 {key:'object',label:'Objet',value:row=>row.title??row.entity_type??'Événement RH',filter:{kind:'text'}},
 {key:'description',label:'Détail',value:row=>row.description??'Détail non renseigné',secondary:true},
 {key:'actor',label:'Auteur',value:row=>row.actor_name??'Acteur non disponible'}
 ]} legend="Événements serveur réels du périmètre autorisé ; aucune mutation ni fabrication de journal côté client."/>;
}

function AlertsPanel({employees,onOpen}:{employees:HrDirectoryEmployee[];onOpen:(employee:HrDirectoryEmployee)=>void}){
 const definitions=[
 {key:'site',label:'Site manquant',test:(employee:HrDirectoryEmployee)=>!getEmployeeSite(employee),action:'Renseigner le rattachement canonique.'},
 {key:'department',label:'Service manquant',test:(employee:HrDirectoryEmployee)=>!getEmployeeDepartment(employee),action:'Renseigner le service canonique.'},
 {key:'contact',label:'Coordonnées manquantes',test:(employee:HrDirectoryEmployee)=>!employee.professional_email&&!employee.professional_phone,action:'Compléter les coordonnées professionnelles.'},
 {key:'contract',label:'Type de contrat non renseigné',test:(employee:HrDirectoryEmployee)=>!employee.contract_type_name,action:'Renseigner le type du contrat applicable dans la fiche ressource.'},
 {key:'cost',label:'Coût non renseigné',test:(employee:HrDirectoryEmployee)=>employee.loaded_daily_cost===null||employee.loaded_daily_cost===undefined,action:'Vérifier la source de coût avant valorisation.'},
 {key:'inactive',label:'Fiche inactive',test:(employee:HrDirectoryEmployee)=>!employee.is_active||['departed','archived'].includes(employee.employment_status),action:'Consulter le statut et les engagements historiques.'}
 ];
 const rows=employees.flatMap(employee=>definitions.filter(item=>item.test(employee)).map(item=>({id:employee.id+':'+item.key,employee,issue:item.label,action:item.action,kind:item.key==='inactive'?'Information':'À compléter'})));
 return <div className="space-y-4"><HrDecisionInsightPanels employees={employees}/><ResourceDataTable label="Qualité des données et actions Ressources" rows={rows} contextKey="rh-directory-alerts" onSelect={row=>onOpen(row.employee)} columns={[
 {key:'person',label:'Ressource',value:row=>row.employee.full_name,filter:{kind:'text'}},
 {key:'issue',label:'Constat',value:row=>row.issue,filter:{kind:'text'}},
 {key:'kind',label:'Qualification',badge:{kind:'semantic'},value:row=>row.kind,render:row=><P6SemanticBadge label={row.kind} tone={row.kind==='Information'?'neutral':'warning'}/>},
 {key:'action',label:'Action attendue',value:row=>row.action}
 ]} actions={row=><P6ActionMenu label={row.employee.full_name} onView={()=>onOpen(row.employee)}/>}
 legend={definitions.map(item=>item.label+' : '+employees.filter(item.test).length).join(' · ')}
 /></div>;
}

export default function HrResourcesPage({
  params,
}: {
  params: Promise<PageParams>;
}) {
  const { orgId } = use(params);
  const capabilities=useResourceCapabilities();
  const {active,isFounder,canOpenDemo}=useP6Tenant();
  const founderScope=nexaFounderScope(active?.id,isFounder&&canOpenDemo&&capabilities.canRead);
  const queryClient = useQueryClient();

  const [resourceQuery, updateResourceQuery] = useWorkspaceQuery(resourceWorkspaceDefaults, resourceWorkspaceAliases);
  const activeTab = resourceWorkspace(resourceQuery.workspace);
  const setActiveTab = (workspace: string) => updateResourceQuery({workspace});
  const filters: HrDirectoryFiltersValue = useMemo(() => ({search: resourceQuery.search, status: resourceQuery.status, site: resourceQuery.site, department: resourceQuery.department, contract: resourceQuery.contract}), [resourceQuery]);
  const setFilters = (next: HrDirectoryFiltersValue) => updateResourceQuery(next);

  const [isMemberFormOpen, setIsMemberFormOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [seenAuditCount, setSeenAuditCount] = useState(0);
  const [selectedResource,setSelectedResource]=useWorkspaceQuery({resource:''});

  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);
  const [editingEmployeeTab,setEditingEmployeeTab]=useState<HrEmployeeEditTarget>('identity');

  const {
    data,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["hr-members", orgId],
    queryFn: () => loadMembersData(orgId),
    enabled: Boolean(orgId),
  });
  const selectedEmployee=data?.employees.find(employee=>employee.id===selectedResource.resource)??null;
  const setSelectedEmployee=(employee:HrDirectoryEmployee|null)=>setSelectedResource({resource:employee?.id??''});

  const {
    data: persistedAuditEvents = [], error: auditError, isPending: auditPending,
  } = useQuery({
    queryKey: ["hr-audit-history", data?.organization.id],
    queryFn: () => loadHrAuditHistory(data?.organization.id ?? ""),
    enabled: Boolean(data?.organization.id),
  });

  const auditEvents = persistedAuditEvents;

  async function refreshMembers() {
    await queryClient.invalidateQueries({
      queryKey: ["hr-members", orgId],
    });

    await queryClient.refetchQueries({
      queryKey: ["hr-members", orgId],
    });
  }

  async function refreshAuditHistory() {
    await queryClient.invalidateQueries({
      queryKey: ["hr-audit-history", data?.organization.id],
    });
  }

  const archiveEmployeeMutation = useMutation({
    mutationFn: async (employee: HrDirectoryEmployee) => {
      if (!data?.organization.id) {
        throw new Error("Organisation introuvable.");
      }

      const result = await supabase.rpc("set_hr_employee_archived" as never, {target_employee_id: employee.id, archived: true} as never);
      if (result.error) throw new Error(result.error.message);
      const returned = Array.isArray(result.data) ? result.data[0] : result.data;
      if (!returned || (returned as {employee_id?: string}).employee_id !== employee.id) throw new Error("L’état de la ressource n’a pas été confirmé.");

      await refreshAuditHistory();
    },
    onSuccess: async () => {
      setSelectedEmployee(null);
      await refreshMembers();
    },
  });

  const restoreEmployeeMutation = useMutation({
    mutationFn: async (employee: HrDirectoryEmployee) => {
      if (!data?.organization.id) {
        throw new Error("Organisation introuvable.");
      }

      const result = await supabase.rpc("set_hr_employee_archived" as never, {target_employee_id: employee.id, archived: false} as never);
      if (result.error) throw new Error(result.error.message);
      const returned = Array.isArray(result.data) ? result.data[0] : result.data;
      if (!returned || (returned as {employee_id?: string}).employee_id !== employee.id) throw new Error("L’état de la ressource n’a pas été confirmé.");

      await refreshAuditHistory();
    },
    onSuccess: async () => {
      setSelectedEmployee(null);
      await refreshMembers();
    },
  });

  async function handleMemberCreated() {
    await refreshMembers();

    await queryClient.invalidateQueries({
      queryKey: ["hr-member-form-references", data?.organization.id],
    });

    if (data?.organization.id) {
      await refreshAuditHistory();
    }

    setIsMemberFormOpen(false);
  }

  async function handleEmployeeUpdated() {
    const employee =
      data?.employees.find((item) => item.id === editingEmployeeId) ?? null;

    if (data?.organization.id && employee) {
      await refreshAuditHistory();
    }

    await refreshMembers();

    await queryClient.invalidateQueries({
      queryKey: ["hr-member-form-references", data?.organization.id],
    });

    await refreshAuditHistory();
  }

  function handleEmployeeClick(employee: HrDirectoryEmployee) {
    setEditingEmployeeId(null);
    setSelectedEmployee(employee);
  }

  function handleEmployeeEdit(employee: HrDirectoryEmployee) {
    setSelectedEmployee(null);
    openEmployeeEditor(employee,'identity');
  }

  function openEmployeeEditor(employee:HrDirectoryEmployee,tab:HrEmployeeEditTarget){
    setEditingEmployeeTab(tab);
    setEditingEmployeeId(employee.id);
  }

  async function handleEmployeeArchive(employee: HrDirectoryEmployee) {
    const confirmed = window.confirm(
      `Archiver la fiche de ${employee.full_name} ?`,
    );

    if (!confirmed) {
      return;
    }

    await archiveEmployeeMutation.mutateAsync(employee);
  }

  async function handleEmployeeRestore(employee: HrDirectoryEmployee) {
    const confirmed = window.confirm(
      `Réactiver la fiche de ${employee.full_name} ?`,
    );

    if (!confirmed) {
      return;
    }

    await restoreEmployeeMutation.mutateAsync(employee);
  }

  function closeEditForm() {
    setEditingEmployeeId(null);
  }

  const filteredEmployees = useMemo(() => {
    if (!data) {
      return [];
    }

    const normalizedSearch = filters.search.trim().toLowerCase();

    return data.employees.filter((employee) => {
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
        normalizedSearch.length === 0 ||
        searchableContent.includes(normalizedSearch);

      const matchesStatus =
        filters.status === "all" ||
        employee.employment_status === filters.status;

      const employeeSite = getEmployeeSite(employee);
      const employeeDepartment = getEmployeeDepartment(employee);

      const matchesSite =
        filters.site === "all" || employeeSite === filters.site;

      const matchesDepartment =
        filters.department === "all" ||
        employeeDepartment === filters.department;

      const matchesContract =
        filters.contract === "all" ||
        employee.contract_type_name === filters.contract;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesSite &&
        matchesDepartment &&
        matchesContract
      );
    });
  }, [
    data,
    filters,
  ]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Ressources"
          subtitle="Chargement des collaborateurs de l’organisation."
          flush
        />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-[106px] animate-pulse rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-600/60 dark:bg-slate-700/70"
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
          title="Ressources"
          subtitle="Gestion des collaborateurs et des rattachements RH."
          flush
        />

        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 dark:border-red-900/60 dark:bg-red-950/30">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />

            <p className="text-sm text-red-700 dark:text-red-300">
              {error instanceof Error
                ? error.message
                : "Une erreur inconnue est survenue."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const activeEmployees = filteredEmployees.filter(
    (employee) =>
      employee.is_active &&
      ["active", "probation", "preboarding"].includes(
        employee.employment_status,
      ),
  ).length;

  const probationEmployees = filteredEmployees.filter(
    (employee) => employee.employment_status === "probation",
  ).length;

  const departures = filteredEmployees.filter(
    (employee) =>
      employee.employment_status === "notice_period" ||
      employee.employment_status === "departed" ||
      employee.employment_status === "archived" ||
      !employee.is_active,
  ).length;

  const unseenAuditCount = Math.max(
    0,
    auditEvents.length - seenAuditCount,
  );

  const projectedDirectory=founderScope&&data.employees.length===0;
  const hasEditor = capabilities.canWrite && (isMemberFormOpen || editingEmployeeId !== null);
  return (
    <P6PageShell composition={{
        header: <P6PageHeader
          title="Ressources"
          subtitle={`Annuaire, contrats, coûts et pilotage des collaborateurs de ${data.organization.name}.`}
          helpAction={<> <PageTutorial
                compact
                title="Utiliser le registre des ressources"
                description="Consultez les fiches de l’organisation active, contrôlez les rattachements et les contrats, puis suivez les alertes et les modifications autorisées."
                objectives={[
                  "Retrouver une ressource, son statut, son équipe et son contrat.",
                  "Comparer l’effectif du périmètre et repérer les fiches à compléter.",
                  "Retrouver les changements dans l’historique RH.",
                ]}
                steps={[
                  {title:"Définir le périmètre", description:"Ouvrez Périmètre d’analyse, recherchez par nom ou matricule et affinez par statut, site, service ou contrat. Réinitialiser revient à l’effectif de l’organisation."},
                  {title:"Lire les indicateurs", description:"L’effectif total compte les fiches du périmètre. Les actifs incluent la pré-intégration et la période d’essai. Départs regroupe les préavis, sorties et archives."},
                  {title:"Ouvrir une fiche", description:"Depuis le Registre, cliquez sur une ligne ou une carte. Le menu de la fiche propose les opérations autorisées. Les filtres de colonne affinent le tableau."},
                  {title:"Créer ou modifier", description:"Ouvrez Nouveau collaborateur ou Modifier, renseignez les champs requis et corrigez les dates signalées. Annuler permet d’abandonner un brouillon. Après enregistrement, rouvrez la fiche pour vérifier les valeurs."},
                  {title:"Analyser et contrôler", description:"Passez à Analyses pour les répartitions ou à Alertes pour traiter les fiches incomplètes. Ouvrez Historique RH pour retrouver les créations, modifications et changements de statut."},
                ]}
                analyses={[
                  {title:"Registre, Analyses et Alertes", description:"Le sélecteur change la présentation du même périmètre. Les graphiques de répartition résument les fiches retenues. Une donnée contractuelle absente se complète depuis la fiche."},
                  {title:"Droits", description:"La consultation, les écritures et l’export ont des autorisations distinctes. Si une action est indisponible, vérifiez l’organisation active et faites contrôler vos droits."},
                ]}
                recommendations={[
                  "Exemple : choisissez un site et le statut Période d’essai, comparez le KPI aux fiches correspondantes, puis ouvrez la fiche concernée.",
                  "Si la liste est vide, réinitialisez les filtres avant de conclure à une absence de fiches.",
                  "Si l’historique est indisponible, revenez au registre et réessayez avant de valider la traçabilité.",
                ]}
              /> </>} actions={<>
              <P6Button
                aria-expanded={isHistoryOpen}
                onClick={() => {
                  if (!isHistoryOpen) setSeenAuditCount(auditEvents.length);
                  setIsHistoryOpen((current) => !current);
                }}
                className="relative"
                title="Consulter l’historique RH"
              >
                <Bell className="h-3.5 w-3.5" />
                Historique RH

                {!isHistoryOpen && unseenAuditCount > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold text-white ring-2 ring-white dark:ring-slate-700">
                    {unseenAuditCount}
                  </span>
                )}
              </P6Button>
          </>} primaryAction={
              <P6Button
                variant="primary"
                onClick={() => setIsMemberFormOpen(true)}
                disabled={!capabilities.canWrite}
                disabledReason="Écriture Ressources non autorisée"
              >
                <UserPlus className="h-4 w-4" aria-hidden />
                Nouveau collaborateur
              </P6Button>
          }
        />,
        form: hasEditor && <>
          <HrMemberForm
            organizationId={data.organization.id}
            isOpen={capabilities.canWrite && isMemberFormOpen}
            onClose={() => setIsMemberFormOpen(false)}
            onCreated={handleMemberCreated}
          />
          <HrEmployeeEditForm
            employeeId={editingEmployeeId}
            initialTab={editingEmployeeTab}
            organizationId={data.organization.id}
            isOpen={capabilities.canWrite && editingEmployeeId !== null}
            onClose={closeEditForm}
            onUpdated={handleEmployeeUpdated}
          />
        </>,
        kpis: !projectedDirectory&&<section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard meaning="context"
            label="Effectif total"
            value={filteredEmployees.length}
            description="Collaborateurs correspondant au périmètre filtré."
            icon={Users}
            accent="indigo"
          />

          <MetricCard meaning="completed"
            label="Collaborateurs actifs"
            value={activeEmployees}
            description="Actifs, pré-intégrations et périodes d’essai."
            icon={UserCheck}
            accent="emerald"
          />

          <MetricCard meaning="in_progress"
            label="Périodes d’essai"
            value={probationEmployees}
            description="Suivis et échéances à anticiper."
            icon={CalendarClock}
            accent="amber"
          />

          <MetricCard meaning="volume"
            label="Départs"
            value={departures}
            description="Préavis, fiches sorties ou archivées."
            icon={UserX}
            accent="rose"
          />
        </section>,
        scope: !projectedDirectory&&<HrDirectoryFilters
              employees={data.employees}
              value={filters}
              onChange={setFilters}
              resultCount={filteredEmployees.length}
            />,
        selector: projectedDirectory ? <BusinessWorkflowNav/> : <div className="space-y-3">
          <BusinessWorkflowNav/>
          <P6WorkflowSelector label="Espace du registre Ressources" value={activeTab} onChange={setActiveTab} items={[{key:"directory",label:"Registre"},{key:"graphs",label:"Analyses"},{key:"alerts",label:"Alertes"}]}/>
        </div>,
    }}>
      {isHistoryOpen && (
        auditError
          ? <p role="alert" className="rounded-xl border border-amber-300 p-4 text-sm text-amber-800 dark:text-amber-200">Historique RH indisponible. Les événements ne peuvent pas être confirmés.</p>
          : auditPending
            ? <P6Loading label="Chargement de l’historique RH…"/>
            : <AuditHistoryPanel events={auditEvents} onClose={() => setIsHistoryOpen(false)} />
      )}
        {projectedDirectory ? <NexaFounderResourceDirectory orgId={orgId} selected={selectedResource.resource}
          onSelect={resource=>setSelectedResource({resource})} search={filters.search}
          onSearch={search=>setFilters({...filters,search})}/>
        : data.employees.length > 0 ? (
          <>




            {activeTab === "directory" ? (
              <HrDirectory
                employees={filteredEmployees}
                exportColumns={employeeExportColumns}
                totalCount={data.employees.length}
                searchControl={{value:filters.search,onChange:search=>setFilters({...filters,search})}}
                onEmployeeClick={handleEmployeeClick}
                onEdit={capabilities.canWrite ? handleEmployeeEdit : undefined}
                onArchive={capabilities.canWrite ? handleEmployeeArchive : undefined}
                onRestore={capabilities.canWrite ? handleEmployeeRestore : undefined}
              />
            ) : activeTab === "graphs" ? (
              <HrDecisionDashboard
                employees={filteredEmployees}
                totalEmployees={data.employees.length}
              />
            ) : (
              <AlertsPanel employees={filteredEmployees} onOpen={handleEmployeeClick}/>
            )}
          </>
        ) : (
          <section className="rounded-2xl border border-dashed border-indigo-300 bg-gradient-to-br from-indigo-50 via-white to-emerald-50 px-6 py-16 text-center dark:border-indigo-900 dark:from-indigo-800/25 dark:via-slate-700/85 dark:to-emerald-700/20">
            <Users className="mx-auto h-8 w-8 text-indigo-500" />

            <h2 className="mt-4 text-lg font-bold text-slate-950 dark:text-slate-100">
              Aucun membre enregistré
            </h2>

            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500 dark:text-slate-300">
              Ajoute la première fiche collaborateur pour constituer l’annuaire de cette organisation.
            </p>

            <P6Button
              variant="primary"
              onClick={() => setIsMemberFormOpen(true)}
              disabled={!capabilities.canWrite}
              disabledReason="Écriture Ressources non autorisée"
              className="mt-6"
            >
              Nouveau collaborateur
            </P6Button>
          </section>
        )}
      <HrEmployeeDrawer
        employee={selectedEmployee}
        organizationId={data.organization.id}
        isOpen={selectedEmployee !== null && !hasEditor}
        onClose={() => setSelectedEmployee(null)}
        onEdit={capabilities.canWrite ? openEmployeeEditor : undefined}
      />
    </P6PageShell>
  );
}
