"use client";

import { use, useMemo, useState, type ComponentType } from "react";
import {
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { AlertCircle, BadgeEuro, Building2, CalendarCheck2, CalendarDays, Clock3, Database, FileSignature, MapPin, Network, Plus, ShieldCheck, Users, UsersRound, Workflow } from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import PageTutorial from "@/components/ui/PageTutorial";
import {ResourceKpiCard} from '@/components/hr/ResourceKpiCard';
import {ResourceReferenceEditor} from '@/components/hr/ResourceReferenceEditor';
import {referenceOptionLabel} from '@/lib/p6-ui/referenceOptionLabel';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {resourceReferenceFields,resourceReferenceGroupLabels,resourceReferenceImpactLabels} from '@/lib/hr/resourceReferences';
import {ResourceDataTable} from '@/components/hr/ResourceDataTable';
import {useResourceCapabilities} from '@/components/hr/ResourceCapabilities';
import {P6Button,P6FilterBar,P6PropertyGrid,P6SemanticBadge,P6ActionMenu,P6PageHeader,P6PageShell} from '@/components/p6/P6Primitives';
import {BusinessWorkflowNav} from '@/components/layout/BusinessLocalNav';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
import {ResourceProcessCatalog} from '@/components/hr/ResourceProcessCatalog';
import {resourceProcessCatalog} from '@/lib/hr/resourceProcesses';
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();
const architectureContext={architecture_view:'mapping',architecture_search:'',architecture_category:'all',architecture_status:'all',architecture_group:'all',architecture_impact:'all'};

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

  absence_manager_approval_required: boolean | null;
  absence_hr_approval_optional: boolean | null;

  project_time_manager_approval_required: boolean | null;
  project_time_hr_approval_required: boolean | null;

  probation_review_automation_enabled: boolean | null;
  annual_review_automation_enabled: boolean | null;
  professional_review_automation_enabled: boolean | null;
};

type ReferenceItem = {
  [key:string]:unknown;
  id: string;
  code: string;
  name: string;
  is_active?: boolean | null;
};

type ArchitectureData = {
  organization: Organization;
  settings: HrSettings | null;

  sites: ReferenceItem[];
  departments: ReferenceItem[];
  jobFamilies: ReferenceItem[];
  jobs: ReferenceItem[];
  functions: ReferenceItem[];
  contractTypes: ReferenceItem[];
  workSchedules: ReferenceItem[];
  absenceTypes: ReferenceItem[];
  holidayCalendars: ReferenceItem[];
  holidays:ReferenceItem[];
  chargeProfiles:ReferenceItem[];
};

type ArchitectureTab =
  | "mapping"
  | "references"
  | "workflows";

type DirectoryView =
  | "cards"
  | "table";

type Accent =
  | "indigo"
  | "emerald"
  | "violet"
  | "amber"
  | "rose"
  | "sky";

type ReferenceStatusFilter =
  | "all"
  | "active"
  | "inactive";

type ReferenceGroupFilter =
  | "all"
  | "structure"
  | "jobs"
  | "contracts"
  | "time"
  | "absences";

type ReferenceImpactFilter =
  | "all"
  | "employee"
  | "capacity"
  | "project"
  | "audit";

type ReferenceCategory = {
  id: string;
  tableName: string;
  title: string;
  shortTitle: string;
  description: string;
  businessUse: string;
  group: ReferenceGroupFilter;
  impacts: ReferenceImpactFilter[];
  items: ReferenceItem[];
  icon: ComponentType<{
    className?: string;
    strokeWidth?: number;
  }>;
  accent: Accent;
};

type ExportRow = {
  category: string;
  code: string;
  name: string;
  status: string;
};

type ReferenceFormState = {
  categoryId: string;
  code: string;
  name: string;
};




const initialReferenceForm: ReferenceFormState = {
  categoryId: "sites",
  code: "",
  name: "",
};

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function normalizeCode(value: string) {
  return value
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_")
    .replace(/[^A-Z0-9_-]/g, "");
}

