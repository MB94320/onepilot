'use client';
import {useMemo} from 'react';
import {useQuery} from '@tanstack/react-query';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/client';
import {isEligibleEmployee,type ResourcePerson,type ResourceContract,type ResourceAssignment,type WorkSchedule,type HolidayCalendar,type CalendarException,type AbsenceOverview} from '@/lib/projects/resourceWorkloadEngine';
import {type CanonicalTimeActivity} from '@/lib/hr/resourceTime';
import {resourceSkillReadProjection,type ResourceSkillProjectionSource} from '@/lib/hr/resourceSkillProjection';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {readStaffingContractInputs,staffingContractInputsRpc} from '@/lib/hr/resourceStaffingContractInputs';
import {resource360Measurements} from '@/lib/hr/resource360Measurements';
import {readStaffingAssignmentPage} from '@/lib/hr/staffingAssignmentRead';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {ResourceKpiCard} from './ResourceKpiCard';
import {CalendarClock,UsersRound,Clock3,Activity} from 'lucide-react';
import {P6PulseIcon} from '@/components/branding/P6PulseIcon';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {P6SemanticBadge,P6Button,P6EmptyState,P6Loading} from '@/components/p6/P6Primitives';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {staffingResourceNeedsHref} from '@/lib/hr/resourceStaffingCandidates';
import {resource360SkillsCopy,resource360SkillsHref} from '@/lib/hr/resource360SkillsNavigation';
import {resource360TimeCopy,resource360TimeHref,validResource360Period} from '@/lib/hr/resource360TimeNavigation';
import {pulseResourceLaunchHref} from '@/lib/business/assistantPreparationContext';

type Skill=ResourceSkillProjectionSource&{evidence:string|null;catalog:{name:string;criticality:string|null}|null};
type Assignment=ResourceAssignment&{id:string;allocation_percent:number;assignment_reason:string|null;project:{name:string;code:string}|null};
const db=createClient();
const canonicalResourceId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const assignmentLabels:Record<string,string>={proposed:'Proposée',planned:'Planifiée',confirmed:'Confirmée',active:'Active',completed:'Terminée',cancelled:'Annulée'};
const readable=<T,>(result:PromiseSettledResult<{data:unknown;error:unknown}>,limit=1000):T[]|null=>{
 if(result.status!=='fulfilled')return null;
 const {data,error}=result.value;
 return !error&&Array.isArray(data)&&data.length<limit?data as T[]:null;
};
const hours=(n:number|null)=>n===null||!Number.isFinite(n)?'Non renseigné':`${new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(n)} h`;
const today=()=>{const now=new Date();return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;};

/** A permissioned projection, not a new resource master. No nominal identity
 * joins, legacy actual fallback, inferred skill validation or client audit. */
