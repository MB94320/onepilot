import {isEligibleEmployee,type ResourceAssignment} from '../projects/resourceWorkloadEngine.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {resourceAnalysisPeriod} from './resourceAnalysisPeriod.ts';
import {staffingAssignmentPeriodIssue} from './resourceStaffing.ts';
import {staffingNeedHref,staffingRecordId,visibleStaffingNeed} from './staffingRecordNavigation.ts';
import {staffingWorkTravelHundredths,type StaffingScheduledWork,type StaffingWorkFit,type StaffingWorkWindowEvidence} from './staffingWorkDemand.ts';

export type CandidateNeed = {
 id:string;
 project_id:string;
 start_date:string;
 end_date:string;
 requested_hours:unknown;
 staffing_status:string;
 priority?:string;
 requested_job_id?:string|null;
 requested_function_id?:string|null;
 work?:StaffingScheduledWork;
};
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
 workWindowEvidence?:readonly StaffingWorkWindowEvidence[];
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
 const unknown=nonnegative(match.unknown_skill_count);
 const rate=nonnegative(match.skill_match_rate);
 const validCounts=required!==null&&Number.isSafeInteger(required)&&matched!==null&&Number.isSafeInteger(matched)&&matched<=required
  &&unknown!==null&&Number.isSafeInteger(unknown)&&unknown<=required-matched;
 // Legacy rates omit the count of unproven skills. They cannot establish coverage or an observed gap.
 const validRate=rate!==null&&rate<=1&&validCounts&&required>0&&Math.abs(rate-matched/required)<0.000051;
 const skill=!scope?'skillUnknown':validCounts&&required===0?'noRequirements':!validRate||unknown!==0?'skillUnknown'
  :matched<required?'skillGap':'skillCovered';
 return {scope,demand,skill,required:scope&&validCounts?required:null,matched:scope&&validCounts?matched:null,
  rate:skill==='skillCovered'||skill==='skillGap'?rate:null} as const;
}

export function staffingCandidateMatches<T extends CandidateSkillMatch>(matches:readonly T[],needs:readonly CandidateNeed[],organizationId:string,
 commitments:ReturnType<typeof staffingCandidateCommitments>=null,
){
 const index=new Map<string,CandidateNeed|null>();
 const remainingByNeed=new Map<string,number|null>();
 for(const need of needs){
  const id=staffingRecordId(need.id);
  if(id)index.set(id,index.has(id)?null:need);
 }
 return matches.filter(match=>match.organization_id===organizationId).map(match=>{
  const qualification=staffingCandidateScope(match,index.get(staffingRecordId(match.staffing_need_id)??'')??null,organizationId);
  const needId=qualification.scope?.id;
  if(!needId||qualification.demand===null)return {...match,qualification,remaining:null};
  if(!remainingByNeed.has(needId))remainingByNeed.set(needId,staffingCandidateRemaining(qualification,commitments));
  return {...match,qualification,remaining:remainingByNeed.get(needId)??null};
 });
}

type CandidateCommitment = {
 id:string;
 organization_id:string;
 staffing_need_id?:string|null;
 project_id:string;
 assignment_status:string;
 start_date:string;
 end_date:string;
 planned_hours:unknown;
};

export function staffingCandidateCommitments(organizationId:string,assignments:readonly CandidateCommitment[]|null){
 if(!assignments||!organizationId)return null;
 const rowsByNeed=new Map<string,CandidateCommitment[]>();
 const assignmentIds=new Set<string>();
 for(const row of assignments){
  const id=staffingRecordId(row.id),needId=staffingRecordId(row.staffing_need_id);
  if(row.organization_id!==organizationId||!id||assignmentIds.has(id)||(row.staffing_need_id!==null&&!needId))return null;
  assignmentIds.add(id);
  if(!needId||!['planned','confirmed','active'].includes(row.assignment_status))continue;
  const linked=rowsByNeed.get(needId);
  if(linked)linked.push(row);
  else rowsByNeed.set(needId,[row]);
 }
 return rowsByNeed;
}

export function staffingCandidateRemaining(
 basis:ReturnType<typeof staffingCandidateScope>,commitments:ReturnType<typeof staffingCandidateCommitments>,
){
 const {scope,demand}=basis;
 const needId=staffingRecordId(scope?.id);
 if(!scope||!needId||demand===null||!commitments)return null;
 const requested=Math.round(demand*100);
 if(!Number.isSafeInteger(requested))return null;
 let committed=0;
 for(const row of commitments.get(needId)??[]){
  const hours=nonnegative(row.planned_hours);
  if(hours===null||staffingRecordId(row.project_id)!==staffingRecordId(scope.project_id)||
   staffingAssignmentPeriodIssue(row.start_date,row.end_date,row.assignment_status,scope))return null;
  committed+=Math.round(hours*100);
  if(!Number.isSafeInteger(committed))return null;
 }
 // A partially staffed status without attributable hours cannot attest its remaining volume.
 if(scope.staffing_status==='partially_staffed'&&committed===0)return null;
 return Math.max(0,requested-committed)/100;
}

