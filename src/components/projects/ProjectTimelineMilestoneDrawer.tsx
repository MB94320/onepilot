'use client';

import type {ReactNode} from 'react';
import {P6Button,P6Drawer,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {P6RecordStatusBadge} from '@/components/p6/P6BusinessBadge';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {timelineDate,timelineStatus,timelineStatusTone,timelineText} from './ProjectTimelineBoard';

export function ProjectTimelineMilestoneDrawer({row,onClose,onEdit,backLabel,children}:{row:Record<string,unknown>;onClose:()=>void;onEdit?:()=>void;backLabel?:string;children?:ReactNode}){
 const english=useP6SelectorLanguage()==='EN';
 const copy=english?{title:'Milestone',planned:'Planned date',forecast:'Forecast date',actual:'Actual date',owner:'Owner',edit:'Edit milestone',missing:'Not provided',back:'Back to the timeline',criteria:'Acceptance criteria',evidence:'Evidence reference'}
  :{title:'Jalon',planned:'Date planifiée',forecast:'Date prévisionnelle',actual:'Date réelle',owner:'Responsable',edit:'Modifier le jalon',missing:'Non renseigné',back:'Revenir à la timeline',criteria:'Critères d’acceptation',evidence:'Référence de la preuve'};
 const recordStatus=row.archived_at?'archived':row.status;
 return <P6Drawer title={timelineText(row.name,copy.title)} subtitle={[row.code,row.project_code].filter(Boolean).join(' · ')} status={<P6RecordStatusBadge status={timelineStatusTone(recordStatus)} label={timelineStatus(recordStatus,english)}/>} onClose={onClose}
  actions={onEdit?<P6Button onClick={onEdit}>{copy.edit}</P6Button>:undefined} footer={<P6Button onClick={onClose}>{backLabel??copy.back}</P6Button>}>
  <P6PropertyGrid columns={2} items={[
   {label:copy.planned,value:timelineDate(row.planned_date,english)}, {label:copy.forecast,value:timelineDate(row.forecast_date,english)},
   {label:copy.actual,value:timelineDate(row.actual_date,english)}, {label:copy.owner,value:timelineText(row.owner_name,copy.missing)},
   {label:copy.criteria,value:timelineText(row.acceptance_criteria,copy.missing)}, {label:copy.evidence,value:timelineText(row.evidence_url,copy.missing)},
  ]}/>
  {typeof row.description==='string'&&row.description.trim()&&<p className="mt-3 whitespace-pre-wrap text-sm">{row.description}</p>}
  {children}
 </P6Drawer>;
}
