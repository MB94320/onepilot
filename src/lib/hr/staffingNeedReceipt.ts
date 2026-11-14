import {staffingRecordId,visibleStaffingNeed} from './staffingRecordNavigation.ts';
import {staffingSkillSourceDefaults} from './staffingSkillNavigation.ts';

export type StaffingNeedValues={
 project_id:string;title:string;description:string;requested_function_id:string|null;start_date:string;end_date:string;
 requested_hours:number;staffing_status:string;priority:string;decision_comment:string;
};

export type StaffingNeedAttempt={
 id:string;organizationId:string;expectedVersion:string|null;values:StaffingNeedValues;
 skills:{canonical_skill_id:string;required_level:number}[];
};

type SavedNeed={id:string;project_id:string;updated_at:string|null};
export type StaffingNeedReadback=SavedNeed&Omit<StaffingNeedValues,'description'|'decision_comment'>&{
 organization_id:string;description:string|null;decision_comment:string|null;
};
export type StaffingNeedReadbackSkill={staffing_need_id:string;canonical_skill_id:string|null;required_level:number};

export function staffingNeedVersionAdvanced(expectedVersion:string|null,actualVersion:string|null){
 if(!actualVersion||!Number.isFinite(Date.parse(actualVersion)))return false;
 if(expectedVersion===null)return true;
 const actual=Date.parse(actualVersion),expected=Date.parse(expectedVersion);
 if(actual!==expected)return actual>expected;
 const fraction=(timestamp:string)=>(timestamp.match(/T\d\d:\d\d:\d\d\.(\d+)/)?.[1]??'').padEnd(9,'0');
 return fraction(actualVersion)>fraction(expectedVersion);
}

/** Verify every submitted field and canonical requirement against a fresh,
 * exact read before confirming a command whose response was interrupted. */
export function staffingNeedAttemptMatches(attempt:StaffingNeedAttempt,row:StaffingNeedReadback,skills:readonly StaffingNeedReadbackSkill[]){
 if(row.organization_id!==attempt.organizationId||row.id!==attempt.id||
    !staffingNeedVersionAdvanced(attempt.expectedVersion,row.updated_at)||
    !Object.entries(attempt.values).every(([key,value])=>row[key as keyof StaffingNeedValues]===value))return false;
 const versions=new Map<string,number>();
 for(const skill of skills){
  if(skill.staffing_need_id!==row.id||!skill.canonical_skill_id||versions.has(skill.canonical_skill_id))return false;
  versions.set(skill.canonical_skill_id,skill.required_level);
 }
 return versions.size===attempt.skills.length&&new Set(attempt.skills.map(skill=>skill.canonical_skill_id)).size===attempt.skills.length&&
  attempt.skills.every(skill=>versions.get(skill.canonical_skill_id)===skill.required_level);
}

/** Preserve the register filters and drop the old skill context only when a
 * fresh read verifies the exact receipt and its absence from that context. */
export function staffingNeedReceiptLocation(orgId:string,attempt:StaffingNeedAttempt,needs:readonly SavedNeed[],visible:readonly SavedNeed[],search:URLSearchParams){
 const recordId=staffingRecordId(attempt.id),projectId=staffingRecordId(attempt.values.project_id);
 const row=visibleStaffingNeed(needs,recordId,projectId);
 if(!orgId||!row||!staffingNeedVersionAdvanced(attempt.expectedVersion,row.updated_at))return {state:'unavailable'} as const;
 if(visibleStaffingNeed(visible,recordId,projectId))return {state:'visible',row} as const;
 const params=new URLSearchParams(search);
 params.set('charge_view','needs');
 params.set('staffingNeedId',row.id);
 const sourceProjects=params.getAll('projectId');
 if(sourceProjects.length!==1||!['all',row.project_id].includes(sourceProjects[0]))params.set('projectId',row.project_id);
 for(const key of ['staffingNeedScope','staffingAssignmentId','capacityAssignmentId','capacityNeedId','capacityAssignmentOrigin','staffingSkillId',...Object.keys(staffingSkillSourceDefaults)])params.delete(key);
 return {state:'outside-filter',href:`/${encodeURIComponent(orgId)}/rh/charge?${params}`} as const;
}
