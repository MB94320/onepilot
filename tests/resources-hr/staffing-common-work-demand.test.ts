import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {compareStaffingCandidateMissions,staffingCandidateDecision,staffingCandidateMeasuredFit,staffingCandidateMissionFit,staffingCandidateScope,type CandidateNeed} from '../../src/lib/hr/resourceStaffingCandidates.ts';
import {staffingBackupCandidates} from '../../src/lib/hr/resourceStaffingBackups.ts';
import {staffingCandidateScore,staffingScoreDefaultWeights} from '../../src/lib/hr/resourceStaffingScore.ts';
import {staffingWorkDemandFit,type StaffingWorkWindowEvidence} from '../../src/lib/hr/staffingWorkDemand.ts';
import {resourceWorkforceForNeed} from '../../src/lib/hr/resourceWorkforce.ts';
import type {ResourceSources} from '../../src/lib/projects/resourceWorkloadEngine.ts';

const uuid=(sequence:number)=>`d4000000-0000-4000-8000-${String(sequence).padStart(12,'0')}`;
const organizationId=uuid(1), otherOrganizationId=uuid(2), projectId=uuid(3), siteId=uuid(4);
const need:CandidateNeed={
 id:uuid(10),project_id:projectId,start_date:'2027-01-11',end_date:'2027-01-12',
 requested_hours:3,staffing_status:'open',priority:'high',
 work:{kind:'intervention',siteId,timeZone:'Europe/Paris',recurrence:'daily',window:{fromMinute:540,toMinute:630},durationMinutes:90},
};
const match={
 organization_id:organizationId,staffing_need_id:need.id,project_id:projectId,start_date:need.start_date,end_date:need.end_date,
 requested_hours:need.requested_hours,required_skill_count:2,matched_skill_count:2,unknown_skill_count:0,skill_match_rate:1,
};
function evidence(employeeId:string):StaffingWorkWindowEvidence[]{
 return [need.start_date,need.end_date].map(date=>({
  organizationId,needId:need.id,employeeId,date,siteId,timeZone:'Europe/Paris',
  available:{fromMinute:520,toMinute:650},inboundTravelMinutes:20,outboundTravelMinutes:20,mobility:'allowed',
 }));
}
function candidate(employeeId:string,windows:StaffingWorkWindowEvidence[],changedNeed=need,changedMatch=match){
 const weekdays=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
 const days=Object.fromEntries(weekdays.map(day=>[day,
  day==='monday'||day==='tuesday'?{morningHours:3,afternoonHours:1}:{morningHours:0,afternoonHours:0}]));
 const sources:ResourceSources={
  contracts:[{employee_id:employeeId,is_primary:true,status:'active',start_date:'2027-01-01',
   weekly_work_pattern:{days}}],
  schedules:[],calendars:[{id:uuid(5),site_id:siteId,country_code:null,is_default:false,is_active:true}],holidays:[],absences:[],
 };
 const measured=resourceWorkforceForNeed({id:employeeId,site_id:siteId,is_active:true,employment_status:'active'},
  changedNeed.start_date,changedNeed.end_date,sources,[],[]);
 const scope=staffingCandidateScope(changedMatch,changedNeed,organizationId);
 const fit=staffingWorkDemandFit(scope.scope,organizationId,employeeId,windows);
 const decision=staffingCandidateDecision(scope,measured,3,fit);
 return {organization_id:organizationId,employee_id:employeeId,decision,measured,
  score:staffingCandidateScore(decision,null,staffingScoreDefaultWeights)};
}

test('one engine measures both project activity and recurring interventions in Staffing',()=>{
 const employeeId=uuid(11),row=candidate(employeeId,evidence(employeeId));
 assert.equal(row.measured?.mobilisable,8);
 assert.deepEqual(row.decision.work,{kind:'intervention',state:'verified',occurrences:2,travelMinutes:80});
 assert.equal(staffingCandidateMeasuredFit(row.decision),true);
 assert.equal(staffingCandidateMissionFit(row.decision,8)?.hoursAfter,3.66);
 assert.equal(row.score.breakdown.find(item=>item.key==='mobility')?.state,'verified');
 assert.equal(row.score.breakdown.find(item=>item.key==='economics')?.state,'unverified');
 const activity=candidate(employeeId,[],{...need,work:undefined});
 assert.equal(activity.decision.work?.state,'period');
 assert.equal(staffingCandidateMissionFit(activity.decision,8)?.hoursAfter,5);
 assert.equal(activity.score.breakdown.find(item=>item.key==='mobility')?.state,'unverified');
 const lower={...row.decision,scope:{...need,priority:'normal'}};
 const high=staffingCandidateMissionFit(row.decision,8),normal=staffingCandidateMissionFit(lower,8);
 assert.ok(high&&normal);
 assert.ok(compareStaffingCandidateMissions(high,normal)<0);
});

