import {resourceSourceUnavailable} from './resourceSourceAvailability';
import {missingResourceCapacityRpc,readResourceColumns} from './resourceSourceCompatibility';
import {createClient} from '@/lib/supabase/client';
import {assertResourceCollectionComplete} from './resourceCollection';
import {readResourceCapacityAbsences} from './resourceCapacityAbsencesSource';
import {readStaffingContractInputs,staffingContractInputsRpc,staffingPeopleWithVisibleSites} from './resourceStaffingContractInputs';
import {resourceTimeEntries} from './resourceTime';
import type {ResourceTaskPlanSource,ResourceTaskPlan} from './resourceTaskPlans';
import {resourcePagedCollection} from './resourcePagedCollection';
import {readStaffingAssignmentPage} from './staffingAssignmentRead';
import {staffingAssignmentCollection} from './staffingAssignmentCollection';
import type {StaffingProfileEvidence} from './resourceStaffingScore';
import {staffingRecordId} from './staffingRecordNavigation';
import {resourcePeriodDates,type ResourceSources,type ResourcePerson} from '@/lib/projects/resourceWorkloadEngine';
import type {CanonicalTimeActivity} from './resourceTime';
const supabase=createClient();
/** One canonical Staffing source loader, reused by the operational workspace
 * and RH synthesis. No parallel model or capacity calculation. */
export type Organization = {
  id: string;
  name: string;
  slug: string;
};

export type HrSettings = {
  default_weekly_hours: number | null;
  default_daily_hours: number | null;
  default_annual_working_days: number | null;
  default_currency: string | null;
};

export type ClientRecord = {
  id: string;
  name: string;
  code: string;
  status: string;
};

export type ProjectRecord = {
  id: string;
  organization_id: string;
  client_id: string | null;
  code: string;
  name: string;
  status: string;
  priority: string;
  start_date: string | null;
  end_date: string | null;
  project_manager_employee_id: string | null;
  billing_model: string;
  budget_amount: number | null;
  sold_amount: number | null;
  target_margin_rate: number | null;
};

export type ProjectOverview = {
  organization_id: string;
  project_id: string;
  project_code: string;
  project_name: string;
  project_status: string;
  priority: string;
  start_date: string | null;
  end_date: string | null;
  project_manager_employee_id: string | null;
  staffing_need_count: number;
  assignment_count: number;
  requested_hours: number;
  assigned_hours: number;
  remaining_to_staff_hours: number;
  staffing_coverage_rate: number;
};

export type EmployeeOverview = {
  organization_id: string;
  employee_id: string;
  full_name: string;
  employee_number: string;
  employment_status: string;
  is_active: boolean;
  site_name: string | null;
  department_name: string | null;
  job_name: string | null;
  function_name: string | null;
  manager_name: string | null;
  assigned_hours: number;
  assigned_project_count: number;
  assignment_count: number;
  average_allocation_percent: number;
  loaded_hourly_cost: number;
  loaded_daily_cost: number;
};

export type AbsenceOverview = {
  id: string;
  organization_id: string;
  employee_id: string;
  employee_name: string | null;
  status: string | null;
  approved_at: string | null;
  absence_type_code: string | null;
  absence_type_name: string | null;
  absence_category: string | null;
  absence_unit: string | null;
  reduces_capacity: boolean | null;
  start_date: string | null;
  end_date: string | null;
  start_period: string | null;
  end_period: string | null;
  working_days: number | null;
  holiday_days: number | null;
  non_working_days: number | null;
  requested_amount: number | null;
  manager_name?: string | null;
  department_name?: string | null;
  site_name?: string | null;
};

export type StaffingAssignment = {
  id: string;
  organization_id: string;
  project_id: string;
  employee_id: string;
  staffing_need_id?: string | null;
  assignment_status: string;
  start_date: string;
  end_date: string;
  allocation_percent: number;
  planned_hours: number;
};

export type StaffingNeed = {
  id: string;
  project_id: string;
  code: string;
  title: string;
  staffing_status: string;
  priority: string;
  start_date: string;
  end_date: string;
  requested_hours: number;
  requested_job_id: string | null;
  requested_function_id: string | null;
  target_daily_rate: number | null;
  maximum_daily_cost: number | null;
  target_margin_rate: number | null;
};

export type TimeEntry = {
  project_id: string;
  employee_id: string;
  entry_date: string;
  hours: number;
  status: string;
};

export type SkillMatch = {
  organization_id: string;
  staffing_need_id: string;
  project_id: string;
  staffing_need_title: string;
  start_date: string;
  end_date: string;
  requested_hours: number;
  employee_id: string;
  full_name: string;
  employee_number: string;
  job_name: string | null;
  function_name: string | null;
  department_name: string | null;
  required_skill_count: number;
  matched_skill_count: number;
  unknown_skill_count?: number;
  skill_match_rate: number|null;
  loaded_daily_cost: number | null;
  loaded_hourly_cost: number | null;
};

