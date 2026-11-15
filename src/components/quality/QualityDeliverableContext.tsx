'use client';
import {useState} from 'react';
import Link from 'next/link';
import {ArrowLeft} from 'lucide-react';
import {useSearchParams} from 'next/navigation';
import {useQuery} from '@tanstack/react-query';
import {createClient} from '@/lib/supabase/client';
import {P6Button,P6CoverageNotice,P6Drawer,P6EmptyState,P6PropertyGrid,P6SectionCard} from '@/components/p6/P6Primitives';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {P6RecordStatusBadge,P6SemanticBadge} from '@/components/p6/P6BusinessBadge';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import ProjectEntityForm from '@/components/projects/ProjectEntityForm';
import {ProjectDeliverableCreateForm} from '@/components/projects/ProjectDeliverableCreateForm';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {projectFieldOptions} from '@/lib/projects/projectFieldReferences';
import {projectDeliverableMilestoneSource,projectDeliverablePlanningSource,projectDeliverableReturnHref,projectPlanningTaskId} from '@/lib/projects/projectDetailNavigation';
import {QualityDeliverableReadError,findQualityDeliveryControl,qualityDeliverableControlsAvailable,readQualityDeliverableContext} from '@/lib/projects/qualityDeliverableRead';
import {projectDeliveryReviewHref,qualityDeliveryControlHref} from '@/lib/projects/qualityDeliverableNavigation';
import {deliverableReadDecision} from '@/lib/projects/deliverableReadDecision';
import {ProjectDeliverableEvidence} from '@/components/projects/ProjectDeliverableEvidence';
import {requirementDeliveryOrigin,requirementDeliveryReturnHref} from '@/lib/projects/projectRequirementNavigation';

type Row=Record<string,unknown>;
const deliverableTypesEn:Record<string,string>={document:'Document',report:'Report',software:'Software',hardware:'Hardware',service:'Service',other:'Other'};

