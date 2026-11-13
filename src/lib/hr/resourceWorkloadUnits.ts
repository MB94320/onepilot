import {resourceWorkload,resourceCapacity,resourceAssignedLoad,resourceActualLoad,resourceFullTimeReference,resourcePeriodDates,type ResourcePerson,type ResourceSources,type ResourceAssignment,type ResourceTimeEntry} from '../projects/resourceWorkloadEngine.ts';
import {resourceTaskPlanLoad,type ResourceTaskPlanSource} from './resourceTaskPlans.ts';
export type ResourceWorkloadUnit='hours'|'days'|'fte';
export const resourceWorkloadUnitLabels={hours:'h',days:'j contractuels',fte:'ETP de référence'} as const;
type Nullable=number|null;
const sum=(values:Nullable[]):Nullable=>values.some(value=>value===null)?null:values.reduce<number>((total,value)=>total+(value??0),0);
/** Conversion/projection only. Every hour still comes from the canonical engine.
 * DAYS: sum each date's hours / its actual gross contractual day duration.
 * FTE: convert each person against their dated full-time reference BEFORE sum.
 * No global 35h/7h, no mean of percentages, no second application of activity_rate.
 * A recorded Time total remains a recorded total, not proof of complete coverage.
 */
export function resourceWorkloadInUnit(person:ResourcePerson,from:string,to:string,sources:ResourceSources,assignments:readonly ResourceAssignment[],entries:readonly ResourceTimeEntry[],unit:ResourceWorkloadUnit,taskSource?:ResourceTaskPlanSource){
 const local={...sources,contracts:sources.contracts.filter(row=>row.employee_id===person.id),absences:sources.absences.filter(row=>row.employee_id===person.id)};
 const commitments=assignments.filter(row=>row.employee_id===person.id),time=entries.filter(row=>row.employee_id===person.id);
 const planned=resourceTaskPlanLoad(person,from,to,local,taskSource);
 const measured={...resourceWorkload(person,from,to,local,commitments,time),planned:planned.planned,planEntries:planned.entries,planReason:planned.reason};
 if(unit==='hours')return {...measured,unit,referenceHours:null as Nullable,conversionReason:null as string|null};
 if(unit==='fte'){
  const reference=resourceFullTimeReference(person,from,to,local),denominator=reference.gross;
  const divide=(value:Nullable)=>value===null||denominator===null||denominator<=0?null:value/denominator;
  return {...measured,planned:divide(measured.planned),gross:divide(measured.gross),absence:divide(measured.absence),capacity:divide(measured.capacity),assigned:divide(measured.assigned),actual:divide(measured.actual),availability:divide(measured.availability),overload:divide(measured.overload),unit,referenceHours:denominator,conversionReason:denominator===null||denominator<=0?'Référence temps plein applicable non renseignée, ambiguë ou nulle.':null};
 }
 const days=resourcePeriodDates(from,to),cache=new Map<ResourceAssignment,number|null>();
 const capacities:Nullable[]=[],grosses:Nullable[]=[],absences:Nullable[]=[],assigned:Nullable[]=[],actual:Nullable[]=[],forecast:Nullable[]=[];
 const forecastCache=new Map<ResourceAssignment,number|null>();
 for(const day of days){
  const capacity=resourceCapacity(person,day,day,local),booking=resourceAssignedLoad(person,day,day,commitments,local,cache),observed=resourceActualLoad(person.id,day,day,time);
  const convert=(hours:Nullable)=>hours===null||capacity.gross===null?null:capacity.gross>0?hours/capacity.gross:hours===0?0:null;
  grosses.push(convert(capacity.gross));capacities.push(convert(capacity.capacity));absences.push(convert(capacity.absence));assigned.push(convert(booking));
  if(planned.entries)forecast.push(planned.planned===null?null:convert(resourceAssignedLoad(person,day,day,planned.plans,local,forecastCache)));
  if(observed.entries)actual.push(convert(observed.actual));
 }
 const capacity=sum(capacities),booked=sum(assigned),balance=capacity===null||booked===null?null:capacity-booked;
 return {...measured,planned:forecast.length?sum(forecast):null,gross:sum(grosses),absence:sum(absences),capacity,assigned:booked,actual:actual.length?sum(actual):null,availability:balance,overload:balance===null?null:Math.max(-balance,0),unit,referenceHours:null as Nullable,conversionReason:[...grosses,...assigned,...actual,...forecast].some(value=>value===null)?'Conversion de certaines journées non calculable : durée contractuelle manquante ou temps hors journée de référence.':null};
}
/** Aggregation happens after per-person conversion. Missing capacity remains
 * unknown; approved actuals may additionally be shown as an explicit recensé. */
export function resourceUnitTotals(rows:ReturnType<typeof resourceWorkloadInUnit>[]){
 const complete=(key:'capacity'|'assigned'|'availability'|'overload'|'actual')=>rows.length?sum(rows.map(row=>row[key])):null;
 // An approved entry without a convertible reference must not silently vanish
 // from the recorded total when the unit changes. Missing Time is different
 // from known Time whose conversion is impossible.
 const recorded=rows.filter(row=>row.actualEntries>0);
 const plans=rows.filter(row=>row.planEntries>0);
 const conversionFailures=rows.filter(row=>row.conversionReason!==null);
 return {capacity:complete('capacity'),assigned:complete('assigned'),availability:complete('availability'),overload:complete('overload'),actual:complete('actual'),plannedRecorded:plans.length?sum(plans.map(row=>row.planned)):null,planCoverage:plans.length,planningReasons:[...new Set(rows.flatMap(row=>row.planReason?[row.planReason]:[]))],actualRecorded:recorded.length?sum(recorded.map(row=>row.actual)):null,actualCoverage:recorded.length,population:rows.length,conversionFailures:conversionFailures.length,conversionReasons:[...new Set(conversionFailures.map(row=>row.conversionReason!))]};
}