export function staffingCandidateDecision(
 basis:ReturnType<typeof staffingCandidateScope>,availability:{mobilisable:number|null;eligible:boolean}|null,
 remaining:number|null,
 workFit?:StaffingWorkFit,
){
 const available=p6MeasuredNumber(availability?.mobilisable);
 // Period commitments cannot allocate individual occurrences of a partially covered recurrence.
 const work=workFit?.state==='verified'&&remaining!==basis.demand?
  {...workFit,state:'unverified' as const,travelMinutes:null}:workFit;
 const capacity=basis.demand===null?'demandUnknown':remaining===null?'remainingUnknown':remaining===0?'needCovered'
  :!availability?'capacityUnknown':!availability.eligible?'notEligible':available===null?'capacityUnknown'
  :Math.round(available*100)<staffingProposedHours(remaining,work)?'capacityGap':'capacityCovered';
 return {...basis,capacity,remaining,...(work?{work}:{})} as const;
}

function staffingProposedHours(remaining:number,work:StaffingWorkFit|undefined){
 return Math.round(remaining*100)+staffingWorkTravelHundredths(work?.travelMinutes??0);
}

/** The dated sources must cover both the need and the full duration of
 * commitments the workload engine prorates across the need. */
export function staffingCandidateWithinPeriod(
 need:CandidateNeed|null,period:{from:string;to:string},employeeId:string,assignments:readonly ResourceAssignment[],
){
 if(!need||!period.from||!period.to||need.start_date<period.from||need.end_date>period.to)return false;
 return !assignments.some(assignment=>assignment.employee_id===employeeId&&
  ['planned','confirmed','active'].includes(assignment.assignment_status)&&assignment.planned_hours!==0&&
  assignment.start_date<=need.end_date&&assignment.end_date>=need.start_date&&
  (assignment.start_date<period.from||assignment.end_date>period.to));
}

export function staffingCandidateMeasuredFit(decision:ReturnType<typeof staffingCandidateDecision>){
 return decision.capacity==='capacityCovered'&&['skillCovered','noRequirements'].includes(decision.skill)&&
  (!decision.scope?.work||decision.work?.state==='verified');
}

const missionPriorities=['critical','high','normal','low'];

export function staffingCandidateMissionFit(
 decision:ReturnType<typeof staffingCandidateDecision>,mobilisable:number|null,
){
 const {scope,remaining}=decision;
 if(!scope||remaining===null||mobilisable===null||!staffingCandidateMeasuredFit(decision))return null;
 const availableHourHundredths=Math.round(mobilisable*100);
 const needHourHundredths=staffingProposedHours(remaining,decision.work);
 if(!Number.isSafeInteger(availableHourHundredths)||!Number.isSafeInteger(needHourHundredths)||
  needHourHundredths<=0||availableHourHundredths<needHourHundredths)return null;

 const priority=missionPriorities.indexOf(scope.priority??'');
 return {
  priority:priority<0?missionPriorities.length:priority,
  start:scope.start_date,
  id:scope.id,
  hoursAfter:(availableHourHundredths-needHourHundredths)/100,
 };
}

type StaffingMissionFit=NonNullable<ReturnType<typeof staffingCandidateMissionFit>>;

export function compareStaffingCandidateMissions(a:StaffingMissionFit,b:StaffingMissionFit,scoreOrder=0){
 return a.priority-b.priority||a.start.localeCompare(b.start)||scoreOrder||b.hoursAfter-a.hoursAfter||a.id.localeCompare(b.id);
}
export function staffingResourceNeedsHref(orgId:string,employeeId:string){
 const resource=staffingRecordId(employeeId);
 if(!orgId||!resource)return null;
 const query=new URLSearchParams({charge_view:'skills',charge_resource:resource});
 return `/${encodeURIComponent(orgId)}/rh/charge?${query}`;
}
export const staffingCandidateNeedDefaults={staffingCandidateNeedId:''};
export const staffingBackupDefaults={staffingBackupFor:''};
type CandidateNeedSearch=Pick<URLSearchParams,'getAll'|'has'>;