test('hourly eligibility requires complete dated evidence and sufficient capacity including travel',()=>{
 const employeeId=uuid(11),rows=evidence(employeeId);
 const unavailable=[
  [],
  rows.slice(0,1),
  [...rows,rows[0]],
  [{...rows[0],organizationId:otherOrganizationId},rows[1]],
  [{...rows[0],employeeId:uuid(12)},rows[1]],
  [{...rows[0],siteId:uuid(6)},rows[1]],
  [{...rows[0],timeZone:'UTC'},rows[1]],
  [{...rows[0],inboundTravelMinutes:null},rows[1]],
 ] satisfies StaffingWorkWindowEvidence[][];
 for(const sample of unavailable){
  const {decision}=candidate(employeeId,sample);
  assert.equal(decision.work?.state,'unverified');
  assert.equal(decision.work?.travelMinutes,null);
  assert.equal(staffingCandidateMissionFit(decision,8),null);
 }
 for(const sample of [
  [{...rows[0],mobility:'denied'},rows[1]],
  [{...rows[0],inboundTravelMinutes:21},rows[1]],
 ] satisfies StaffingWorkWindowEvidence[][]){
  assert.equal(candidate(employeeId,sample).decision.work?.state,'blocked');
 }
 const partial=candidate(employeeId,rows).decision;
 const covered=staffingCandidateDecision(partial,{mobilisable:4,eligible:true},3,partial.work);
 assert.equal(covered.capacity,'capacityGap');
 assert.equal(staffingCandidateDecision(partial,{mobilisable:8,eligible:true},1,partial.work).work?.state,'unverified');
 const qualified=candidate(employeeId,rows,need,{...match,matched_skill_count:0,skill_match_rate:0});
 assert.equal(staffingCandidateMeasuredFit(qualified.decision),false);
});

test('weekly service uses exact recurrence boundaries and can compare only eligible backups',()=>{
 assert.ok(need.work);
 const employeeId=uuid(11);
 const weekly={...need,end_date:'2027-01-19',work:{...need.work,kind:'service',recurrence:'weekly'}} as const;
 const windows=evidence(employeeId);
 const weeklyFit=staffingWorkDemandFit(weekly,organizationId,employeeId,[windows[0],{...windows[1],date:'2027-01-18'}]);
 assert.deepEqual(weeklyFit,{kind:'service',state:'verified',occurrences:2,travelMinutes:80});
 assert.equal(staffingWorkDemandFit({...weekly,requested_hours:4},organizationId,employeeId,windows).state,'invalid');
 const anchor=candidate(employeeId,windows);
 const replacement=candidate(uuid(12),evidence(uuid(12)));
 const missingRoute=candidate(uuid(13),[]);
 const shortlist=staffingBackupCandidates({candidates:[anchor,replacement,missingRoute],assignments:[],
  scope:{needId:need.id,projectId},organizationId,referenceId:employeeId});
 assert.deepEqual(shortlist?.alternatives.map(row=>row.candidate.employee_id),[replacement.employee_id]);
});

test('the existing SaaS consumer uses the same fit and keeps scheduled work read-only',()=>{
 const source=readFileSync(new URL('../../src/components/hr/ResourceStaffingCandidates.tsx',import.meta.url),'utf8');
 assert.match(source,/const work=staffingWorkDemandFit\(need,organizationId,match\.employee_id,readScoped\?match\.workWindowEvidence:undefined\)/);
 assert.match(source,/staffingCandidateDecision\(match\.qualification,measured,match\.remaining,work\)/);
 assert.match(source,/const canPrepare=cap\.canWrite&&row\.measured\?\.eligible===true&&!row\.decision\.scope\.work/);
});
