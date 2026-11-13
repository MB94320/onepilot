import {resourceWorkloadInUnit,resourceUnitTotals,type ResourceWorkloadUnit} from './resourceWorkloadUnits.ts';
import type {ResourcePerson,ResourceSources,ResourceAssignment,ResourceTimeEntry} from '../projects/resourceWorkloadEngine.ts';
import type {ResourceTaskPlanSource} from './resourceTaskPlans.ts';
const units=['hours','days','fte'] as const;
/** One explicit comparable population in every unit. This is a qualified subset,
 * never a replacement for the strict full-scope totals. No source is invented.
 * Both members of a load/capacity comparison use exactly the same people.
 * Global availability still includes this population's other commitments. */
export function resourceComparableWorkload(input:{people:readonly ResourcePerson[];from:string;to:string;sources:ResourceSources;assignments:readonly ResourceAssignment[];selectedAssignments?:readonly ResourceAssignment[];entries:readonly ResourceTimeEntry[];taskPlans?:ResourceTaskPlanSource}){
 const measured=input.people.map(person=>({person,units:Object.fromEntries(units.map(unit=>[unit,resourceWorkloadInUnit(person,input.from,input.to,input.sources,input.assignments,input.entries,unit,input.taskPlans)])) as Record<ResourceWorkloadUnit,ReturnType<typeof resourceWorkloadInUnit>>}));
 const comparable=measured.filter(row=>units.every(unit=>row.units[unit].capacity!==null&&row.units[unit].assigned!==null));
 const included=new Set(comparable.map(row=>row.person.id));
 const excluded=measured.filter(row=>!included.has(row.person.id));
 const reasons=[...new Set(excluded.flatMap(row=>units.flatMap(unit=>[row.units[unit].reason,row.units[unit].conversionReason].filter((value):value is string=>Boolean(value)))))];
 const selectedAssignments=input.selectedAssignments;
 const excludedHours=excluded.map(row=>selectedAssignments
  ?resourceWorkloadInUnit(row.person,input.from,input.to,input.sources,selectedAssignments,[],'hours').assigned
  :row.units.hours.assigned);
 const projected=Object.fromEntries(units.map(unit=>{
  const totals=resourceUnitTotals(measured.map(row=>row.units[unit]));
  if(input.selectedAssignments)totals.assigned=resourceUnitTotals(measured.map(row=>resourceWorkloadInUnit(row.person,input.from,input.to,input.sources,input.selectedAssignments!,[],unit,input.taskPlans))).assigned;
  const known=resourceUnitTotals(comparable.map(row=>row.units[unit]));
  const selected= input.selectedAssignments?resourceUnitTotals(comparable.map(row=>resourceWorkloadInUnit(row.person,input.from,input.to,input.sources,input.selectedAssignments!,[],unit,input.taskPlans))).assigned:known.assigned;
  return [unit,{...known,plannedRecorded:totals.plannedRecorded,actualRecorded:totals.actualRecorded,planCoverage:totals.planCoverage,actualCoverage:totals.actualCoverage,planningReasons:totals.planningReasons,assigned:selected,totalPopulation:measured.length,comparablePopulation:comparable.length,excludedPopulation:excluded.length,excludedAssignedHours:excludedHours.some(value=>value===null)?null:excludedHours.reduce<number>((sum,value)=>sum+(value??0),0),totals,reasons,forecastComparable:measured.length>0&&comparable.length===measured.length&&totals.planCoverage===measured.length&&totals.plannedRecorded!==null}];
 })) as Record<ResourceWorkloadUnit,ReturnType<typeof resourceUnitTotals>&{totalPopulation:number;comparablePopulation:number;excludedPopulation:number;excludedAssignedHours:number|null;totals:ReturnType<typeof resourceUnitTotals>;reasons:string[];forecastComparable:boolean}>;
 return projected;
}
