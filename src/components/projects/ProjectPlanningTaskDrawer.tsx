'use client';

import {useEffect,useRef} from 'react';
import {P6Button,P6Drawer,P6PropertyGrid,P6SectionCard} from '@/components/p6/P6Primitives';
import {P6RecordStatusBadge} from '@/components/p6/P6BusinessBadge';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatP6Date,formatP6Metric,p6MeasuredNumber} from '@/lib/p6-ui/formatters';
import type {PlanningNetwork} from '@/lib/business/projectPlanning';

const englishStatuses: Readonly<Record<string,string>>={
 draft:'Draft',open:'Open',todo:'To do',planned:'Planned',active:'Active',in_progress:'In progress',
 pending:'Pending',on_hold:'On hold',blocked:'Blocked',review:'In review',done:'Completed',
 completed:'Completed',closed:'Closed',cancelled:'Cancelled',archived:'Archived',
};

export function ProjectPlanningTaskDrawer({row,network,dependencyTargets,onClose,onEdit,onOpenDependency,onReturnDependency}:Readonly<{
 row:Record<string,unknown>;
 network?:PlanningNetwork;
 dependencyTargets:ReadonlyMap<string,Record<string,unknown>>;
 onClose:()=>void;
 onEdit?:()=>void;
 onOpenDependency:(taskId:string)=>void;
 onReturnDependency?:()=>void;
}>){
 const english=useP6SelectorLanguage()==='EN';
 const locale=english?'en':'fr';
 const text=(value:unknown,fallback:string)=>typeof value==='string'&&value.trim()?value:fallback;
 const status=row.archived_at?'archived':text(row.status,'');
 const node=network?.nodes.find(item=>item.id===String(row.id));
 const recordHeading=useRef<HTMLHeadingElement>(null);
 const previousRecordId=useRef(row.id);
 useEffect(()=>{
  if(previousRecordId.current===row.id)return;
  previousRecordId.current=row.id;
  recordHeading.current?.focus();
 },[row.id]);
 const labels=english
  ?{task:'Task',start:'Start date',due:'Due date',owner:'Owner',progress:'Progress',unknown:'Not provided',edit:'Edit task',back:'Back to planning',backTask:'Back to the previous task',scope:'Criticality in the authorized project network',float:'Total float',days:'Working days',predecessors:'Visible predecessors',successors:'Visible successors',none:'None visible',unavailable:'Critical path data is unavailable for this task in the current scope.'}
  :{task:'Tâche',start:'Date de début',due:'Échéance',owner:'Responsable',progress:'Avancement',unknown:'Non renseigné',edit:'Modifier la tâche',back:'Revenir au planning',backTask:'Revenir à la tâche précédente',scope:'Criticité dans le réseau projet autorisé',float:'Marge totale',days:'Jours ouvrés',predecessors:'Prédécesseurs visibles',successors:'Successeurs visibles',none:'Aucun visible',unavailable:'Les données de chemin critique sont indisponibles pour cette tâche dans le périmètre courant.'};
 const date=(value:unknown)=>formatP6Date(
  typeof value==='string'||typeof value==='number'||value instanceof Date?value:null,
  {locale,fallback:labels.unknown},
 );
 const links=(ids:readonly string[])=>{
  const items=ids.flatMap(id=>{
   const task=dependencyTargets.get(id);
   if(!task)return [];
   const code=text(task.code??task.wbs_code,'');
   const name=text(task.name,labels.task);
   return [<li key={id}><P6Button onClick={()=>onOpenDependency(id)}>{[code,name].filter(Boolean).join(' · ')}</P6Button></li>];
  });
  return items.length?<ul className="flex flex-wrap gap-2">{items}</ul>:labels.none;
 };
 return <P6Drawer title={text(row.name,labels.task)} subtitle={[row.code??row.wbs_code,row.project_code].filter(Boolean).join(' · ')}
  status={<P6RecordStatusBadge status={status} label={english?(Object.hasOwn(englishStatuses,status)?englishStatuses[status]:labels.unknown):undefined}/>}
  onClose={onClose} actions={onEdit?<P6Button onClick={onEdit}>{labels.edit}</P6Button>:undefined}
  footer={<>
   {onReturnDependency&&<P6Button onClick={onReturnDependency}>{labels.backTask}</P6Button>}
   <P6Button onClick={onClose}>{labels.back}</P6Button>
  </>}>
  <div className="space-y-4">
   <h3 ref={recordHeading} tabIndex={-1} className="sr-only">{text(row.name,labels.task)}</h3>
   <P6PropertyGrid columns={2} items={[
    {label:labels.start,value:date(row.start_date??row.planned_start_date)},
    {label:labels.due,value:date(row.due_date??row.end_date??row.planned_end_date)},
    {label:labels.owner,value:text(row.assignee_name,text(row.owner_name,labels.unknown))},
    {label:labels.progress,value:formatP6Metric(p6MeasuredNumber(row.progress_percent),{unit:'percent',locale})},
   ]}/>
   {typeof row.description==='string'&&row.description.trim()&&<p className="whitespace-pre-wrap text-sm">{row.description}</p>}
   {network&&<P6SectionCard title={labels.scope}>
    {node?<P6PropertyGrid columns={2} items={[
     {label:labels.days,value:formatP6Metric(node.duration,{unit:'days',locale})},
     {label:labels.float,value:formatP6Metric(node.float,{unit:'days',locale})},
     {label:labels.predecessors,value:links(node.predecessors)},
     {label:labels.successors,value:links(node.successors)},
    ]}/>:<p className="text-sm">{labels.unavailable}</p>}
   </P6SectionCard>}
  </div>
 </P6Drawer>;
}
