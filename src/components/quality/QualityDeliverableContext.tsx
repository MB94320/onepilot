'use client';
import {useState} from 'react';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {useQuery} from '@tanstack/react-query';
import {createClient} from '@/lib/supabase/client';
import {P6Button,P6CoverageNotice,P6Drawer,P6EmptyState,P6PropertyGrid,P6SectionCard} from '@/components/p6/P6Primitives';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {P6RecordStatusBadge,P6SemanticBadge} from '@/components/p6/P6BusinessBadge';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import ProjectEntityForm from '@/components/projects/ProjectEntityForm';
import {ProjectDeliverableCreateForm} from '@/components/projects/ProjectDeliverableCreateForm';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {projectFieldOptions} from '@/lib/projects/projectFieldReferences';
import {projectDeliverablePlanningSource} from '@/lib/projects/projectDetailNavigation';
import {QualityDeliverableReadError,readQualityDeliverableContext} from '@/lib/projects/qualityDeliverableRead';

type Row=Record<string,unknown>;

/** Quality is a contextual entry point, not another deliverable model or delivery workflow. */
export function QualityDeliverableContext({orgId,organizationId,projects,row,initialMode,canWrite,onClose,onSaved}:{orgId:string;organizationId:string;projects:{id:string;code:string;name:string}[];row?:Row;initialMode:'view'|'edit'|'create';canWrite:boolean;onClose:()=>void;onSaved:()=>void}){
 const english=useP6SelectorLanguage()==='EN';
 const searchParams=useSearchParams();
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
   readDeliverable:async()=>{
    const result=await db.from('project_deliverables').select('*').eq('organization_id',organizationId).eq('project_id',projectId).eq('id',recordId??'').is('archived_at',null).abortSignal(signal).maybeSingle();
    return result.error?null:result.data;
   },
   readMilestones:async()=>{
    const result=await db.from('project_milestones').select('id,name').eq('organization_id',organizationId).eq('project_id',projectId).is('archived_at',null).abortSignal(signal);
    if(result.error)throw result.error;
    return result.data??[];
   },
  });
 }});
 const controls=useQuery<{deliveries:{id:string;project_id:string;internalChecksComplete?:boolean;policyConfigured:boolean}[]}>({queryKey:['p6-business',orgId,'projects',0],enabled:Boolean(query.isFetchedAfterMount&&!query.error&&query.data?.record&&query.data.staffing),retry:false,queryFn:async({signal})=>{
  const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?module=projects&offset=0`,{signal,cache:'no-store'});
  if(!response.ok)throw Error('Contrôles de diffusion non accessibles sous les droits courants.');const result=await response.json();if(!Array.isArray(result.deliveries))throw Error('Projection des contrôles indisponible.');return result;
 }});
 if(!projectId)return recordId
  ? <P6Drawer title={copy.deliverable} onClose={onClose}><P6EmptyState title={copy.unavailable} description={copy.recordUnavailable}/></P6Drawer>
  : <P6Drawer title={copy.create} onClose={onClose}><P6SearchableSelect label={copy.project} value={projectId} options={[{value:'',label:copy.chooseProject},...projects.map(p=>({value:p.id,label:`${p.code} · ${p.name}`}))]} onChange={setProjectId}/></P6Drawer>;
 if(query.isPending||!query.isFetchedAfterMount||query.error||!query.data)return <P6Drawer title={copy.deliverable} onClose={onClose}><P6EmptyState title={query.error?copy.unavailable:copy.loading} description={query.error instanceof QualityDeliverableReadError?copy[query.error.reason]:query.error?copy.projectUnavailable:undefined} action={query.error?<P6Button onClick={()=>void query.refetch()}>{copy.retry}</P6Button>:undefined}/></P6Drawer>;
 const {record,staffing,milestones}=query.data;
 const editable=canWrite&&staffing?.canWrite===true&&milestones!==null;
 const control=staffing&&!controls.error?controls.data?.deliveries.find(d=>d.id===record?.id&&d.project_id===projectId):undefined;
 const internalControlLabel=!staffing||controls.error?copy.controlsUnavailable:controls.isPending?(english?'Loading controls…':'Lecture des contrôles…'):!control?copy.controlsUnavailable:typeof control.internalChecksComplete!=='boolean'?(english?'Internal controls not assessed':'Contrôles internes non évalués'):control.internalChecksComplete?(english?'Internal controls approved':'Contrôles internes validés'):control.policyConfigured?(english?'Internal controls pending':'Contrôles internes à compléter'):(english?'Control policy required':'Politique de contrôle à configurer');
 if(mode==='create'&&editable&&staffing&&milestones)return <ProjectDeliverableCreateForm orgId={organizationId} projectId={projectId} tasks={staffing.tasks.map(t=>({id:t.id,name:t.name,due_date:t.dueDate??undefined,assignee_employee_id:t.responsibleId??undefined}))} milestones={milestones} people={staffing.people} onClose={onClose} onSaved={onSaved}/>;
 if(mode==='edit'&&editable&&record)return <ProjectEntityForm table="project_deliverables" row={record} organizationId={organizationId} projectId={projectId} canSave={editable} onClose={onClose} onSaved={onSaved}/>;
 const label=(field:string)=>String(record?.[field]??'Non renseigné');
 const planningSource=record?projectDeliverablePlanningSource(orgId,{project_id:record.project_id,task_id:record.task_id},staffing??{tasks:[]},searchParams):null;
 const planningCopy=english?{title:'Schedule and source links',planned:'Planned date',replanned:'Rescheduled date',task:'WBS / task',milestone:'Milestone',open:'Open task in Project Planning',notLinked:'No task linked',unavailable:'Linked task unavailable in the current project scope',unverified:'Linked task could not be verified',milestoneUnavailable:'Milestone unavailable or not linked'}:{title:'Planning et liens sources',planned:'Date planifiée',replanned:'Date replanifiée',task:'WBS / tâche',milestone:'Jalon',open:'Ouvrir la tâche dans le planning Projet',notLinked:'Aucune tâche liée',unavailable:'Tâche liée indisponible dans le périmètre du projet',unverified:'Tâche liée non vérifiable',milestoneUnavailable:'Jalon indisponible ou non lié'};
 const dateOptions={locale:english?'en':'fr'} as const;
 return <P6Drawer size="large" expandable title={record?label('name'):copy.create} subtitle={record?label('code'):undefined} onClose={onClose} footer={<><P6Button onClick={onClose}>{copy.close}</P6Button>{record&&<P6Button disabled={!editable} disabledReason={copy.readOnly} onClick={()=>setMode('edit')}>{copy.edit}</P6Button>}</>}>
  {!staffing||!milestones?<P6CoverageNotice title={copy.partial} tone="warning" action={<P6Button loading={query.isFetching} onClick={()=>void query.refetch()}>{copy.retry}</P6Button>}>{!staffing?copy.staffingPartial:copy.milestonesPartial}</P6CoverageNotice>:!editable&&<p className="text-sm">{copy.readOnly}</p>}
  {record&&<><P6SectionCard title="Identification et pilotage"><P6PropertyGrid items={[{label:'Statut de production',value:<P6RecordStatusBadge status={String(record.status??'')}/>},{label:'Type',value:projectFieldOptions('project_deliverables','deliverable_type')?.find(t=>t.value===record.deliverable_type)?.label??'Valeur historique à requalifier'},{label:'Responsable',value:record.owner_name?label('owner_name'):record.owner_employee_id?staffing?.people.find(p=>p.id===record.owner_employee_id)?.name??copy.ownerUnavailable:(english?'Unassigned':'Non affecté')},{label:'Description',value:label('description')}]}/></P6SectionCard>
  <P6SectionCard title={planningCopy.title}><P6PropertyGrid items={[
   {label:planningCopy.planned,value:formatP6Date(record.planned_date as string,dateOptions)},
   {label:planningCopy.replanned,value:formatP6Date(record.replanned_date as string,dateOptions)},
   {label:planningCopy.task,value:planningSource?.kind==='linked'?planningSource.name:planningSource?.kind==='unavailable'?(staffing?planningCopy.unavailable:planningCopy.unverified):planningCopy.notLinked},
   {label:planningCopy.milestone,value:milestones?.find(m=>m.id===record.milestone_id)?.name??planningCopy.milestoneUnavailable},
  ]}/>{planningSource?.kind==='linked'&&<Link className={`${goldenSecondaryButtonClassName} mt-3`} href={planningSource.href} prefetch={false}>{planningSource.fromPlanning?(english?'Back to the source task':'Revenir à la tâche source'):planningCopy.open}</Link>}</P6SectionCard>
  <P6SectionCard title="Critères, contrôles et décision client"><p className="whitespace-pre-wrap text-sm">{label('acceptance_criteria')}</p><P6PropertyGrid items={[{label:'Validation interne',value:<P6SemanticBadge label={internalControlLabel} tone={control?.internalChecksComplete===true?'success':control?.internalChecksComplete===false?'warning':'neutral'}/>},{label:'Transmission constatée',value:formatP6Date(record.actual_delivery_date as string,dateOptions)},{label:'Décision client',value:<P6SemanticBadge label={record.acceptance_decision==='accepted'?'CLIENT_ACCEPTED':record.acceptance_decision==='rejected'?'CLIENT_REJECTED':'Non reçue'}/>},{label:'Date décision client',value:formatP6Date(record.accepted_date as string,dateOptions)},{label:'Décideur client',value:label('approver_name')},{label:'Preuve',value:label('evidence_url')},{label:'Commentaire / réserves',value:label('acceptance_comment')},{label:'Motif de rejet',value:label('rejection_reason')}]}/><p className="mt-3 text-sm">Validation interne, transmission et décision client restent trois étapes distinctes, avec leurs preuves et décisions historisées.</p>{control&&<Link className={`${goldenSecondaryButtonClassName} mt-3`} href={`/${encodeURIComponent(orgId)}/projects/workflow?section=deliveries`}>{english?'Open delivery controls and decisions':'Ouvrir les contrôles et décisions canoniques'}</Link>}</P6SectionCard></>}
 </P6Drawer>;
}
