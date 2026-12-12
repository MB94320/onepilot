'use client';
import dynamic from 'next/dynamic';
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {assertResourceCollectionComplete} from '@/lib/hr/resourceCollection';
import {missingResourceColumn} from '@/lib/hr/resourceSourceCompatibility';
import {resourceSourceUnavailable} from '@/lib/hr/resourceSourceAvailability';
import {ResourceKpiCard} from './ResourceKpiCard';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {ResourceChartCard} from './ResourceChartCard';
import type {P6ChartExportConfig} from '@/components/p6/P6ChartCard';
import {useResourceCapabilities} from './ResourceCapabilities';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {nexaFounderScope} from '@/lib/hr/nexaFounderRecords';
import {NexaFounderSkillsAssessment} from './NexaFounderRecordViews';
import {ResourceSkillDecision} from './ResourceSkillDecision';
import {ResourceSkillLibraryWorkspace} from './ResourceSkillLibraryWorkspace';
import {ResourceSkillRadarPanel} from './ResourceSkillRadarPanel';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {resourceSkillCatalogStatus,resourceSkillRepresentedChapterCount} from '@/lib/hr/resourceSkillCatalog';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {getHrSkillsPageCopy,hrSkillCriticalityLabel} from './HrSkillsCopy';
import type {ResourceSkillNeed,ResourceSkillNeedLink} from '@/lib/hr/resourceSkillMatrixPresentation';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {ResourceHistoryAction} from './ResourceAuditPanel';
import {resourceSkillLevel,resourceSkillGap,resourceSkillValidation} from '@/lib/hr/resourceSkills';
import {resourceReviewMetrics,resourceTalentAlerts} from '@/lib/hr/resourceTalentMetrics';
import {resourceReviewMeasures} from '@/lib/hr/resourceReviewMeasures';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {P6Button,P6SemanticBadge,P6FilterBar,P6ActionMenu,P6PageShell,P6PageHeader,P6EmptyState} from '@/components/p6/P6Primitives';
import {goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';

import { Fragment, use, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BarChart3, Bell, BookOpen, BriefcaseBusiness, CalendarClock, CheckCircle2, Clock3, Gauge, GraduationCap, ListChecks, Plus, Target, TrendingUp, Users } from "lucide-react";
import {Bar,BarChart,CartesianGrid,Legend,Line,LineChart,ResponsiveContainer} from 'recharts';
import {P6ChartTooltip as Tooltip,P6ChartXAxis as XAxis,P6ChartYAxis as YAxis} from '@/components/p6/P6ChartFormatting';
import {BusinessWorkflowNav} from "@/components/layout/BusinessLocalNav";
import PageTutorial from "@/components/ui/PageTutorial";
import { createClient } from "@/lib/supabase/client";
import HrReviewForm from "@/components/hr/HrReviewForm";
import HrOnboardingPage from './HrOnboardingPage';
import HrTimeActivitiesPage from './HrTimeActivitiesPage';
import {ResourceOperationalRegister} from './ResourceOperationalRegister';

import { HrActionMenu } from "@/components/hr/HrReferenceUi";

const supabase = createClient();

type PageParams = { orgId: string };
type HrTalentModuleKey = "time" | "skills" | "onboarding" | "reviews";
type TabKey = "assessments" | "main" | "graphs" | "library" | "alerts" | "history";
type Accent = "indigo" | "emerald" | "amber" | "rose" | "sky" | "slate";

type Organization = { id: string; name?: string | null; slug?: string | null };
type Employee = {
  id: string;
  full_name?: string | null;
  employee_number?: string | null;
  email?: string | null;
  professional_email?: string | null;
  status?: string | null;
  manager_employee_id?: string | null;
  manager_name?: string | null;
  site_name?: string | null;
  department_name?: string | null;
  job_name?: string | null;
  job_id?: string | null;
  function_name?: string | null;
  site_free_text?: string | null;
  department_free_text?: string | null;
  job_free_text?: string | null;
  function_free_text?: string | null;
  loaded_hourly_cost?: number | null;
  hourly_cost?: number | null;
};

type SkillCatalogItem = {
  id: string;
  code?: string | null;
  name: string;
  family?: string | null;
  category?: string | null;
  description?: string | null;
  criticality?: string | null;
  level_expectations?: Record<string, string> | null;
  chapter_code?: string | null;
  subchapter_code?: string | null;
  level_evidence?: Record<string, string> | null;
  is_active?: boolean | null;
  archived_at?:string|null;
  updated_at?:string|null;
};

type AnyRow = Record<string, any>;
type ModuleData = {
  organization: Organization;
  employees: Employee[];
  rows: AnyRow[];
  catalog: SkillCatalogItem[];
  cycles: AnyRow[];
  needs:ResourceSkillNeed[];
  needSkills:ResourceSkillNeedLink[];
  canonicalRequirementsAvailable:boolean;
};

type FilterValue = {
  search: string;
  status: string;
  resource: string;
  department: string;
  module: string;
  submodule: string;
  level: string;
  need: string;
  period: string;
  activity: string;
};

const emptyFilters: FilterValue = {
  search: "",
  status: "all",
  resource: "all",
  department: "all",
  module: "all",
  submodule: "all",
  level: "all",
  need: "all",
  period: "all",
  activity: "all",
};
const talentWorkspaceDefaults={...emptyFilters,tab:'main',library_view:'resource',library_skill:'',library_origin:'',skill_resource:'',skill_scope:'applicable',skill_project:'all',skill_page:'0',library_search:''};
const skillsWorkspaceDefaults={...talentWorkspaceDefaults,tab:'library'};
const skillLibraryViews=['resource','matrix','versatility','catalog'] as const;

const ResourceSkillsMap=dynamic(()=>import('./ResourceSkillsMap').then(module=>module.ResourceSkillsMap));
const selectClassName = goldenDatasetSelectClassName;

const levelShortLabels = ["N0", "N1", "N2", "N3", "N4"];
const chartPalette = ["#6366f1", "#10b981", "#f59e0b", "#f43f5e", "#0ea5e9"];

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function clampLevel(value: unknown) {
  return resourceSkillLevel(value)??NaN;
}
const levelText=(value:unknown)=>resourceSkillLevel(value)??'Non renseigné';
const skillValidated=(row:AnyRow)=>resourceSkillValidation(row).validated;

function formatDate(value?: string | null) {
  if (!value) return "Non renseigné";
  try {
    return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value));
  } catch {
    return value;
  }
}

function uniqueValues<T>(items: T[], resolver: (item: T) => string | null | undefined) {
  return Array.from(new Set(items.map(resolver).filter((value): value is string => Boolean(value?.trim())))).sort((a, b) =>
    a.localeCompare(b, "fr", { sensitivity: "base" }),
  );
}

function getEmployeeDepartment(row: AnyRow | Employee) {
  return row.department_free_text || row.department_name || "Non renseigné";
}

function getEmployeeJob(row: AnyRow | Employee) {
  return row.job_free_text || row.job_name || row.function_free_text || row.function_name || "Non renseigné";
}

function fullName(row: AnyRow | Employee) {
  const value = row as AnyRow;
  return value.full_name || value.employee_name || value.employee_number || "Ressource non renseignée";
}

function getConfig(moduleKey: HrTalentModuleKey) {
  if (moduleKey === "time") {
    return {
      title: "Temps & activités",
      subtitle: "Saisie, validation et pilotage des temps projet, internes, formation et écarts capacité/réel.",
      newLabel: "Nouveau temps",
      primaryTab: "Activités",
      exportFile: "rh_temps_activites",
      icon: Clock3,
      guideTitle: "Piloter les temps et activités",
      guideDescription: "Suivre le temps saisi, les validations, les écarts et la contribution aux projets sans ressaisie entre RH, staffing et finance. Les pointages alimentent les coûts, les rappels de clôture mensuelle, la capacité et le pilotage N+1.",
    };
  }

  if (moduleKey === "skills") {
    return {
      title: "Compétences",
      subtitle: "Bibliothèque, auto-évaluations, écarts, experts internes et préparation staffing/projets.",
      newLabel: "Formulaire compétences",
      primaryTab: "Ressources",
      exportFile: "rh_competences",
      icon: GraduationCap,
      guideTitle: "Piloter les compétences",
      guideDescription: "Évaluer progressivement chaque ressource par chapitre et sous-chapitre, avec attendus explicites des niveaux 0 à 4 et niveau initial historisé.\nComparer ensuite ces niveaux réels aux besoins projet pour mesurer les écarts, recommander les développements et fiabiliser le staffing sans double saisie.",
    };
  }

  if (moduleKey === "onboarding") {
    return {
      title: "Onboarding",
      subtitle: "Parcours d’intégration, checklist RH/manager/IT/qualité et validation avant archivage.",
      newLabel: "Nouveau parcours",
      primaryTab: "Parcours",
      exportFile: "rh_onboarding",
      icon: ListChecks,
      guideTitle: "Piloter les intégrations",
      guideDescription: "Sécuriser l’arrivée, les accès, les objectifs 30/60/90 jours, la checklist et la validation RH/manager. Le parcours couvre RH, IT, qualité, projet, manager, livrables, période d’essai et preuves ISO 9001.",
    };
  }

  return {
    title: "Entretiens & objectifs",
    subtitle: "Campagnes, bilan N-1, objectifs en cours, formations, validations collaborateur et manager.",
    newLabel: "Nouvel entretien",
    primaryTab: "Entretiens",
    exportFile: "rh_entretiens_objectifs",
    icon: Target,
    guideTitle: "Piloter les entretiens et objectifs",
    guideDescription: "Consolider performance, objectifs, compétences, formation et feedbacks dans une fiche annuelle unique par collaborateur. L’entretien peut être enregistré puis repris à tout moment ; le workflow trace l’envoi au manager, la validation manager, la validation RH provisoire et la clôture.",
  };
}

