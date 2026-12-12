import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {resourceAssignedLoad,resourceCapacity,type ResourceAssignment,type ResourcePerson,type ResourceSources} from '../projects/resourceWorkloadEngine.ts';
import {staffingCandidateWithinPeriod,type staffingCandidateScope} from './resourceStaffingCandidates.ts';
import {resourceWorkforceForNeed,type WorkforcePerson} from './resourceWorkforce.ts';
import {staffingWorkDemandFit,staffingWorkHypothesis,staffingWorkTravelHundredths,type StaffingWorkHypothesis,type StaffingWorkWindowEvidence} from './staffingWorkDemand.ts';
import {staffingRecordId} from './staffingRecordNavigation.ts';

export type StaffingSimulationCandidate={
 organization_id:string;
 employee_id:string;
 qualification:Pick<ReturnType<typeof staffingCandidateScope>,'scope'|'demand'>;
 remaining:number|null;
 workWindowEvidence?:readonly StaffingWorkWindowEvidence[];
};

type StaffingSimulationRosterEntry={
 organization_id:string;
 employee_id:string;
 is_active:boolean;
 employment_status:string;
 site_name:string|null;
 department_name:string|null;
};

/** A candidate can be visible on a need before joining its project's workload. */
export function staffingSimulationRoster({
 candidates,roster,people,organizationId,site,department,
}:{
 candidates:readonly StaffingSimulationCandidate[];
 roster:readonly StaffingSimulationRosterEntry[];
 people:readonly ResourcePerson[];
 organizationId:string;
 site:string;
 department:string;
}):WorkforcePerson[]{
 const candidateIds=new Set(candidates.filter(row=>row.organization_id===organizationId&&row.qualification.scope).map(row=>row.employee_id));
 const references=new Map(people.map(person=>[person.id,person]));
 return roster.filter(person=>person.organization_id===organizationId&&candidateIds.has(person.employee_id)&&
  (site==='all'||person.site_name===site)&&(department==='all'||person.department_name===department)).map(person=>({
  ...references.get(person.employee_id),
  id:person.employee_id,
  is_active:person.is_active,
  employment_status:person.employment_status,
 }));
}
function measuredHundredths(value:unknown){
 const measured=p6MeasuredNumber(value);
 if(measured===null||measured<0)return null;
 const hundredths=Math.round(measured*100);
 return Number.isSafeInteger(hundredths)&&Math.abs(hundredths/100-measured)<1e-10?hundredths:null;
}

export function staffingSimulationScope(candidate:StaffingSimulationCandidate,organizationId:string,period:{from:string;to:string}){
 const {scope,demand}=candidate.qualification;
 const remaining=measuredHundredths(candidate.remaining),initial=measuredHundredths(demand);
 if(!organizationId||candidate.organization_id!==organizationId||!scope||
  !staffingRecordId(candidate.employee_id)||!staffingRecordId(scope.id)||!staffingRecordId(scope.project_id)||
  remaining===null||initial===null||remaining<=0||remaining>initial||
  !staffingCandidateWithinPeriod(scope,period,candidate.employee_id,[]))return null;
 return {need:scope,remaining};
}

/** Apply an additional planned assignment only in memory. The same canonical
 * workforce engine calculates the observed and hypothetical positions. */
export function simulateResourceStaffing({
 candidate,organizationId,person,period,hours,sources,assignments,hypothesis,
}:{
 candidate:StaffingSimulationCandidate;
 organizationId:string;
 person:WorkforcePerson;
 period:{from:string;to:string};
 hours:unknown;
 hypothesis?:StaffingWorkHypothesis;
 sources:ResourceSources;
 assignments:readonly ResourceAssignment[];
}){
 const scope=staffingSimulationScope(candidate,organizationId,period);
 if(!scope||staffingRecordId(candidate.employee_id)!==staffingRecordId(person.id))return {status:'unavailable'} as const;
 const {need,remaining}=scope;
 const scenario=hypothesis&&!need.work?staffingWorkHypothesis(hypothesis,need,person.site_id):undefined;
 if(hypothesis&&scenario?.state!=='hypothesis')
  return {status:'hypothesis',reason:scenario?.state??'invalid'} as const;
 const localScenario=scenario?.state==='hypothesis'?scenario:undefined;
 const volume=localScenario?Math.round(localScenario.workMinutes*100/60):measuredHundredths(hours);
 if(volume===null||volume<=0||volume>remaining)return {status:'hours'} as const;
 if(!staffingCandidateWithinPeriod(need,period,person.id,assignments))return {status:'unavailable'} as const;

 let work:{occurrences:number;travelMinutes:number;hypothetical?:true;overloadedDays?:number}|undefined;
 if(need.work){
  // Period commitments cannot prove which timed occurrences are outstanding.
  if(remaining!==measuredHundredths(candidate.qualification.demand)||volume!==remaining)return {status:'work-partial'} as const;
  const fit=staffingWorkDemandFit(need,organizationId,person.id,candidate.workWindowEvidence);
  if(fit.state!=='verified'||fit.travelMinutes===null||fit.occurrences===null)return {status:'work',reason:fit.state} as const;
  work={occurrences:fit.occurrences,travelMinutes:fit.travelMinutes};
 }
 if(localScenario)work={occurrences:localScenario.dates.length,travelMinutes:localScenario.travelMinutes,hypothetical:true};
 const travel=work?staffingWorkTravelHundredths(work.travelMinutes):0;
 const before=resourceWorkforceForNeed(person,need.start_date,need.end_date,sources,assignments,[]);
 if(!before?.eligible||before.capacity===null||before.assigned===null||before.availability===null)return {status:'unavailable'} as const;
 const assumption=(from:string,to:string,hundredths:number):ResourceAssignment=>({
  employee_id:person.id,project_id:need.project_id,assignment_status:'planned',
  start_date:from,end_date:to,planned_hours:hundredths/100,
 });
 const total=volume+travel;
 const count=localScenario?.dates.length??1;
 const each=Math.floor(total/count);
 const remainder=total%count;
 const assumedAssignments=localScenario
  ?localScenario.dates.map((date,index)=>assumption(date,date,each+(index<remainder?1:0)))
  :[assumption(need.start_date,need.end_date,total)];
 if(localScenario&&work){
  const cache=new Map<ResourceAssignment,number|null>();
  let overloaded=0;
  for(const item of assumedAssignments){
   const date=item.start_date;
   const capacity=resourceCapacity(person,date,date,sources).capacity;
   const assigned=resourceAssignedLoad(person,date,date,assignments,sources,cache);
   if(capacity===null||assigned===null)return {status:'unavailable'} as const;
   if(assigned+(item.planned_hours??0)>capacity+1e-8)overloaded++;
  }
  work={...work,overloadedDays:overloaded};
 }
 const after=resourceWorkforceForNeed(person,need.start_date,need.end_date,sources,[...assignments,...assumedAssignments],[]);
 if(!after||after.assigned===null||after.availability===null)return {status:'unavailable'} as const;

 return {
  status:'ready',from:need.start_date,to:need.end_date,capacity:before.capacity,
  assigned:{before:before.assigned,after:after.assigned},
  balance:{before:before.availability,after:after.availability},
  remaining:{before:remaining/100,after:(remaining-volume)/100},
  ...(work?{work}:{}),
 } as const;
}
