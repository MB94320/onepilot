import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
 compareStaffingCandidateMissions,
 staffingCandidateDecision,
 staffingCandidateMeasuredFit,
 staffingCandidateMissionFit,
 staffingCandidateScope,
 staffingCandidateWithinPeriod,
 staffingResourceNeedsHref,
} from '../../src/lib/hr/resourceStaffingCandidates.ts';

import {compareStaffingScoreEvidence,staffingCandidateScore,staffingScoreDefaultWeights} from '../../src/lib/hr/resourceStaffingScore.ts';

const employeeId='40000000-0000-4000-8000-000000000001';
const organizationId='10000000-0000-4000-8000-000000000001';
const need={
 id:'30000000-0000-4000-8000-000000000001',
 project_id:'20000000-0000-4000-8000-000000000001',
 start_date:'2026-11-09',
 end_date:'2026-11-13',
 requested_hours:16,
 staffing_status:'open',
};
const match={
 organization_id:organizationId,
 staffing_need_id:need.id,
 project_id:need.project_id,
 start_date:need.start_date,
 end_date:need.end_date,
 requested_hours:need.requested_hours,
 required_skill_count:2,
 matched_skill_count:2,
 unknown_skill_count:0,
 skill_match_rate:1,
};

test('Resource 360 opens the existing Staffing workspace scoped to the selected resource',()=>{
 const href=staffingResourceNeedsHref('nexa-conseil',employeeId);
 assert.ok(href);
 const url=new URL(href,'https://p6one.example.test');
 assert.equal(url.pathname,'/nexa-conseil/rh/charge');
 assert.deepEqual(Object.fromEntries(url.searchParams),{charge_view:'skills',charge_resource:employeeId});
 assert.equal(staffingResourceNeedsHref('nexa-conseil','all'),null);
 assert.equal(staffingResourceNeedsHref('',employeeId),null);
});

test('Staffing measures a full need period using a window containing every day',()=>{
 assert.equal(staffingCandidateWithinPeriod(need,{from:need.start_date,to:need.end_date},employeeId,[]),true);
 assert.equal(staffingCandidateWithinPeriod(need,{from:'2026-11-10',to:need.end_date},employeeId,[]),false);
 assert.equal(staffingCandidateWithinPeriod(need,{from:need.start_date,to:'2026-11-12'},employeeId,[]),false);
 assert.equal(staffingCandidateWithinPeriod(need,{from:'',to:''},employeeId,[]),false);
 assert.equal(staffingCandidateWithinPeriod(null,{from:need.start_date,to:need.end_date},employeeId,[]),false);
});

test('Staffing does not prorate a positive commitment with an unmeasured calendar',()=>{
 const period={from:need.start_date,to:need.end_date};
 const assignment={employee_id:employeeId,project_id:need.project_id,
  assignment_status:'active',start_date:'2026-11-02',end_date:need.end_date,planned_hours:16};
 assert.equal(staffingCandidateWithinPeriod(need,period,employeeId,[assignment]),false);
 assert.equal(staffingCandidateWithinPeriod(need,period,employeeId,[{...assignment,planned_hours:0}]),true);
 assert.equal(staffingCandidateWithinPeriod(need,period,employeeId,[{...assignment,employee_id:'other'}]),true);
 assert.equal(staffingCandidateWithinPeriod(need,period,employeeId,[{...assignment,assignment_status:'cancelled'}]),true);
});
test('Resource missions require measured capacity, outstanding hours and verified skill coverage',()=>{
 const scope=staffingCandidateScope(match,need,organizationId);
 const canStaff={mobilisable:16,eligible:true};
 assert.equal(staffingCandidateMeasuredFit(staffingCandidateDecision(scope,canStaff,16)),true);
 assert.equal(staffingCandidateMeasuredFit(staffingCandidateDecision(scope,canStaff,0)),false);
 assert.equal(staffingCandidateMeasuredFit(staffingCandidateDecision(scope,canStaff,null)),false);
 assert.equal(staffingCandidateMeasuredFit(staffingCandidateDecision(scope,null,16)),false);
 assert.equal(staffingCandidateMeasuredFit(staffingCandidateDecision(scope,{...canStaff,mobilisable:8},16)),false);
 assert.equal(staffingCandidateMeasuredFit(staffingCandidateDecision(scope,{...canStaff,eligible:false},16)),false);
 const unknownSkill=staffingCandidateScope({...match,unknown_skill_count:undefined},need,organizationId);
 assert.equal(staffingCandidateMeasuredFit(staffingCandidateDecision(unknownSkill,canStaff,16)),false);
 const mismatchedTenant=staffingCandidateScope({...match,organization_id:'other'},need,organizationId);
 assert.equal(staffingCandidateMeasuredFit(staffingCandidateDecision(mismatchedTenant,canStaff,16)),false);
});
test('Resource missions show the per-need hours left from verified availability only',()=>{
 const scope=staffingCandidateScope(match,need,organizationId);
 const available=20.12;
 const fit=staffingCandidateDecision(scope,{mobilisable:available,eligible:true},16.11);
 assert.equal(staffingCandidateMissionFit(fit,available)?.hoursAfter,4.01);
 assert.equal(staffingCandidateMissionFit(fit,16.106)?.hoursAfter,0);
 assert.equal(staffingCandidateMissionFit(fit,16.104),null);
 assert.equal(staffingCandidateMissionFit(fit,null),null);
 assert.equal(staffingCandidateMissionFit(fit,NaN),null);
 assert.equal(staffingCandidateMissionFit({...fit,skill:'skillGap'},available),null);
 assert.equal(staffingCandidateMissionFit({...fit,capacity:'capacityGap'},available),null);
});