function labelStatus(moduleKey: HrTalentModuleKey, status?: string | null) {
  const common: Record<string, string> = {
    draft: "Brouillon",
    submitted: "Soumis",
    manager_approved: "Validé manager",
    approved: "Validé",
    rejected: "Refusé",
    active: "Actif",
    to_develop: "À développer",
    validated: "Validé",
    obsolete: "Obsolète",
    prepared: "Préparé",
    in_progress: "En cours",
    completed: "Terminé",
    delayed: "En retard",
    cancelled: "Annulé",
    not_started: "Non démarré",
    employee_input: "Saisie collaborateur",
    manager_input: "Saisie manager",
    calibration: "Calibration",
    sent_to_manager: "Envoyé au manager",
    hr_provisional: "Validé RH (provisoire)",
    open: "Ouvert",
    archived: "Archivé",
  };

  return common[String(status || "")] || status || (moduleKey === "skills" ? "À évaluer" : "Non renseigné");
}

async function resolveOrganization(slugOrId: string): Promise<Organization> {
  const query = (supabase.from("organizations" as never) as any).select("id, name, slug");
  const result = isUuid(slugOrId)
    ? await query.eq("id", slugOrId).limit(1).maybeSingle()
    : await query.eq("slug", slugOrId).limit(1).maybeSingle();

  if (result.error) throw new Error(`Impossible d’identifier l’organisation : ${result.error.message}`);
  if (!result.data?.id) throw new Error("L’organisation demandée est introuvable.");
  return result.data as Organization;
}

async function loadData(slugOrId: string, moduleKey: HrTalentModuleKey,assessmentScope='all',skillsApprovalOnly=false): Promise<ModuleData> {
  const organization = await resolveOrganization(slugOrId);

  if(moduleKey==='skills'&&skillsApprovalOnly){
    const snapshot=await supabase.rpc('p6one_hr_skills_workspace' as never,{p_organization_id:organization.id} as never);
    const projection=snapshot.data as {organizationId?:string;employees?:Employee[];catalog?:SkillCatalogItem[]}|null;
    if(snapshot.error||projection?.organizationId!==organization.id||!Array.isArray(projection.employees)||!Array.isArray(projection.catalog)){
      throw Error('Le périmètre Compétences n’est pas accessible.');
    }
    const rows=assessmentScope==='deferred'?[]:await resourcePagedCollection<AnyRow>((from,to)=>{
      let request=supabase.from('hr_employee_skills')
        .select('id,employee_id,canonical_skill_id,initial_level,self_assessed_level,current_level,target_level,validation_status,validated_at,validated_by_employee_id,valid_until,status,archived_at,updated_at,evidence',{count:'exact'})
        .eq('organization_id',organization.id);
      if(assessmentScope!=='all')request=request.eq('employee_id',assessmentScope);
      return request.order('id').range(from,to);
    },row=>String(row.id),500,150000);
    const names=new Map(projection.employees.map(person=>[person.id,person]));
    const skills=new Map(projection.catalog.map(skill=>[skill.id,skill]));
    const evaluations=rows.map(row=>{
      const skill=skills.get(row.canonical_skill_id);
      const person=names.get(row.employee_id);
      return {...row,full_name:person?.full_name??null,employee_number:person?.employee_number??null,
        skill_name:skill?.name??null,family:skill?.family??null,category:skill?.category??null,
        skill_description:skill?.description??null,criticality:skill?.criticality??null,
        gap:resourceSkillGap(row.current_level,row.target_level)};
    });
    return {organization,employees:projection.employees,catalog:projection.catalog,rows:evaluations,
      cycles:[],needs:[],needSkills:[],canonicalRequirementsAvailable:false};
  }

  const [employeeResult, catalogResult, cycleResult,needsResult,needSkillsResult] = await Promise.all([
    (supabase.from("hr_employee_overview" as never) as any)
      .select("*")
      .eq("organization_id", organization.id)
      .limit(500),
    (supabase.from("hr_skill_catalog" as never) as any)
      .select("id, code, name, family, category, description, criticality, level_expectations, chapter_code, subchapter_code, level_evidence, is_active, archived_at, updated_at")
      .eq("organization_id", organization.id)
      .order("family", { ascending: true })
      .order("category", { ascending: true })
      .order("name", { ascending: true })
      .limit(1000),
    (supabase.from("hr_review_cycles" as never) as any)
      .select("id, name, review_type, period_start, period_end, status")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })
      .limit(100),
    moduleKey==='skills'?supabase.from('project_staffing_needs').select('id,project_id,title,staffing_status,start_date,end_date').eq('organization_id',organization.id).limit(1000):Promise.resolve({data:[],error:null}),
    moduleKey==='skills'?resourcePagedCollection((from,to)=>supabase.from('project_staffing_need_skills').select('id,staffing_need_id,canonical_skill_id,required_level',{count:'exact'}).eq('organization_id',organization.id).order('id').range(from,to),row=>row.id).then(data=>({data,error:null})).catch(error=>({data:null,error})):Promise.resolve({data:[],error:null}),
  ]);

  const canonicalRequirementsAvailable = !missingResourceColumn(needSkillsResult.error,'canonical_skill_id');
  const sourceError = resourceSourceUnavailable([
    {source:'Ressources',error:employeeResult.error}, {source:'Catalogue de compétences',error:catalogResult.error},
    {source:'Campagnes d’entretien',error:cycleResult.error}, {source:'Besoins de staffing',error:needsResult.error},
    {source:'Liens de compétences des besoins',error:canonicalRequirementsAvailable ? needSkillsResult.error : null},
  ]);
  if (sourceError) throw sourceError;
  assertResourceCollectionComplete(employeeResult.data,500);
  assertResourceCollectionComplete(catalogResult.data,1000);
  assertResourceCollectionComplete(cycleResult.data,100);
  assertResourceCollectionComplete(needsResult.data,1000);

  const employees = (employeeResult.data ?? []) as Employee[];
  const employeesById = new Map(employees.map((employee) => [employee.id, employee]));
  const cycles = (cycleResult.data ?? []) as AnyRow[];
  const cyclesById = new Map(cycles.map((cycle) => [cycle.id, cycle]));
  const catalog = (catalogResult.data ?? []) as SkillCatalogItem[];
  const catalogById = new Map(catalog.map((skill) => [skill.id, skill]));

  let rowResult: any;

  if (moduleKey === "time") {
    rowResult = await (supabase.from("hr_time_activity_entries" as never) as any)
      .select("*")
      .eq("organization_id", organization.id)
      .order("activity_date", { ascending: false })
      .limit(500);
  } else if (moduleKey === "skills") {
    if(assessmentScope==='deferred')rowResult={data:[],error:null};
    else {
      const complete=await resourcePagedCollection<AnyRow>((from,to)=>{
        let request=supabase.from("hr_employee_skills").select("*",{count:'exact'}).eq("organization_id",organization.id);
        if(assessmentScope!=='all')request=request.eq('employee_id',assessmentScope);
        return request.order('id').range(from,to);
      },row=>String(row.id),500,150000);
      rowResult={data:complete,error:null};
    }
  } else if (moduleKey === "onboarding") {
    rowResult = await (supabase.from("hr_onboarding_plans" as never) as any)
      .select("*")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })
      .limit(500);
  } else {
    rowResult = await (supabase.from("hr_review_items" as never) as any)
      .select("*")
      .eq("organization_id", organization.id)
      .order("updated_at", { ascending: false })
      .limit(500);
  }

  if(rowResult.error)throw Error('Les données RH ne sont pas accessibles. Réessayez ou vérifiez votre autorisation.');
  if(moduleKey!=='skills')assertResourceCollectionComplete(rowResult.data,500);

  const rows = ((rowResult.data ?? []) as AnyRow[]).map((row) => {
    const employee = employeesById.get(row.employee_id);
    const manager = employeesById.get(row.manager_employee_id || employee?.manager_employee_id || "");
    const skill = row.canonical_skill_id ? catalogById.get(row.canonical_skill_id) : null;
    const cycle = row.cycle_id ? cyclesById.get(row.cycle_id) : null;
    const currentLevel = clampLevel(row.current_level ?? row.level);
    const targetLevel = resourceSkillLevel(row.target_level);

    return {
      ...row,
      full_name: employee?.full_name ?? null,
      employee_number: employee?.employee_number ?? null,
      email: employee?.professional_email || employee?.email || null,
      site_name: employee?.site_free_text || employee?.site_name || null,
      department_name: employee?.department_free_text || employee?.department_name || null,
      job_name: employee?.job_free_text || employee?.job_name || employee?.function_free_text || employee?.function_name || null,
      manager_name: manager?.full_name || employee?.manager_name || null,
      validator_name: row.validated_by_employee_id ? employeesById.get(row.validated_by_employee_id)?.full_name ?? null : null,
      skill_name: skill?.name ?? row.skill_name ?? null,
      family: skill?.family ?? row.family ?? null,
      category: skill?.category ?? row.category ?? null,
      skill_description: skill?.description ?? null,
      criticality: skill?.criticality ?? row.criticality ?? null,
      level_expectations: skill?.level_expectations ?? null,
      current_level: Number.isFinite(currentLevel)?currentLevel:null,
      target_level: targetLevel,
      gap: resourceSkillGap(currentLevel,targetLevel),
      cycle_name: cycle?.name ?? null,
      review_type: cycle?.review_type ?? null,
      period_start: cycle?.period_start ?? null,
      period_end: cycle?.period_end ?? null,
    };
  });

  return { organization, employees, rows, catalog, cycles,canonicalRequirementsAvailable,needs:needsResult.data??[],needSkills:needSkillsResult.data??[] };
}

