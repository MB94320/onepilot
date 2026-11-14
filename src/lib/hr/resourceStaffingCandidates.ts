import {isEligibleEmployee} from '../projects/resourceWorkloadEngine.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {resourceAnalysisPeriod} from './resourceAnalysisPeriod.ts';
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

export type CandidateAssignmentScope = {employeeId:string;needId:string;projectId:string;from:string;to:string};
export const clearStaffingCandidateAssignment={staffingCandidateId:'',staffingCandidateFrom:'',staffingCandidateTo:''};
type CandidateAssignmentMatch=CandidateSkillMatch&{employee_id:string;qualification:ReturnType<typeof staffingCandidateScope>};

export function readStaffingCandidateAssignment(search:Pick<URLSearchParams,'getAll'|'has'>){
 const requested=Object.keys(clearStaffingCandidateAssignment).some(key=>search.has(key));
 if(!requested)return {requested:false,scope:null};
 const single=(key:string)=>{const values=search.getAll(key);return values.length===1?values[0]:'';};
 const employeeId=staffingRecordId(single('staffingCandidateId'));
 const needId=staffingRecordId(single('staffingNeedScope')),projectId=staffingRecordId(single('projectId'));
 const from=single('staffingCandidateFrom'),to=single('staffingCandidateTo');
 const scope:CandidateAssignmentScope|null=employeeId&&needId&&projectId&&staffingRecordId(single('charge_resource'))===employeeId
  &&single('charge_view')==='assignments'&&!search.has('staffingAssignmentId')&&single('charge_period')==='custom'
  &&single('charge_from')===from&&single('charge_to')===to&&single('charge_offset')==='0'
  &&!resourceAnalysisPeriod({mode:'custom',today:from,offset:0,scale:'week',from,to}).error
  ?{employeeId,needId,projectId,from,to}:null;
 return {requested,scope};
}

export function resolveStaffingCandidateAssignment(
 scope:CandidateAssignmentScope|null,matches:readonly CandidateAssignmentMatch[],organizationId:string,
){
 if(!scope)return null;
 const rows=matches.filter(match=>staffingRecordId(match.employee_id)===scope.employeeId&&staffingRecordId(match.staffing_need_id)===scope.needId);
 if(rows.length!==1)return null;
 const [candidate]=rows;
 const need=candidate.qualification.scope;
 return candidate.organization_id===organizationId&&need&&staffingRecordId(need.project_id)===scope.projectId
  &&need.start_date===scope.from&&need.end_date===scope.to?scope:null;
}

export function staffingCandidateAssignmentMatchesRegistry(
 scope:CandidateAssignmentScope|null,
 need:{id:string;project_id:string;start_date:string;end_date:string;staffing_status:string}|null|undefined,
 people:readonly {id:string;is_active:boolean;employment_status:string}[],
){
 if(!scope||!need||staffingRecordId(need.id)!==scope.needId||staffingRecordId(need.project_id)!==scope.projectId||
  need.start_date!==scope.from||need.end_date!==scope.to||!['open','partially_staffed'].includes(need.staffing_status))return false;
 const employees=people.filter(person=>staffingRecordId(person.id)===scope.employeeId);
 return employees.length===1&&isEligibleEmployee(employees[0]);
}

export function staffingCandidateAssignmentReturnHref(orgId:string,search:URLSearchParams){
 if(!orgId||!readStaffingCandidateAssignment(search).scope)return null;
 const query=new URLSearchParams(search);
 query.set('charge_view','skills');
 for(const key of ['staffingNeedScope','staffingAssignmentId',...Object.keys(clearStaffingCandidateAssignment)])query.delete(key);
 return `/${encodeURIComponent(orgId)}/rh/charge?${query}`;
}

export function staffingCandidateAssignmentHref(orgId:string,row:CandidateAssignmentMatch,search:URLSearchParams,observed:readonly CandidateAssignmentMatch[]){
 const employeeId=staffingRecordId(row.employee_id),need=row.qualification.scope;
 if(!employeeId||!need)return null;
 const context=staffingCandidateNeedHref(orgId,need,'assignments',search);
 if(!context)return null;
 const [path,params]=context.split('?');
 const query=new URLSearchParams(params);
 query.set('charge_resource',employeeId);
 query.set('charge_period','custom');
 query.set('charge_from',need.start_date);
 query.set('charge_to',need.end_date);
 query.set('charge_offset','0');
 query.set('charge_scale','week');
 query.set('staffingCandidateId',employeeId);
 query.set('staffingCandidateFrom',need.start_date);
 query.set('staffingCandidateTo',need.end_date);
 const selection=readStaffingCandidateAssignment(query).scope;
 return resolveStaffingCandidateAssignment(selection,observed,row.organization_id)?`${path}?${query}`:null;
}

export function staffingCandidateNeedHref(orgId:string,need:CandidateNeed,view:'needs'|'assignments',search:URLSearchParams){
 if(!orgId)return null;
 const scope=new URLSearchParams(search);
 for(const key of ['staffingSkillId','staffingSkillView','staffingSkillProject','staffingSkillResource','staffingSkillReturn',
  ...Object.keys(clearStaffingCandidateAssignment)])scope.delete(key);
 return staffingNeedHref(orgId,need,view,scope);
}
