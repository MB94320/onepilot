import {resourcePeriodDates,type ResourcePerson,type ResourceSources,type ResourceAssignment,type ResourceTimeEntry} from './resourceWorkloadEngine.ts';
import {resourceComparableWorkload} from '../hr/resourceComparableWorkload.ts';
import {resourceReconstructedCapacity} from '../hr/resourceWorkloadChart.ts';
import type {ResourceTaskPlanSource} from '../hr/resourceTaskPlans.ts';
import {resourceProjectWorkloadScope} from '../hr/resourceProjectWorkloadScope.ts';

export type ProjectWorkloadChartInput={projectId:string;startDate:string;endDate:string;people:ResourcePerson[];sources:ResourceSources;assignments:readonly ResourceAssignment[];timeEntries:readonly ResourceTimeEntry[];taskPlans:ResourceTaskPlanSource;measurementDate:string};
/** Project is a scope of the RH engine, not a second capacity or forecast
 * calculation. Only aggregates leave the server. Commitments on other projects
 * still consume this population's availability; their identities never leave.
 * The legacy Project `planned` field means assigned hours and is not used here.
 */
export function projectWorkloadChartProjection(input:ProjectWorkloadChartInput){
 const dates=resourcePeriodDates(input.startDate,input.endDate);
 resourcePeriodDates(input.measurementDate,input.measurementDate);
 const periods=new Map<string,{from:string;to:string}>();
 for(const date of dates){const month=date.slice(0,7),period=periods.get(month);if(period)period.to=date;else periods.set(month,{from:date,to:date});}
 const rows=[...periods].map(([month,period])=>{
  const {commitments,selectedAssignments,entries,taskPlans,people}=resourceProjectWorkloadScope({
   ...input,projectIds:[input.projectId],startDate:period.from,endDate:period.to,
  });
  return {month,period,units:resourceComparableWorkload({
   people,from:period.from,to:period.to,sources:input.sources,assignments:commitments,selectedAssignments,entries,taskPlans,
  })};
 });
 const projectUnit=(unit:'hours'|'days'|'fte')=>rows.map(({month,period,units})=>{const sums=units[unit];return {month,from:period.from,to:period.to,capacity:sums.capacity,observedCapacity:resourceReconstructedCapacity(sums.capacity,period.from,period.to,input.measurementDate).value,planned:sums.plannedRecorded,assigned:sums.assigned,actual:sums.actualRecorded,available:sums.availability,overload:sums.overload,population:sums.totalPopulation,comparablePopulation:sums.comparablePopulation,excludedPopulation:sums.excludedPopulation,excludedAssignedHours:sums.excludedAssignedHours,totalCapacity:sums.totals.capacity,totalAssigned:sums.totals.assigned,forecastComparable:sums.forecastComparable,planCoverage:sums.planCoverage,actualCoverage:sums.actualCoverage,conversionReasons:[...sums.reasons,...sums.conversionReasons],planningReasons:sums.planningReasons};});
 const units={hours:projectUnit('hours'),days:projectUnit('days'),fte:projectUnit('fte')};
 return {startDate:input.startDate,endDate:input.endDate,measurementDate:input.measurementDate,units};
}
export type ProjectWorkloadChartProjection=ReturnType<typeof projectWorkloadChartProjection>;
