import {dateDay,type BusinessCalendar} from '../business/calendar.ts';

export type DeliveryBaseline={id:string;version:number;validatedAt:string;effectiveAt:string;deliverables:readonly {id:string;due:string|null}[]};
export type DeliveryProjectSource={tenantId:string;projectId:string;availability:'AVAILABLE'|'UNAVAILABLE';baselines:readonly DeliveryBaseline[];calendar:BusinessCalendar|null};
export type DeliveryReference={deliverableId:string;projectId:string;actual:string|null;measuredAt:string;original:DeliveryBaseline|null;applicable:DeliveryBaseline|null;due:string|null;calendar:BusinessCalendar|null;reason:string|null};
type RecordValue=Record<string,unknown>;
const object=(value:unknown):RecordValue=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as RecordValue:{};
const validDate=(value:unknown):string|null=>{if(typeof value!=='string')return null;try{dateDay(value);return value;}catch{return null;}};
const timestamp=(value:unknown):value is string=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(value)&&Number.isFinite(Date.parse(value));

/** Whitelist projection of the EXISTING guarded project governance read contract.
 * Approval is the only effective timestamp recorded by this contract. No date
 * from free-form content, live replan, name matching or organizational calendar
 * is substituted. Legacy unstructured approvals remain unavailable.
 */
export function projectDeliverySource(detail:unknown,tenantId:string,projectId:string):DeliveryProjectSource{
 const unavailable:DeliveryProjectSource={tenantId,projectId,availability:'UNAVAILABLE',baselines:[],calendar:null};
 const root=object(detail);if(!Array.isArray(root.versions))return unavailable;
 const approved=root.versions.map(object).filter(v=>v.kind==='BASELINE'&&v.status==='VALIDATED');
 const baselines:DeliveryBaseline[]=[];
 for(const v of approved){
  const snapshot=object(v.snapshot);
  if(v.organization_id!==tenantId||v.project_id!==projectId||object(snapshot.project).id!==projectId||snapshot.schemaVersion!==2||typeof v.id!=='string'||!Number.isInteger(v.version)||Number(v.version)<1||!timestamp(v.validated_at)||!Array.isArray(snapshot.deliverables))return unavailable;
  const deliverables=snapshot.deliverables.map(value=>{const d=object(value);return {id:typeof d.id==='string'?d.id:'',due:validDate(d.replannedDate==null||d.replannedDate===''?d.plannedDate:d.replannedDate)};});
  if(deliverables.some(d=>!d.id)||new Set(deliverables.map(d=>d.id)).size!==deliverables.length)return unavailable;
  baselines.push({id:v.id,version:Number(v.version),validatedAt:v.validated_at,effectiveAt:v.validated_at,deliverables});
 }
 if(new Set(baselines.map(v=>v.id)).size!==baselines.length||new Set(baselines.map(v=>v.version)).size!==baselines.length)return unavailable;
 return {...unavailable,availability:'AVAILABLE',baselines};
}

export function applicableDeliveryReference(row:RecordValue,asOf:string,source?:DeliveryProjectSource):DeliveryReference{
 dateDay(asOf);
 const actual=validDate(row.actual_delivery_date);
 const reference:DeliveryReference={deliverableId:String(row.id),projectId:String(row.project_id??''),actual,measuredAt:asOf,original:null,applicable:null,due:null,calendar:null,reason:null};
 if(!source||source.availability!=='AVAILABLE')return {...reference,reason:'Baseline validée non disponible ou non accessible.'};
 if(source.projectId!==row.project_id||source.tenantId!==row.organization_id||source.calendar&&source.calendar.tenantId!==source.tenantId)throw Error('TENANT_DENIED');
 const versions=source.baselines.filter(v=>v.deliverables.some(d=>d.id===row.id)).sort((a,b)=>Date.parse(a.effectiveAt)-Date.parse(b.effectiveAt)||a.version-b.version);
 reference.original=versions[0]??null;
 // Actuals are business dates, without time-of-day: an approval on the same
 // day cannot be proved to precede delivery. Do not guess which revision won.
 const event=actual&&actual<=asOf?actual:asOf;
 const cutoff=Date.parse(`${event}T00:00:00Z`);
 const before=versions.filter(v=>Date.parse(v.validatedAt)<cutoff&&Date.parse(v.effectiveAt)<cutoff);
 if(versions.some(v=>new Date(v.validatedAt).toISOString().slice(0,10)===event||new Date(v.effectiveAt).toISOString().slice(0,10)===event))return {...reference,reason:'Ordre approbation / événement non démontrable à la précision de date disponible.'};
 const applicable=before.at(-1)??null;
 const due=applicable?.deliverables.find(d=>d.id===row.id)?.due??null;
 return {...reference,applicable,due,calendar:source.calendar,reason:!due?'Échéance de baseline applicable non disponible.':!source.calendar?'Calendrier canonique du projet non raccordé.':null};
}
