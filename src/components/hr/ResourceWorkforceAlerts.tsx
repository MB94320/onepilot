'use client';
import Link from 'next/link';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {useResourceCapabilities} from './ResourceCapabilities';
import {P6SemanticBadge} from '@/components/p6/P6Primitives';
import type {ResourceCapacityRow} from './ResourceCapacityPanel';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatHrCapacityNumber,getHrCapacityCopy} from './HrCapacityCopy';
type Alert={id:string;object:string;message:string;kind:'warning'|'neutral';href:string;action:string};
/** Known exceptions remain actionable even when other resources have missing
 * calendars/actuals. Missing data never means no risk, and an absence is not in
 * itself a business failure. This projects canonical measurements, not a store. */
export function ResourceWorkforceAlerts({rows,projects,organizationReference,from,to}:{rows:ResourceCapacityRow[];projects:{project_id:string;project_name:string;remaining_to_staff_hours:number|null}[];organizationReference:string;from:string;to:string}){
 const language=useP6SelectorLanguage(),copy=getHrCapacityCopy(language),cap=useResourceCapabilities();
 const root=`/${encodeURIComponent(organizationReference)}/rh`;
 const alerts:Alert[]=rows.flatMap(row=>{
  const href=`${root}/ressources?resource=${encodeURIComponent(row.id)}`;
  const capacityHref=from&&to?`${root}/charge?${new URLSearchParams({
   charge_view:'employees',charge_resource:row.id,charge_period:'custom',charge_from:from,charge_to:to,
  })}`:href;
  const items:Alert[]=[];
  if(row.inactiveAssignment)items.push({id:`${row.id}:inactive`,object:row.full_name,message:copy.alerts.inactiveMessage,kind:'warning',href,action:copy.alerts.inactiveAction});
  if(row.overload!==null&&row.overload>0)items.push({id:`${row.id}:overload`,object:row.full_name,message:copy.alerts.overloadMessage(formatHrCapacityNumber(row.overload,language)),kind:'warning',href:capacityHref,action:copy.alerts.overloadAction});
  if(row.capacity===null)items.push({id:`${row.id}:capacity`,object:row.full_name,message:language==='EN'?copy.alerts.capacityMessage:row.reason??copy.alerts.capacityMessage,kind:'neutral',href:capacityHref,action:copy.alerts.capacityAction});
  return items;
 });
 for(const project of projects){if(project.remaining_to_staff_hours!==null&&project.remaining_to_staff_hours>0)alerts.push({id:`${project.project_id}:coverage`,object:project.project_name,message:copy.alerts.coverageMessage(formatHrCapacityNumber(project.remaining_to_staff_hours,language)),kind:'warning',href:`${root}/charge?charge_view=needs&projectId=${encodeURIComponent(project.project_id)}`,action:copy.alerts.coverageAction});}
 return <P6DataTable label={copy.alerts.label} rows={alerts} canCopy={cap.canExport} canExport={cap.canExport} contextKey="rh-workforce-alerts"
  legend={copy.alerts.legend(from,to)}
  emptyTitle={copy.alerts.emptyTitle} emptyDescription={copy.alerts.emptyDescription}
  columns={[
   {key:'object',label:copy.alerts.object,value:r=>r.object,filter:{kind:'text'}},
   {key:'kind',label:copy.alerts.nature,badge:{kind:'semantic'},value:r=>r.kind==='warning'?copy.alerts.warning:copy.alerts.neutral,render:r=><P6SemanticBadge label={r.kind==='warning'?copy.alerts.warning:copy.alerts.neutral} tone={r.kind}/>},
   {key:'message',label:copy.alerts.finding,value:r=>r.message},
  ]} actions={r=><Link href={r.href} className="text-sm underline underline-offset-2">{r.action}</Link>}
 />;
}