test('Resource missions sort by priority, start, hours left and canonical need ID',()=>{
 const mission=(priority:string,start_date:string,endSuffix:string,remaining:number)=>{
  const option={...need,id:'30000000-0000-4000-8000-0000000000'+endSuffix,priority,start_date};
  const source={...match,staffing_need_id:option.id,start_date};
  const scope=staffingCandidateScope(source,option,organizationId);
  const fit=staffingCandidateMissionFit(staffingCandidateDecision(scope,{mobilisable:20,eligible:true},remaining),20);
  assert.ok(fit);
  return fit;
 };
 const critical=mission('critical','2026-11-12','01',16);
 const earlyHigh=mission('high','2026-11-10','02',16);
 const lateHighMoreLeft=mission('high','2026-11-12','03',12);
 const lateHighEarlierId=mission('high','2026-11-12','04',16);
 const lateHighLaterId=mission('high','2026-11-12','05',16);
 const unknown=mission('','2026-11-09','06',12);
 assert.deepEqual(
  [lateHighEarlierId,unknown,lateHighLaterId,earlyHigh,critical,lateHighMoreLeft].sort(compareStaffingCandidateMissions),
  [critical,earlyHigh,lateHighMoreLeft,lateHighEarlierId,lateHighLaterId,unknown],
 );
});

test('resource missions use the canonical score only after eligibility, priority and start date',()=>{
 const requiredFunction='60000000-0000-4000-8000-000000000001';
 const otherFunction='60000000-0000-4000-8000-000000000002';
 const qualified={...need,priority:'high',requested_job_id:null,requested_function_id:requiredFunction};
 const reply=staffingCandidateScope(match,qualified,organizationId);
 const available={mobilisable:32,eligible:true};
 const base=staffingCandidateDecision(reply,available,16);
 const fit=staffingCandidateMissionFit(base,available.mobilisable);
 assert.ok(fit);
 const exact=staffingCandidateScore(base,{job_id:null,function_id:requiredFunction},staffingScoreDefaultWeights);
 const other=staffingCandidateScore(base,{job_id:null,function_id:otherFunction},staffingScoreDefaultWeights);
 const unknown=staffingCandidateScore(base,null,staffingScoreDefaultWeights);
 assert.equal(compareStaffingScoreEvidence(other,unknown)<0,true);
 const byScore=compareStaffingScoreEvidence(exact,other);
 assert.equal(byScore<0,true);
 assert.equal(compareStaffingCandidateMissions(fit,{...fit,hoursAfter:26},byScore)<0,true);
 assert.equal(compareStaffingCandidateMissions(fit,{...fit,priority:0,hoursAfter:1},byScore)>0,true);
 assert.equal(compareStaffingCandidateMissions(fit,{...fit,start:'2026-11-08',hoursAfter:1},byScore)>0,true);
 assert.equal(compareStaffingCandidateMissions(fit,{...fit,hoursAfter:26},0)>0,true);
 const ignoreRole={...staffingScoreDefaultWeights,role:'0'};
 assert.equal(compareStaffingScoreEvidence(
  staffingCandidateScore(base,{job_id:null,function_id:requiredFunction},ignoreRole),
  staffingCandidateScore(base,{job_id:null,function_id:otherFunction},ignoreRole),
 ),0);
 assert.equal(staffingCandidateMissionFit(staffingCandidateDecision(reply,{mobilisable:8,eligible:true},16),8),null);
 assert.equal(compareStaffingScoreEvidence({provenPoints:0,coverage:15},null)<0,true);
 assert.deepEqual(exact.breakdown.filter(row=>['mobility','economics'].includes(row.key)).map(row=>row.state),['unverified','unverified']);
});