function filterRows(moduleKey: HrTalentModuleKey, rows: AnyRow[], filters: FilterValue) {
  const search = filters.search.trim().toLowerCase();

  return rows.filter((row) => {
    const searchable = [
      fullName(row),
      row.employee_number,
      row.email,
      getEmployeeDepartment(row),
      getEmployeeJob(row),
      row.manager_name,
      row.status,
      row.skill_name,
      row.family,
      row.category,
      row.description,
      row.notes,
      row.project_context,
      row.cycle_name,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    if (search && !searchable.includes(search)) return false;
    if (filters.status==='archived' ? !row.archived_at && row.status!=='archived' : row.archived_at || (filters.status !== 'all' && row.status !== filters.status)) return false;
    if (filters.resource !== "all" && row.employee_id !== filters.resource) return false;
    if (filters.department !== "all" && getEmployeeDepartment(row) !== filters.department) return false;

    if (moduleKey === "time") {
      if (filters.activity !== "all" && row.activity_type !== filters.activity) return false;
      if (filters.period !== "all") {
        const date = row.activity_date ? new Date(row.activity_date) : null;
        const now = new Date();
        if (!date || Number.isNaN(date.getTime())) return false;
        if (filters.period === "current_month" && (date.getFullYear() !== now.getFullYear() || date.getMonth() !== now.getMonth())) return false;
        if (filters.period === "current_year" && date.getFullYear() !== now.getFullYear()) return false;
        if (filters.period === "previous_month") {
          const previous = new Date(now.getFullYear(), now.getMonth() - 1, 1);
          if (date.getFullYear() !== previous.getFullYear() || date.getMonth() !== previous.getMonth()) return false;
        }
      }
    }

    if (moduleKey === "skills") {
      if (filters.module !== "all" && row.family !== filters.module) return false;
      if (filters.submodule !== "all" && row.category !== filters.submodule) return false;
      if (filters.level !== "all" && String(clampLevel(row.current_level ?? row.level)) !== filters.level) return false;
      if (filters.need === "gap" && Number(row.gap ?? 0) <= 0) return false;
      if (filters.need === "critical" && row.criticality !== "critical") return false;
      if (filters.need === "expert" && clampLevel(row.current_level) < 3) return false;
      if (filters.need === "project_gap" && !(String(row.project_context ?? "").length > 0 && Number(row.gap ?? 0) > 0)) return false;
    } else if (filters.need === "gap") {
      if (!["submitted", "manager_approved", "to_develop", "delayed", "in_progress", "sent_to_manager", "hr_provisional", "employee_input", "manager_input", "calibration"].includes(String(row.status))) return false;
    } else if (filters.need === "critical") {
      if (!(row.risk_level === "high" || row.status === "rejected")) return false;
    }

    return true;
  });
}

function MetricCard(props:Parameters<typeof ResourceKpiCard>[0]){return <ResourceKpiCard {...props}/>;}

function Info({ label, value, accent = "slate" }: { label: string; value: ReactNode; accent?: Accent }) {
  const classes: Record<Accent, string> = {
    indigo: "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300",
    emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
    rose: "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
    sky: "bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",
    slate: "bg-slate-50 text-slate-700 dark:bg-slate-800/70 dark:text-slate-300",
  };

  return (
    <div className={`rounded-xl px-3 py-2 ${classes[accent]}`}>
      <p className="text-[10px] font-black uppercase tracking-wide opacity-70">{label}</p>
      <p className="mt-1 truncate text-xs font-bold" title={String(value ?? "")}>{value}</p>
    </div>
  );
}

function ActionMenu({
  labels,
  onView,
  onEdit,
  onArchive,
  onRestore,
  canRestore = false,
}: {
  labels: { view: string; edit: string; archive: string; restore: string };
  onView?: () => void;
  onEdit?: () => void;
  onArchive?: () => void;
  onRestore?: () => void;
  canRestore?: boolean;
}) {
  const {canWrite}=useResourceCapabilities();
  return <HrActionMenu labels={labels} onView={onView} onEdit={canWrite?onEdit:undefined} onArchive={canWrite?onArchive:undefined} onRestore={canWrite?onRestore:undefined} canRestore={canRestore} />;
}

function FiltersPanel({ moduleKey, rows, catalog, employees, value, onChange, resultCount }: { moduleKey: HrTalentModuleKey; rows: AnyRow[]; catalog: SkillCatalogItem[]; employees: Employee[]; value: FilterValue; onChange: (value: FilterValue) => void; resultCount: number }) {
  const statuses = uniqueValues(rows, (row) => row.status);
  const departments = uniqueValues(moduleKey === "skills" ? employees : rows, getEmployeeDepartment);
  const modules = uniqueValues(catalog, (skill) => skill.family);
  const submodules = uniqueValues(catalog.filter((skill) => value.module === "all" || skill.family === value.module), (skill) => skill.category);
  const activityTypes = uniqueValues(rows, (row) => row.activity_type);
  const hasFilters = Object.keys(emptyFilters).some(key=>value[key as keyof FilterValue]!==emptyFilters[key as keyof FilterValue]);

  function update<K extends keyof FilterValue>(field: K, fieldValue: FilterValue[K]) {
    const next = { ...value, [field]: fieldValue };
    if (field === "module") next.submodule = "all";
    onChange(next);
  }

  return (
    <P6FilterBar search={value.search} onSearch={search=>update("search",search)} resultCount={resultCount} totalCount={rows.length} active={hasFilters} onReset={()=>onChange(emptyFilters)}>
<select aria-label="Statut du registre RH" value={value.status} onChange={(event) => update("status", event.target.value)} className={selectClassName}>
            <option value="all">Tous les statuts</option>
            {statuses.map((status) => <option key={status} value={status}>{labelStatus(moduleKey, status)}</option>)}
          </select><select aria-label="Service du registre RH" value={value.department} onChange={(event) => update("department", event.target.value)} className={selectClassName}>
            <option value="all">Tous les services</option>
            {departments.map((department) => <option key={department} value={department}>{department}</option>)}
          </select><select aria-label="Ressource du registre RH" value={value.resource} onChange={(event) => update("resource", event.target.value)} className={selectClassName}>
            <option value="all">Toutes les ressources</option>
            {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.full_name || employee.employee_number || employee.id}</option>)}
          </select>{moduleKey === "skills" ? (
            <select aria-label="Chapitre de compétence" value={value.module} onChange={(event) => update("module", event.target.value)} className={selectClassName}>
              <option value="all">Tous les chapitres</option>
              {modules.map((module) => <option key={module} value={module}>{module}</option>)}
            </select>
          ) : (
            <select aria-label="Besoin du registre RH" value={value.need} onChange={(event) => update("need", event.target.value)} className={selectClassName}>
              <option value="all">Tous les besoins</option>
              <option value="gap">Action à traiter</option>
              <option value="critical">Risque critique</option>
            </select>
          )}{moduleKey === "skills" && (
            <>
              <select aria-label="Sous-chapitre de compétence" value={value.submodule} onChange={(event) => update("submodule", event.target.value)} className={selectClassName}>
                <option value="all">Tous les sous-chapitres</option>
                {submodules.map((submodule) => <option key={submodule} value={submodule}>{submodule}</option>)}
              </select>
              <select aria-label="Niveau de compétence" value={value.level} onChange={(event) => update("level", event.target.value)} className={selectClassName}>
                <option value="all">Tous les niveaux</option>
                <option value="0">Niveau 0</option>
                <option value="1">Niveau 1</option>
                <option value="2">Niveau 2</option>
                <option value="3">Niveau 3</option>
                <option value="4">Niveau 4</option>
              </select>
              <select aria-label="Écart de compétence à analyser" value={value.need} onChange={(event) => update("need", event.target.value)} className={selectClassName}>
                <option value="all">Tous les besoins</option>
                <option value="gap">Écart cible / réel</option>
                <option value="critical">Compétence critique</option>
                <option value="expert">Experts disponibles</option>
                <option value="project_gap">Écart besoin projet</option>
              </select>
            </>
          )}{moduleKey === "time" && (
            <>
              <select aria-label="Période du registre RH" value={value.period} onChange={(event) => update("period", event.target.value)} className={selectClassName}>
                <option value="all">Toutes les périodes</option>
                <option value="current_month">Mois en cours</option>
                <option value="previous_month">Mois précédent</option>
                <option value="current_year">Année en cours</option>
              </select>
              <select aria-label="Rubrique du registre RH" value={value.activity} onChange={(event) => update("activity", event.target.value)} className={selectClassName}>
                <option value="all">Toutes les rubriques</option>
                {activityTypes.map((activity) => <option key={activity} value={activity}>{activity}</option>)}
              </select>
            </>
          )}
    </P6FilterBar>
  );
}

function buildSkillResourceSummaries(rows: AnyRow[], employees: Employee[]) {
  const rowsByEmployee = new Map<string, AnyRow[]>(employees.map(person=>[person.id,[]]));
  rows.forEach((row) => {
    const key = row.employee_id || "missing";
    rowsByEmployee.set(key, [...(rowsByEmployee.get(key) ?? []), row]);
  });

  return Array.from(rowsByEmployee.entries()).map(([employeeId, employeeRows]) => {
    const employee = employees.find((item) => item.id === employeeId) || employeeRows[0] || ({ id: employeeId } as Employee);
    const counts = [0, 0, 0, 0, 0];
    employeeRows.forEach((row) => {const level=resourceSkillLevel(row.current_level);if(level!==null&&!['expired','rejected'].includes(row.validation_status))counts[level]+=1;});
    const unknownCount=employeeRows.length-counts.reduce((sum,count)=>sum+count,0);
    const lastEvaluation = employeeRows.map((row) => row.last_self_assessment_at || row.assessment_date).filter(Boolean).sort().at(-1) || null;
    const strongSkills = employeeRows.filter((row) => skillValidated(row)&&clampLevel(row.current_level) >= 3).map((row) => row.skill_name).filter(Boolean).slice(0, 4);
    const weakSkills = employeeRows.filter((row) => clampLevel(row.current_level) <= 1 || Number(row.gap ?? 0) > 0).map((row) => row.skill_name).filter(Boolean).slice(0, 4);
    const mentors = rows
      .filter((candidate) => skillValidated(candidate)&&candidate.employee_id !== employeeId && candidate.canonical_skill_id && clampLevel(candidate.current_level) >= 3 && employeeRows.some((gap) => gap.canonical_skill_id === candidate.canonical_skill_id && Number(gap.gap ?? 0) > 0))
      .map((candidate) => fullName(candidate))
      .filter(Boolean)
      .slice(0, 5);

    return { employee, rows: employeeRows, counts, unknownCount, lastEvaluation, strongSkills, weakSkills, mentors };
  }).sort((a, b) => fullName(a.employee).localeCompare(fullName(b.employee), "fr", { sensitivity: "base" }));
}

