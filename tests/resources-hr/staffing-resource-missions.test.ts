import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
 staffingCandidateDecision,
 staffingCandidateMeasuredFit,
 staffingCandidateScope,
 staffingCandidateWithinPeriod,
 staffingResourceNeedsHref,
} from '../../src/lib/hr/resourceStaffingCandidates.ts';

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
