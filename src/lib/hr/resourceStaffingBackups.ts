import {staffingCandidateMissionFit,type staffingCandidateDecision} from './resourceStaffingCandidates.ts';
import {staffingRecordId} from './staffingRecordNavigation.ts';
import type {ResourceAssignment} from '../projects/resourceWorkloadEngine.ts';

type BackupNeed={needId:string;projectId:string};
type Candidate={
 organization_id:string;
 employee_id:string;
 decision:ReturnType<typeof staffingCandidateDecision>;
 measured:{mobilisable:number|null;eligible:boolean}|null;
};
export type BackupAssignment=ResourceAssignment&{organization_id:string;staffing_need_id?:string|null};

const pendingOrCommitted=['proposed','planned','confirmed','active'];

/** Rank alternatives on the existing authorised need snapshot. Selecting a
 * suggestion has no effect on bookings or the need's remaining hours. */
export function staffingBackupCandidates<T extends Candidate>({
 candidates,assignments,organizationId,scope,referenceId,
}:{
 candidates:readonly T[];
 assignments:readonly BackupAssignment[];
 organizationId:string;
 scope:BackupNeed;
 referenceId:string;
}){
 const reference=staffingRecordId(referenceId);
 const need=staffingRecordId(scope.needId),project=staffingRecordId(scope.projectId);
 if(!reference||!need||!project||!organizationId)return null;

 const index=new Map<string,T|null>();
 for(const candidate of candidates){
  const employee=staffingRecordId(candidate.employee_id);
  const target=candidate.decision.scope;
  if(!employee||candidate.organization_id!==organizationId||
   staffingRecordId(target?.id)!==need||staffingRecordId(target?.project_id)!==project)continue;
  index.set(employee,index.has(employee)?null:candidate);
 }
 const anchor=index.get(reference);
 if(!anchor)return null;

 const linkedPeople=new Set(assignments.flatMap(assignment=>
  assignment.organization_id===organizationId&&staffingRecordId(assignment.staffing_need_id)===need&&
  staffingRecordId(assignment.project_id)===project&&pendingOrCommitted.includes(assignment.assignment_status)
   ?[staffingRecordId(assignment.employee_id)]:[]));
 const alternatives=[...index].flatMap(([employee,candidate])=>{
  if(!candidate||employee===reference||linkedPeople.has(employee)||!candidate.measured?.eligible||
   candidate.decision.scope?.start_date!==anchor.decision.scope?.start_date||
   candidate.decision.scope?.end_date!==anchor.decision.scope?.end_date||
   candidate.decision.remaining!==anchor.decision.remaining)return [];
  const fit=staffingCandidateMissionFit(candidate.decision,candidate.measured.mobilisable);
  return fit?[{employee,candidate,hoursAfter:fit.hoursAfter}]:[];
 }).sort((a,b)=>b.hoursAfter-a.hoursAfter||a.employee.localeCompare(b.employee)).slice(0,2);
 return {anchor,alternatives};
}
