import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {staffingAssignmentPeriodIssue} from './resourceStaffing.ts';
import {staffingNeedHref,staffingRecordId} from './staffingRecordNavigation.ts';

export type CandidateNeed = {id:string;project_id:string;start_date:string;end_date:string;requested_hours:unknown;staffing_status:string};
export type CandidateSkillMatch = {
 organization_id:string;
 staffing_need_id:string;
 project_id:string;
 start_date:string;
 end_date:string;
 requested_hours:unknown;
 required_skill_count:unknown;
 matched_skill_count:unknown;
 unknown_skill_count?:unknown;
 skill_match_rate:unknown;
};

function nonnegative(value:unknown){
 const number=p6MeasuredNumber(value);
 return number!==null&&number>=0?number:null;
}

export function staffingCandidateScope(match:CandidateSkillMatch,need:CandidateNeed|null,organizationId:string){
 const needId=staffingRecordId(match.staffing_need_id),projectId=staffingRecordId(match.project_id);
 const scope=organizationId&&match.organization_id===organizationId&&need&&needId&&projectId&&staffingRecordId(need.id)===needId
  &&staffingRecordId(need.project_id)===projectId&&need.start_date===match.start_date&&need.end_date===match.end_date
  &&['open','partially_staffed'].includes(need.staffing_status)&&!staffingAssignmentPeriodIssue(need.start_date,need.end_date,'planned')?need:null;
 const requested=scope?nonnegative(scope.requested_hours):null;
 const demand=requested!==null&&requested===nonnegative(match.requested_hours)?requested:null;
 const required=nonnegative(match.required_skill_count);
 const matched=nonnegative(match.matched_skill_count);
 const unknown=match.unknown_skill_count===undefined?null:nonnegative(match.unknown_skill_count);
 const rate=nonnegative(match.skill_match_rate);
 const validCounts=required!==null&&Number.isSafeInteger(required)&&matched!==null&&Number.isSafeInteger(matched)&&matched<=required
  &&(match.unknown_skill_count===undefined||unknown!==null&&Number.isSafeInteger(unknown)&&unknown<=required-matched);
 // Canonical readings return null while any required skill has no current validation.
 const validRate=rate!==null&&rate<=1&&validCounts&&required>0&&Math.abs(rate-matched/required)<0.000051;
 const skill=!scope?'skillUnknown':validCounts&&required===0?'noRequirements':!validRate||unknown!==null&&unknown>0?'skillUnknown'
  :matched<required?'skillGap':'skillCovered';
 return {scope,demand,skill,required:scope&&validCounts?required:null,matched:scope&&validCounts?matched:null,
  rate:skill==='skillCovered'||skill==='skillGap'?rate:null} as const;
}

export function staffingCandidateMatches<T extends CandidateSkillMatch>(matches:readonly T[],needs:readonly CandidateNeed[],organizationId:string){
 const index=new Map<string,CandidateNeed|null>();
 for(const need of needs){
  const id=staffingRecordId(need.id);
  if(id)index.set(id,index.has(id)?null:need);
 }
 return matches.filter(match=>match.organization_id===organizationId).map(match=>({
  ...match,qualification:staffingCandidateScope(match,index.get(staffingRecordId(match.staffing_need_id)??'')??null,organizationId),
 }));
}

export function staffingCandidateDecision(
 basis:ReturnType<typeof staffingCandidateScope>,availability:{mobilisable:number|null;eligible:boolean}|null,
){
 const {scope,demand}=basis;
 const available=p6MeasuredNumber(availability?.mobilisable);
 const capacity=!scope||demand===null?'demandUnknown':!availability?'capacityUnknown':!availability.eligible?'notEligible'
  :available===null?'capacityUnknown':available<demand?'capacityGap':'capacityCovered';
 return {...basis,capacity} as const;
}

export function staffingCandidateNeedHref(orgId:string,need:CandidateNeed,view:'needs'|'assignments',search:URLSearchParams){
 if(!orgId)return null;
 const scope=new URLSearchParams(search);
 for(const key of ['staffingSkillId','staffingSkillView','staffingSkillProject','staffingSkillResource','staffingSkillReturn'])scope.delete(key);
 return staffingNeedHref(orgId,need,view,scope);
}
