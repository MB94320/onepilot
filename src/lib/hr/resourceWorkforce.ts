import {resourceWorkload,isEligibleEmployee,type ResourcePerson,type ResourceSources,type ResourceAssignment,type ResourceTimeEntry} from '../projects/resourceWorkloadEngine.ts';

export type WorkforcePerson=ResourcePerson&{is_active:boolean;employment_status:string};
/** Capacity is a temporal contractual measure. Mobilisability additionally
 * requires an eligible current status; historic engagements must not disappear
 * when the person becomes inactive. No average of assignment percentages. */
export function resourceWorkforce(person:WorkforcePerson,from:string,to:string,sources:ResourceSources,assignments:readonly ResourceAssignment[],actual:readonly ResourceTimeEntry[]){
 const measured=resourceWorkload(person,from,to,sources,assignments,actual);
 const eligible=isEligibleEmployee(person);
 return {...measured,eligible,mobilisable:eligible?measured.availability:null,
  utilization:measured.capacity!==null&&measured.capacity>0&&measured.assigned!==null?measured.assigned/measured.capacity:null,
  inactiveAssignment:!eligible&&measured.assigned!==null&&measured.assigned>0};
}
/** Legacy/invalid need periods must produce an unavailable candidate measure,
 * not a React render crash or a fabricated availability. */
export function resourceWorkforceForNeed(person:WorkforcePerson,from:string,to:string,sources:ResourceSources,assignments:readonly ResourceAssignment[],actual:readonly ResourceTimeEntry[]){
 try{return resourceWorkforce(person,from,to,sources,assignments,actual);}catch{return null;}
}
