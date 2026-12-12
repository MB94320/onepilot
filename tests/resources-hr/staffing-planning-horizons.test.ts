import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceAnalysisPeriod,resourceDayDrilldown,resourceDayDrilldownSourceWindow} from '../../src/lib/hr/resourceAnalysisPeriod.ts';
import {staffingDailyAssignmentsHref} from '../../src/lib/hr/staffingRecordNavigation.ts';
import {resourceWorkload,type ResourceSources} from '../../src/lib/projects/resourceWorkloadEngine.ts';
import {staffingCandidateCommitments,staffingCandidateRemaining,staffingCandidateScope} from '../../src/lib/hr/resourceStaffingCandidates.ts';

const organizationId='10000000-0000-4000-8000-000000000001';
const projectId='20000000-0000-4000-8000-000000000001';
const employeeId='30000000-0000-4000-8000-000000000001';
const person={id:employeeId};
const need={id:'40000000-0000-4000-8000-000000000001',project_id:projectId,
 start_date:'2026-12-29',end_date:'2027-01-06',staffing_status:'partially_staffed',requested_hours:30};
const parent={from:'2026-12-28',to:'2027-01-10'};
const assignments=[{
 id:'50000000-0000-4000-8000-000000000001',organization_id:organizationId,staffing_need_id:need.id,
 employee_id:employeeId,project_id:projectId,assignment_status:'confirmed',
 start_date:need.start_date,end_date:need.end_date,planned_hours:24,
}];
const sources:ResourceSources={
 contracts:[{employee_id:employeeId,start_date:'2026-01-01',status:'active',work_schedule_id:'rhythm'}],
 schedules:[{id:'rhythm',monday_hours:8,tuesday_hours:8,wednesday_hours:8,thursday_hours:8,friday_hours:8,saturday_hours:0,sunday_hours:0}],
 calendars:[{id:'calendar',site_id:null,country_code:null,is_default:true,is_active:true}],
 holidays:[{calendar_id:'calendar',holiday_date:'2027-01-05',is_working_day:false,hours_override:null}],
 absences:[{employee_id:employeeId,status:'approved',absence_type_code:null,absence_type_name:null,absence_category:null,
  reduces_capacity:true,is_archived:false,start_date:'2026-12-31',end_date:'2026-12-31',start_period:'full_day',end_period:'full_day'}],
 absencesAvailable:true,
};
const entries=[
 {employee_id:employeeId,project_id:projectId,entry_date:'2026-12-30',hours:6,status:'manager_approved'},
 {employee_id:employeeId,project_id:projectId,entry_date:'2027-01-06',hours:4,status:'manager_approved'},
];

test('Staffing daily zoom retains the parent calendar for the same need across an ISO year boundary',()=>{
 const weekly=resourceAnalysisPeriod({mode:'custom',today:parent.from,offset:0,scale:'week',...parent});
 const selected=weekly.buckets[0];
 assert.deepEqual(selected,{from:'2026-12-28',to:'2027-01-03'});
 const window=resourceDayDrilldown(selected.from,selected.to);
 assert.deepEqual(window,selected);
 assert.deepEqual(resourceDayDrilldownSourceWindow(selected,parent),parent);
 const daily=resourceAnalysisPeriod({mode:'custom',today:selected.from,offset:0,scale:'day',...selected});
 assert.equal(daily.buckets.length,7);
 const measured=resourceWorkload(person,selected.from,selected.to,sources,assignments,entries);
 const dayRows=daily.buckets.map(day=>resourceWorkload(person,day.from,day.to,sources,assignments,entries));
 assert.deepEqual([measured.capacity,measured.assigned,measured.actual,measured.availability],[32,16,6,16]);
 for(const key of ['capacity','assigned','actual','availability'] as const){
  assert.equal(dayRows.reduce((total,row)=>total+(row[key]??0),0),measured[key]);
 }
 // The holiday in the second week is relevant to the canonical prorating denominator in the first week.
 const withoutParentCalendar=resourceWorkload(person,selected.from,selected.to,{...sources,holidays:[]},assignments,entries);
 assert.notEqual(withoutParentCalendar.assigned,measured.assigned);
 const remaining=staffingCandidateRemaining(staffingCandidateScope({
  organization_id:organizationId,staffing_need_id:need.id,project_id:projectId,start_date:need.start_date,end_date:need.end_date,
  requested_hours:30,required_skill_count:2,matched_skill_count:2,unknown_skill_count:0,skill_match_rate:1,
 },need,organizationId),staffingCandidateCommitments(organizationId,assignments));
 assert.equal(remaining,6);
});

test('Staffing day source windows must enclose the visible dates and respect calendar bounds',()=>{
 assert.equal(resourceDayDrilldown('2026-02-31','2026-03-01'),null);
 assert.equal(resourceDayDrilldown('2026-01-01','2027-01-04'),null);
 assert.equal(resourceDayDrilldownSourceWindow({from:'2026-12-27',to:parent.to},parent),null);
 assert.equal(resourceDayDrilldownSourceWindow({from:parent.from,to:'2027-01-11'},parent),null);
 assert.equal(resourceDayDrilldownSourceWindow(parent,{from:'2020-01-01',to:parent.to}),null);
});

test('Staffing opens only the exact authorized project and resource in the day assignment register',()=>{
 const href=staffingDailyAssignmentsHref('nexa-conseil',projectId,employeeId,'2026-12-31');
 assert.ok(href);
 const url=new URL(href,'https://p6one.example.test');
 assert.equal(url.pathname,'/nexa-conseil/rh/charge');
 assert.deepEqual(Object.fromEntries(url.searchParams),{
  charge_view:'assignments',projectId,charge_resource:employeeId,charge_period:'custom',
  charge_from:'2026-12-31',charge_to:'2026-12-31',charge_offset:'0',charge_scale:'day',
 });
 assert.equal(staffingDailyAssignmentsHref('nexa-conseil','all',employeeId,'2026-12-31'),null);
 assert.equal(staffingDailyAssignmentsHref('nexa-conseil',projectId,'all','2026-12-31'),null);
 assert.equal(staffingDailyAssignmentsHref('nexa-conseil',projectId,employeeId,'2026-11-31'),null);
});