export function Resource360({organizationId,employeeId}:{organizationId:string;employeeId:string}){
 const {active,allowedModules,loading:tenantLoading,error:tenantError}=useP6Tenant();
 const english=useP6SelectorLanguage()==='EN';
 const timeCopy=resource360TimeCopy(english),skillsCopy=resource360SkillsCopy(english);
 const defaults=useMemo(()=>{const date=today();return {from:date.slice(0,8)+'01',to:date,section:'overview'};},[]);
 const [period,setPeriod]=useWorkspaceQuery(defaults,{from:'resource.from',to:'resource.to',section:'resource.section'});
 const section=['overview','assignments','skills','history'].includes(period.section)?period.section:'overview';
 const valid=validResource360Period(period.from,period.to);
 const query=useQuery({queryKey:['resource-360','skill-truth-v2',organizationId,employeeId,period.from,period.to],enabled:valid,queryFn:async()=>{
  const results=await Promise.allSettled([
   (async()=>{
    const full=await db.from('hr_employees').select('id,is_active,employment_status,site_id,country_code,arrival_date,departure_date,site:hr_sites(country_code)').eq('organization_id',organizationId).eq('id',employeeId).maybeSingle();
    if(full.error||full.data)return full;
    return db.from('p6_hr_safe_directory' as never).select('id,is_active,employment_status')
     .eq('organization_id',organizationId).eq('id',employeeId).maybeSingle()
     .overrideTypes<{id:string;is_active:boolean|null;employment_status:string|null},{merge:false}>();
   })(),
   readStaffingContractInputs(organizationId,[employeeId],{from:period.from,to:period.to},
    inputs=>db.rpc(staffingContractInputsRpc as never,inputs as never),
    async()=>{
     const [contracts,schedules]=await Promise.allSettled([
      db.from('hr_employee_contracts').select('employee_id,status,is_primary,start_date,end_date,working_time_type,activity_rate,work_schedule_id,weekly_pattern,weekly_work_pattern').eq('organization_id',organizationId).eq('employee_id',employeeId).lte('start_date',period.to).or('end_date.is.null,end_date.gte.'+period.from).limit(1000),
      db.from('hr_work_schedules').select('id,monday_hours,tuesday_hours,wednesday_hours,thursday_hours,friday_hours,saturday_hours,sunday_hours').eq('organization_id',organizationId).limit(1000),
     ]);
     const contractRows=readable<ResourceContract>(contracts),scheduleRows=readable<WorkSchedule>(schedules);
     if(!contractRows||!scheduleRows)throw Error('RESOURCE_CONTRACT_CAPACITY_UNAVAILABLE');
     return {contracts:contractRows,schedules:scheduleRows};
    }),
   db.rpc('p6one_hr_capacity_absences' as never,{p_organization_id:organizationId,p_employee_id:employeeId,p_from:period.from,p_to:period.to} as never),
   (async()=>{
    type Booking=Omit<Assignment,'project'>&{project?:Assignment['project']};
    const scope={organizationId,employeeId,period:{from:period.from,to:period.to}};
    const assignments=await readStaffingAssignmentPage<Booking>(db,scope,0,999,()=>db.from('project_staffing_assignments')
     .select('id,employee_id,project_id,assignment_status,start_date,end_date,planned_hours,allocation_percent,assignment_reason,project:project_projects(name,code)',{count:'exact'})
     .eq('organization_id',organizationId).eq('employee_id',employeeId).lte('start_date',period.to).gte('end_date',period.from).order('id').range(0,999)
     .overrideTypes<Booking[],{merge:false}>());
    if(assignments.error||!assignments.data)return assignments;
    const projectIds=[...new Set(assignments.data.filter(row=>row.project===undefined).map(row=>row.project_id))];
    const projects=new Map<string,NonNullable<Assignment['project']>>();
    for(let start=0;start<projectIds.length;start+=100){
     const result=await db.from('project_projects').select('id,name,code')
      .eq('organization_id',organizationId).in('id',projectIds.slice(start,start+100));
     for(const project of result.data??[])projects.set(project.id,project);
    }
    return {...assignments,data:assignments.data.map(row=>({...row,project:row.project??projects.get(row.project_id)??null}))};
   })(),
   db.from('hr_time_activity_entries').select('employee_id,canonical_project_id,activity_date,total_hours,validation_manager_status,manager_validated_at,archived_at').eq('organization_id',organizationId).eq('employee_id',employeeId).gte('activity_date',period.from).lte('activity_date',period.to).limit(1000),
   resourcePagedCollection<Skill>(async(from,to)=>{const result=await db.from('hr_employee_skills').select('id,employee_id,canonical_skill_id,initial_level,self_assessed_level,current_level,level,target_level,validation_status,validated_at,validated_by_employee_id,valid_until,archived_at,status,evidence,catalog:hr_skill_catalog(name,criticality)',{count:'exact'}).eq('organization_id',organizationId).eq('employee_id',employeeId).is('archived_at',null).order('id').range(from,to);return {data:result.data as unknown as Skill[]|null,count:result.count,error:result.error};},row=>row.id),
  ]);
  const [person,contractInputs,absences,assignments,actual,skills]=results;
  if(person.status!=='fulfilled'||person.value.error||person.value.data?.id!==employeeId)throw Error('RESOURCE_IDENTITY_UNAVAILABLE');
  const inputs=contractInputs.status==='fulfilled'?contractInputs.value:null;
  const references=inputs?.calendarReferences;
  let calendarRows:HolidayCalendar[]|null=null,holidayRows:readonly CalendarException[]|null=null;
  if(references){
   const ids=new Set(references.people.flatMap(item=>item.calendar_id?[item.calendar_id]:[]));
   calendarRows=[...ids].map(id=>({id,site_id:null,country_code:null,is_default:false,is_active:true}));
   holidayRows=references.holidays;
  }else if(inputs){
   const [calendars,holidays]=await Promise.allSettled([
    db.from('hr_holiday_calendars').select('id,site_id,country_code,is_default,is_active,created_at').eq('organization_id',organizationId).limit(1000),
    db.from('hr_holidays').select('calendar_id,holiday_date,is_working_day,hours_override').eq('organization_id',organizationId).gte('holiday_date',period.from).lte('holiday_date',period.to).limit(1000),
   ]);
   calendarRows=readable<HolidayCalendar>(calendars);
   holidayRows=readable<CalendarException>(holidays);
  }
  const absenceRows=readable<AbsenceOverview>(absences);
  const bookings=readable<Assignment>(assignments),actualRows=readable<CanonicalTimeActivity>(actual);
  const scheduleReady=inputs!==null&&calendarRows!==null&&holidayRows!==null;
  const sources={
    contracts:scheduleReady?inputs.contracts:[],schedules:inputs?.schedules??[],calendars:calendarRows??[],
    holidays:holidayRows??[],absences:absenceRows??[],absencesAvailable:absenceRows!==null,
  };
  const resource={...person.value.data,...references?.people[0]};
  return {
   resourceId:resource.id,eligible:resource.is_active===true&&typeof resource.employment_status==="string"&&
    isEligibleEmployee({is_active:true,employment_status:resource.employment_status}),bookings,skills:skills.status==='fulfilled'?skills.value:null,
   partial:!scheduleReady||absenceRows===null||bookings===null||actualRows===null||skills.status!=='fulfilled',
   measured:resource360Measurements(resource as unknown as ResourcePerson,period.from,period.to,sources,scheduleReady,bookings,actualRows),
  };
 }});
 const skillAsOf=today(),skillRows=resourceSkillReadProjection(query.data?.skills??[],skillAsOf);
 const prefix=`/${organizationId}/rh`;
 const projectsRoot=active&&active.id===organizationId&&allowedModules.includes('projects')
  ?`/${encodeURIComponent(active.slug||active.id)}/projects`:null;
 const resourceId=query.data?.resourceId;
 const resourceOrigin=valid&&query.isSuccess&&!query.isFetching&&!query.isPlaceholderData&&!tenantLoading&&!tenantError&&active?.id===organizationId&&
   allowedModules.includes('resources')&&resourceId===employeeId?active.slug||active.id:null;
 const timeHref=resourceOrigin?resource360TimeHref(resourceOrigin,employeeId,period.from,period.to,section):null;
 const skillsHref=resourceOrigin?resource360SkillsHref(resourceOrigin,employeeId,period.from,period.to,section):null;
 const staffingNeedsHref=resourceOrigin&&query.data?.eligible?staffingResourceNeedsHref(resourceOrigin,employeeId):null;
 const assistantHref=resourceOrigin&&allowedModules.includes('documents')
  ?pulseResourceLaunchHref(resourceOrigin,employeeId,period.from,period.to,section):null;
 return <section className="space-y-5" aria-label="Ressource 360">
  <header><h2 className="text-base font-semibold">Ressource 360</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Sources canoniques · période mesurée · aucune affectation ne vaut preuve de temps réel.</p></header>
  <P6WorkflowSelector presentation="segmented" label="Lecture Ressource 360" value={section} onChange={section=>setPeriod({section})} items={[{key:'overview',label:'Synthèse'},{key:'assignments',label:'Affectations'},{key:'skills',label:'Compétences'},{key:'history',label:'Historique'}]}/>
  {(!valid||['overview','assignments'].includes(section))&&<div className="grid grid-cols-2 gap-3"><label className="block space-y-1 text-xs">Du<P6DateInput aria-label="Début de période Ressource 360" className="w-full min-w-0" value={period.from} onValueChange={value=>setPeriod({from:value})}/></label><label className="block space-y-1 text-xs">Au<P6DateInput aria-label="Fin de période Ressource 360" className="w-full min-w-0" value={period.to} onValueChange={value=>setPeriod({to:value})}/></label></div>}
  {!valid?<p role="alert">Choisissez une période valide de 367 jours maximum.</p>:query.isLoading?<P6Loading label="Chargement des sources RH…"/>:query.error?<P6EmptyState title={english?'Resource unavailable':'Ressource indisponible'} description={english?'The identity of this resource could not be confirmed in the current organization.':'L’identité de cette ressource n’a pas pu être confirmée dans l’organisation active.'} action={<P6Button onClick={()=>void query.refetch()}>{english?'Retry':'Réessayer'}</P6Button>}/>:query.data&&<>
   {query.data.partial&&<p role="status" className="rounded-lg border p-3 text-sm">{english?'Some sources are unavailable. Unconfirmed measures are shown as unavailable.':'Certaines sources sont indisponibles. Les mesures non confirmées sont signalées.'}</p>}
   {section==='overview'&&<><div className="grid gap-3 sm:grid-cols-2">
    <ResourceKpiCard label="Capacité nette" value={hours(query.data.measured.capacity)} available={query.data.measured.capacity!==null} description="Contrat et calendrier applicables, moins absences approuvées." icon={CalendarClock}/>
    <ResourceKpiCard label="Charge affectée" value={hours(query.data.measured.assigned)} available={query.data.measured.assigned!==null} description="Affectations planifiées, confirmées ou actives." icon={UsersRound}/>
    <ResourceKpiCard label="Charge réelle validée" value={hours(query.data.measured.actual)} available={query.data.measured.actual!==null} description="Uniquement Temps canonique approuvé." icon={Clock3}/>
    <ResourceKpiCard label="Solde capacité / engagements" value={hours(query.data.measured.availability)} available={query.data.measured.availability!==null} description="Solde de la période, distinct du statut courant ; un solde négatif signale une surcharge." icon={Activity}/>
   </div>
   <p className="text-sm text-slate-600 dark:text-slate-300">Charge planifiée par tâche : mesure distincte non disponible dans cette projection. Les besoins de staffing ne sont pas automatiquement une charge nominative.</p>
   {!query.data.eligible&&<p role="alert" className="rounded border border-amber-400 p-3 text-sm">Le statut courant ne permet pas de mobiliser cette ressource. La capacité historique du contrat n’est pas une disponibilité actuelle.</p>}
   {query.data.measured.overload!==null&&query.data.measured.overload>0&&<p role="alert" className="rounded-lg border border-amber-500 p-3">Surcharge sur la période : {hours(query.data.measured.overload)}. Vérifiez les engagements avant tout nouvel arbitrage.</p>}
   </>}
   {section==='assignments'&&(query.data.bookings===null?<P6EmptyState title={english?'Assignments unavailable':'Affectations indisponibles'}/>:<P6DataTable label="Affectations de la ressource" rows={query.data.bookings} canCopy={false} canExport={false} contextKey="resource360-assignments" columns={[
    {key:'project',label:'Projet',value:r=>r.project?[r.project.code,r.project.name].filter(Boolean).join(' · '):'Projet non accessible'},
    {key:'start',label:'Début',value:r=>r.start_date,filter:{kind:'date'},render:r=>formatP6Date(r.start_date)},{key:'end',label:'Fin',value:r=>r.end_date,filter:{kind:'date'},render:r=>formatP6Date(r.end_date)},
    {key:'status',label:'Statut',value:r=>assignmentLabels[r.assignment_status]??'État non renseigné',render:r=><P6SemanticBadge semanticValue={String(r.assignment_status??'')} label={assignmentLabels[r.assignment_status]??'État non renseigné'}/>},
    {key:'hours',label:'Affecté (h)',value:r=>r.planned_hours,render:r=>hours(r.planned_hours)},
    {key:'allocation',label:'Allocation (%)',value:r=>r.allocation_percent*100},
   ]} actions={projectsRoot?r=>r.project&&canonicalResourceId.test(r.project_id)?<Link className={goldenSecondaryButtonClassName} prefetch={false} href={`${projectsRoot}/${encodeURIComponent(r.project_id)}?view=team`}>Ouvrir le projet</Link>:null:undefined}/>)}
   {section==='skills'&&(query.data.skills===null?<P6EmptyState title={english?'Skills unavailable':'Compétences indisponibles'}/>:<P6DataTable label="Compétences de la ressource" rows={skillRows} canCopy={false} canExport={false} contextKey="resource360-skills" legend={'Compétences au '+formatP6Date(skillAsOf)+' · déclaré / enregistré distinct du validé ; l’écart n’est calculé que sur une validation prouvée. La période sélectionnée pour la charge ne date pas rétroactivement ces évaluations.'} columns={[
    {key:'skill',label:'Compétence canonique',value:r=>r.catalog?.name??(r.canonical_skill_id?'Compétence non accessible':'Référence historique non remappée')},
    {key:'initial',label:'Niveau initial',value:r=>r.initialLevel,render:r=>r.initialLevel??'Non renseigné',secondary:true},
    {key:'self',label:'Auto-évaluation',value:r=>r.selfLevel,render:r=>r.selfLevel??'Non renseignée',secondary:true},
    {key:'recorded',label:'Niveau enregistré',value:r=>r.recordedLevel,render:r=>r.recordedLevel??'Non évalué'},
    {key:'validated',label:'Niveau validé',value:r=>r.validatedLevel,render:r=>r.validatedLevel??'Non prouvé'},
    {key:'validation',label:'Validation',value:r=>r.validationLabel,render:r=><P6SemanticBadge label={r.validationLabel} tone={r.validationTone}/>},
    {key:'target',label:'Niveau cible',value:r=>r.targetLevel,render:r=>r.targetLevel??'Non renseigné'},
    {key:'gap',label:'Écart prouvé',value:r=>r.provenGap,render:r=>r.provenGap??'Non calculable'},
    {key:'validity',label:'Validité',value:r=>r.valid_until??null,filter:{kind:'date'},render:r=>formatP6Date(r.valid_until),secondary:true},
    {key:'evidence',label:'Preuve / commentaire enregistré',value:r=>r.evidence??null,secondary:true},
   ]}/>)}
   {section==='history'&&<ResourceAuditPanel organizationId={organizationId} employeeId={employeeId}/>}
  </>}
  <nav aria-label="Actions Ressource 360" className="flex flex-wrap gap-2 text-sm"><Link className={goldenSecondaryButtonClassName} href={`${prefix}/charge?charge_view=employees&charge_resource=${encodeURIComponent(employeeId)}`}>Staffing & capacité</Link>{staffingNeedsHref&&<Link className={goldenSecondaryButtonClassName} href={staffingNeedsHref} prefetch={false}>{english?'Find staffing needs':'Rechercher des missions'}</Link>}{skillsHref&&<Link className={goldenSecondaryButtonClassName} href={skillsHref} prefetch={false}>{skillsCopy.open}</Link>}{timeHref&&<Link className={goldenSecondaryButtonClassName} href={timeHref} prefetch={false}>{timeCopy.open}</Link>}<Link className={goldenSecondaryButtonClassName} href={`${prefix}/onboarding?resource=${encodeURIComponent(employeeId)}`}>Plan d’intégration</Link><Link className={goldenSecondaryButtonClassName} href={`${prefix}/entretiens?resource=${encodeURIComponent(employeeId)}`}>Entretiens</Link>
   {assistantHref&&<Link className={goldenSecondaryButtonClassName} href={assistantHref} prefetch={false}><P6PulseIcon className="h-4 w-4" aria-hidden/>{english?'Prepare leave review with P6ONE Pulse':'Préparer la lecture des absences avec P6ONE Pulse'}</Link>}
  </nav>
 </section>;
}
