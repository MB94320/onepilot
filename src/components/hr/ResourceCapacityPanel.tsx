'use client';
import Link from 'next/link';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {useResourceCapabilities} from './ResourceCapabilities';
import {P6Button,P6CoverageNotice,P6EntityCard,P6PropertyGrid,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {staffingConsolidatedStatus} from '@/lib/hr/staffingNeedCopy';
import type {resourceWorkforce} from '@/lib/hr/resourceWorkforce';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatHrCapacityHours,getHrCapacityCopy,hrCapacityDiagnostic} from './HrCapacityCopy';
export type ResourceCapacityRow=ReturnType<typeof resourceWorkforce>&{id:string;full_name:string;employee_number:string;employment_status:string;department_name:string|null;function_name:string|null;job_name:string|null;site_name:string|null};
export function ResourceCapacityPanel({rows,from,to,organizationReference,assignmentReturnHref,needReturnHref,onClearUnavailableAssignment}:{rows:ResourceCapacityRow[];from:string;to:string;organizationReference:string;assignmentReturnHref?:string|null;needReturnHref?:string|null;onClearUnavailableAssignment?:()=>void}){
 const language=useP6SelectorLanguage(),copy=getHrCapacityCopy(language),cap=useResourceCapabilities();
 const locale=language==='EN'?'en':'fr';
 const status=(value:string)=>staffingConsolidatedStatus(value,language==='EN');
 const hours=(value:number|null)=>formatHrCapacityHours(value,language),alert=(row:ResourceCapacityRow)=>hrCapacityDiagnostic(row,language);
 return <div className="space-y-4">{assignmentReturnHref&&<P6EntityCard title={rows.length?`${copy.assignment.scope} · ${rows[0].full_name}`:copy.assignment.scope} description={rows.length?copy.assignment.commitments:copy.assignment.noRow} actions={<Link href={assignmentReturnHref} className={goldenSecondaryButtonClassName} prefetch={false}>{copy.assignment.back}</Link>}/>}
 {onClearUnavailableAssignment&&<P6CoverageNotice tone="warning" title={copy.assignment.unavailable} action={<P6Button onClick={onClearUnavailableAssignment}>{copy.assignment.clear}</P6Button>}>{copy.assignment.unavailableDetail}</P6CoverageNotice>}
 {needReturnHref&&<P6EntityCard title={copy.need.scope} description={copy.need.description} actions={<Link href={needReturnHref} className={goldenSecondaryButtonClassName} prefetch={false}>{copy.need.back}</Link>}/>}
 <P6DataTable label={copy.table.label} rows={rows} contextKey={assignmentReturnHref?'rh-assignment-capacity':'rh-capacity'} canCopy={cap.canExport} canExport={cap.canExport}
  legend={copy.table.legend(formatP6Date(from,{locale}),formatP6Date(to,{locale}))}
  columns={[
   {key:'person',label:copy.table.resource,value:r=>r.full_name,render:r=><Link className="underline underline-offset-2" href={`/${encodeURIComponent(organizationReference)}/rh/ressources?resource=${encodeURIComponent(r.id)}`}>{r.full_name}</Link>,filter:{kind:'text'}},
   {key:'status',label:copy.table.status,value:r=>status(r.employment_status).label,render:r=><P6SemanticBadge label={status(r.employment_status).label} tone={status(r.employment_status).tone} semanticValue={r.employment_status}/>},
   {key:'function',label:copy.table.function,value:r=>r.function_name??r.job_name??copy.notProvidedFeminine,filter:{kind:'text'},secondary:true},
   {key:'capacity',label:copy.table.capacity,value:r=>r.capacity,render:r=>hours(r.capacity),filter:{kind:'number'}},
   {key:'assigned',label:copy.table.assigned,value:r=>r.assigned,render:r=>hours(r.assigned),filter:{kind:'number'}},
   {key:'actual',label:copy.table.actual,value:r=>r.actual,render:r=>hours(r.actual),filter:{kind:'number'}},
   {key:'available',label:copy.table.available,value:r=>r.mobilisable,render:r=>hours(r.mobilisable),filter:{kind:'number'}},
   {key:'alert',label:copy.table.diagnostic,value:alert,render:r=><P6SemanticBadge label={alert(r)} tone={r.inactiveAssignment||(r.overload??0)>0?'warning':'neutral'}/>},
   {key:'ratio',label:copy.table.ratio,value:r=>r.utilization===null?null:r.utilization*100,render:r=>r.utilization===null?copy.notCalculable:`${(r.utilization*100).toLocaleString(language==='EN'?'en-GB':'fr-FR',{maximumFractionDigits:1})} %`,secondary:true},
   {key:'site',label:copy.table.site,value:r=>r.site_name??copy.notProvided,secondary:true},
   {key:'department',label:copy.table.department,value:r=>r.department_name??copy.notProvided,secondary:true},
  ]}
  renderCard={r=><P6EntityCard title={r.full_name} reference={r.employee_number} description={r.function_name??r.job_name??copy.table.functionMissing}
    badges={<P6SemanticBadge label={alert(r)} tone={r.inactiveAssignment||(r.overload??0)>0?'warning':'neutral'}/>}>
    <P6PropertyGrid columns={2} items={[
      {label:copy.table.capacityShort,value:hours(r.capacity)},{label:copy.table.assignedShort,value:hours(r.assigned)},
      {label:copy.table.actualShort,value:hours(r.actual)},{label:copy.table.availableShort,value:hours(r.mobilisable)},
    ]}/>
  </P6EntityCard>}
 /></div>;
}
