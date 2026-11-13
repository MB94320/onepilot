'use client';
import {useState} from 'react';
import Link from 'next/link';
import {useQuery} from '@tanstack/react-query';
import {createClient} from '@/lib/supabase/client';
import {P6Button,P6Drawer,P6EmptyState,P6PropertyGrid,P6SectionCard} from '@/components/p6/P6Primitives';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {P6RecordStatusBadge,P6SemanticBadge} from '@/components/p6/P6BusinessBadge';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import ProjectEntityForm from '@/components/projects/ProjectEntityForm';
import {ProjectDeliverableCreateForm} from '@/components/projects/ProjectDeliverableCreateForm';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {projectFieldOptions} from '@/lib/projects/projectFieldReferences';
import {projectDeliverablePlanningSource} from '@/lib/projects/projectDetailNavigation';

type Row=Record<string,unknown>;
type Staffing={project:{id:string};canWrite:boolean;people:{id:string;name:string}[];tasks:{id:string;name:string;dueDate:string|null;responsibleId?:string|null}[]};

/** Quality is a contextual entry point, not another deliverable model or delivery workflow. */
export function QualityDeliverableContext({orgId,organizationId,projects,row,initialMode,canWrite,onClose,onSaved}:{orgId:string;organizationId:string;projects:{id:string;code:string;name:string}[];row?:Row;initialMode:'view'|'edit'|'create';canWrite:boolean;onClose:()=>void;onSaved:()=>void}){
 const english=useP6SelectorLanguage()==='EN';
 const [projectId,setProjectId]=useState(String(row?.project_id??''));
 const [mode,setMode]=useState(initialMode);
 const query=useQuery({queryKey:['quality-deliverable-context',orgId,projectId,row?.id],enabled:Boolean(projectId),retry:false,queryFn:async({signal})=>{
  const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/staffing`,{signal,cache:'no-store'});
  if(!response.ok)throw Error('Le contexte Projet n’est pas accessible sous les droits courants. Aucun droit n’est ajouté depuis Qualité.');
  const staffing=await response.json() as Staffing,db=createClient();
  const [milestones,record]=await Promise.all([
   db.from('project_milestones').select('id,name').eq('organization_id',organizationId).eq('project_id',projectId).is('archived_at',null),
   row?.id?db.from('project_deliverables').select('*').eq('organization_id',organizationId).eq('project_id',projectId).eq('id',String(row.id)).is('archived_at',null).single():Promise.resolve({data:null,error:null}),
  ]);
  if(milestones.error||record.error)throw Error('Lecture du livrable ou de ses liens refusée. Rechargez sans modifier les droits.');
  return {staffing,milestones:milestones.data??[],record:record.data as Row|null};
 }});
 const controls=useQuery<{deliveries:{id:string;internalChecksComplete?:boolean;policyConfigured:boolean}[]}>({queryKey:['p6-business',orgId,'projects',0],enabled:Boolean(row?.id),retry:false,queryFn:async({signal})=>{
  const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?module=projects&offset=0`,{signal,cache:'no-store'});
  if(!response.ok)throw Error('Contrôles de diffusion non accessibles sous les droits courants.');const result=await response.json();if(!Array.isArray(result.deliveries))throw Error('Projection des contrôles indisponible.');return result;
 }});
 if(!projectId)return <P6Drawer title="Créer un livrable" onClose={onClose}><P6SearchableSelect label="Projet *" value={projectId} options={[{value:'',label:'Choisir un projet existant'},...projects.map(p=>({value:p.id,label:`${p.code} · ${p.name}`}))]} onChange={setProjectId}/></P6Drawer>;
 if(query.isPending||query.error||!query.data)return <P6Drawer title="Livrable" onClose={onClose}><P6EmptyState title={query.isPending?'Chargement du contexte canonique':'Livrable indisponible'} description={query.error instanceof Error?query.error.message:'Lecture des liens WBS, jalons et droits existants.'} action={query.error?<P6Button onClick={()=>void query.refetch()}>Réessayer</P6Button>:undefined}/></P6Drawer>;
 const data=query.data,editable=canWrite&&data.staffing.canWrite,record=data.record;
 const control=controls.data?.deliveries.find(d=>d.id===record?.id);
 const internalControlLabel=controls.isPending?'Lecture des contrôles…':!control?'Contrôles non accessibles':typeof control.internalChecksComplete!=='boolean'?'Contrôles internes non évalués':control.internalChecksComplete?'Contrôles internes validés':control.policyConfigured?'Contrôles internes à compléter':'Politique de contrôle à configurer';
 if(mode==='create'&&editable)return <ProjectDeliverableCreateForm orgId={organizationId} projectId={projectId} tasks={data.staffing.tasks.map(t=>({id:t.id,name:t.name,due_date:t.dueDate??undefined,assignee_employee_id:t.responsibleId??undefined}))} milestones={data.milestones} people={data.staffing.people} onClose={onClose} onSaved={onSaved}/>;
 if(mode==='edit'&&editable&&record)return <ProjectEntityForm table="project_deliverables" row={record} organizationId={String(record.organization_id)} projectId={projectId} canSave={editable} onClose={onClose} onSaved={onSaved}/>;
 const label=(field:string)=>String(record?.[field]??'Non renseigné');
 const planningSource=record?projectDeliverablePlanningSource(orgId,{project_id:record.project_id,task_id:record.task_id},data.staffing):null;
 const planningCopy=english?{title:'Schedule and source links',planned:'Planned date',replanned:'Rescheduled date',task:'WBS / task',milestone:'Milestone',open:'Open task in Project Planning',notLinked:'No task linked',unavailable:'Linked task unavailable under current permissions',milestoneUnavailable:'Milestone unavailable or not linked'}:{title:'Planning et liens sources',planned:'Date planifiée',replanned:'Date replanifiée',task:'WBS / tâche',milestone:'Jalon',open:'Ouvrir la tâche dans le planning Projet',notLinked:'Aucune tâche liée',unavailable:'Tâche liée indisponible sous les droits courants',milestoneUnavailable:'Jalon indisponible ou non lié'};
 const dateOptions={locale:english?'en':'fr'} as const;
 return <P6Drawer size="large" expandable title={record?label('name'):'Créer un livrable'} subtitle={record?label('code'):undefined} onClose={onClose} footer={<><P6Button onClick={onClose}>Fermer</P6Button>{record&&<P6Button disabled={!editable} disabledReason="Droits Qualité et édition de ce Projet requis ; les contrôles serveur restent autoritaires." onClick={()=>setMode('edit')}>Modifier</P6Button>}</>}>
  {!editable&&<p className="text-sm">Consultation sous les droits courants. L’écriture requiert les autorisations Qualité et Projet existantes.</p>}
  {record&&<><P6SectionCard title="Identification et pilotage"><P6PropertyGrid items={[{label:'Statut de production',value:<P6RecordStatusBadge status={String(record.status??'')}/>},{label:'Type',value:projectFieldOptions('project_deliverables','deliverable_type')?.find(t=>t.value===record.deliverable_type)?.label??'Valeur historique à requalifier'},{label:'Responsable',value:record.owner_name?label('owner_name'):data.staffing.people.find(p=>p.id===record.owner_employee_id)?.name??'Non affecté'},{label:'Description',value:label('description')}]}/></P6SectionCard>
  <P6SectionCard title={planningCopy.title}><P6PropertyGrid items={[
   {label:planningCopy.planned,value:formatP6Date(record.planned_date as string,dateOptions)},
   {label:planningCopy.replanned,value:formatP6Date(record.replanned_date as string,dateOptions)},
   {label:planningCopy.task,value:planningSource?.kind==='linked'?planningSource.name:planningSource?.kind==='unavailable'?planningCopy.unavailable:planningCopy.notLinked},
   {label:planningCopy.milestone,value:data.milestones.find(m=>m.id===record.milestone_id)?.name??planningCopy.milestoneUnavailable},
  ]}/>{planningSource?.kind==='linked'&&<Link className={`${goldenSecondaryButtonClassName} mt-3`} href={planningSource.href}>{planningCopy.open}</Link>}</P6SectionCard>
  <P6SectionCard title="Critères, contrôles et décision client"><p className="whitespace-pre-wrap text-sm">{label('acceptance_criteria')}</p><P6PropertyGrid items={[{label:'Validation interne',value:<P6SemanticBadge label={internalControlLabel} tone={control?.internalChecksComplete===true?'success':control?.internalChecksComplete===false?'warning':'neutral'}/>},{label:'Transmission constatée',value:formatP6Date(record.actual_delivery_date as string)},{label:'Décision client',value:<P6SemanticBadge label={record.acceptance_decision==='accepted'?'CLIENT_ACCEPTED':record.acceptance_decision==='rejected'?'CLIENT_REJECTED':'Non reçue'}/>},{label:'Date décision client',value:formatP6Date(record.accepted_date as string)},{label:'Décideur client',value:label('approver_name')},{label:'Preuve',value:label('evidence_url')},{label:'Commentaire / réserves',value:label('acceptance_comment')},{label:'Motif de rejet',value:label('rejection_reason')}]}/><p className="mt-3 text-sm">Validation interne, transmission et décision client restent trois étapes distinctes, avec leurs preuves et décisions historisées.</p><Link className={`${goldenSecondaryButtonClassName} mt-3`} href={`/${encodeURIComponent(orgId)}/projects/workflow?section=deliveries`}>Ouvrir les contrôles et décisions canoniques</Link></P6SectionCard></>}
 </P6Drawer>;
}