/** Quality is a contextual entry point, not another deliverable model or delivery workflow. */
export function QualityDeliverableContext({orgId,organizationId,projects,row,initialMode,canWrite,onClose,onSaved}:{orgId:string;organizationId:string;projects:{id:string;code:string;name:string}[];row?:Row;initialMode:'view'|'edit'|'create';canWrite:boolean;onClose:()=>void;onSaved:()=>void}){
 const english=useP6SelectorLanguage()==='EN';
 const text=(fr:string,en:string)=>english?en:fr;
 const searchParams=useSearchParams();
 const tenant=useP6Tenant();
 const copy=english?{
  deliverable:'Deliverable',create:'Create a deliverable',project:'Project *',chooseProject:'Choose an existing project',loading:'Loading the deliverable',unavailable:'Deliverable unavailable',retry:'Retry',
  recordUnavailable:'This deliverable could not be read in the current organization and project.',projectDenied:'Access to this project could not be confirmed for the current session.',projectUnavailable:'The project context is unavailable.',milestonesUnavailable:'Project milestones are unavailable.',
  partial:'Some Project sources are unavailable',staffingPartial:'The deliverable is available in read-only mode. The WBS task and project resources could not be checked.',milestonesPartial:'Project milestones could not be checked. The deliverable is available in read-only mode.',
  controlsUnavailable:'Delivery controls unavailable',ownerUnavailable:'Linked owner unavailable',readOnly:'Editing requires Quality and Project write permissions and available Project sources.',close:'Close',edit:'Edit',
 }:{
  deliverable:'Livrable',create:'Créer un livrable',project:'Projet *',chooseProject:'Choisir un projet existant',loading:'Chargement du livrable',unavailable:'Livrable indisponible',retry:'Réessayer',
  recordUnavailable:'Ce livrable n’a pas pu être relu dans l’organisation et le projet courants.',projectDenied:'L’accès à ce projet n’a pas pu être confirmé pour la session courante.',projectUnavailable:'Le contexte Projet est indisponible.',milestonesUnavailable:'Les jalons du projet sont indisponibles.',
  partial:'Certaines sources Projet sont indisponibles',staffingPartial:'Le livrable est consultable en lecture seule. La tâche WBS et les ressources du projet n’ont pas pu être vérifiées.',milestonesPartial:'Les jalons du projet n’ont pas pu être vérifiés. Le livrable est consultable en lecture seule.',
  controlsUnavailable:'Contrôles de diffusion indisponibles',ownerUnavailable:'Responsable lié indisponible',readOnly:'La modification exige les droits d’écriture Qualité et Projet ainsi que des sources Projet disponibles.',close:'Fermer',edit:'Modifier',
 };
 const [projectId,setProjectId]=useState(String(row?.project_id??''));
 const [mode,setMode]=useState(initialMode);
 const recordId=row?.id?String(row.id):null;
 const query=useQuery({queryKey:['quality-deliverable-context',orgId,organizationId,projectId,recordId],enabled:Boolean(projectId),refetchOnMount:'always',retry:false,queryFn:({signal})=>{
  const db=createClient();
  return readQualityDeliverableContext({organizationId,projectId,recordId,
   readStaffing:()=>fetch(`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/staffing?view=references`,{signal,cache:'no-store'}),
   readProjectReference:()=>fetch("/api/organizations/"+encodeURIComponent(orgId)+"/projects/"+encodeURIComponent(projectId)+"/staffing?view=project-reference",{signal,cache:'no-store'}),
   readDeliverable:async()=>{
    const result=await db.from('project_deliverables').select('*').eq('organization_id',organizationId).eq('project_id',projectId).eq('id',recordId??'').is('archived_at',null).abortSignal(signal).maybeSingle();
    return result.error?null:result.data;
   },
   readMilestones:async milestoneId=>{
    const milestones=db.from('project_milestones').select('id,name,organization_id,project_id,archived_at').eq('organization_id',organizationId).eq('project_id',projectId).is('archived_at',null);
    const result=await (milestoneId?milestones.eq('id',milestoneId):milestones).abortSignal(signal);
    if(result.error)throw result.error;
    return result.data??[];
   },
  });
 }});
 const canReturnToProject=!tenant.loading&&!tenant.error&&!tenant.switching&&tenant.active?.id===organizationId&&
  (tenant.active.id===orgId||tenant.active.slug===orgId)&&tenant.allowedModules.includes('projects')&&tenant.allowedModules.includes('quality');
 const requirementOrigin=canReturnToProject&&query.isFetchedAfterMount&&!query.isFetching&&!query.error&&query.data?.record
  ?requirementDeliveryOrigin(organizationId,query.data.record,searchParams):null;
 const requirement=useQuery<{requirements:unknown[]}>({
  queryKey:['project-requirement-deliverable-return',organizationId,projectId,requirementOrigin?.requirementId,recordId],
  enabled:Boolean(requirementOrigin),refetchOnMount:'always',retry:false,queryFn:async({signal})=>{
   const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/requirements`,{signal,cache:'no-store'});
   const data=await response.json();
   if(!response.ok||!Array.isArray(data?.requirements))throw Error('PROJECT_REQUIREMENT_RETURN_UNAVAILABLE');
   return data;
  },
 });
 const requirementRows=requirement.data?.requirements.filter((row):row is Row=>Boolean(row&&typeof row==='object'&&!Array.isArray(row)))??[];
 const requirementReturnHref=requirement.isFetchedAfterMount&&!requirement.isFetching&&!requirement.error
  ?requirementDeliveryReturnHref(orgId,requirementOrigin,requirementRows):null;
 const canReadControls=canReturnToProject&&query.isFetchedAfterMount&&!query.isFetching&&!query.error&&
  qualityDeliverableControlsAvailable(query.data,organizationId,projectId);
 const controls=useQuery({queryKey:['quality-deliverable-controls',orgId,organizationId,projectId,recordId],
  enabled:canReadControls,refetchOnMount:'always',retry:false,queryFn:async({signal})=>{
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(12_000)]);
  return findQualityDeliveryControl(query.data,organizationId,projectId,async offset=>{
   const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?module=projects&offset=${offset}`,{signal:deadline,cache:'no-store'});
   if(!response.ok)throw Error('DELIVERY_CONTROLS_UNAVAILABLE');
   return response.json() as Promise<unknown>;
  },deadline);
 }});
 if(!projectId)return recordId
  ? <P6Drawer title={copy.deliverable} onClose={onClose}><P6EmptyState title={copy.unavailable} description={copy.recordUnavailable}/></P6Drawer>
  : <P6Drawer title={copy.create} onClose={onClose}><P6SearchableSelect label={copy.project} value={projectId} options={[{value:'',label:copy.chooseProject},...projects.map(p=>({value:p.id,label:`${p.code} · ${p.name}`}))]} onChange={setProjectId}/></P6Drawer>;
 if(query.isPending||!query.isFetchedAfterMount||query.error||!query.data)return <P6Drawer title={copy.deliverable} onClose={onClose}><P6EmptyState title={query.error?copy.unavailable:copy.loading} description={query.error instanceof QualityDeliverableReadError?copy[query.error.reason]:query.error?copy.projectUnavailable:undefined} action={query.error?<P6Button onClick={()=>void query.refetch()}>{copy.retry}</P6Button>:undefined}/></P6Drawer>;
 const {record,staffing,milestones,verifiedProject}=query.data;
 const {clientDecision,firstPass,evidence}=deliverableReadDecision(record,english?'en':'fr');
 const editable=canWrite&&staffing?.canWrite===true&&milestones!==null;
 const controlPage=canReadControls&&controls.isFetchedAfterMount&&!controls.isFetching&&!controls.error?
  controls.data??null:null;
 const control=controlPage?.control;
 const controlHref=controlPage&&record?qualityDeliveryControlHref(orgId,record,[controlPage.control],searchParams,controlPage.offset):null;
 const reviewHref=controlHref&&control?.policyConfigured&&record
  ?projectDeliveryReviewHref(orgId,record,[control],new URLSearchParams(controlHref.split('?')[1])):null;
 const internalControlLabel=!canReadControls||controls.error?copy.controlsUnavailable:controls.isPending||!controls.isFetchedAfterMount?(english?'Loading controls…':'Lecture des contrôles…'):!control?copy.controlsUnavailable:typeof control.internalChecksComplete!=='boolean'?(english?'Internal controls not assessed':'Contrôles internes non évalués'):control.internalChecksComplete?(english?'Internal controls approved':'Contrôles internes validés'):control.policyConfigured?(english?'Internal controls pending':'Contrôles internes à compléter'):(english?'Control policy required':'Politique de contrôle à configurer');
 if(mode==='create'&&editable&&staffing&&milestones)return <ProjectDeliverableCreateForm orgId={organizationId} projectId={projectId} tasks={staffing.tasks.map(t=>({id:t.id,name:t.name,due_date:t.dueDate??undefined,assignee_employee_id:t.responsibleId??undefined}))} milestones={milestones} people={staffing.people} onClose={onClose} onSaved={onSaved}/>;
 if(mode==='edit'&&editable&&record)return <ProjectEntityForm table="project_deliverables" row={record} organizationId={organizationId} projectId={projectId} canSave={editable} onClose={onClose} onSaved={onSaved}/>;
 const missing=text('Non renseigné','Not provided');
 const label=(field:string)=>String(record?.[field]??missing);
 const planningSource=record?projectDeliverablePlanningSource(orgId,{project_id:record.project_id,task_id:record.task_id},staffing??{tasks:[]},searchParams):null;
 const milestoneSource=record&&canReturnToProject&&!query.isFetching?projectDeliverableMilestoneSource(orgId,record,staffing?.project??verifiedProject,milestones,searchParams):null;
 const linkedMilestoneId=projectPlanningTaskId(record?.milestone_id);
 const linkedMilestones=linkedMilestoneId&&canReturnToProject&&!query.isFetching?milestones?.filter(milestone=>projectPlanningTaskId(milestone.id)===linkedMilestoneId):undefined;
 const milestoneName=linkedMilestones?.length===1?linkedMilestones[0].name:null;
 const projectReturnHref=record&&canReturnToProject&&!query.isFetching?projectDeliverableReturnHref(orgId,organizationId,record,staffing?.project??verifiedProject,searchParams):null;
 const planningCopy=english?{title:'Schedule and source links',planned:'Planned date',replanned:'Rescheduled date',task:'WBS / task',milestone:'Milestone',open:'Open task in Project Planning',notLinked:'No task linked',unavailable:'Linked task unavailable in the current project scope',unverified:'Linked task could not be verified',milestoneUnavailable:'Linked milestone unavailable in this project',milestoneUnverified:'Linked milestone could not be verified',milestoneNotLinked:'No milestone linked'}:{title:'Planning et liens sources',planned:'Date planifiée',replanned:'Date replanifiée',task:'WBS / tâche',milestone:'Jalon',open:'Ouvrir la tâche dans le planning Projet',notLinked:'Aucune tâche liée',unavailable:'Tâche liée indisponible dans le périmètre du projet',unverified:'Tâche liée non vérifiable',milestoneUnavailable:'Jalon lié indisponible dans ce projet',milestoneUnverified:'Jalon lié non vérifiable',milestoneNotLinked:'Aucun jalon lié'};
 const milestoneLabel=record?.milestone_id==null||record.milestone_id===''?planningCopy.milestoneNotLinked:
  !linkedMilestoneId||!linkedMilestones||linkedMilestones.length>1?planningCopy.milestoneUnverified:
  milestoneName??planningCopy.milestoneUnavailable;
 const dateOptions={locale:english?'en':'fr',fallback:missing} as const;
 return <P6Drawer size="large" expandable title={record?label('name'):copy.create} subtitle={record?label('code'):undefined} onClose={onClose} footer={<><P6Button onClick={onClose}>{copy.close}</P6Button>{requirementReturnHref&&<Link href={requirementReturnHref} className={goldenSecondaryButtonClassName} prefetch={false}><ArrowLeft size={16} aria-hidden/>{text('Revenir à l’exigence source','Back to the source requirement')}</Link>}{projectReturnHref&&<Link href={projectReturnHref} className={goldenSecondaryButtonClassName} prefetch={false}><ArrowLeft size={16} aria-hidden/>{text('Revenir au livrable Projet','Back to the Project deliverable')}</Link>}{record&&<P6Button disabled={!editable} disabledReason={copy.readOnly} onClick={()=>setMode('edit')}>{copy.edit}</P6Button>}</>}>
  {!staffing||!milestones?<P6CoverageNotice title={copy.partial} tone="warning" action={<P6Button loading={query.isFetching} onClick={()=>void query.refetch()}>{copy.retry}</P6Button>}>{!staffing?copy.staffingPartial:copy.milestonesPartial}</P6CoverageNotice>:!editable&&<p className="text-sm">{copy.readOnly}</p>}
  {record&&<><P6SectionCard title={text('Identification et pilotage','Identification and ownership')}><P6PropertyGrid items={[{label:text('Statut de production','Production status'),value:<P6RecordStatusBadge status={String(record.status??'')}/>},{label:'Type',value:(english?deliverableTypesEn[String(record.deliverable_type)]:projectFieldOptions('project_deliverables','deliverable_type')?.find(t=>t.value===record.deliverable_type)?.label)??text('Valeur historique à requalifier','Legacy value to review')},{label:text('Responsable','Owner'),value:record.owner_name?label('owner_name'):record.owner_employee_id?staffing?.people.find(p=>p.id===record.owner_employee_id)?.name??copy.ownerUnavailable:text('Non affecté','Unassigned')},{label:'Description',value:label('description')}]}/></P6SectionCard>
  <P6SectionCard title={planningCopy.title}><P6PropertyGrid items={[
   {label:planningCopy.planned,value:formatP6Date(record.planned_date as string,dateOptions)},
   {label:planningCopy.replanned,value:formatP6Date(record.replanned_date as string,dateOptions)},
   {label:planningCopy.task,value:planningSource?.kind==='linked'?planningSource.name:planningSource?.kind==='unavailable'?(staffing?planningCopy.unavailable:planningCopy.unverified):planningCopy.notLinked},
   {label:planningCopy.milestone,value:milestoneLabel},
  ]}/><div className="mt-3 flex flex-wrap gap-2">{milestoneSource&&<Link className={goldenSecondaryButtonClassName} href={milestoneSource.href} prefetch={false}>{text('Revenir au jalon source','Back to the source milestone')}</Link>}{planningSource?.kind==='linked'&&<Link className={goldenSecondaryButtonClassName} href={planningSource.href} prefetch={false}>{planningSource.fromPlanning?(english?'Back to the source task':'Revenir à la tâche source'):planningCopy.open}</Link>}</div></P6SectionCard>
  <P6SectionCard title={text('Critères, contrôles et décision client','Criteria, checks and client decision')}>
   <p className="whitespace-pre-wrap text-sm">{label('acceptance_criteria')}</p>
   <P6PropertyGrid items={[
    {label:text('Validation interne','Internal approval'),value:<P6SemanticBadge label={internalControlLabel} tone={control?.internalChecksComplete===true?'success':control?.internalChecksComplete===false?'warning':'neutral'}/>},
    {label:text('Transmission constatée','Recorded delivery'),value:formatP6Date(record.actual_delivery_date as string,dateOptions)},
    {label:text('Conforme au premier passage','First-pass quality'),value:firstPass},
    {label:text('Date du premier passage','First-pass assessment date'),value:formatP6Date(record.first_time_right_date as string,dateOptions)},
    {label:text('Décision client','Client decision'),value:<P6SemanticBadge label={clientDecision.label} tone={clientDecision.tone}/>},
    {label:text('Date décision client','Client decision date'),value:formatP6Date(record.accepted_date as string,dateOptions)},
    {label:text('Décideur client','Client decision maker'),value:label('approver_name')},
    {label:text('Référence de preuve enregistrée','Recorded evidence reference'),value:<span className="whitespace-pre-wrap break-all">{evidence.recordedReference??missing}</span>},
    {label:text('Référence mentionnée dans le commentaire de décision','Reference cited in the decision comment'),value:<span className="whitespace-pre-wrap break-all">{evidence.decisionReference??missing}</span>},
    {label:text('Commentaire / réserves','Comments / reservations'),value:<span className="whitespace-pre-wrap break-words">{evidence.comment??missing}</span>},
    {label:text('Motif de rejet','Rejection reason'),value:label('rejection_reason')},
   ]}/>
   {!query.isFetching&&<ProjectDeliverableEvidence row={record} surface="quality"/>}
   <p className="mt-3 text-sm">{text('Validation interne, transmission et décision client sont trois étapes distinctes, avec leurs preuves et décisions historisées.','Internal approval, delivery and the client decision are tracked separately with their own evidence and history.')}</p>
   {evidence.recordedDelivery&&<p className="mt-2 text-sm">{text('La date de remise est enregistrée. La preuve de transmission ne peut pas être vérifiée depuis cette fiche.','The delivery date is recorded. The transmission evidence cannot be verified from this record.')}</p>}
   {canReadControls&&controls.error?.message==='DELIVERY_CONTROLS_INCOMPLETE'&&<p role="status" className="mt-3 text-sm">
    {text('Le livrable n’a pas pu être vérifié dans les 1 000 premières lignes. Consultez le registre des contrôles page par page.','The deliverable could not be verified within the first 1,000 rows. Browse the controls register page by page.')}
   </p>}
   <div className="mt-3 flex flex-wrap gap-2">
    {canReadControls&&controls.error?.message==='DELIVERY_CONTROLS_INCOMPLETE'&&<Link className={goldenSecondaryButtonClassName} prefetch={false} href={`/${encodeURIComponent(orgId)}/projects/workflow?section=deliveries`}>{text('Consulter le registre des contrôles','Browse the controls register')}</Link>}
    {controlHref&&<Link className={goldenSecondaryButtonClassName} href={controlHref} prefetch={false}>{text('Ouvrir les contrôles de ce livrable','Open controls for this deliverable')}</Link>}
    {reviewHref&&<Link className={goldenSecondaryButtonClassName} href={reviewHref} prefetch={false}>{text('Ouvrir les revues de ce livrable','Open reviews for this deliverable')}</Link>}
    {canReadControls&&controls.error&&<P6Button loading={controls.isFetching} onClick={()=>void controls.refetch()}>{text('Réessayer la lecture des contrôles','Retry reading controls')}</P6Button>}
   </div>
  </P6SectionCard></>}
 </P6Drawer>;
}
