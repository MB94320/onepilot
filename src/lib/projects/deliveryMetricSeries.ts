import {dateDay,type BusinessCalendar} from '../business/calendar.ts';
import {deliveryMetrics,type DeliveryFact} from '../business/metrics.ts';
import {applicableDeliveryReference,type DeliveryProjectSource,type DeliveryReference} from './deliveryBaseline.ts';

type Source=Readonly<Record<string,unknown>>;
export type DeliveryMetricPeriod={key:string;planned:number;delivered:number;otd:number|null;oqd:number|null;delay:number|null};
export type DeliveryMetricContext={asOf:string;tenantId?:string;sources?:readonly DeliveryProjectSource[];baselineDue?:ReadonlyMap<string,string>;calendar?:BusinessCalendar|null};
const date=(value:unknown)=>typeof value==='string'&&value?value:null;
type FirstPassEvidence = Readonly<{
 assessmentDate:string|null;
 state:'passed'|'rework'|'unassessed'|'afterMeasurement'|'invalidAssessmentDate'|'notDelivered';
 value:boolean|null;
}>;
export type DeliveryMetricReference=DeliveryReference&{firstPass:FirstPassEvidence};

function firstPassEvidence(row:Source,actual:string|null,asOf:string):FirstPassEvidence{
 const rawDate=row.first_time_right_date;
 let assessmentDate:string|null=null;
 if(typeof rawDate==='string'){
  try{dateDay(rawDate);assessmentDate=rawDate;}catch{/* An invalid date cannot attest an observation. */}
 }
 if(!actual||actual>asOf)return {assessmentDate,state:'notDelivered',value:null};
 if(typeof row.first_time_right!=='boolean')return {assessmentDate,state:'unassessed',value:null};
 if(rawDate!=null&&!assessmentDate)return {assessmentDate,state:'invalidAssessmentDate',value:null};
 if(assessmentDate&&assessmentDate>asOf)return {assessmentDate,state:'afterMeasurement',value:null};
 // Legacy explicit observations can have no recorded assessment date.
 return {assessmentDate,state:row.first_time_right?'passed':'rework',value:row.first_time_right};
}

/** Read-only projection of existing records through the canonical KPI engine.
 * A current/replanned date is not a frozen baseline. Calendar/commitment inputs
 * must be supplied explicitly; absent sources stay unavailable, never inferred.
 */
export function deliveryMetricReport(rows:readonly Source[],context:DeliveryMetricContext){
 dateDay(context.asOf);
 const active=rows.filter(row=>!row.archived_at);
 const tenants=new Set(active.map(row=>String(row.organization_id??'')));
 const tenant=context.tenantId??(tenants.size===1?[...tenants][0]:'');
 if(active.length&&(!tenant||active.some(row=>row.organization_id!==tenant)))throw Error('TENANT_DENIED');
 if(active.some(row=>typeof row.id!=='string'||!row.id.trim()))throw Error('VALIDATION_ERROR');
 if(new Set(active.map(row=>row.id)).size!==active.length)throw Error('VALIDATION_ERROR');
 const periods=new Map<string,{planned:number;delivered:number}>();
 const increment=(day:string|null,field:'planned'|'delivered')=>{
  if(!day)return;dateDay(day);const key=day.slice(0,7),period=periods.get(key)??{planned:0,delivered:0};
  period[field]+=1;periods.set(key,period);
 };
 const sources=new Map(context.sources?.map(source=>[source.projectId,source]));
 const references:DeliveryMetricReference[]=active.map(row=>{
  const reference=applicableDeliveryReference(row,context.asOf,sources.get(String(row.project_id)));
  return {...reference,firstPass:firstPassEvidence(row,reference.actual,context.asOf)};
 });
 const facts:DeliveryFact[]=active.map((row,index)=>{
  const delivered=date(row.actual_delivery_date);
  increment(date(row.replanned_date)??date(row.planned_date),'planned');
  if(delivered){dateDay(delivered);if(delivered<=context.asOf)increment(delivered,'delivered');}
  const reference=references[index];
  if(reference.due&&!periods.has(reference.due.slice(0,7)))periods.set(reference.due.slice(0,7),{planned:0,delivered:0});
  return {id:String(row.id),tenantId:tenant,baselineDue:context.sources?reference.due:context.baselineDue?.get(String(row.id))??null,calendar:context.sources?reference.calendar:context.calendar,delivered,firstTimeRight:reference.firstPass.value};
 });
 const series=[...periods.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,counts])=>{
  const start=`${key}-01`,end=new Date(Date.UTC(Number(key.slice(0,4)),Number(key.slice(5,7)),0)).toISOString().slice(0,10);
  const metrics=deliveryMetrics(facts,tenant,start,end,context.asOf,context.calendar??null);
  return {key,...counts,otd:metrics.OTD.value,oqd:metrics.OQD.value,delay:metrics.DoD.value};
 });
 const summary=tenant?deliveryMetrics(facts,tenant,'0001-01-01',context.asOf,context.asOf,context.calendar??null):null;
 return {series,references,summary};
}
export function deliveryMetricSeries(rows:readonly Source[],context:DeliveryMetricContext):DeliveryMetricPeriod[]{return deliveryMetricReport(rows,context).series;}
