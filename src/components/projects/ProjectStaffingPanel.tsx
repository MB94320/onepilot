'use client';
import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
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
import {validStaffingInput,type StaffingInput} from '@/lib/projects/staffingContract';
import {hasProjectResourceCapacity} from '@/lib/projects/projectResourceProjection';
import {projectStaffingAssignmentSelection,projectStaffingSelectedAssignment,projectStaffingTimeHref,staffingTimeEligibleStatuses} from '@/lib/hr/staffingRecordNavigation';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {P6KpiGrid,P6KpiCard} from '@/components/p6/P6Primitives';
import {projectStaffingReadCopy,readProjectStaffingResponse,type ProjectStaffingAssignment as Assignment} from '@/lib/projects/projectStaffingRead';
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
 const english=useP6SelectorLanguage()==='EN';
 const locale=english?'en':'fr';
 const search=useSearchParams();
 const [,updateSelection]=useWorkspaceQuery(projectStaffingAssignmentSelection);
 const selectAssignment=(id:string)=>updateSelection({projectStaffingAssignment:id});
 const resourcesOrgId=!loading&&!error&&!switching&&active&&(active.id===orgId||active.slug===orgId)&&allowedModules.includes('resources')
  ?active.slug||active.id:null;
 const resourcesRoot=resourcesOrgId?`/${encodeURIComponent(resourcesOrgId)}/rh`:null;
 const url=`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/staffing`;
 const query=useQuery({queryKey:['project-staffing',orgId,projectId],retry:false,refetchOnMount:'always',
  queryFn:async({signal})=>readProjectStaffingResponse(await fetch(url,{signal,cache:'no-store'}),projectId),
 });
 const readCopy=projectStaffingReadCopy(query.error,english);
 const [editor,setEditor]=useState<StaffingInput|null>(null);const [initial,setInitial]=useState('');
 const data=query.data;
 const peopleById=new Map(data?.people.map(person=>[person.id,person.name]));
 const assignmentsReady=query.isSuccess&&query.isFetchedAfterMount&&!query.isFetching&&!query.isPlaceholderData;
 const selectedAssignment=assignmentsReady?projectStaffingSelectedAssignment(data?.assignments??[],search):null;
 const requestedAssignment=search.has('projectStaffingAssignment');
 const assignmentTimeHref=(row:Assignment)=>resourcesOrgId&&assignmentsReady&&peopleById.has(row.employee_id)&&staffingTimeEligibleStatuses.some(status=>status===row.assignment_status)
  ?projectStaffingTimeHref(resourcesOrgId,{...row,project_id:projectId},search):null;
 const selectedTimeHref=selectedAssignment?assignmentTimeHref(selectedAssignment):null;
 const workload=hasProjectResourceCapacity(data?.workload)?data.workload:null;
 const change=(patch:Partial<StaffingInput>)=>setEditor(old=>old?{...old,...patch}:null);
 const plannedWbs=data?.tasks.reduce((sum,task)=>sum+task.plannedHours,0)??0;
 const assignedByTask=new Map<string,number>();
 for(const assignment of data?.assignments??[])if(['planned','confirmed','active'].includes(assignment.assignment_status)&&assignment.task_id)assignedByTask.set(assignment.task_id,(assignedByTask.get(assignment.task_id)??0)+assignment.planned_hours);
 const unstaffed=data?.tasks.filter(task=>task.plannedHours>(assignedByTask.get(task.id)??0)+1e-8)??[];
 function start(row?:Assignment){const value:StaffingInput=row?{id:row.id,updatedAt:row.updated_at,taskId:row.task_id??'',employeeId:row.employee_id,needId:row.staffing_need_id??'',startDate:row.start_date,endDate:row.end_date,plannedHours:row.planned_hours,allocationPercent:row.allocation_percent,reason:row.assignment_reason??''}:{id:crypto.randomUUID(),taskId:'',employeeId:'',needId:'',startDate:'',endDate:'',plannedHours:0,allocationPercent:0,reason:''};setInitial(JSON.stringify(value));setEditor(value);}
 async function save(){if(!assignmentsReady||!data?.canWrite)throw Error(english?'Project write access could not be confirmed.':'Le droit d’écriture Projet n’a pas pu être confirmé.');const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(editor)});const result=await response.json();if(!response.ok)throw Error(result.message);setEditor(null);await query.refetch();onSaved?.();}
 return <P6SectionCard title={english?'Staffing assignments':'Affectations de staffing'} description={english?'Staffing assignments feed the Resources workload and capacity calculations.':'Les affectations de staffing alimentent les calculs de charge et de capacité Ressources.'}>
  {query.error?<P6EmptyState title={readCopy.title} description={readCopy.description} action={<>
    <P6Button loading={query.isFetching} onClick={()=>void query.refetch()}>{readCopy.retry}</P6Button>
    {requestedAssignment&&<P6Button onClick={()=>selectAssignment('')}>{readCopy.close}</P6Button>}
   </>}/>:query.isPending||!query.isFetchedAfterMount?<p role="status">{readCopy.checking}</p>:data&&<>
   {(data.canWrite||resourcesRoot)&&<div className="mb-3 flex flex-wrap gap-2">{data.canWrite&&<P6Button disabled={!assignmentsReady} onClick={()=>{selectAssignment('');start();}}>Affecter une ressource</P6Button>}{resourcesRoot&&<Link className={goldenSecondaryButtonClassName} prefetch={false} href={`${resourcesRoot}/charge?projectId=${encodeURIComponent(projectId)}`}>Ouvrir Staffing & capacité</Link>}</div>}
   <p className="mb-3 text-xs">« Planifiée » ne signifie pas disponibilité vérifiée ni approbation. Les périodes contractuelles, absences et autres projets doivent être contrôlés dans la vue capacité avant le GO.</p>
   {workload?<>
    <p className="mb-3 text-xs">Projection du moteur Ressources du {formatP6Date(workload.startDate)} au {formatP6Date(workload.endDate)}. Disponibilité et surcharge incluent les autres affectations autorisées des mêmes ressources. Les compétences restent évaluées séparément ; aucune heure réelle n’est déduite du planning.</p>
    <P6KpiGrid>
     <P6KpiCard label="Charge WBS prévue" value={`${formatP6Number(plannedWbs)} h`}/>
     <P6KpiCard label="Charge affectée" value={`${formatP6Number(workload.planned)} h`}/>
     <P6KpiCard label="Capacité sur l’horizon" value={`${formatP6Number(workload.capacity)} h`}/>
     <P6KpiCard label="Ressources surchargées" value={String(workload.overloadedResources)}/>
    </P6KpiGrid>
    <P6KpiGrid>
     <P6KpiCard label="Disponibilité restante" value={`${formatP6Number(workload.available)} h`} description="Capacité nette moins charge de tous les projets autorisés."/>
     <P6KpiCard label="Taux de charge" value={workload.capacity>0?`${formatP6Number(workload.rows.reduce((sum,row)=>sum+row.allProjectsPlanned,0)/workload.capacity*100,{precision:1})} %`:'Non disponible'}/>
     <P6KpiCard label="Couverture de charge" value={plannedWbs>0?`${formatP6Number(workload.planned/plannedWbs*100,{precision:1})} %`:'Non disponible'} description="Ne constitue ni une validation des compétences ni un réalisé."/>
     <P6KpiCard label="Lots non complètement staffés" value={unstaffed.length} description={`${formatP6Number(unstaffed.reduce((sum,task)=>sum+Math.max(task.plannedHours-(assignedByTask.get(task.id)??0),0),0))} h restant à affecter.`}/>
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
   <P6DataTable label="Affectations du projet" rows={data.assignments} onSelect={row=>selectAssignment(row.id)} selectedId={selectedAssignment?.id} canExport={false} canCopy={false} columns={[
    {key:'resource',label:'Ressource',value:r=>peopleById.get(r.employee_id)??'Ressource non accessible'},
    {key:'task',label:'Tâche',value:r=>data.tasks.find(t=>t.id===r.task_id)?.name??'Non renseignée'},
    {key:'status',label:'État',value:r=>({planned:'Planifiée',draft:'Brouillon',proposed:'Proposée',confirmed:'Confirmée',active:'Active',completed:'Terminée',cancelled:'Annulée',archived:'Archivée'}[r.assignment_status]??'Statut non reconnu')},
    {key:'hours',label:'Charge prévue',value:r=>r.planned_hours,render:r=>`${formatP6Number(r.planned_hours)} h`},
    {key:'allocation',label:'Allocation',value:r=>r.allocation_percent,render:r=>`${formatP6Number(r.allocation_percent*100)} %`},
    {key:'start',label:'Début',value:r=>r.start_date,render:r=>formatP6Date(r.start_date)},
    {key:'end',label:'Fin',value:r=>r.end_date,render:r=>formatP6Date(r.end_date)},
   ]} actions={r=>{
    const href=resourcesRoot&&peopleById.has(r.employee_id)&&canonicalId.test(r.employee_id)?resourceAssignmentHref(resourcesRoot,r):null;
    const timeHref=assignmentTimeHref(r);
    const canEdit=data.canWrite&&['draft','proposed','planned'].includes(r.assignment_status);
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
     {selectedTimeHref&&<Link className={goldenSecondaryButtonClassName} prefetch={false} href={selectedTimeHref}>{english?'Open time entries':'Ouvrir les temps'}</Link>}</>}>
    <P6PropertyGrid columns={2} items={[
     {label:english?'Resource':'Ressource',value:peopleById.get(selectedAssignment.employee_id)??(english?'Unavailable':'Indisponible')},
     {label:english?'Task':'Tâche',value:data.tasks.find(task=>task.id===selectedAssignment.task_id)?.name??(english?'Unavailable':'Indisponible')},
     {label:english?'Start date':'Début',value:formatP6Date(selectedAssignment.start_date,{locale})},
     {label:english?'End date':'Fin',value:formatP6Date(selectedAssignment.end_date,{locale})},
     {label:english?'Planned hours':'Heures prévues',value:`${formatP6Number(selectedAssignment.planned_hours,{locale})} h`},
     {label:english?'Allocation':'Allocation',value:`${formatP6Number(selectedAssignment.allocation_percent*100,{locale})} %`},
    ]}/>
   </P6Drawer>}
   {editor&&data.canWrite&&assignmentsReady&&<P6Drawer title={editor.updatedAt?'Modifier l’affectation':'Affecter une ressource'} subtitle="Plan de charge — pas de validation automatique" onClose={()=>setEditor(null)}><P6BusinessForm dirty={JSON.stringify(editor)!==initial} valid={validStaffingInput(editor)} onSave={save} onCancel={()=>setEditor(null)}>
    <P6SearchableSelect label="Tâche *" value={editor.taskId} options={[{value:'',label:'Choisir une tâche'},...data.tasks.map(t=>({value:t.id,label:t.name}))]} onChange={taskId=>{const task=data.tasks.find(t=>t.id===taskId);change({taskId,startDate:task?.startDate??'',endDate:task?.dueDate??''});}}/>
    <P6SearchableSelect label="Ressource *" value={editor.employeeId} options={[{value:'',label:'Choisir une ressource'},...data.people.map(p=>({value:p.id,label:p.name}))]} onChange={employeeId=>change({employeeId})}/>
    <P6SearchableSelect label="Besoin de staffing source (facultatif)" value={editor.needId} options={[{value:'',label:'Aucun besoin de staffing lié'},...data.needs.map(n=>({value:n.id,label:`${n.code} · ${n.title}`}))]} onChange={needId=>change({needId})}/>
    <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Début *<P6DateInput aria-label="Début de l’affectation" value={editor.startDate} onValueChange={startDate=>change({startDate})}/></label><label className="text-sm">Fin *<P6DateInput aria-label="Fin de l’affectation" value={editor.endDate} onValueChange={endDate=>change({endDate})}/></label>
     <label className="text-sm">Charge prévue (h) *<input type="number" required min="0.01" step="0.01" className={goldenInputClassName} value={editor.plannedHours||''} onChange={event=>change({plannedHours:Number(event.target.value)})}/></label><label className="text-sm">Allocation (%) *<input type="number" required min="0.01" max="200" step="0.01" className={goldenInputClassName} value={editor.allocationPercent?editor.allocationPercent*100:''} onChange={event=>change({allocationPercent:Number(event.target.value)/100})}/></label></div>
    <label className="block text-sm">Motif *<textarea required rows={3} maxLength={2000} className={goldenInputClassName} value={editor.reason} onChange={event=>change({reason:event.target.value})}/></label>
   </P6BusinessForm></P6Drawer>}
  </>}
 </P6SectionCard>;
}
