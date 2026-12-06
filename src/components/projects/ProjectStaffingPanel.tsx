'use client';
import {useRef,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {P6ActionMenu,P6Button,P6Drawer,P6SectionCard,P6EmptyState,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {P6BusinessForm} from '@/components/p6/P6BusinessForm';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {goldenInputClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {formatP6Date,formatP6Number} from '@/lib/p6-ui/formatters';
import {projectStaffingAssignmentId,validStaffingInput,type StaffingInput} from '@/lib/projects/staffingContract';
import {hasProjectResourceCapacity} from '@/lib/projects/projectResourceProjection';
import {refreshStaffingReadModels} from '@/lib/hr/resourceStaffing';
import {projectStaffingAssignmentSelection,projectStaffingSelectedAssignment,projectStaffingTimeHref,staffingTimeEligibleStatuses} from '@/lib/hr/staffingRecordNavigation';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {P6KpiGrid,P6KpiCard} from '@/components/p6/P6Primitives';
import {projectStaffingReadCopy,readProjectStaffingResponse,type ProjectStaffingAssignment as Assignment} from '@/lib/projects/projectStaffingRead';
import {hasProjectTaskStaffingPeriod,projectTaskStaffingReceipt,projectTaskStaffingReturnHref,readProjectTaskStaffing,scopedProjectTaskStaffing,validProjectTaskStaffingInput} from '@/lib/projects/projectTaskStaffing';
const canonicalId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function resourceAssignmentHref(resourcesRoot:string,row:Assignment){
 const params=new URLSearchParams({resource:row.employee_id,'resource.section':'assignments'});
 const start=Date.parse(row.start_date),end=Date.parse(row.end_date);
 const date=/^\d{4}-\d{2}-\d{2}$/;
 if(date.test(row.start_date)&&date.test(row.end_date)&&start<=end){
  params.set('resource.from',row.start_date);
  // A long assignment still matches its first day within the Resource 360 limit.
  params.set('resource.to',(end-start)/86_400_000<=366?row.end_date:row.start_date);
 }
 return `${resourcesRoot}/ressources?${params}`;
}

export function ProjectStaffingPanel({orgId,projectId,onSaved}:{orgId:string;projectId:string;onSaved?:()=>void}){
 const {active,allowedModules,loading,error,switching}=useP6Tenant();
 const cache=useQueryClient();
 const refreshRelatedStaffing=()=>{
  const tenant=active&&(active.id===orgId||active.slug===orgId)?active:null;
  void refreshStaffingReadModels(cache,[orgId,tenant?.id,tenant?.slug],projectId,'project');
  onSaved?.();
 };
 const english=useP6SelectorLanguage()==='EN';
 const locale=english?'en':'fr';
 const search=useSearchParams();
 const taskStaffing=readProjectTaskStaffing(search);
 const [,updateSelection]=useWorkspaceQuery(projectStaffingAssignmentSelection);
 const selectAssignment=(id:string)=>updateSelection({projectStaffingAssignment:id});
 const resourcesOrgId=!loading&&!error&&!switching&&active&&(active.id===orgId||active.slug===orgId)&&allowedModules.includes('resources')
  ?active.slug||active.id:null;
 const taskStaffingAuthorized=Boolean(resourcesOrgId&&allowedModules.includes('projects'));
 const resourcesRoot=resourcesOrgId?`/${encodeURIComponent(resourcesOrgId)}/rh`:null;
 const url=`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/staffing`;
 const query=useQuery({queryKey:['project-staffing',orgId,projectId],retry:false,refetchOnMount:'always',enabled:!taskStaffing.requested||taskStaffingAuthorized,
  queryFn:async({signal})=>readProjectStaffingResponse(await fetch(url,{signal,cache:'no-store'}),projectId),
 });
 const readCopy=projectStaffingReadCopy(query.error,english);
 const [editor,setEditor]=useState<StaffingInput|null>(null);const [initial,setInitial]=useState('');
 const [savingTask,setSavingTask]=useState(false);
 const [pendingTask,setPendingTask]=useState<StaffingInput|null>(null);
 const taskWriteInFlight=useRef(false);
 const confirmationInFlight=useRef(false);
 const [confirming,setConfirming]=useState(false);
 const [confirmationIssue,setConfirmationIssue]=useState<string|null>(null);
 const data=query.data;
 const choices=data?.assignablePeople??data?.people??[];
 const peopleById=new Map(data?.people.map(person=>[person.id,person.name]));
 const assignmentsReady=query.isSuccess&&query.isFetchedAfterMount&&!query.isFetching&&!query.isPlaceholderData;
 const taskScope=taskStaffing.requested&&taskStaffingAuthorized&&assignmentsReady
  ?scopedProjectTaskStaffing(projectId,data,taskStaffing):null;
 const visibleAssignments=taskStaffing.requested?taskScope?.assignments??[]:data?.assignments??[];
 const selectedAssignment=assignmentsReady?projectStaffingSelectedAssignment(visibleAssignments,search):null;
 const projectAssignmentsHref=`/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}?view=team`;
 const returnHref=taskScope?projectTaskStaffingReturnHref(orgId,projectId,taskStaffing,taskScope.task):null;
 const copy=(fr:string,en:string)=>english?en:fr;
 const taskTitle=copy('Staffing de la tâche','Task staffing');
 const taskSelectionUnavailable=copy('La tâche planifiée n’a pas été confirmée dans la source de staffing du projet.','The scheduled task could not be verified in the project staffing source.');
 const taskHours=(value:number|null)=>value===null?copy('Non disponible','Unavailable'):`${formatP6Number(value,{locale,precision:2})} h`;
 const statusLabel=(status:string)=>(english
  ?{planned:'Planned',draft:'Draft',proposed:'Proposed',confirmed:'Confirmed',active:'Active',completed:'Completed',cancelled:'Cancelled',archived:'Archived'}
  :{planned:'Planifiée',draft:'Brouillon',proposed:'Proposée',confirmed:'Confirmée',active:'Active',completed:'Terminée',cancelled:'Annulée',archived:'Archivée'})[status]??copy('Statut non reconnu','Unknown status');
 const canCreateTask=Boolean(taskScope&&hasProjectTaskStaffingPeriod(taskScope.task)&&data?.canWrite&&!pendingTask);
 const backToAssignments=<Link className={goldenSecondaryButtonClassName} href={projectAssignmentsHref} prefetch={false}>{copy('Toutes les affectations du projet','All project assignments')}</Link>;
 const requestedAssignment=search.has('projectStaffingAssignment');
 const assignmentTimeHref=(row:Assignment)=>resourcesOrgId&&assignmentsReady&&peopleById.has(row.employee_id)&&staffingTimeEligibleStatuses.some(status=>status===row.assignment_status)
  ?projectStaffingTimeHref(resourcesOrgId,{...row,project_id:projectId},search):null;
 const selectedTimeHref=selectedAssignment?assignmentTimeHref(selectedAssignment):null;
 const workload=hasProjectResourceCapacity(data?.workload)?data.workload:null;
 const coverage=assignmentsReady?data?.workload?.staffingCoverage??null:null;
 const change=(patch:Partial<StaffingInput>)=>setEditor(old=>old?{...old,...patch}:null);
 function start(row?:Assignment){const value:StaffingInput=row?{id:row.id,updatedAt:row.updated_at,taskId:row.task_id??'',employeeId:row.employee_id,needId:row.staffing_need_id??'',startDate:row.start_date,endDate:row.end_date,plannedHours:row.planned_hours,allocationPercent:row.allocation_percent,reason:row.assignment_reason??''}:{id:crypto.randomUUID(),taskId:'',employeeId:'',needId:'',startDate:'',endDate:'',plannedHours:0,allocationPercent:0,reason:''};
  if(taskStaffing.requested){if(row||!taskScope||!canCreateTask)return;
   Object.assign(value,{taskId:taskScope.task.id,startDate:taskScope.task.startDate,endDate:taskScope.task.dueDate});
  }
  setInitial(JSON.stringify(value));setEditor(value);}
 async function verifyTaskAssignment(input:StaffingInput){
  const fresh=await query.refetch();
  const scope=fresh.isSuccess&&!fresh.isPlaceholderData&&scopedProjectTaskStaffing(projectId,fresh.data,taskStaffing);
  const row=scope&&projectTaskStaffingReceipt(scope.assignments,input);
  if(!row)throw Error(copy('Enregistrement non confirmé. Relancez la lecture exacte avant toute nouvelle affectation.','The save is unconfirmed. Retry the exact read before creating another assignment.'));
  setPendingTask(null);
  setEditor(null);
  selectAssignment(row.id);
  refreshRelatedStaffing();
 }
 async function confirmAssignment(row:Assignment){
  if(confirmationInFlight.current||!assignmentsReady||!data?.canConfirmAssignment||row.assignment_status!=='planned')return;
  confirmationInFlight.current=true;
  setConfirming(true);
  setConfirmationIssue(null);
  try{
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'confirm',id:row.id,updatedAt:row.updated_at})});
   if(!response.ok)throw Error();
   const fresh=await query.refetch();
   if(!fresh.isSuccess||!fresh.data?.assignments.some(saved=>saved.id===row.id&&saved.assignment_status==='confirmed'))throw Error();
   refreshRelatedStaffing();
  }catch{setConfirmationIssue(row.id);}
  finally{confirmationInFlight.current=false;setConfirming(false);}
 }
 async function save(){
  if(taskWriteInFlight.current)return;
  if(taskStaffing.requested){
   if(!taskStaffingAuthorized||!editor)throw Error(taskSelectionUnavailable);
   if(!pendingTask&&(!assignmentsReady||!data?.canWrite||!taskScope||!validProjectTaskStaffingInput(editor,taskScope.task)||
      !choices.some(person=>person.id===editor.employeeId)||(editor.needId&&!data.needs.some(need=>need.id===editor.needId)))){
    throw Error(copy('Vérifiez l’accès Projet, les références et la période de la tâche.','Check Project access, the references, and the task dates.'));
   }
   taskWriteInFlight.current=true;
   setSavingTask(true);
   try{
    if(pendingTask){await verifyTaskAssignment(pendingTask);return;}
    const persistedId=data?.assignablePeople&&active?await projectStaffingAssignmentId(active.id,projectId,editor):editor.id;
    const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(editor)}).catch(()=>null);
    if(response&&response.status>=400&&response.status<500){
     throw Error(response.status===401||response.status===403
      ?copy('Le droit d’écriture Projet n’a pas pu être confirmé.','Project write access could not be confirmed.')
      :copy('L’affectation a été refusée. Vérifiez les références, la période, le contrat et la charge de la ressource.','The assignment was rejected. Check the references, dates, contract, and resource workload.'));
    }
    const exact={...editor,id:persistedId};
    setPendingTask(exact);
    await verifyTaskAssignment(exact);
   }finally{taskWriteInFlight.current=false;setSavingTask(false);}
   return;
  }
  if(!assignmentsReady||!data?.canWrite)throw Error(copy('Le droit d’écriture Projet n’a pas pu être confirmé.','Project write access could not be confirmed.'));
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(editor)});
  const result=await response.json();
  if(!response.ok)throw Error(result.message);
  if(result.ok!==true||result.id!==editor?.id)throw Error(copy('Affectation non confirmée. Rechargez le registre.','The assignment was not confirmed. Reload the register.'));
  setEditor(null);
  await query.refetch();
  refreshRelatedStaffing();
 }
 const closeEditor=()=>{if(!taskWriteInFlight.current)setEditor(null);};
 const taskRecovery=pendingTask&&<P6Button loading={savingTask} onClick={()=>setEditor(pendingTask)}>{copy('Vérifier l’affectation en attente','Verify pending assignment')}</P6Button>;
 if(taskStaffing.requested&&!taskStaffingAuthorized)return <P6SectionCard title={taskTitle}>
  <P6EmptyState title={copy('Périmètre Staffing indisponible','Staffing scope unavailable')} description={copy('Vérifiez l’organisation active et l’accès aux modules Projet et Ressources.','Check the active organization and access to Projects and Resources.')} action={backToAssignments}/>
 </P6SectionCard>;
 return <P6SectionCard title={taskStaffing.requested?taskTitle:copy('Affectations de staffing','Staffing assignments')} description={copy('Les affectations de staffing alimentent les calculs de charge et de capacité Ressources.','Staffing assignments feed the Resources workload and capacity calculations.')}>
  {taskStaffing.requested&&<div className="mb-3 flex flex-wrap gap-2">
   {returnHref&&<Link className={goldenSecondaryButtonClassName} href={returnHref} prefetch={false}>{copy('Retour à la tâche planifiée','Back to the scheduled task')}</Link>}
   {backToAssignments}{!editor&&taskRecovery}
  </div>}
  {query.error?<P6EmptyState title={readCopy.title} description={readCopy.description} action={<>
    <P6Button loading={query.isFetching} onClick={()=>void query.refetch()}>{readCopy.retry}</P6Button>
    {requestedAssignment&&<P6Button onClick={()=>selectAssignment('')}>{readCopy.close}</P6Button>}
   </>}/>:query.isPending||!query.isFetchedAfterMount||(taskStaffing.requested&&query.isFetching)?<p role="status">{readCopy.checking}</p>
    :taskStaffing.requested&&!taskScope?<P6EmptyState title={copy('Tâche indisponible','Task unavailable')} description={taskSelectionUnavailable}/>
    :data&&<>
   {taskScope?<div className="mb-4 space-y-3">
    <P6PropertyGrid columns={2} items={[
     {label:copy('Tâche','Task'),value:taskScope.task.name},
     {label:copy('Période de la tâche','Task dates'),value:hasProjectTaskStaffingPeriod(taskScope.task)?`${formatP6Date(taskScope.task.startDate,{locale})} – ${formatP6Date(taskScope.task.dueDate,{locale})}`:copy('Non disponible','Unavailable')},
    ]}/>
    <P6KpiGrid>
     <P6KpiCard label={copy('Charge WBS prévue','Planned WBS hours')} value={taskHours(taskScope.plannedHours)}/>
     <P6KpiCard label={copy('Charge affectée','Assigned hours')} value={taskHours(taskScope.committedHours)} description={copy('Affectations planifiées, confirmées et actives.','Planned, confirmed, and active assignments.')}/>
     <P6KpiCard label={copy('Reste à affecter','Hours left to assign')} value={taskHours(taskScope.remainingHours)}/>
    </P6KpiGrid>
    {canCreateTask&&<P6Button onClick={()=>{selectAssignment('');start();}}>{copy('Affecter à cette tâche','Assign to this task')}</P6Button>}
    {data.canWrite&&!hasProjectTaskStaffingPeriod(taskScope.task)&&<p role="note">{copy('Renseignez des dates valides dans le planning avant d’affecter une ressource.','Set valid dates in Planning before assigning a resource.')}</p>}
    <p className="text-xs">{copy('La charge affectée ne confirme ni la disponibilité, ni l’approbation de la ressource.','Assigned hours do not confirm resource availability or approval.')}</p>
   </div>:<>
   {(data.canWrite||resourcesRoot)&&<div className="mb-3 flex flex-wrap gap-2">{data.canWrite&&<P6Button disabled={!assignmentsReady} onClick={()=>{selectAssignment('');start();}}>Affecter une ressource</P6Button>}{resourcesRoot&&<Link className={goldenSecondaryButtonClassName} prefetch={false} href={`${resourcesRoot}/charge?projectId=${encodeURIComponent(projectId)}`}>Ouvrir Staffing & capacité</Link>}</div>}
   <p className="mb-3 text-xs">« Planifiée » ne signifie pas disponibilité vérifiée ni approbation. Les périodes contractuelles, absences et autres projets doivent être contrôlés dans la vue capacité avant le GO.</p>
   <P6SectionCard title={copy('Couverture des activités WBS ouvertes','Staffing coverage of open WBS activities')}
    description={copy('Les affectations planifiées, confirmées et actives couvrent uniquement l’activité à laquelle elles sont liées, dans la limite de sa charge prévue. Les lots de synthèse et les jalons sont exclus.','Planned, confirmed and active assignments count toward their linked activity up to its planned hours. Summary tasks and milestones are excluded.')}>
    {coverage?<><P6KpiGrid>
     <P6KpiCard label={copy('Effort prévu','Planned effort')} value={taskHours(coverage.plannedHours)}/>
     <P6KpiCard label={copy('Effort couvert','Covered effort')} value={taskHours(coverage.coveredHours)}/>
     <P6KpiCard label={copy('Reste à affecter','Hours left to assign')} value={taskHours(coverage.remainingHours)}
      description={coverage.understaffedTasks===null?undefined:copy(
       `${formatP6Number(coverage.understaffedTasks,{locale})} activité(s) avec du reste à affecter.`,
       `${formatP6Number(coverage.understaffedTasks,{locale})} activities still need assignments.`)}/>
     <P6KpiCard label={copy('Couverture WBS','WBS coverage')} value={coverage.coveragePercent===null?copy('Non disponible','Unavailable'):`${formatP6Number(coverage.coveragePercent,{locale,precision:1})} %`}/>
    </P6KpiGrid>
    {coverage.tasks===0?<p className="mt-2 text-sm">{copy('Aucune activité ouverte dans le planning vérifié.','The verified plan contains no open activities.')}</p>:
     coverage.unknownTasks>0&&<p className="mt-2 text-sm" role="status">{copy(
      `${formatP6Number(coverage.unknownTasks,{locale})} activité(s) sans charge ou période d’affectation vérifiable.`,
      `${formatP6Number(coverage.unknownTasks,{locale})} activities have unverified planned hours or assignment dates.`)}</p>}</>:
     <p className="text-sm" role="status">{copy('La couverture exige un planning complet et les affectations du même projet.','Coverage requires the complete schedule and assignments for the same project.')}</p>}
   </P6SectionCard>
   {workload?<>
    <p className="mb-3 text-xs">{copy('Capacité et charge sur l’horizon du moteur Ressources','Capacity and workload for the Resources engine period')} · {formatP6Date(workload.startDate,{locale})} – {formatP6Date(workload.endDate,{locale})}</p>
    <P6KpiGrid>
     <P6KpiCard label={copy('Charge affectée sur l’horizon','Assigned hours in the period')} value={taskHours(workload.planned)}/>
     <P6KpiCard label={copy('Capacité sur l’horizon','Capacity in the period')} value={taskHours(workload.capacity)}/>
     <P6KpiCard label={copy('Ressources surchargées','Overloaded resources')} value={formatP6Number(workload.overloadedResources,{locale})}/>
     <P6KpiCard label={copy('Disponibilité restante','Remaining availability')} value={taskHours(workload.available)} description={copy('Capacité nette moins charge de tous les projets autorisés.','Net capacity less workload from all authorized projects.')}/>
     <P6KpiCard label={copy('Taux de charge','Capacity utilization')} value={workload.capacity>0?`${formatP6Number(workload.rows.reduce((sum,row)=>sum+row.allProjectsPlanned,0)/workload.capacity*100,{locale,precision:1})} %`:copy('Non disponible','Unavailable')}/>
    </P6KpiGrid>
    <P6DataTable label="Charge et capacité — moteur Ressources" rows={workload.rows} canExport={false} canCopy={false} columns={[
     {key:'resource',label:'Ressource',value:r=>r.name},
     {key:'project',label:'Charge Projet',value:r=>r.planned,render:r=>`${formatP6Number(r.planned,{precision:1})} h`},
     {key:'capacity',label:'Capacité',value:r=>r.capacity,render:r=>`${formatP6Number(r.capacity,{precision:1})} h`},
     {key:'allProjects',label:'Charge tous projets',value:r=>r.allProjectsPlanned,render:r=>`${formatP6Number(r.allProjectsPlanned,{precision:1})} h`},
     {key:'available',label:'Disponibilité',value:r=>r.available,render:r=>`${formatP6Number(r.available,{precision:1})} h`},
     {key:'overload',label:'Surcharge hebdomadaire',value:r=>r.overload,render:r=>`${formatP6Number(r.overload,{precision:1})} h`},
     {key:'rate',label:'Taux de charge',value:r=>r.utilization,render:r=>r.utilization==null?'Non disponible':`${formatP6Number(r.utilization,{precision:1})} %`},
     {key:'actual',label:'Temps réalisés approuvés',value:r=>r.actualEntries?r.actual:null,render:r=>r.actualEntries?`${formatP6Number(r.actual,{precision:1})} h`:'Non renseignés'},
    ]}/>
   </>:<P6EmptyState title="Capacité non disponible" description={data.workloadWarning==='RESOURCE_READ_DENIED'?'Le droit Ressources READ est requis ; aucun accès RH n’est élargi par le Projet.':'La source Ressources ne permet pas de calculer la capacité. Une affectation ne vaut pas capacité.'}/>}
   </>}
   <P6DataTable label={taskScope?copy('Affectations de la tâche','Task assignments'):copy('Affectations du projet','Project assignments')} rows={visibleAssignments} onSelect={row=>selectAssignment(row.id)} selectedId={selectedAssignment?.id} canExport={false} canCopy={false} columns={[
    {key:'resource',label:copy('Ressource','Resource'),value:r=>peopleById.get(r.employee_id)??copy('Ressource non accessible','Resource unavailable')},
    {key:'task',label:copy('Tâche','Task'),value:r=>data.tasks.find(t=>t.id===r.task_id)?.name??copy('Non renseignée','Not recorded')},
    {key:'status',label:copy('État','Status'),value:r=>statusLabel(r.assignment_status)},
    {key:'hours',label:copy('Charge prévue','Planned hours'),value:r=>r.planned_hours,render:r=>taskHours(r.planned_hours)},
    {key:'allocation',label:'Allocation',value:r=>r.allocation_percent,render:r=>`${formatP6Number(r.allocation_percent*100,{locale})} %`},
    {key:'start',label:copy('Début','Start'),value:r=>r.start_date,render:r=>formatP6Date(r.start_date,{locale})},
    {key:'end',label:copy('Fin','End'),value:r=>r.end_date,render:r=>formatP6Date(r.end_date,{locale})},
   ]} actions={r=>{
    const href=resourcesRoot&&peopleById.has(r.employee_id)&&canonicalId.test(r.employee_id)?resourceAssignmentHref(resourcesRoot,r):null;
    const timeHref=assignmentTimeHref(r);
    const canEdit=!taskStaffing.requested&&data.canWrite&&['draft','proposed','planned'].includes(r.assignment_status);
    return <div className="flex flex-wrap items-center gap-2">
     <P6ActionMenu label={peopleById.get(r.employee_id)??(english?'Assignment':'Affectation')} onView={()=>selectAssignment(r.id)}
      onEdit={assignmentsReady&&canEdit?()=>{selectAssignment('');start(r);}:undefined}/>
     {href&&<Link className={goldenSecondaryButtonClassName} prefetch={false} href={href}>{english?'Open resource':'Ouvrir la ressource'}</Link>}
     {timeHref&&<Link className={goldenSecondaryButtonClassName} prefetch={false} href={timeHref}>{english?'Open time entries':'Ouvrir les temps'}</Link>}
    </div>;
   }}/>
   {!editor&&requestedAssignment&&assignmentsReady&&!selectedAssignment&&<P6EmptyState
    title={english?'Assignment unavailable':'Affectation indisponible'}
    description={english?'The requested assignment is outside the current Project register.':'L’affectation demandée est indisponible dans le registre Projet courant.'}
    action={<P6Button onClick={()=>selectAssignment('')}>{english?'Back to assignments':'Retour aux affectations'}</P6Button>}/>}
   {!editor&&selectedAssignment&&<P6Drawer title={english?'Project staffing assignment':'Affectation de staffing Projet'} onClose={()=>selectAssignment('')}
    footer={<><P6Button onClick={()=>selectAssignment('')}>{english?'Back to assignments':'Retour aux affectations'}</P6Button>
     {data.canConfirmAssignment&&selectedAssignment.assignment_status==='planned'&&
      <P6Button variant="primary" loading={confirming} onClick={()=>void confirmAssignment(selectedAssignment)}>
       {copy('Confirmer l’affectation','Confirm assignment')}</P6Button>}
     {selectedTimeHref&&<Link className={goldenSecondaryButtonClassName} prefetch={false} href={selectedTimeHref}>{english?'Open time entries':'Ouvrir les temps'}</Link>}</>}>
    {confirmationIssue===selectedAssignment.id&&<p role="alert" className="text-sm">{copy(
     'La confirmation n’a pas pu être vérifiée. Rechargez l’affectation avant de réessayer.',
     'Confirmation could not be verified. Reload the assignment before retrying.')}</p>}
    <P6PropertyGrid columns={2} items={[
     {label:english?'Resource':'Ressource',value:peopleById.get(selectedAssignment.employee_id)??(english?'Unavailable':'Indisponible')},
     {label:english?'Task':'Tâche',value:data.tasks.find(task=>task.id===selectedAssignment.task_id)?.name??(english?'Unavailable':'Indisponible')},
     {label:english?'Start date':'Début',value:formatP6Date(selectedAssignment.start_date,{locale})},
     {label:english?'End date':'Fin',value:formatP6Date(selectedAssignment.end_date,{locale})},
     {label:english?'Planned hours':'Heures prévues',value:`${formatP6Number(selectedAssignment.planned_hours,{locale})} h`},
     {label:copy('Allocation','Allocation'),value:`${formatP6Number(selectedAssignment.allocation_percent*100,{locale})} %`},
     {label:copy('État','Status'),value:statusLabel(selectedAssignment.assignment_status)},
     {label:copy('Motif','Reason'),value:selectedAssignment.assignment_reason||copy('Non renseigné','Not recorded')},
    ]}/>
   </P6Drawer>}
  </>}
  {editor&&((data?.canWrite&&assignmentsReady)||(taskStaffing.requested&&taskStaffingAuthorized))&&
   <P6Drawer title={pendingTask?copy('Affectation à confirmer','Assignment awaiting confirmation'):editor.updatedAt?copy('Modifier l’affectation','Edit assignment'):copy('Affecter une ressource','Assign a resource')} subtitle={copy('Plan de charge','Staffing plan')} onClose={closeEditor}>
    <P6BusinessForm dirty={Boolean(pendingTask)||JSON.stringify(editor)!==initial} valid={Boolean(pendingTask)||(
      taskStaffing.requested?Boolean(taskScope&&validProjectTaskStaffingInput(editor,taskScope.task)):validStaffingInput(editor))}
      disabledReason={!pendingTask&&taskStaffing.requested&&!canCreateTask?copy('Attendez la confirmation du périmètre et des droits.','Wait for the scope and access to be confirmed.'):undefined}
      submitLabel={pendingTask?copy('Relancer la lecture exacte','Retry exact read'):undefined} onSave={save} onCancel={closeEditor}>
     {pendingTask?<p role="status">{copy('La lecture seule vérifie les données enregistrées sans renvoyer la commande.','This read-only check verifies the saved values without sending the command again.')}</p>:
      <fieldset className="space-y-4" disabled={savingTask||Boolean(taskStaffing.requested&&!canCreateTask)}>
       {taskStaffing.requested?<P6PropertyGrid items={[{label:copy('Tâche','Task'),value:taskScope?.task.name??copy('Non disponible','Unavailable')}]}/>:
        <P6SearchableSelect label={copy('Tâche *','Task *')} value={editor.taskId} options={[{value:'',label:copy('Choisir une tâche','Choose a task')},...(data?.tasks??[]).map(t=>({value:t.id,label:t.name}))]} onChange={taskId=>{const task=data?.tasks.find(t=>t.id===taskId);change({taskId,startDate:task?.startDate??'',endDate:task?.dueDate??''});}}/>}
       <P6SearchableSelect label={copy('Ressource *','Resource *')} value={editor.employeeId} options={[{value:'',label:copy('Choisir une ressource','Choose a resource')},...choices.map(p=>({value:p.id,label:p.name}))]} onChange={employeeId=>change({employeeId})}/>
       <P6SearchableSelect label={copy('Besoin de staffing source (facultatif)','Source staffing need (optional)')} value={editor.needId} options={[{value:'',label:copy('Aucun besoin de staffing lié','No linked staffing need')},...(data?.needs??[]).map(n=>({value:n.id,label:`${n.code} · ${n.title}`}))]} onChange={needId=>change({needId})}/>
       <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">{copy('Début *','Start *')}<P6DateInput aria-label={copy('Début de l’affectation','Assignment start date')} value={editor.startDate} onValueChange={startDate=>change({startDate})}/></label>
        <label className="text-sm">{copy('Fin *','End *')}<P6DateInput aria-label={copy('Fin de l’affectation','Assignment end date')} value={editor.endDate} onValueChange={endDate=>change({endDate})}/></label>
        <label className="text-sm">{copy('Charge prévue (h) *','Planned hours *')}<input type="number" required min="0.01" step="0.01" className={goldenInputClassName} value={editor.plannedHours||''} onChange={event=>change({plannedHours:Number(event.target.value)})}/></label>
        <label className="text-sm">{copy('Allocation (%) *','Allocation (%) *')}<input type="number" required min="0.01" max="200" step="0.01" className={goldenInputClassName} value={editor.allocationPercent?editor.allocationPercent*100:''} onChange={event=>change({allocationPercent:Number(event.target.value)/100})}/></label>
       </div>
       <label className="block text-sm">{copy('Motif *','Reason *')}<textarea required rows={3} maxLength={2000} className={goldenInputClassName} value={editor.reason} onChange={event=>change({reason:event.target.value})}/></label>
      </fieldset>}
    </P6BusinessForm>
   </P6Drawer>}
 </P6SectionCard>;
}