function SkillResourceCard({ summary, onOpen }: { summary: ReturnType<typeof buildSkillResourceSummaries>[number]; onOpen: () => void; onArchive?: () => void }) {
  const employee = summary.employee as any;
  return (
    <article className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100"><button type="button" onClick={onOpen} className="text-left underline-offset-2 hover:underline">{fullName(employee)}</button></h3>
          <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500 dark:text-slate-300">{employee.employee_number || "Matricule non renseigné"} · {getEmployeeDepartment(employee)} · {getEmployeeJob(employee)}</p>
        </div>
        <ActionMenu labels={{ view: "Voir les compétences", edit: "Modifier les compétences", archive: "Archiver les compétences", restore: "Réactiver les compétences" }} onView={onOpen} onEdit={onOpen} />
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Info label="Dernière évaluation" value={formatDate(summary.lastEvaluation)} accent="sky" />
        <Info label="Prochaine évaluation" value="Non planifiée" accent="slate" />
      </div>
      <div className="mt-4 grid grid-cols-5 gap-2">
        {summary.counts.map((count, index) => (
          <div key={index} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-center text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <p className="text-xs font-medium">{levelShortLabels[index]}</p>
            <p className="mt-1 text-base font-semibold">{count}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-300">Niveaux renseignés, pas nécessairement certifiés · {summary.unknownCount} évaluation(s) absente(s), expirée(s) ou rejetée(s). La validation reste distincte.</p>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          <p className="text-[10px] font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Compétences fortes ≥ 3</p>
          <p className="mt-1 line-clamp-2 text-xs font-bold text-emerald-800 dark:text-emerald-200">{summary.strongSkills.length ? summary.strongSkills.join(" · ") : "Aucune compétence forte identifiée sur le périmètre."}</p>
        </div>
        <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          <p className="text-[10px] font-black uppercase tracking-wide text-rose-700 dark:text-rose-300">Compétences ≤ 1 / écarts</p>
          <p className="mt-1 line-clamp-2 text-xs font-bold text-rose-800 dark:text-rose-200">{summary.weakSkills.length ? summary.weakSkills.join(" · ") : "Aucun écart renseigné ; ce n’est pas une preuve de couverture du besoin."}</p>
        </div>
      </div>
      <div className="mt-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
        <p className="text-[10px] font-black uppercase tracking-wide text-indigo-700 dark:text-indigo-300">Experts internes pour accompagner</p>
        <p className="mt-1 line-clamp-2 text-xs font-bold text-indigo-800 dark:text-indigo-200">{summary.mentors.length ? summary.mentors.join(" · ") : "Aucun expert interne identifié sur les écarts filtrés."}</p>
      </div>
    </article>
  );
}

function SkillResourceTable({rows,onOpen,onArchive,onRestore,onDecide}:{rows:AnyRow[];onOpen:(row:AnyRow)=>void;onArchive:(row:AnyRow)=>void;onRestore:(row:AnyRow)=>void;onDecide:(row:AnyRow)=>void}){
 const cap=useResourceCapabilities();
 const validation=(row:AnyRow)=>resourceSkillValidation(row).label;
 return <P6DataTable<AnyRow> label="Évaluations des compétences" rows={rows} contextKey="rh-skill-assessments" canCopy={cap.canExport} canExport={cap.canExport} legend="Niveau initial, actuel, cible et validation sont distincts. Un entretien ne valide jamais automatiquement une compétence."
 columns={[
 {key:'person',label:'Ressource',value:r=>fullName(r),filter:{kind:'text'}},{key:'skill',label:'Compétence',value:r=>r.skill_name??'Référence non accessible',filter:{kind:'text'}},
 {key:'family',label:'Chapitre',value:r=>r.family??'Non renseigné',filter:{kind:'text'}},{key:'category',label:'Sous-chapitre',value:r=>r.category??'Non renseigné',secondary:true,filter:{kind:'text'}},
 {key:'initial',label:'Niveau initial',value:r=>resourceSkillLevel(r.initial_level)},{key:'current',label:'Niveau actuel',value:r=>resourceSkillLevel(r.current_level)},{key:'target',label:'Niveau cible',value:r=>resourceSkillLevel(r.target_level),secondary:true},
 {key:'gap',label:'Écart cible',value:r=>resourceSkillGap(r.current_level,r.target_level),secondary:true},{key:'validation',label:'Validation',value:validation,render:r=><P6SemanticBadge label={validation(r)} tone={resourceSkillValidation(r).tone}/>},
 {key:'date',label:'Évaluation',value:r=>r.assessment_date??null,secondary:true},{key:'validator',label:'Évaluateur',value:r=>r.validator_name??(r.validated_by_employee_id?'Évaluateur non accessible':null),secondary:true},{key:'validated',label:'Date de validation',value:r=>r.validated_at??null,secondary:true},{key:'proof',label:'Preuve',value:r=>r.evidence??null,secondary:true},
 ]}
 actions={row=><div className="flex items-center gap-2"><ActionMenu labels={{view:'Voir l’évaluation',edit:'Modifier les compétences',archive:'Archiver cette évaluation',restore:'Réactiver cette évaluation'}} onView={()=>onOpen(row)} onEdit={cap.canWrite?()=>onOpen(row):undefined} onArchive={cap.canWrite?()=>onArchive(row):undefined} onRestore={cap.canWrite?()=>onRestore(row):undefined} canRestore={!!row.archived_at||row.status==='archived'}/>{(cap.canWrite||cap.skillsApprovalOnly)&&(cap.canValidate||cap.canApprove)&&!row.archived_at&&<P6Button onClick={()=>onDecide(row)}>Valider</P6Button>}</div>}
 renderCard={row=><article className="space-y-3 rounded-lg border p-4"><h3 className="text-sm font-semibold">{fullName(row)}</h3><p className="text-sm">{row.skill_name??'Référence non accessible'}</p><P6SemanticBadge label={validation(row)}/><dl className="grid grid-cols-3 gap-2 text-sm">{[['Initial',row.initial_level],['Actuel',row.current_level],['Cible',row.target_level]].map(([label,value])=><div key={String(label)}><dt>{label}</dt><dd>{levelText(value)}</dd></div>)}</dl><P6Button onClick={()=>onOpen(row)}>Ouvrir les compétences</P6Button></article>}
 />;
}



function getTimeTotalHours(row: AnyRow) {
  return [
    row.avv_hours,
    row.management_hours,
    row.production_hours,
    row.rework_hours,
    row.training_hours,
    row.intercontract_hours,
  ].reduce((sum, value) => sum + Number(value || 0), 0);
}

function getHourlyRate(row: AnyRow) {
  const direct = Number(
    row.loaded_hourly_rate ??
    row.hourly_loaded_cost ??
    row.hourly_cost ??
    row.cost_hourly ??
    row.employee_loaded_hourly_rate ??
    0,
  );
  if (Number.isFinite(direct) && direct > 0) return direct;

  const pricedHours =
    Number(row.avv_hours || 0) +
    Number(row.management_hours || 0) +
    Number(row.production_hours || 0) +
    Number(row.rework_hours || 0);
  const pricedCosts =
    Number(row.avv_cost || 0) +
    Number(row.management_cost || 0) +
    Number(row.production_cost || 0) +
    Number(row.rework_cost || 0);
  if (pricedHours > 0 && pricedCosts > 0) return pricedCosts / pricedHours;

  return 0;
}

function getRubricCost(row: AnyRow, costField: string, hourField: string) {
  const stored = Number(row[costField] ?? 0);
  if (Number.isFinite(stored) && stored > 0) return stored;
  const hours = Number(row[hourField] || 0);
  const rate = getHourlyRate(row);
  if (hours <= 0) return 0;
  if (rate <= 0) return 0;
  return hours * rate;
}

function getTimeTotalCost(row: AnyRow) {
  return (
    getRubricCost(row, "avv_cost", "avv_hours") +
    getRubricCost(row, "management_cost", "management_hours") +
    getRubricCost(row, "production_cost", "production_hours") +
    getRubricCost(row, "rework_cost", "rework_hours") +
    getRubricCost(row, "training_cost", "training_hours") +
    getRubricCost(row, "intercontract_cost", "intercontract_hours") +
    Number(row.purchase_cost || 0) +
    Number(row.expense_cost ?? row.expense_hours ?? 0)
  );
}

function WorkCardsAndTable({rows,employees,onOpenSkills}:{moduleKey:'skills';rows:AnyRow[];employees:Employee[];onOpenSkills?:(employeeId:string)=>void;onOpenReview?:(row:AnyRow)=>void;onArchive:(row:AnyRow)=>void;onRestore:(row:AnyRow)=>void}){
 const cap=useResourceCapabilities(),summaries=buildSkillResourceSummaries(rows,employees).map(summary=>({...summary,id:String(summary.employee.id)}));
 return <P6DataTable<(typeof summaries)[number]> label="Ressources et compétences" rows={summaries} contextKey="rh-skill-resources" canCopy={cap.canExport} canExport={cap.canExport}
 legend="Une ressource sans évaluation reste visible. Les niveaux renseignés ne sont pas nécessairement certifiés ; aucune couverture de besoin n’est supposée."
 columns={[
 {key:'person',label:'Ressource',value:r=>fullName(r.employee),filter:{kind:'text'}},{key:'number',label:'Matricule',value:r=>r.employee.employee_number??null,secondary:true},
 {key:'department',label:'Organisation',value:r=>getEmployeeDepartment(r.employee),filter:{kind:'text'}},{key:'function',label:'Fonction',value:r=>getEmployeeJob(r.employee),secondary:true},
 {key:'evaluations',label:'Évaluations',value:r=>r.rows.length},{key:'known',label:'Niveaux renseignés',value:r=>r.counts.reduce((sum,count)=>sum+count,0)},{key:'unknown',label:'Non exploitables',value:r=>r.unknownCount,secondary:true},
 {key:'date',label:'Dernière évaluation',value:r=>r.lastEvaluation},{key:'strong',label:'Forces validées',value:r=>r.strongSkills.join(' · ')||'Non renseignées',secondary:true},{key:'gaps',label:'À développer',value:r=>r.weakSkills.join(' · ')||'Écart non renseigné',secondary:true},{key:'mentors',label:'Accompagnement possible',value:r=>r.mentors.join(' · ')||'Non renseigné',secondary:true},
 ]} actions={r=><P6ActionMenu label={fullName(r.employee)} onView={()=>onOpenSkills?.(r.id)}/>}
 renderCard={r=><SkillResourceCard summary={r} onOpen={()=>onOpenSkills?.(r.id)}/>}
 />;
}

function ChartCard({title,description,config,children}:{title:string;description:string;config:P6ChartExportConfig;children:ReactNode}) {
 return <ResourceChartCard title={title} description={description} config={config} pointLabel="points">{children}</ResourceChartCard>;
}

function GraphsPanel({ moduleKey, rows, catalog,needs,links,requirementsAvailable,population,onOpenSkill }: { moduleKey: HrTalentModuleKey; rows: AnyRow[]; catalog: SkillCatalogItem[];needs:ResourceSkillNeed[];links:ResourceSkillNeedLink[];requirementsAvailable:boolean;population:number;onOpenSkill?:(id:string)=>void }) {
  const language=useP6SelectorLanguage();
  const charts=getHrSkillsPageCopy(language).charts;
  const count=new Intl.NumberFormat(language==='EN'?'en-GB':'fr-FR').format(rows.length);
  const activeCatalog=catalog.filter(skill=>resourceSkillCatalogStatus(skill)==='active');
  const statusData = Object.entries(rows.reduce((acc: Record<string, number>, row) => { acc[labelStatus(moduleKey, row.status)] = (acc[labelStatus(moduleKey, row.status)] || 0) + 1; return acc; }, {})).map(([name, value]) => ({ name, value }));
  const moduleData = Object.entries(rows.reduce((acc: Record<string, number>, row) => { const key = row.family || charts.unclassified; acc[key] = (acc[key] || 0) + 1; return acc; }, {})).map(([name, value]) => ({ name, value }));
  const levelData = [0, 1, 2, 3, 4].map((level) => ({ name: `N${level}`, ressources: rows.filter((row) => resourceSkillLevel(row.current_level) === level&&!['expired','rejected'].includes(row.validation_status)).length }));
  const criticalityGroups=['standard','important','critical',null] as const;
  const criticalData=activeCatalog.length?criticalityGroups.map(group=>({
    name:hrSkillCriticalityLabel(group,language)??charts.unclassified,
    value:activeCatalog.filter(skill=>group===null
      ?!hrSkillCriticalityLabel(skill.criticality,language)
      :skill.criticality===group).length,
  })):[];
  const timeRubricData = [
    { name: "AVV", heures: rows.reduce((sum, row) => sum + Number(row.avv_hours || 0), 0) },
    { name: "Management", heures: rows.reduce((sum, row) => sum + Number(row.management_hours || 0), 0) },
    { name: "Production", heures: rows.reduce((sum, row) => sum + Number(row.production_hours || 0), 0) },
    { name: "Reprise", heures: rows.reduce((sum, row) => sum + Number(row.rework_hours || 0), 0) },
    { name: "Formation", heures: rows.reduce((sum, row) => sum + Number(row.training_hours || 0), 0) },
    { name: "Intercontrat", heures: rows.reduce((sum, row) => sum + Number(row.intercontract_hours || 0), 0) },
  ];
  const timeProjectData = Object.entries(rows.reduce((acc: Record<string, number>, row) => { const key = row.project_number || "Projet non renseigné"; acc[key] = (acc[key] || 0) + getTimeTotalHours(row); return acc; }, {})).map(([name, heures]) => ({ name, heures }));
  const timeCostProjectData = Object.entries(rows.reduce((acc: Record<string, number>, row) => { const key = row.project_number || "Projet non renseigné"; acc[key] = (acc[key] || 0) + getTimeTotalCost(row); return acc; }, {})).map(([name, cout]) => ({ name, cout }));
  const reviewObjectiveData = rows.map((row) => {const measure=resourceReviewMeasures(row);return {name:fullName(row),atteinte:measure.achievement,note:measure.rating};});
  const reviewWorkflowData = [
    { name: "En cours", value: rows.filter((row) => ["in_progress", "employee_input"].includes(String(row.status))).length },
    { name: "Envoyé au manager", value: rows.filter((row) => ["sent_to_manager", "manager_input"].includes(String(row.status))).length },
    { name: "Validé manager", value: rows.filter((row) => ["manager_approved", "calibration"].includes(String(row.status))).length },
    { name: "Validé RH provisoire", value: rows.filter((row) => row.status === "hr_provisional").length },
    { name: "Terminé", value: rows.filter((row) => row.status === "completed").length },
  ];
  const monthlyTimeData = Object.entries(rows.reduce((acc: Record<string, { heures: number; avv: number; management: number; production: number; formation: number; intercontrat: number; reprise: number; achat: number; frais: number }>, row) => {
    const date = row.activity_date ? new Date(row.activity_date) : null;
    const key = date && !Number.isNaN(date.getTime()) ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}` : "Non daté";
    acc[key] = acc[key] || { heures: 0, avv: 0, management: 0, production: 0, formation: 0, intercontrat: 0, reprise: 0, achat: 0, frais: 0 };
    acc[key].heures += getTimeTotalHours(row);
    acc[key].avv += Number(row.avv_hours || 0);
    acc[key].management += Number(row.management_hours || 0);
    acc[key].production += Number(row.production_hours || 0);
    acc[key].formation += Number(row.training_hours || 0);
    acc[key].intercontrat += Number(row.intercontract_hours || 0);
    acc[key].reprise += Number(row.rework_hours || 0);
    acc[key].achat += Number(row.purchase_cost || 0);
    acc[key].frais += Number(row.expense_cost ?? row.expense_hours ?? 0);
    return acc;
  }, {})).sort(([a], [b]) => a.localeCompare(b)).map(([month, values]) => ({ month, ...values }));

  return (
    <div className="space-y-4">
      {moduleKey==="skills"&&<p className="text-xs text-slate-600 dark:text-slate-300">{charts.rows(count,rows.length===1)}</p>}
      <P6ChartGrid>
        {moduleKey === "skills" ? (
          <>
<ResourceSkillRadarPanel rows={rows} catalog={activeCatalog} needs={needs} links={links} requirementsAvailable={requirementsAvailable} population={population} onOpenSkill={onOpenSkill}/>
<ChartCard title={charts.byChapter} description={charts.byChapterDescription} config={{type:'bar',data:moduleData,nameKey:'name',columnLabels:{name:charts.chapter},series:[{key:"value",label:charts.assessment,color:chartPalette[2]}]}}>
              <ResponsiveContainer width="100%" height="100%"><BarChart data={moduleData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="value" name={charts.assessment} fill={chartPalette[2]} radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer>
            </ChartCard>
<ChartCard title={charts.byLevel} description={charts.byLevelDescription} config={{type:'bar',data:levelData,nameKey:'name',columnLabels:{name:charts.level},series:[{key:"ressources",label:charts.assessment,color:chartPalette[3]}]}}>
              <ResponsiveContainer width="100%" height="100%"><BarChart data={levelData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="ressources" name={charts.assessment} fill={chartPalette[3]} radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer>
            </ChartCard>
<ChartCard title={charts.library} description={charts.libraryDescription} config={{type:'bar',data:criticalData,nameKey:'name',columnLabels:{name:charts.criticality},series:[{key:"value",label:charts.skill,color:chartPalette[4]}]}}>
              <ResponsiveContainer width="100%" height="100%"><BarChart data={criticalData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="value" name={charts.skill} fill={chartPalette[4]} radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer>
            </ChartCard>
          </>
        ) : moduleKey === "time" ? (
          <>
<ChartCard title="Pointages par projet" description="Total des heures pointées par numéro de projet." config={{type:'bar',data:timeProjectData,nameKey:'name',series:[{key:"heures",label:"Heures",color:chartPalette[0]}]}}>
              <ResponsiveContainer width="100%" height="100%"><BarChart data={timeProjectData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="heures" name="Heures" fill={chartPalette[0]} radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer>
            </ChartCard>
<ChartCard title="Répartition par rubrique" description="AVV, management, production, reprise, formation et intercontrat." config={{type:'bar',data:timeRubricData,nameKey:'name',series:[{key:"heures",label:"Heures",color:chartPalette[1]}]}}>
              <ResponsiveContainer width="100%" height="100%"><BarChart data={timeRubricData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="heures" name="Heures" fill={chartPalette[1]} radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer>
            </ChartCard>
<ChartCard title="Suivi mensuel des heures" description="Tendance des heures pointées par mois." config={{type:'line',data:monthlyTimeData,nameKey:'month',series:[{key:"heures",label:"Heures",color:chartPalette[2]}]}}>
              <ResponsiveContainer width="100%" height="100%"><LineChart data={monthlyTimeData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Line type="monotone" dataKey="heures" name="Heures" stroke={chartPalette[2]} strokeWidth={3} /></LineChart></ResponsiveContainer>
            </ChartCard>
<ChartCard title="Rubriques par mois" description="Production, AVV, management, formation, intercontrat et reprise sur le même graphique." config={{type:'line',data:monthlyTimeData,nameKey:'month',series:[{key:"production",label:"Production",color:"#10b981"},{key:"avv",label:"AVV",color:"#f59e0b"},{key:"management",label:"Management",color:"#6366f1"},{key:"formation",label:"Formation",color:"#0ea5e9"},{key:"intercontrat",label:"IC",color:"#64748b"},{key:"reprise",label:"Reprise",color:"#dc2626"}]}}>
              <ResponsiveContainer width="100%" height="100%"><LineChart data={monthlyTimeData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Line type="monotone" dataKey="production" name="Production" stroke="#10b981" strokeWidth={3} /><Line type="monotone" dataKey="avv" name="AVV" stroke="#f59e0b" strokeWidth={3} /><Line type="monotone" dataKey="management" name="Management" stroke="#6366f1" strokeWidth={3} /><Line type="monotone" dataKey="formation" name="Formation" stroke="#0ea5e9" strokeWidth={3} /><Line type="monotone" dataKey="intercontrat" name="IC" stroke="#64748b" strokeWidth={3} /><Line type="monotone" dataKey="reprise" name="Reprise" stroke="#dc2626" strokeWidth={3} /></LineChart></ResponsiveContainer>
            </ChartCard>
<ChartCard title="Intercontrat par mois" description="Heures d’intercontrat à suivre pour capacité et staffing." config={{type:'line',data:monthlyTimeData,nameKey:'month',series:[{key:"intercontrat",label:"Intercontrat",color:"#64748b"}]}}>
              <ResponsiveContainer width="100%" height="100%"><LineChart data={monthlyTimeData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Line type="monotone" dataKey="intercontrat" name="Intercontrat" stroke="#64748b" strokeWidth={3} /></LineChart></ResponsiveContainer>
            </ChartCard>
<ChartCard title="Reprises par mois" description="Suivi des reprises à analyser par projet et par ressource." config={{type:'line',data:monthlyTimeData,nameKey:'month',series:[{key:"reprise",label:"Reprise",color:chartPalette[4]}]}}>
              <ResponsiveContainer width="100%" height="100%"><LineChart data={monthlyTimeData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Line type="monotone" dataKey="reprise" name="Reprise" stroke={chartPalette[4]} strokeWidth={3} /></LineChart></ResponsiveContainer>
            </ChartCard>
<ChartCard title="Achats et frais par mois" description="Suivi des achats et frais déclarés sur le périmètre filtré." config={{type:'line',data:monthlyTimeData,nameKey:'month',series:[{key:"achat",label:"Achat (€)",color:chartPalette[0]},{key:"frais",label:"Frais (€)",color:chartPalette[1]}]}}>
              <ResponsiveContainer width="100%" height="100%"><LineChart data={monthlyTimeData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Line type="monotone" dataKey="achat" name="Achat (€)" stroke={chartPalette[0]} strokeWidth={3} /><Line type="monotone" dataKey="frais" name="Frais (€)" stroke={chartPalette[1]} strokeWidth={3} /></LineChart></ResponsiveContainer>
            </ChartCard>
<ChartCard title="Coûts par projet" description="Coûts chargés estimés par projet à partir des heures et taux RH." config={{type:'bar',data:timeCostProjectData,nameKey:'name',series:[{key:"cout",label:"Coût",color:chartPalette[0]}]}}>
              <ResponsiveContainer width="100%" height="100%"><BarChart data={timeCostProjectData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="cout" name="Coût" fill={chartPalette[0]} radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer>
            </ChartCard>
          </>
        ) : moduleKey === "reviews" ? (
          <>
<ChartCard title="Atteinte des objectifs par collaborateur" description="Objectifs atteints / définis après validation manager. Avant validation ou sans objectifs définis : mesure non disponible." config={{type:'bar',data:reviewObjectiveData,nameKey:'name',series:[{key:"atteinte",label:"Objectifs atteints (%)",color:"#10b981"}]}}>
              <ResponsiveContainer width="100%" height="100%"><BarChart data={reviewObjectiveData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 10 }} interval={reviewObjectiveData.length > 8 ? 1 : 0} /><YAxis domain={[0, 100]} /><Tooltip /><Legend /><Bar dataKey="atteinte" name="Objectifs atteints (%)" fill="#10b981" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer>
            </ChartCard>
<ChartCard title="Notes globales des entretiens" description="Note explicitement renseignée et validée par le manager, sur 5. Absence de note ou de validation : mesure non disponible." config={{type:'bar',data:reviewObjectiveData,nameKey:'name',series:[{key:"note",label:"Note globale (/5)",color:"#6366f1"}]}}>
              <ResponsiveContainer width="100%" height="100%"><BarChart data={reviewObjectiveData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 10 }} interval={reviewObjectiveData.length > 8 ? 1 : 0} /><YAxis domain={[0, 5]} /><Tooltip /><Legend /><Bar dataKey="note" name="Note globale (/5)" fill="#6366f1" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer>
            </ChartCard>
<ChartCard title="Avancement du workflow de validation" description="Répartition entre saisie, envoi manager, validation manager, contrôle RH et clôture." config={{type:'bar',data:reviewWorkflowData,nameKey:'name',series:[{key:"value",label:"Entretiens",color:"#f59e0b"}]}}>
              <ResponsiveContainer width="100%" height="100%"><BarChart data={reviewWorkflowData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="value" name="Entretiens" fill="#f59e0b" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer>
            </ChartCard>
          </>
        ) : (
          <>
<ChartCard title="Répartition par statut" description="Volume par statut sur le périmètre filtré." config={{type:'bar',data:statusData,nameKey:'name',series:[{key:"value",label:"Volume",color:chartPalette[0]}]}}>
              <ResponsiveContainer width="100%" height="100%"><BarChart data={statusData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="value" name="Volume" fill={chartPalette[0]} radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer>
            </ChartCard>
<ChartCard title="Suivi mensuel" description="Tendance des volumes créés ou déclarés par mois." config={{type:'line',data:statusData,nameKey:'name',series:[{key:"value",label:"Volume",color:chartPalette[1]}]}}>
              <ResponsiveContainer width="100%" height="100%"><LineChart data={statusData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Line type="monotone" dataKey="value" name="Volume" stroke={chartPalette[1]} strokeWidth={3} /></LineChart></ResponsiveContainer>
            </ChartCard>
          </>
        )}
      </P6ChartGrid>
    </div>
  );
}

function AlertsPanel({moduleKey,rows,onOpen}:{moduleKey:'skills'|'reviews';rows:AnyRow[];onOpen:(row:AnyRow)=>void}){
 const cap=useResourceCapabilities();
 const alerts=resourceTalentAlerts(moduleKey,rows,new Date().toLocaleDateString('sv-SE')).map((item,index)=>({...item,id:String(item.row.id)+':'+index}));
 return <P6DataTable<(typeof alerts)[number]> label="Alertes opérationnelles" rows={alerts} contextKey={'rh-talent-alerts-'+moduleKey} canCopy={cap.canExport} canExport={cap.canExport}
  legend="Constats issus des données chargées. Aucun score de qualité, couverture ou archivabilité n’est déduit d’une donnée inconnue."
  columns={[
   {key:'resource',label:'Ressource',value:r=>String(r.row.full_name??r.row.employee_number??'Non renseignée')},
   {key:'reason',label:'Constat',value:r=>r.reason},
   {key:'action',label:'Action proposée',value:r=>r.action},
  ]}
  actions={r=><P6Button onClick={()=>onOpen(r.row)}>Ouvrir la fiche</P6Button>}
 />;
}

function buildMetrics(moduleKey: HrTalentModuleKey, rows: AnyRow[], catalog: SkillCatalogItem[], skillCopy: ReturnType<typeof getHrSkillsPageCopy>) {
  if (moduleKey === "skills") {
    const copy = skillCopy.assessmentMetrics;
    const resources = new Set(rows.filter(row=>skillValidated(row)&&resourceSkillLevel(row.current_level)!==null).map((row) => row.employee_id).filter(Boolean)).size;
    const critical = rows.filter(row => row.criticality === 'critical');
    const measured = critical.filter(row => resourceSkillLevel(row.gap) !== null);
    const belowTarget = measured.filter(row => row.gap > 0).length;
    const complete = critical.length > 0 && measured.length === critical.length;
    const criticalGaps = complete ? belowTarget : measured.length ? copy.known(belowTarget) : copy.critical[1];
    const criticalGapDescription = critical.length === 0
      ? copy.critical[2]
      : copy.comparison(measured.length,critical.length,complete);
    const experts = new Set(rows.filter((row) => skillValidated(row)&&clampLevel(row.current_level) >= 3).map(row=>row.employee_id)).size;
    return [
      {meaning:'context' as const, label: copy.resources[0], value: resources, description: copy.resources[1], icon: Users, accent: "indigo" as Accent },
      {meaning:'context' as const, label: copy.catalog[0], value: catalog.filter(skill=>resourceSkillCatalogStatus(skill)==='active').length, description: copy.catalog[1], icon: BookOpen, accent: "emerald" as Accent },
      {meaning:'missing' as const,available:complete, label: copy.critical[0], value: criticalGaps, description: criticalGapDescription, icon: AlertTriangle, accent: "amber" as Accent },
      {meaning:'completed' as const, label: copy.experts[0], value: experts, description: copy.experts[1], icon: GraduationCap, accent: "rose" as Accent },
    ];
  }

  if (moduleKey === "onboarding") {
    return [
      {meaning:'context' as const, label: "Parcours", value: rows.length, description: "Parcours dans le périmètre filtré.", icon: ListChecks, accent: "indigo" as Accent },
      {meaning:'completed' as const, label: "Terminés", value: rows.filter((row) => row.status === "completed").length, description: "Parcours complétés et contrôlables.", icon: CheckCircle2, accent: "emerald" as Accent },
      {meaning:'critical' as const, label: "À risque", value: rows.filter((row) => row.risk_level === "high" || row.status === "delayed").length, description: "Retards, NOK ou intégration à sécuriser.", icon: AlertTriangle, accent: "amber" as Accent },
      {meaning:'context' as const, label: "Progression moyenne", value: `${Math.round(rows.reduce((sum, row) => sum + Number(row.progress_percent || 0), 0) / Math.max(1, rows.length))}%`, description: "Moyenne de complétion des checklists.", icon: TrendingUp, accent: "rose" as Accent },
    ];
  }

  if (moduleKey === "reviews") {
    const proven=resourceReviewMetrics(rows);
    return [
      {meaning:'context' as const, label: "Entretiens", value: rows.length, description: "Entretiens et objectifs suivis.", icon: Target, accent: "indigo" as Accent },
      {meaning:'completed' as const, label: "Validés", value: proven.completed, description: "Clôture, validation manager et RH enregistrées côté serveur.", icon: CheckCircle2, accent: "emerald" as Accent },
      {meaning:'in_progress' as const, label: "En cours", value: rows.filter((row) => ["in_progress", "sent_to_manager", "manager_approved", "hr_provisional", "employee_input", "manager_input", "calibration"].includes(row.status)).length, description: "Saisies et validations collaborateur, manager ou RH en cours.", icon: CalendarClock, accent: "amber" as Accent },
      {meaning:'context' as const,available:proven.objectives!==null, label: "Objectifs atteints", value: proven.objectives===null?'Mesure non disponible':`${proven.objectives} %`, description: "Objectifs atteints / définis des entretiens clôturés avec preuves ; pondération par nombre d’objectifs.", icon: Gauge, accent: "slate" as Accent },
    ];
  }

  return [
    {meaning:'context' as const, label: "Temps saisis", value: rows.length, description: "Lignes de temps dans le périmètre filtré.", icon: Clock3, accent: "indigo" as Accent },
    {meaning:'completed' as const, label: "Validés", value: rows.filter((row) => ["approved", "manager_approved"].includes(row.status)).length, description: "Temps validés RH ou manager.", icon: CheckCircle2, accent: "emerald" as Accent },
    {meaning:'review' as const, label: "À valider", value: rows.filter((row) => ["submitted", "manager_approved"].includes(row.status)).length, description: "Saisies nécessitant un contrôle.", icon: CalendarClock, accent: "amber" as Accent },
    {meaning:'context' as const, label: "Heures", value: rows.reduce((sum, row) => sum + Number(row.duration_hours || 0), 0).toFixed(1), description: "Volume horaire total filtré.", icon: BriefcaseBusiness, accent: "rose" as Accent },
  ];
}


function TalentWorkspace({ params, moduleKey }: { params: Promise<PageParams>; moduleKey: 'skills'|'reviews' }) {
  const capabilities=useResourceCapabilities();
  const {active,isFounder,canOpenDemo}=useP6Tenant();
  const founderDemo=nexaFounderScope(active?.id,isFounder&&canOpenDemo&&capabilities.canRead);
  const skillCopy=getHrSkillsPageCopy(useP6SelectorLanguage());
  const skills=moduleKey==='skills';
  const { orgId } = use(params);
  const [workspace,setWorkspace]=useWorkspaceQuery(moduleKey==='skills'?skillsWorkspaceDefaults:talentWorkspaceDefaults);
  const openSkillWorkspace=(employeeId='',library_origin:''|'matrix'|'versatility'='')=>setWorkspace({tab:'library',library_view:'resource',library_skill:'',library_origin,skill_resource:employeeId,skill_scope:'catalog',skill_project:'all',skill_page:'0',library_search:''});
  const filters:FilterValue=workspace;
  const setFilters=(filters:FilterValue)=>setWorkspace(filters);
  const activeTab=(['main','assessments','graphs','library','alerts'].includes(workspace.tab)?workspace.tab:'main') as TabKey;
  const setActiveTab=(tab:TabKey)=>setWorkspace({tab,...(workspace.library_origin?{library_skill:'',library_origin:''}:{})});
  const openRadarSkill=(library_skill:string)=>setWorkspace({tab:'library',library_view:'catalog',library_skill,library_origin:'radar'});
  const returnToRadar=()=>setWorkspace({tab:'graphs',library_skill:'',library_origin:''});
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [skillDecision,setSkillDecision]=useState<AnyRow|null>(null);
  const [selectedReview, setSelectedReview] = useState<AnyRow | null>(null);
  const [skillsEditing,setSkillsEditing]=useState(false);
  const config = getConfig(moduleKey);
  const title=skills?skillCopy.title:config.title;
  const subtitle=skills?skillCopy.subtitle:config.subtitle;
  const deferredSkills=moduleKey==='skills'&&activeTab==='library';
  const assessmentScope=deferredSkills?'deferred':moduleKey==='skills'&&filters.resource!=='all'?filters.resource:'all';
  const query = useQuery({ queryKey: ["hr-talent-module", moduleKey, orgId,assessmentScope,capabilities.skillsApprovalOnly??false], queryFn: () => loadData(orgId, moduleKey,assessmentScope,capabilities.skillsApprovalOnly) });
  const queryClient = useQueryClient();

  const archiveMutation = useMutation({
    mutationFn: async (row: AnyRow) => {
      if(moduleKey==='reviews'){
        const result=await supabase.rpc('p6one_hr_save_review' as never,{p_organization_id:data?.organization.id,p_id:row.id,p_expected_updated_at:row.updated_at,p_values:{archived_at:new Date().toISOString()}} as never);
        if(result.error)throw Error('L’archivage nécessite une autorité habilitée et une version à jour.');return;
      }
      const table = 'hr_employee_skills';
      const { error } = await (supabase.from(table as never) as any).update({ status: "archived", archived_at: new Date().toISOString() }).eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["hr-talent-module"] }),
  });

  const restoreMutation = useMutation({
    mutationFn: async (row: AnyRow) => {
      if(moduleKey==='reviews'){
        const result=await supabase.rpc('p6one_hr_save_review' as never,{p_organization_id:data?.organization.id,p_id:row.id,p_expected_updated_at:row.updated_at,p_values:{archived_at:null}} as never);
        if(result.error)throw Error('La réactivation nécessite une autorité habilitée et une version à jour.');return;
      }
      const table = 'hr_employee_skills';
      const status = 'active';
      const { error } = await (supabase.from(table as never) as any).update({ status, archived_at: null }).eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["hr-talent-module"] }),
  });

  if (query.isLoading) return <div role="status" className="rounded-2xl border border-slate-200 bg-white p-6 text-sm font-semibold text-slate-500 shadow-sm dark:border-slate-600 dark:bg-slate-700/70">{skills?skillCopy.loading:'Chargement…'}</div>;
  if (query.error) return <P6PageShell composition={{header:<P6PageHeader title={title} description={subtitle}/>}}>
    <P6EmptyState title={skills?skillCopy.unavailable:'Lecture RH indisponible'} description={skills?undefined:query.error.message} action={<P6Button onClick={() => void query.refetch()}>{skills?skillCopy.retry:'Réessayer'}</P6Button>}/>
  </P6PageShell>;

  const data = query.data as ModuleData;
  const filteredRows = filterRows(moduleKey, data.rows, filters);
  const projectedSkills=founderDemo&&skills&&activeTab==='assessments'&&data.rows.length===0;
  const catalogSearch=workspace.library_search??'';
  const queryText=catalogSearch.trim().toLocaleLowerCase('fr');
  const visibleLibraryCatalog=queryText?data.catalog.filter(skill=>[skill.code,skill.name,skill.family,skill.category].some(value=>value?.toLocaleLowerCase('fr').includes(queryText))):data.catalog;
  const activeLibraryCatalog=visibleLibraryCatalog.filter(skill=>resourceSkillCatalogStatus(skill)==='active');
  const metrics = deferredSkills ? [
    {meaning:'context' as const,label:skillCopy.kpis.active[0],value:activeLibraryCatalog.length,description:skillCopy.kpis.active[1],icon:BookOpen,accent:'emerald' as const},
    {meaning:'context' as const,label:skillCopy.kpis.people[0],value:data.employees.length,description:skillCopy.kpis.people[1],icon:Users,accent:'indigo' as const},
    {meaning:'context' as const,label:skillCopy.kpis.critical[0],value:activeLibraryCatalog.filter(skill=>skill.criticality==='critical').length,description:skillCopy.kpis.critical[1],icon:AlertTriangle,accent:'amber' as const},
    {meaning:'context' as const,label:skillCopy.kpis.chapters[0],value:resourceSkillRepresentedChapterCount(activeLibraryCatalog),description:skillCopy.kpis.chapters[1],icon:ListChecks,accent:'sky' as const},
  ] : buildMetrics(moduleKey, filteredRows, data.catalog, skillCopy);
  const matchedIds=new Set(filteredRows.map(row=>row.employee_id));
  const assessmentFiltered=['status','level','need','module','submodule'].some(key=>filters[key as keyof FilterValue]!=='all');
  const skillPeople=data.employees.filter(person=>(filters.resource==='all'||person.id===filters.resource)&&(filters.department==='all'||getEmployeeDepartment(person)===filters.department)&&(!assessmentFiltered||matchedIds.has(person.id))&&(!filters.search||[fullName(person),person.employee_number,getEmployeeDepartment(person),getEmployeeJob(person)].join(' ').toLocaleLowerCase().includes(filters.search.toLocaleLowerCase())||matchedIds.has(person.id)));
  const tabs = [
    { key: "main" as TabKey, label: skills?skillCopy.tabs.main:config.primaryTab, icon: skills?Users:config.icon, accent: "indigo" },
    { key: "graphs" as TabKey, label: skills?skillCopy.tabs.graphs:'Graphiques', icon: BarChart3, accent: "emerald" },
    ...(skills ? [{key:"assessments" as TabKey,label:skillCopy.tabs.assessments,icon:GraduationCap,accent:"slate"}] : []),
    { key: "alerts" as TabKey, label: skills?skillCopy.tabs.alerts:'Alertes', icon: Bell, accent: skills?"rose":"amber" },
  ];

  const libraryView=skillLibraryViews.find(view=>view===workspace.library_view)??'resource';
  const matrixOrigin=libraryView==='resource'&&(workspace.library_origin==='matrix'||workspace.library_origin==='versatility')
   ?workspace.library_origin:null;
  const skillTabs=[...tabs,...skillLibraryViews.map(view=>({key:'library:'+view,label:skillCopy.tabs[view]}))];
  function changeSkillView(value:string){
    const library=skillLibraryViews.find(view=>'library:'+view===value);
    if(library)setWorkspace({tab:'library',library_view:library,...(library!=='catalog'||workspace.library_origin!=='radar'?{library_skill:'',library_origin:''}:{})});
    else setActiveTab(value as TabKey);
  }
  return (
    <P6PageShell composition={{
      header: <P6PageHeader
        title={title}
        subtitle={subtitle}
        helpAction={skills?<PageTutorial compact {...skillCopy.help}/>:<PageTutorial
        compact
        title={config.guideTitle}
        description={config.guideDescription}
        objectives={["Fiabiliser les données RH et managériales.", "Outiller les décisions formation, staffing, charge, intégration et performance.", "Produire un reporting exploitable sans ressaisie."]}
        steps={[
          {title:"Filtrer",description:"Choisissez une ressource, un état et la période dans le périmètre d’analyse."},
          {title:"Examiner",description:"Comparez les indicateurs et le registre, puis ouvrez la fiche concernée."},
          {title:"Agir",description:"Les actions du formulaire et les décisions dépendent de l’état de la fiche et de vos droits."},
        ]}
        recommendations={["Mettre à jour les compétences au moins une fois par an et en sortie de projet.", "Relier les écarts aux entretiens, formations, staffing et projets.", "Archiver uniquement après validation RH/manager et contrôle qualité."]}
      />} actions={<>
            {deferredSkills&&matrixOrigin&&<P6Button disabled={skillsEditing} disabledReason={skillCopy.finishEditing}
              onClick={()=>setWorkspace({library_view:matrixOrigin,library_origin:''})}>{skillCopy.returnToMatrix}</P6Button>}
            <ResourceHistoryAction organizationId={data.organization.id} employeeId={(deferredSkills?workspace.skill_resource:filters.resource)==="all"?undefined:(deferredSkills?workspace.skill_resource:filters.resource)||undefined} entityTypes={skills?["skill_assessment"]:["review","review_cycle"]} subtitle={skills?skillCopy.history:"Événements des entretiens et campagnes dans le périmètre visible."}/>

            <P6Button variant="primary" disabled={!capabilities.canWrite||skillsEditing} disabledReason={skills?skillsEditing?skillCopy.finishEditing:skillCopy.writeRequired:'L’autorisation d’écriture Ressources est requise.'} onClick={() => { if(capabilities.canWrite){if(skills)openSkillWorkspace(filters.resource==='all'?'':filters.resource);else{setSelectedReview(null);setShowCreateModal(true);}} }}><Plus className="h-4 w-4" />{skills?skillCopy.start:config.newLabel}</P6Button>

          </>}
      />,
      form: <>
      {skillDecision&&moduleKey==='skills'&&<ResourceSkillDecision organizationId={data.organization.id} row={skillDecision as Parameters<typeof ResourceSkillDecision>[0]['row']} onClose={()=>setSkillDecision(null)} onSaved={()=>query.refetch()}/>}
      {showCreateModal && moduleKey === "reviews" && <HrReviewForm organizationId={data.organization.id} employees={data.employees} cycles={data.cycles} review={selectedReview} onClose={() => { setShowCreateModal(false); setSelectedReview(null); }} onSaved={async () => { await query.refetch(); }} />}
      </>,
      kpis: <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{metrics.map((metric) => <MetricCard key={metric.label} {...metric} />)}</section>,
      scope: deferredSkills
        ? <P6FilterBar title={skillCopy.scope} search={catalogSearch} onSearch={library_search=>setWorkspace({library_search})} active={Boolean(queryText)} onReset={()=>setWorkspace({library_search:''})} resultCount={visibleLibraryCatalog.length} totalCount={data.catalog.length}/>
        : <FiltersPanel moduleKey={moduleKey} rows={data.rows} catalog={data.catalog} employees={data.employees} value={filters} onChange={setFilters} resultCount={filteredRows.length} />,
      selector: moduleKey==='skills'
        ? <P6WorkflowSelector disabled={skillsEditing} label={skillCopy.workspace} items={skillTabs} value={activeTab==='library'?'library:'+libraryView:activeTab} onChange={changeSkillView}/>
        : <div className="space-y-3"><BusinessWorkflowNav/><P6WorkflowSelector label="Espace RH" items={tabs} value={activeTab} onChange={setActiveTab}/></div>,
    }}>

      {(archiveMutation.isError||restoreMutation.isError)&&<p role="alert" className="rounded border border-rose-300 p-3 text-sm">{archiveMutation.error?.message??restoreMutation.error?.message}</p>}
      {activeTab==='main'&&moduleKey==='reviews'?<ResourceOperationalRegister kind={moduleKey} rows={filteredRows} onOpen={row=>{setSelectedReview(row);setShowCreateModal(true);}} onArchive={row=>archiveMutation.mutate(row)} onRestore={row=>restoreMutation.mutate(row)}/>:activeTab === "main" && <WorkCardsAndTable moduleKey="skills" rows={filteredRows} employees={skillPeople} onOpenSkills={openSkillWorkspace} onOpenReview={(row) => { setSelectedReview(row); setShowCreateModal(true); }} onArchive={(row) => archiveMutation.mutate(row)} onRestore={(row) => restoreMutation.mutate(row)} />}
      {projectedSkills&&<NexaFounderSkillsAssessment orgId={orgId} catalog={data.catalog} search={filters.search}/>}
      {!projectedSkills&&activeTab==='assessments'&&moduleKey==='skills'&&<SkillResourceTable rows={filteredRows} onOpen={row=>openSkillWorkspace(row.employee_id)} onArchive={row=>archiveMutation.mutate(row)} onRestore={row=>restoreMutation.mutate(row)} onDecide={setSkillDecision}/>}
      {activeTab === "graphs" && <GraphsPanel moduleKey={moduleKey} rows={filteredRows} catalog={data.catalog.filter(skill=>(filters.module==='all'||skill.family===filters.module)&&(filters.submodule==='all'||skill.category===filters.submodule))} needs={data.needs} links={data.needSkills} requirementsAvailable={data.canonicalRequirementsAvailable} population={data.employees.filter(person=>(filters.resource==='all'||person.id===filters.resource)&&(filters.department==='all'||getEmployeeDepartment(person)===filters.department)).length} onOpenSkill={skills?openRadarSkill:undefined} /> }
      {activeTab==='graphs'&&skills&&capabilities.canRead&&!capabilities.skillsApprovalOnly&&<ResourceSkillsMap
        organizationId={data.organization.id} people={data.employees} assessments={data.rows} catalog={data.catalog}
        eligible={assessmentScope==='all'} canExport={capabilities.canExport}
        onOpenMatrix={()=>setWorkspace({tab:'library',library_view:'matrix',library_skill:'',library_origin:''})}/>}
      {activeTab === "library" && <ResourceSkillLibraryWorkspace onOpenResource={employeeId=>openSkillWorkspace(employeeId,libraryView==='matrix'||libraryView==='versatility'?libraryView:'')} organizationId={data.organization.id} view={libraryView} requirementsAvailable={data.canonicalRequirementsAvailable} allCatalog={data.catalog} onReturnToRadar={libraryView==='catalog'&&workspace.library_origin==='radar'?returnToRadar:undefined} onEditingChange={setSkillsEditing} onSaved={async()=>{await Promise.all([queryClient.invalidateQueries({queryKey:["hr-talent-module","skills",orgId]}, {throwOnError:true}),queryClient.invalidateQueries({queryKey:["rh-skill-matrix-observations",data.organization.id]})]);}} catalog={visibleLibraryCatalog} rows={data.rows} people={data.employees} needs={data.needs} links={data.needSkills}/>}
      {activeTab === "alerts" && <AlertsPanel moduleKey={moduleKey} rows={filteredRows} onOpen={row=>{if(moduleKey==='skills')openSkillWorkspace(row.employee_id);else{setSelectedReview(row);setShowCreateModal(true);}}} />}
    </P6PageShell>
  );
}
export default function HrTalentModulePage(props:{params:Promise<PageParams>;moduleKey:HrTalentModuleKey}){
 if(props.moduleKey==='time')return <HrTimeActivitiesPage params={props.params}/>;
 if(props.moduleKey==='onboarding')return <HrOnboardingPage params={props.params}/>;
 return <TalentWorkspace params={props.params} moduleKey={props.moduleKey}/>;
}