export type StaffingData = {
  taskPlans:ResourceTaskPlanSource;
  actualSourceAvailable:boolean;
  sourceNotices:('missingAbsences'|'historicalTime'|'historicalSkills')[];
  capacitySources:ResourceSources;
  resourcePeople:ResourcePerson[];
  organization: Organization;
  settings: HrSettings | null;
  clients: ClientRecord[];
  projects: ProjectRecord[];
  projectOverview: ProjectOverview[];
  employeeOverview: EmployeeOverview[];
  contracts: ResourceSources['contracts'];
  absences: AbsenceOverview[];
  assignments: StaffingAssignment[];
  assignmentNeedLinksAvailable:boolean;
  needs: StaffingNeed[];
  timeEntries: TimeEntry[];
  skillMatches: SkillMatch[];
  staffingProfiles: ReadonlyMap<string,StaffingProfileEvidence>;
};

async function resolveOrganization(slugOrId: string): Promise<Organization> {
  const query = supabase.from("organizations" as never).select("id, name, slug");

  const organizationId = staffingRecordId(slugOrId);
  const { data, error } = organizationId
    ? await query.eq("id", organizationId).limit(1).maybeSingle()
    : await query.eq("slug", slugOrId).limit(1).maybeSingle();

  if (error) {
    throw new Error(
      `Impossible d’identifier l’organisation : ${error.message}`,
    );
  }

  const found=data as Organization|null;
  if (!found?.id) {
    throw new Error("L’organisation demandée est introuvable.");
  }

  return found;
}

type StaffingPeriod = { from: string; to: string };

export function loadStaffingData(slugOrId: string, period?: StaffingPeriod): Promise<StaffingData> {
  return readStaffingSources(slugOrId, period, true);
}

export async function loadResourceDecisionData(slugOrId: string, period: StaffingPeriod) {
  const { capacitySources, resourcePeople, employeeOverview, assignments, timeEntries } =
    await readStaffingSources(slugOrId, period, false);
  return { capacitySources, resourcePeople, employeeOverview, assignments, timeEntries };
}