function formatNumber(
  value: number | null | undefined,
) {
  if (
    value === null ||
    value === undefined
  ) {
    return "—";
  }

  return new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 2,
  }).format(value);
}

function getActiveCount(items: ReferenceItem[]) {
  return items.filter(
    (item) => item.is_active !== false,
  ).length;
}

function getReferenceStatus(item: ReferenceItem) {
  if(typeof item.holiday_date==='string')return 'Exception datée';
  return item.is_active === false
    ? "Inactif"
    : "Actif";
}


function MetricCard(props:Parameters<typeof ResourceKpiCard>[0]) { return <ResourceKpiCard {...props}/>; }


function ScopePanel({searchValue,onSearchChange,selectedCategory,onCategoryChange,statusFilter,onStatusFilterChange,groupFilter,onGroupFilterChange,impactFilter,onImpactFilterChange,categories,resultCount,totalCount}:{searchValue:string;onSearchChange:(value:string)=>void;selectedCategory:string;onCategoryChange:(value:string)=>void;statusFilter:ReferenceStatusFilter;onStatusFilterChange:(value:ReferenceStatusFilter)=>void;groupFilter:ReferenceGroupFilter;onGroupFilterChange:(value:ReferenceGroupFilter)=>void;impactFilter:ReferenceImpactFilter;onImpactFilterChange:(value:ReferenceImpactFilter)=>void;categories:ReferenceCategory[];resultCount:number;totalCount:number}){
 return <P6FilterBar search={searchValue} onSearch={onSearchChange} resultCount={resultCount} totalCount={totalCount} active={Boolean(searchValue||selectedCategory!=='all'||statusFilter!=='all'||groupFilter!=='all'||impactFilter!=='all')} onReset={()=>{onSearchChange("");onCategoryChange("all");onStatusFilterChange("all");onGroupFilterChange("all");onImpactFilterChange("all");}}>
  <label className="text-xs">Catégorie<select aria-label="Catégorie de référentiel" className={goldenDatasetSelectClassName} value={selectedCategory} onChange={e=>onCategoryChange(e.target.value)}><option value="all">Toutes</option>{categories.map(category=><option key={category.id} value={category.id}>{category.title}</option>)}</select></label>
  <label className="text-xs">Statut<select aria-label="Statut de référentiel" className={goldenDatasetSelectClassName} value={statusFilter} onChange={e=>onStatusFilterChange(e.target.value as ReferenceStatusFilter)}><option value="all">Tous</option><option value="active">Actif</option><option value="inactive">Inactif</option></select></label>
  <label className="text-xs">Famille<select aria-label="Famille de référentiel" className={goldenDatasetSelectClassName} value={groupFilter} onChange={e=>onGroupFilterChange(e.target.value as ReferenceGroupFilter)}>{Object.entries(resourceReferenceGroupLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
  <label className="text-xs">Usage<select aria-label="Usage du référentiel" className={goldenDatasetSelectClassName} value={impactFilter} onChange={e=>onImpactFilterChange(e.target.value as ReferenceImpactFilter)}>{Object.entries(resourceReferenceImpactLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
 </P6FilterBar>;
}




function ReferenceTable({rows,references,onEdit}:{references:ReferenceCategory[];rows:Array<{category:ReferenceCategory;item:ReferenceItem}>;onEdit:(row:{category:ReferenceCategory;item:ReferenceItem})=>void}){
 const data=rows.map(row=>({...row,id:row.category.id+":"+row.item.id}));
 const tables=[...new Set(rows.map(row=>row.category.tableName))];
 const fields=tables.length===1?(resourceReferenceFields[tables[0]]??[]).filter(field=>!['code','name','is_active'].includes(field.key)):[];
 return <ResourceDataTable label="Référentiels RH" rows={data} contextKey="rh-architecture-items" columns={[
 {key:"category",label:"Catégorie",value:row=>row.category.title,filter:{kind:"text"}},
 {key:"code",label:"Code / date",value:row=>row.item.code,render:row=>typeof row.item.holiday_date==='string'?formatP6Date(row.item.holiday_date):row.item.code},
 {key:"name",label:"Nom",value:row=>row.item.name},
 {key:"status",label:"Statut",value:row=>getReferenceStatus(row.item),render:row=><P6SemanticBadge label={getReferenceStatus(row.item)}/>},
 {key:"group",label:"Famille",value:row=>resourceReferenceGroupLabels[row.category.group],secondary:true},
 {key:"use",label:"Usage métier",value:row=>row.category.businessUse,secondary:true},
 ...fields.map((field,index)=>({key:field.key,label:field.label,secondary:index>2,filter:field.kind==='date'?{kind:'date' as const}:undefined,render:field.kind==='date'?(row:(typeof data)[number])=>formatP6Date(typeof row.item[field.key]==='string'?String(row.item[field.key]):null):undefined,value:(row:(typeof data)[number])=>{const value=row.item[field.key];if(field.kind==='relation'){if(value==null||value==='')return null;const reference=references.find(category=>category.tableName===field.table)?.items.find(item=>item.id===value);return reference?referenceOptionLabel(reference):'Référence non accessible';}return typeof value==='boolean'?value?'Oui':'Non':typeof value==='number'?value:typeof value==='string'?(field.options?.find(([key])=>key===value)?.[1]??value):null;}}))
 ]} onSelect={onEdit} actions={row=><P6ActionMenu label={row.item.name} onView={()=>onEdit(row)}/>} renderCard={row=><article className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700"><p className="text-xs text-slate-500">{row.category.title} · {typeof row.item.holiday_date==='string'?formatP6Date(row.item.holiday_date):row.item.code}</p><h3 className="text-sm font-semibold">{row.item.name}</h3><P6SemanticBadge label={getReferenceStatus(row.item)}/><p className="text-xs text-slate-600 dark:text-slate-300">{row.category.businessUse}</p><P6Button onClick={()=>onEdit(row)}>Ouvrir la fiche</P6Button></article>}/>;
}

function ReferenceDenseBoard({categories,references,onEdit}:{categories:ReferenceCategory[];references:ReferenceCategory[];onEdit:(row:{category:ReferenceCategory;item:ReferenceItem})=>void}) {return <ReferenceTable rows={categories.flatMap(category=>category.items.map(item=>({category,item})))} references={references} onEdit={onEdit}/>;}



function ReferenceCreatePanel({categoryId,onCategoryChange,categories,organizationId,onClose,onCreated}:{categoryId:string;onCategoryChange:(id:string)=>void;categories:ReferenceCategory[];organizationId:string;onClose:()=>void;onCreated:()=>void|Promise<void>}){
 const category=categories.find(item=>item.id===categoryId)??categories[0];
 if(!category)return null;
 return <ResourceReferenceEditor key={category.tableName} organizationId={organizationId} table={category.tableName} label={category.title} controls={canChangeContext=><P6WorkflowSelector label="Catégorie de référentiel" value={category.id} onChange={id=>{if(id!==category.id)void canChangeContext().then(allowed=>{if(allowed)onCategoryChange(id);});}} items={categories.map(item=>({key:item.id,label:item.title}))}/>} onClose={onClose} onSaved={async()=>{await onCreated();}}/>;
}

async function resolveOrganization(slugOrId: string): Promise<Organization> {
  const query = (
    supabase.from("organizations" as never) as any
  ).select("id, name, slug");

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

async function fetchReferenceItems(
  tableName: string,
  organizationId: string,
): Promise<ReferenceItem[]> {
  const rows = await resourcePagedCollection<Record<string, unknown>>(
    (from, to) => supabase.from(tableName as never)
      .select("*", { count: "exact" })
      .eq("organization_id", organizationId)
      .order("name")
      .order("id")
      .range(from, to),
    row => String(row.id ?? ""),
  );
  return rows.map(item => ({
    ...item,
    code: String(item.code ?? item.holiday_date ?? ""),
    name: String(item.name ?? ""),
  })) as ReferenceItem[];
}

async function loadArchitectureData(
  slugOrId: string,
): Promise<ArchitectureData> {
  const organization = await resolveOrganization(slugOrId);

  const [
    settingsResult,
    sites,
    departments,
    jobFamilies,
    jobs,
    functions,
    contractTypes,
    workSchedules,
    absenceTypes,
    holidayCalendars,
    holidays,
    chargeProfiles,
  ] = await Promise.all([
    (
      supabase.from("hr_settings" as never) as any
    )
      .select("*")
      .eq("organization_id", organization.id)
      .maybeSingle(),

    fetchReferenceItems("hr_sites", organization.id),
    fetchReferenceItems("hr_departments", organization.id),
    fetchReferenceItems("hr_job_families", organization.id),
    fetchReferenceItems("hr_jobs", organization.id),
    fetchReferenceItems("hr_functions", organization.id),
    fetchReferenceItems("hr_contract_types", organization.id),
    fetchReferenceItems("hr_work_schedules", organization.id),
    fetchReferenceItems("hr_absence_types", organization.id),
    fetchReferenceItems("hr_holiday_calendars", organization.id),
    fetchReferenceItems("hr_holidays",organization.id),
    fetchReferenceItems("hr_employer_charge_profiles",organization.id),
  ]);

  if (settingsResult.error) {
    throw new Error(
      `Impossible de charger les paramètres RH : ${settingsResult.error.message}`,
    );
  }

  return {
    organization,
    settings: (settingsResult.data as HrSettings | null) ?? null,
    sites,
    departments,
    jobFamilies,
    jobs,
    functions,
    contractTypes,
    workSchedules,
    absenceTypes,
    holidayCalendars,
    holidays,
    chargeProfiles,
  };
}

export default function HrArchitecturePage({
  params,
}: {
  params: Promise<PageParams>;
}) {
  const { orgId } = use(params);
  const queryClient = useQueryClient();

  const capabilities=useResourceCapabilities();
  const [context,setContext]=useWorkspaceQuery(architectureContext);
  const activeTab:ArchitectureTab=['mapping','references','workflows'].includes(context.architecture_view)?context.architecture_view as ArchitectureTab:'mapping';
  const searchValue=context.architecture_search,selectedCategory=context.architecture_category;
  const statusFilter=context.architecture_status as ReferenceStatusFilter,groupFilter=context.architecture_group as ReferenceGroupFilter,impactFilter=context.architecture_impact as ReferenceImpactFilter;
  const setActiveTab=(value:ArchitectureTab)=>setContext({architecture_view:value});
  const setSearchValue=(value:string)=>setContext({architecture_search:value});
  const setSelectedCategory=(value:string)=>setContext({architecture_category:value});
  const setStatusFilter=(value:ReferenceStatusFilter)=>setContext({architecture_status:value});
  const setGroupFilter=(value:ReferenceGroupFilter)=>setContext({architecture_group:value});
  const setImpactFilter=(value:ReferenceImpactFilter)=>setContext({architecture_impact:value});

  const [
    isReferenceFormOpen,
    setIsReferenceFormOpen,
  ] = useState(false);
  const [referenceCategoryId,setReferenceCategoryId]=useState('sites');
  const [editingReference,setEditingReference]=useState<{category:ReferenceCategory;item:ReferenceItem}|null>(null);


  const {
    data,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["hr-architecture", orgId],
    queryFn: () => loadArchitectureData(orgId),
    enabled: Boolean(orgId),
  });

  const referenceCategories = useMemo<ReferenceCategory[]>(() => {
    if (!data) {
      return [];
    }

    return [
      {
        id: "sites",
        tableName: "hr_sites",
        title: "Sites",
        shortTitle: "Sites",
        description: "Sièges, agences et implantations.",
        businessUse:
          "Utilisé pour rattacher les collaborateurs, filtrer l’annuaire, segmenter les absences et piloter la capacité par localisation.",
        group: "structure",
        impacts: ["employee", "capacity", "project", "audit"],
        items: data.sites,
        icon: MapPin,
        accent: "indigo",
      },
      {
        id: "departments",
        tableName: "hr_departments",
        title: "Départements",
        shortTitle: "Services",
        description: "Services et unités de l’organisation.",
        businessUse:
          "Structure les équipes, managers, charges, budgets, droits de validation et reporting RH.",
        group: "structure",
        impacts: ["employee", "capacity", "project", "audit"],
        items: data.departments,
        icon: Network,
        accent: "emerald",
      },
      {
        id: "job-families",
        tableName: "hr_job_families",
        title: "Familles de métiers",
        shortTitle: "Familles",
        description: "Classification générale des métiers.",
        businessUse:
          "Prépare l’analyse compétences, staffing, filières de progression et cohérence des fiches de poste.",
        group: "jobs",
        impacts: ["employee", "capacity", "project"],
        items: data.jobFamilies,
        icon: UsersRound,
        accent: "violet",
      },
      {
        id: "jobs",
        tableName: "hr_jobs",
        title: "Métiers",
        shortTitle: "Métiers",
        description: "Métiers opérationnels disponibles.",
        businessUse:
          "Relie les collaborateurs aux besoins projets, aux compétences attendues et aux profils de staffing.",
        group: "jobs",
        impacts: ["employee", "capacity", "project"],
        items: data.jobs,
        icon: Users,
        accent: "amber",
      },
      {
        id: "functions",
        tableName: "hr_functions",
        title: "Fonctions",
        shortTitle: "Fonctions",
        description: "Fonctions et responsabilités.",
        businessUse:
          "Précise le rôle opérationnel, la séniorité, le positionnement dans l’organisation et les responsabilités.",
        group: "jobs",
        impacts: ["employee", "capacity", "project"],
        items: data.functions,
        icon: Building2,
        accent: "sky",
      },
      {
        id: "contract-types",
        tableName: "hr_contract_types",
        title: "Types de contrat",
        shortTitle: "Contrats",
        description: "Contrats salariés et externes.",
        businessUse:
          "Pilote le statut, les règles d’essai, les préavis, les coûts et les droits liés au collaborateur.",
        group: "contracts",
        impacts: ["employee", "capacity", "audit"],
        items: data.contractTypes,
        icon: FileSignature,
        accent: "violet",
      },
      {
        id: "work-schedules",
        tableName: "hr_work_schedules",
        title: "Rythmes de travail",
        shortTitle: "Rythmes",
        description: "Horaires, temps partiels et forfaits.",
        businessUse:
          "Alimente les calculs de capacité, absences, charge disponible, coûts journaliers et staffing.",
        group: "time",
        impacts: ["employee", "capacity", "project", "audit"],
        items: data.workSchedules,
        icon: Clock3,
        accent: "emerald",
      },
      {
        id: "absence-types",
        tableName: "hr_absence_types",
        title: "Types d’absence",
        shortTitle: "Absences",
        description: "Congés, RTT et indisponibilités.",
        businessUse:
          "Détermine les règles d’absence, impacts capacité, validations, soldes et historique RH.",
        group: "absences",
        impacts: ["employee", "capacity", "audit"],
        items: data.absenceTypes,
        icon: CalendarDays,
        accent: "amber",
      },
      {
        id: "holiday-calendars",
        tableName: "hr_holiday_calendars",
        title: "Calendriers",
        shortTitle: "Calendriers",
        description: "Calendriers et jours fériés.",
        businessUse:
          "Neutralise les jours non travaillés et sécurise les calculs de capacité par pays ou site.",
        group: "absences",
        impacts: ["employee", "capacity", "audit"],
        items: data.holidayCalendars,
        icon: CalendarCheck2,
        accent: "rose",
      },
      {id:'calendar-exceptions',tableName:'hr_holidays',title:'Exceptions calendaires',shortTitle:'Exceptions',description:'Jours et horaires exceptionnels datés.',businessUse:'Exceptions du calendrier applicable, sans déduction implicite d’un pays ou d’un jour férié.',group:'time',impacts:['capacity','project','audit'],items:data.holidays,icon:CalendarDays,accent:'sky'},
      {id:'charge-profiles',tableName:'hr_employer_charge_profiles',title:'Profils de charges',shortTitle:'Charges',description:'Sources de taux de charges.',businessUse:'Coûts de production datés pour les acteurs habilités de RH, Projet, Commerce et Finance ; salaires personnels protégés.',group:'contracts',impacts:['employee','project','audit'],items:data.chargeProfiles,icon:BadgeEuro,accent:'sky'},
    ];
  }, [data]);

  const filteredCategories = useMemo(() => {
    const search = searchValue.trim().toLowerCase();

    return referenceCategories
      .filter((category) =>
        selectedCategory === "all"
          ? true
          : category.id === selectedCategory,
      )
      .filter((category) =>
        groupFilter === "all"
          ? true
          : category.group === groupFilter,
      )
      .filter((category) =>
        impactFilter === "all"
          ? true
          : category.impacts.includes(impactFilter),
      )
      .map((category) => ({
        ...category,
        items: category.items.filter((item) => {
          const matchesSearch =
            search.length === 0 ||
            [
              category.title,
              category.description,
              category.businessUse,
              item.name,
              item.code,
            ]
              .join(" ")
              .toLowerCase()
              .includes(search);

          const matchesStatus =
            statusFilter === "all" ||
            (statusFilter === "active" &&
              item.is_active !== false) ||
            (statusFilter === "inactive" &&
              item.is_active === false);

          return matchesSearch && matchesStatus;
        }),
      }))
      .filter((category) => category.items.length > 0||(!search&&statusFilter==='all'));
  }, [
    referenceCategories,
    searchValue,
    selectedCategory,
    statusFilter,
    groupFilter,
    impactFilter,
  ]);

  const flatReferenceRows = useMemo(
    () =>
      filteredCategories.flatMap((category) =>
        category.items.map((item) => ({
          category,
          item,
        })),
      ),
    [filteredCategories],
  );

  const exportRows = useMemo<ExportRow[]>(
    () =>
      referenceCategories.flatMap((category) =>
        category.items.map((item) => ({
          category: category.title,
          code: item.code,
          name: item.name,
          status: getReferenceStatus(item),
        })),
      ),
    [referenceCategories],
  );

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Architecture RH"
          subtitle="Chargement des référentiels de l’organisation."
          flush
        />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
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
          title="Architecture RH"
          subtitle="Configuration structurelle du domaine Ressources humaines."
          flush
        />

        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 dark:border-red-900/60 dark:bg-red-950/30">
          <p className="text-sm font-bold text-red-700 dark:text-red-300">
            {error instanceof Error
              ? error.message
              : "Une erreur inconnue est survenue."}
          </p>
        </div>
      </div>
    );
  }

  const settings = data.settings;

  const totalReferenceCount = exportRows.length;

  const activeReferenceCount = exportRows.filter(
    (row) => row.status === "Actif",
  ).length;

  const inactiveReferenceCount = exportRows.filter(
    (row) => row.status === "Inactif",
  ).length;

  const structureCount =
    getActiveCount(data.sites) +
    getActiveCount(data.departments);

  const jobCount =
    getActiveCount(data.jobFamilies) +
    getActiveCount(data.jobs) +
    getActiveCount(data.functions);

  const workflows = resourceProcessCatalog;

  const showCreateForm = capabilities.canWrite && isReferenceFormOpen;
  return (
    <P6PageShell composition={{
        header: <P6PageHeader
          title="Architecture RH"
          subtitle={`Référentiels, capacités et processus structurants de ${data.organization.name}.`}
          helpAction={<> <PageTutorial compact
          title="Configurer et contrôler le socle RH"
          description="Cette page rassemble les référentiels réellement enregistrés dans Supabase, les paramètres de capacité et les circuits de validation utilisés par les autres modules RH."
          objectives={[
            "Structurer les sites, départements, métiers, fonctions et contrats.",
            "Définir les bases horaires utilisées dans Ressources, Absences, Staffing et Performance.",
            "Contrôler les référentiels proposés dans les fiches collaborateurs.",
            "Visualiser les workflows RH sous forme de processus auditables.",
          ]}
          steps={[
            {
              title: "Contrôler les indicateurs",
              description:
                "Vérifie les volumes actifs, inactifs et les paramètres de capacité.",
            },
            {
              title: "Définir le périmètre",
              description:
                "Utilise recherche, catégorie, famille, usage et statut dans le bloc Périmètre d’analyse.",
            },
            {
              title: "Analyser la cartographie",
              description:
                "Consulte les référentiels sous forme de cartes ou tableau.",
            },
            {
              title: "Créer un référentiel",
              description:
                "Le bouton Nouveau référentiel alimente directement la table RH ciblée.",
            },
            {
              title: "Auditer les workflows",
              description:
                "Les workflows explicitent les validations, conditions et traces à conserver.",
            },
          ]}
          analyses={[
            {
              title: "Complétude structurelle",
              description:
                "Contrôle que les référentiels nécessaires aux fiches collaborateurs sont disponibles.",
            },
            {
              title: "Capacité théorique",
              description:
                "Vérifie les valeurs utilisées par le staffing, les temps et les coûts.",
            },
            {
              title: "Traçabilité ISO",
              description:
                "Identifie les documents, validations et décisions nécessaires à l’audit.",
            },
          ]}
          recommendations={[
            "Stabiliser les référentiels avant un import massif de collaborateurs.",
            "Éviter les doublons dans les métiers, fonctions, services et contrats.",
            "Vérifier les horaires et calendriers avant d’activer le staffing.",
            "Conserver une trace des validations pour les audits ISO 9001.",
          ]}
        /> </>} primaryAction={
           <P6Button
             variant="primary"
             disabled={!capabilities.canWrite}
             disabledReason="Écriture Ressources non autorisée."
             onClick={() => setIsReferenceFormOpen(true)}
           >
             <Plus className="h-3.5 w-3.5" aria-hidden/>
             Nouveau référentiel
           </P6Button>
         }
        />,
        form: (showCreateForm || editingReference) && <>
          {showCreateForm && (
            <ReferenceCreatePanel
              categoryId={referenceCategoryId}
              onCategoryChange={setReferenceCategoryId}
              categories={referenceCategories}
              organizationId={data.organization.id}
              onClose={() => setIsReferenceFormOpen(false)}
              onCreated={async () => {
                await queryClient.invalidateQueries({ queryKey: ["hr-architecture", orgId] });
              }}
            />
          )}
          {editingReference && (
            <ResourceReferenceEditor
              key={editingReference.category.tableName + ':' + editingReference.item.id}
              organizationId={data.organization.id}
              table={editingReference.category.tableName}
              label={editingReference.category.title}
              row={editingReference.item}
              onClose={() => setEditingReference(null)}
              onSaved={async () => {
                await queryClient.invalidateQueries({ queryKey: ["hr-architecture", orgId] });
              }}
            />
          )}
        </>,
        kpis: <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard meaning="context"
            label="Référentiels actifs"
            value={activeReferenceCount}
            description="Éléments utilisables dans les formulaires RH."
            icon={Database}
            accent="indigo"
          />

          <MetricCard meaning="context"
            label="Structures"
            value={structureCount}
            description="Sites et départements actifs."
            icon={Network}
            accent="emerald"
          />

          <MetricCard meaning="context"
            label="Métiers & fonctions"
            value={jobCount}
            description="Familles, métiers et fonctions configurés."
            icon={UsersRound}
            accent="amber"
          />

          <MetricCard meaning="volume"
            label="Inactifs"
            value={inactiveReferenceCount}
            description="Éléments conservés mais non proposés."
            icon={AlertCircle}
            accent="rose"
          />
        </section>,
        scope: <ScopePanel
          searchValue={searchValue}
          onSearchChange={setSearchValue}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          groupFilter={groupFilter}
          onGroupFilterChange={setGroupFilter}
          impactFilter={impactFilter}
          onImpactFilterChange={setImpactFilter}
          categories={referenceCategories}
          resultCount={flatReferenceRows.length}
          totalCount={totalReferenceCount}
        />,
        selector: <div className="space-y-3">
          <BusinessWorkflowNav/>
          <P6WorkflowSelector label="Configuration Ressources" value={activeTab} onChange={setActiveTab} items={[{key:'mapping',label:'Cartographie'},{key:'references',label:'Référentiels'},{key:'workflows',label:'Processus documentés'}]}/>
        </div>,
    }}>
        {activeTab==="mapping"&&<ResourceDataTable label="Cartographie des référentiels" contextKey="rh-architecture-map" rows={filteredCategories} columns={[
 {key:"category",label:"Catégorie",value:row=>row.title},
 {key:"active",label:"Actifs / datés",value:row=>getActiveCount(row.items)},
 {key:"total",label:"Total",value:row=>row.items.length},
 {key:"group",label:"Famille",value:row=>resourceReferenceGroupLabels[row.group]},
 {key:"use",label:"Usage métier",value:row=>row.businessUse},
 {key:"impact",label:"Consommateurs",value:row=>row.impacts.map(impact=>resourceReferenceImpactLabels[impact]).join(", "),secondary:true}
 ]} actions={row=><P6ActionMenu label={row.title} onView={()=>setContext({architecture_view:"references",architecture_category:row.id})}/>}
 renderCard={row=><article className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700"><h3 className="text-sm font-semibold">{row.title}</h3><p className="text-xs">{getActiveCount(row.items)} actifs / {row.items.length} éléments</p><p className="text-xs text-slate-600 dark:text-slate-300">{row.businessUse}</p><P6Button onClick={()=>setContext({architecture_view:"references",architecture_category:row.id})}>Consulter</P6Button></article>}/>}

        {activeTab === "references" && (
          <div className="space-y-5">
            <P6PropertyGrid items={[{label:'Référence hebdomadaire d’organisation',value:settings?.default_weekly_hours==null?'Non renseignée':formatNumber(settings.default_weekly_hours)+' h'},{label:'Référence annuelle d’organisation',value:settings?.default_annual_working_days==null?'Non renseignée':formatNumber(settings.default_annual_working_days)+' j'},{label:'Devise de référence',value:settings?.default_currency??'Non renseignée'},{label:'Pays de référence',value:settings?.default_country_code??'Non renseigné'}]}/>

            <ReferenceDenseBoard categories={filteredCategories} references={referenceCategories} onEdit={setEditingReference}/>
          </div>
        )}

        {activeTab === "workflows" && (
          <div className="space-y-5">
            <section className="grid gap-4 md:grid-cols-3">
              <MetricCard meaning="context"
                label="Workflows RH"
                value={workflows.length}
                description="Processus métier représentés sous forme flowchart."
                icon={Workflow}
                accent="indigo"
              />

              <MetricCard meaning="volume"
                label="Documentation"
                value="Processus"
                description="Schémas documentaires. Les validations effectives restent dans les workflows et l’audit serveur."
                icon={ShieldCheck}
                accent="emerald"
              />

              <MetricCard meaning="context"
                label="Intermodules"
                value="RH + Projet"
                description="Liens capacité, temps, performance et staffing."
                icon={Network}
                accent="amber"
              />
            </section>

            <ResourceProcessCatalog orgId={orgId}/>
          </div>
        )}
    </P6PageShell>
  );
}
