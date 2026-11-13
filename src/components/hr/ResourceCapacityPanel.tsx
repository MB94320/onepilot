'use client';
import Link from 'next/link';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {useResourceCapabilities} from './ResourceCapabilities';
import {P6SemanticBadge} from '@/components/p6/P6Primitives';
import {semanticEntry} from '@/lib/business/taxonomies';
import type {resourceWorkforce} from '@/lib/hr/resourceWorkforce';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatHrCapacityHours,getHrCapacityCopy,hrCapacityDiagnostic} from './HrCapacityCopy';
export type ResourceCapacityRow=ReturnType<typeof resourceWorkforce>&{id:string;full_name:string;employee_number:string;employment_status:string;department_name:string|null;function_name:string|null;job_name:string|null;site_name:string|null};
export function ResourceCapacityPanel({rows,from,to,organizationReference}:{rows:ResourceCapacityRow[];from:string;to:string;organizationReference:string}){
 const language=useP6SelectorLanguage(),copy=getHrCapacityCopy(language),cap=useResourceCapabilities();
 const hours=(value:number|null)=>formatHrCapacityHours(value,language),alert=(row:ResourceCapacityRow)=>hrCapacityDiagnostic(row,language);
 return <P6DataTable label={copy.table.label} rows={rows} contextKey="rh-capacity" canCopy={cap.canExport} canExport={cap.canExport}
  legend={copy.table.legend(from,to)}
  columns={[
   {key:'person',label:copy.table.resource,value:r=>r.full_name,render:r=><Link className="underline underline-offset-2" href={`/${encodeURIComponent(organizationReference)}/rh/ressources?resource=${encodeURIComponent(r.id)}`}>{r.full_name}</Link>,filter:{kind:'text'}},
   {key:'status',label:copy.table.status,value:r=>r.employment_status,render:r=><P6SemanticBadge label={r.employment_status} tone={semanticEntry(r.employment_status)?.tone??'neutral'}/>},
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
  renderCard={r=><article className="space-y-3 rounded-lg border p-4"><h3 className="font-semibold">{r.full_name}</h3><p className="text-sm">{r.employee_number} · {r.function_name??r.job_name??copy.table.functionMissing}</p><P6SemanticBadge label={alert(r)} tone={r.inactiveAssignment||(r.overload??0)>0?'warning':'neutral'}/><dl className="grid grid-cols-2 gap-3 text-sm">{[[copy.table.capacityShort,r.capacity],[copy.table.assignedShort,r.assigned],[copy.table.actualShort,r.actual],[copy.table.availableShort,r.mobilisable]].map(([label,value])=><div key={String(label)}><dt>{label}</dt><dd className="font-semibold">{hours(value as number|null)}</dd></div>)}</dl></article>}
 />;
}