async function readStaffingSources(
  slugOrId: string,
  period: StaffingPeriod | undefined,
  includeSkillMatches: boolean,
): Promise<StaffingData> {
  if(period)resourcePeriodDates(period.from,period.to);
  const organization = await resolveOrganization(slugOrId);
  const assignmentColumns="id, organization_id, project_id, employee_id, assignment_status, start_date, end_date, allocation_percent, planned_hours";
  let assignmentNeedLinksAvailable=true;
  const readAssignments=(from:number,to:number,withNeed:boolean)=>{
    if(!withNeed)assignmentNeedLinksAvailable=false;
    return readStaffingAssignmentPage<StaffingAssignment>(supabase,{organizationId:organization.id,period},from,to,()=>supabase.from("project_staffing_assignments")
      .select(withNeed?`${assignmentColumns}, staffing_need_id`:assignmentColumns,{count:'exact'})
      .eq("organization_id",organization.id).order('id').range(from,to)
      .overrideTypes<StaffingAssignment[],{merge:false}>());
  };

  let historicalTimeProjection = false;
  let historicalSkillProjection = false;
  const [
    settingsResult,
    clientsResult,
    projectsResult,
    projectOverviewResult,
    employeeOverviewResult,
    assignmentsResult,
    needsResult,
    timeEntriesResult,
    skillMatchesResult,
    peopleResult,taskPlansResult,
  ] = await Promise.all([
    supabase.from("hr_settings" as never)
      .select(
        "default_weekly_hours, default_daily_hours, default_annual_working_days, default_currency",
      )
      .eq("organization_id", organization.id)
      .maybeSingle(),

    supabase.from("project_clients" as never)
      .select("id, code, name, status")
      .eq("organization_id", organization.id)
      .order("name"),

    supabase.from("project_projects" as never)
      .select(
        "id, organization_id, client_id, code, name, status, priority, start_date, end_date, project_manager_employee_id, billing_model, budget_amount, sold_amount, target_margin_rate",
      )
      .eq("organization_id", organization.id)
      .order("name"),

    supabase.from("project_staffing_project_overview" as never)
      .select("*")
      .eq("organization_id", organization.id)
      .order("project_name"),

    supabase.from("project_staffing_employee_overview" as never)
      .select("*")
      .eq("organization_id", organization.id)
      .order("full_name"),

    staffingAssignmentCollection(readAssignments)
      .then(data=>({data,error:null})).catch(error=>({data:null,error})),

    supabase.from("project_staffing_needs" as never)
      .select(
        "id, project_id, code, title, staffing_status, priority, start_date, end_date, requested_hours, requested_job_id, requested_function_id, target_daily_rate, maximum_daily_cost, target_margin_rate",
      )
      .eq("organization_id", organization.id),

    (period ? resourcePagedCollection<CanonicalTimeActivity & {id:string}>(async (from,to) => {
      const canonical = 'id,employee_id,canonical_project_id,activity_date,total_hours,validation_manager_status,manager_validated_at,archived_at';
      const historicalColumns = 'id,employee_id,activity_date,total_hours,validation_manager_status,manager_validated_at,archived_at';
      type TimePage = (CanonicalTimeActivity & {id:string})[];
      const scoped = (columns: typeof canonical | typeof historicalColumns) => supabase.from('hr_time_activity_entries')
        .select(columns,{count:'exact'}).eq('organization_id',organization.id)
        .gte('activity_date',period.from).lte('activity_date',period.to)
        .eq('validation_manager_status','approved').is('archived_at',null).order('id').range(from,to)
        .overrideTypes<TimePage,{merge:false}>();
      if (historicalTimeProjection) return scoped(historicalColumns);
      const { result, historical } = await readResourceColumns(
        () => scoped(canonical), () => scoped(historicalColumns), 'canonical_project_id',
      );
      historicalTimeProjection = historical;
      return result;
    },row=>row.id,500,100000) : Promise.resolve([]))
      .then(data=>({data,error:null})).catch(error=>({data:null,error})),

    includeSkillMatches ? resourcePagedCollection<SkillMatch>(async (from,to)=>{
      const fields="organization_id,staffing_need_id,project_id,staffing_need_title,start_date,end_date,requested_hours,employee_id,full_name,employee_number,job_name,function_name,department_name,required_skill_count,matched_skill_count,unknown_skill_count,skill_match_rate,loaded_daily_cost,loaded_hourly_cost";
      const scoped=(columns:string)=>supabase.from("project_staffing_skill_match_overview" as never)
        .select(columns,{count:"exact"}).eq("organization_id",organization.id)
        .order("staffing_need_id").order("employee_id").range(from,to)
        .overrideTypes<SkillMatch[],{merge:false}>();
      const historicalFields=fields.replace("unknown_skill_count,","");
      if(historicalSkillProjection)return scoped(historicalFields);
      // Legacy matches remain visible, but they cannot prove skill coverage.
      const {result,historical}=await readResourceColumns(()=>scoped(fields),()=>scoped(historicalFields),"unknown_skill_count");
      historicalSkillProjection=historical;
      return result;
    },row=>JSON.stringify([row.staffing_need_id,row.employee_id]))
      .then(data=>({data,error:null})).catch(error=>({data:null,error})) : Promise.resolve({data:[],error:null}),
    supabase.from('hr_employees').select('id,organization_id,site_id,country_code,arrival_date,departure_date,job_id,function_id,site:hr_sites(country_code)').eq('organization_id',organization.id),
    resourcePagedCollection<ResourceTaskPlan>((from,to)=>supabase.from('project_tasks').select('id,project_id,parent_task_id,task_kind,status,archived_at,assignee_employee_id,start_date,due_date,planned_hours',{count:'exact'}).eq('organization_id',organization.id).order('id').range(from,to),row=>row.id)
      .then(data=>({data,error:false})).catch(()=>({data:[] as ResourceTaskPlan[],error:true})),
  ]);

  const sourceError = resourceSourceUnavailable([
    {source:'Paramètres RH',error:settingsResult.error},
    {source:'Clients',error:clientsResult.error},
    {source:'Projets',error:projectsResult.error},
    {source:'Synthèse des affectations par projet',error:projectOverviewResult.error},
    {source:'Synthèse des ressources',error:employeeOverviewResult.error},
    {source:'Affectations',error:assignmentsResult.error},
    {source:'Besoins de ressources',error:needsResult.error},
    {source:'Temps approuvés',error:timeEntriesResult.error},
    {source:'Correspondances de compétences',error:skillMatchesResult.error},
  ]);
  if (sourceError) throw sourceError;
  // Paginated collections have already verified their exact counts.
  for(const result of [clientsResult,projectsResult,projectOverviewResult,employeeOverviewResult,needsResult])assertResourceCollectionComplete(result.data);

  const employeeOverview=(employeeOverviewResult.data??[]) as EmployeeOverview[];
  const knownPeople=new Map<string,ResourcePerson>((peopleResult.data??[]).map(person=>[person.id,person]));
  for(const employee of employeeOverview){
    if(!knownPeople.has(employee.employee_id))knownPeople.set(employee.employee_id,{id:employee.employee_id});
  }
  const employeeIds=[...knownPeople.keys()];
  const contractSource = readStaffingContractInputs(
    organization.id, employeeIds, period,
    inputs => supabase.rpc(staffingContractInputsRpc as never, inputs as never),
    async () => {
      const [contracts, schedules] = await Promise.all([
        supabase.from('hr_employee_contracts')
          .select('id,employee_id,status,is_primary,start_date,end_date,weekly_hours,daily_working_hours,activity_rate,working_time_type,work_schedule_id,weekly_pattern,weekly_work_pattern')
          .eq('organization_id', organization.id),
        supabase.from('hr_work_schedules')
          .select('id,monday_hours,tuesday_hours,wednesday_hours,thursday_hours,friday_hours,saturday_hours,sunday_hours')
          .eq('organization_id', organization.id),
      ]);
      if (contracts.error || schedules.error) throw contracts.error ?? schedules.error;
      assertResourceCollectionComplete(contracts.data);
      assertResourceCollectionComplete(schedules.data);
      return {contracts: contracts.data ?? [], schedules: schedules.data ?? []};
    },
  ).catch(error => {
    throw resourceSourceUnavailable([{source:'Capacité contractuelle',error}]) ?? error;
  });

  const absenceSource = readResourceCapacityAbsences(
    organization.id,employeeIds,period,
    args=>supabase.rpc('p6one_hr_capacity_absences' as never,args as never),
  );
  const [contractInputs,absenceResult] = await Promise.all([contractSource,absenceSource]);
  const absenceDenied=typeof absenceResult.error==='object'&&absenceResult.error!==null
    &&('code' in absenceResult.error)&&absenceResult.error.code==='42501';
  const missingAbsences=missingResourceCapacityRpc(absenceResult.error)||absenceDenied;
  const absenceError = !missingAbsences && resourceSourceUnavailable([
    {source:'Absences applicables à la capacité',error:absenceResult.error},
  ]);
  if(absenceError) throw absenceError;
  const references = contractInputs.calendarReferences;
  let people:ResourcePerson[];
  let calendars:ResourceSources['calendars'];
  let holidays:ResourceSources['holidays'];
  if(references) {
    people=staffingPeopleWithVisibleSites(organization.id,references.people,peopleResult.error?null:peopleResult.data);
    const ids=new Set(references.people.flatMap(person=>person.calendar_id?[person.calendar_id]:[]));
    calendars=[...ids].map(id=>({id,site_id:null,country_code:null,is_default:false,is_active:true}));
    holidays=references.holidays;
  } else {
    const [calendarResult,holidayResult]=await Promise.all([
      supabase.from('hr_holiday_calendars').select('id,site_id,country_code,is_default,is_active,created_at').eq('organization_id',organization.id),
      supabase.from('hr_holidays').select('calendar_id,holiday_date,is_working_day,hours_override').eq('organization_id',organization.id),
    ]);
    const referenceError=resourceSourceUnavailable([
      {source:'Références des ressources',error:peopleResult.error},
      {source:'Calendriers',error:calendarResult.error},
      {source:'Jours fériés',error:holidayResult.error},
    ]);
    if(referenceError) throw referenceError;
    for(const result of [peopleResult,calendarResult,holidayResult])assertResourceCollectionComplete(result.data);
    people=[...knownPeople.values()];
    calendars=calendarResult.data??[];
    holidays=holidayResult.data??[];
  }


  return {
    taskPlans:taskPlansResult.error?{available:false,rows:[],reason:'Planning Projet inaccessible ou au-delà du périmètre complet chargé ; aucune somme partielle.'}:{available:true,rows:taskPlansResult.data,reason:null},
    actualSourceAvailable:!!period,
    sourceNotices:[
      ...(missingAbsences ? ['missingAbsences' as const] : []),
      ...(historicalTimeProjection ? ['historicalTime' as const] : []),
      ...(historicalSkillProjection ? ['historicalSkills' as const] : []),
    ],
    capacitySources:{absencesAvailable:!missingAbsences,contracts:contractInputs.contracts,schedules:contractInputs.schedules,calendars,holidays,absences:absenceResult.data??[]},
    resourcePeople:people,
    organization,
    settings: (settingsResult.data ?? null) as HrSettings | null,
    clients: (clientsResult.data ?? []) as ClientRecord[],
    projects: (projectsResult.data ?? []) as ProjectRecord[],
    projectOverview: (projectOverviewResult.data ?? []) as ProjectOverview[],
    employeeOverview,
    contracts: contractInputs.contracts,
    absences: [],
    assignments: assignmentsResult.data ?? [],
    assignmentNeedLinksAvailable,
    needs: (needsResult.data ?? []) as StaffingNeed[],
    timeEntries: resourceTimeEntries(timeEntriesResult.data ?? []) as TimeEntry[],
    skillMatches: (skillMatchesResult.data ?? []) as SkillMatch[],
    staffingProfiles: new Map((peopleResult.error?[]:peopleResult.data??[]).map(person=>[person.id,{job_id:person.job_id,function_id:person.function_id}])),
  };
}
