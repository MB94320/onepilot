import {resourceWorkload,type ResourceAssignment,type ResourcePerson,type ResourceSources} from '../projects/resourceWorkloadEngine.ts';
import {resourceTimeEntries,type CanonicalTimeActivity} from './resourceTime.ts';

export function resource360Measurements(
 person:ResourcePerson,from:string,to:string,sources:ResourceSources,scheduleReady:boolean,
 bookings:readonly ResourceAssignment[]|null,time:readonly CanonicalTimeActivity[]|null,
) {
 const workload=resourceWorkload(person,from,to,sources,bookings??[],resourceTimeEntries(time??[]));
 const capacity=scheduleReady&&sources.absencesAvailable!==false?workload.capacity:null;
 const assigned=bookings===null?null:workload.assigned;
 const availability=capacity===null||assigned===null?null:capacity-assigned;
 return {capacity,assigned,actual:workload.actual,availability,overload:availability===null?null:Math.max(-availability,0)};
}