export function staffingNeedCandidatesHref(orgId:string,need:CandidateNeed,search:URLSearchParams){
 if(!orgId||!['open','partially_staffed'].includes(need.staffing_status)||
  resourceAnalysisPeriod({mode:'custom',today:need.start_date,offset:0,scale:'week',from:need.start_date,to:need.end_date}).error)return null;
 const path=staffingNeedHref(orgId,need,'needs',search);
 if(!path)return null;
 const [pathname,params]=path.split('?');
 const query=new URLSearchParams(params);
 query.set('charge_view','skills');
 query.set('staffingCandidateNeedId',query.get('staffingNeedId')!);
 query.set('charge_period','custom');
 query.set('charge_from',need.start_date);
 query.set('charge_to',need.end_date);
 query.set('charge_offset','0');
 query.set('charge_scale','week');
 for(const key of ['staffingNeedId','staffingBackupFor','charge_client','charge_status','charge_search',...Object.keys(clearStaffingCandidateAssignment)])query.delete(key);
 return `${pathname}?${query}`;
}

export function readStaffingCandidateNeed(search:CandidateNeedSearch){
 const requested=search.has('staffingCandidateNeedId');
 const ids=search.getAll('staffingCandidateNeedId'),projects=search.getAll('projectId');
 const needId=ids.length===1?staffingRecordId(ids[0]):null;
 const projectId=projects.length===1?staffingRecordId(projects[0]):null;
 return {requested,scope:needId&&projectId?{needId,projectId}:null};
}

export function staffingCandidateNeedPeriodMatches(search:CandidateNeedSearch,need:CandidateNeed|null){
 if(!need||!['open','partially_staffed'].includes(need.staffing_status))return false;
 return ([['charge_period','custom'],['charge_from',need.start_date],['charge_to',need.end_date],['charge_offset','0']] as const)
  .every(([key,expected])=>{const values=search.getAll(key);return values.length===1&&values[0]===expected;});
}

export function resolveStaffingCandidateNeed(
 scope:ReturnType<typeof readStaffingCandidateNeed>['scope'],needs:readonly CandidateNeed[],
 projects:readonly {id:string;organization_id:string}[],organizationId:string,
){
 if(!scope||!organizationId)return null;
 const activeProjects=projects.filter(row=>staffingRecordId(row.id)===scope.projectId);
 if(activeProjects.length!==1||activeProjects[0].organization_id!==organizationId)return null;
 return visibleStaffingNeed(needs,scope.needId,scope.projectId)??null;
}

export function staffingCandidateNeedMatches<T extends CandidateAssignmentMatch>(matches:readonly T[],need:CandidateNeed|null,organizationId:string){
 if(!need)return [];
 return matches.filter(row=>row.organization_id===organizationId&&row.qualification.scope?.id===need.id&&row.qualification.scope.project_id===need.project_id);
}

export function staffingCandidateNeedBackHref(orgId:string,need:CandidateNeed,search:URLSearchParams){
 const {scope}=readStaffingCandidateNeed(search);
 if(!orgId||!scope||scope.needId!==staffingRecordId(need.id)||scope.projectId!==staffingRecordId(need.project_id))return null;
 const query=new URLSearchParams(search);
 for(const key of ['staffingCandidateNeedId','staffingBackupFor',...Object.keys(clearStaffingCandidateAssignment)])query.delete(key);
 return staffingNeedHref(orgId,need,'needs',query);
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
 const candidateNeed=readStaffingCandidateNeed(search);
 const scope:CandidateAssignmentScope|null=employeeId&&needId&&projectId&&(!candidateNeed.requested||candidateNeed.scope?.needId===needId&&candidateNeed.scope.projectId===projectId)&&staffingRecordId(single('charge_resource'))===employeeId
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
 const backupReferences=query.getAll('staffingBackupFor');
 if(backupReferences.length===1&&staffingRecordId(backupReferences[0])&&readStaffingCandidateNeed(query).scope){
  query.delete('charge_resource');
 }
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
 const context=readStaffingCandidateNeed(search);
 const exact=context.scope?.needId===staffingRecordId(need.id)&&context.scope?.projectId===staffingRecordId(need.project_id);
 if(context.requested&&!exact)return null;
 if(exact&&view==='needs')return staffingCandidateNeedBackHref(orgId,need,scope);
 if(!exact){
  for(const key of ['staffingSkillId','staffingSkillView','staffingSkillProject','staffingSkillResource','staffingSkillReturn'])scope.delete(key);
 }
 for(const key of Object.keys(clearStaffingCandidateAssignment))scope.delete(key);
 return staffingNeedHref(orgId,need,view,scope);
}
