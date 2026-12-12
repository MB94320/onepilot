import {test} from 'node:test';
import assert from 'node:assert/strict';
import {staffingSimulationRoster,staffingSimulationScope,simulateResourceStaffing} from '../../src/lib/hr/resourceStaffingSimulation.ts';
import {staffingCandidateScope,staffingCandidateCommitments,staffingCandidateRemaining} from '../../src/lib/hr/resourceStaffingCandidates.ts';
import {resourceProjectWorkloadScope} from '../../src/lib/hr/resourceProjectWorkloadScope.ts';
import type {StaffingScheduledWork,StaffingWorkHypothesis,StaffingWorkWindowEvidence} from '../../src/lib/hr/staffingWorkDemand.ts';
import type {ResourceSources} from '../../src/lib/projects/resourceWorkloadEngine.ts';

const id='40000000-0000-4000-8000-000000000001';
const organizationId='10000000-0000-4000-8000-000000000001';
const person={id,is_active:true,employment_status:'active'};
const period={from:'2026-10-19',to:'2026-10-23'};
const need={id:'20000000-0000-4000-8000-000000000001',project_id:'30000000-0000-4000-8000-000000000001',
 start_date:period.from,end_date:period.to,staffing_status:'partially_staffed',requested_hours:20};
const sources:ResourceSources={
 contracts:[{employee_id:id,start_date:'2026-01-01',status:'active',work_schedule_id:'rhythm'}],
 schedules:[{id:'rhythm',monday_hours:8,tuesday_hours:8,wednesday_hours:8,thursday_hours:8,friday_hours:8,saturday_hours:0,sunday_hours:0}],
 calendars:[{id:'calendar',site_id:null,country_code:null,is_default:true,is_active:true}],
 holidays:[{calendar_id:'calendar',holiday_date:'2026-10-20',is_working_day:false,hours_override:null}],
 absences:[{employee_id:id,status:'approved',absence_type_code:null,absence_type_name:null,absence_category:null,
  reduces_capacity:true,is_archived:false,start_date:'2026-10-21',end_date:'2026-10-21',start_period:'full_day',end_period:'full_day'}],
 absencesAvailable:true,
};
const assigned={organization_id:organizationId,employee_id:id,project_id:need.project_id,
 assignment_status:'active',start_date:period.from,end_date:period.to};
const assignments=[
 {...assigned,id:'50000000-0000-4000-8000-000000000001',staffing_need_id:need.id,planned_hours:4},
 {...assigned,id:'50000000-0000-4000-8000-000000000002',staffing_need_id:null,
  project_id:'30000000-0000-4000-8000-000000000002',planned_hours:10},
];
const qualification=staffingCandidateScope({
 organization_id:organizationId,staffing_need_id:need.id,project_id:need.project_id,start_date:period.from,end_date:period.to,
 requested_hours:20,required_skill_count:2,matched_skill_count:2,unknown_skill_count:0,skill_match_rate:1,
},need,organizationId);
const candidate={organization_id:organizationId,employee_id:id,qualification,
 remaining:staffingCandidateRemaining(qualification,staffingCandidateCommitments(organizationId,assignments))};
const input={organizationId,person,period,hours:'12.00',sources,assignments,candidate};

test('Staffing simulates additional hours against dated capacity and all real project commitments',()=>{
 const snapshot=JSON.stringify({sources,assignments});
 const result=simulateResourceStaffing(input);
 assert.deepEqual(result,{
  status:'ready',from:period.from,to:period.to,capacity:24,
  assigned:{before:14,after:26},balance:{before:10,after:-2},remaining:{before:16,after:4},
 });
 assert.equal(JSON.stringify({sources,assignments}),snapshot);
 assert.deepEqual(simulateResourceStaffing(input),result);
});

test('Staffing bounds a local hypothesis to the uncovered need without double counting existing assignments',()=>{
 for(const hours of ['0','-1','16.01','12.001','',NaN])
  assert.deepEqual(simulateResourceStaffing({...input,hours}),{status:'hours'});
 const exact=simulateResourceStaffing({...input,hours:'16.00'});
 assert.equal(exact.status,'ready');
 if(exact.status==='ready')assert.equal(exact.remaining.after,0);
 assert.equal(staffingSimulationScope({...candidate,remaining:null},organizationId,period),null);
 assert.equal(staffingSimulationScope({...candidate,remaining:21},organizationId,period),null);
});

test('Staffing rejects unavailable dated inputs and invalid tenant or resource scopes',()=>{
 assert.deepEqual(simulateResourceStaffing({...input,organizationId:'foreign'}),{status:'unavailable'});
 assert.deepEqual(simulateResourceStaffing({...input,person:{...person,id:need.id}}),{status:'unavailable'});
 assert.deepEqual(simulateResourceStaffing({...input,person:{...person,is_active:false}}),{status:'unavailable'});
 assert.deepEqual(simulateResourceStaffing({...input,period:{...period,from:'2026-10-20'}}),{status:'unavailable'});
 assert.deepEqual(simulateResourceStaffing({...input,sources:{...sources,absencesAvailable:false}}),{status:'unavailable'});
 const uncertainCommitments=[...assignments,{...assignments[1],start_date:'2026-10-12'}];
 assert.deepEqual(simulateResourceStaffing({...input,assignments:uncertainCommitments}),{status:'unavailable'});
});
test('Staffing can simulate a visible candidate who has no assignment on the selected project',()=>{
 const assignedPerson={id:'40000000-0000-4000-8000-000000000002'};
 const commitments=[{...assignments[0],employee_id:assignedPerson.id},assignments[1]];
 const roster=[{organization_id:organizationId,employee_id:id,is_active:true,
  employment_status:'active',site_name:'Paris',department_name:'Opérations'}];
 const people=[person,assignedPerson];
 const project=resourceProjectWorkloadScope({
  projectIds:[need.project_id],startDate:period.from,endDate:period.to,measurementDate:period.to,
  people,sources,assignments:commitments,timeEntries:[],taskPlans:{available:true,reason:null,rows:[]},
 });
 assert.deepEqual(project.people.map(row=>row.id),[assignedPerson.id]);

 const inputs={candidates:[candidate],roster,people,organizationId,site:'Paris',department:'Opérations'};
 const [visible]=staffingSimulationRoster(inputs);
 assert.ok(visible);
 assert.equal(visible.id,id);
 assert.deepEqual(simulateResourceStaffing({...input,person:visible,assignments:commitments}),{
  status:'ready',from:period.from,to:period.to,capacity:24,
  assigned:{before:10,after:22},balance:{before:14,after:2},remaining:{before:16,after:4},
 });
 assert.deepEqual(staffingSimulationRoster({...inputs,department:'Autre service'}),[]);
 assert.deepEqual(staffingSimulationRoster({...inputs,candidates:[]}),[]);
 assert.deepEqual(staffingSimulationRoster({...inputs,candidates:[{...candidate,organization_id:'foreign'}]}),[]);
 assert.deepEqual(staffingSimulationRoster({...inputs,roster:[{...roster[0],organization_id:'foreign'}]}),[]);
});

const interventionSite='60000000-0000-4000-8000-000000000001';
const interventionWork:StaffingScheduledWork={
 kind:'intervention',siteId:interventionSite,timeZone:'Europe/Paris',recurrence:'once',
 window:{fromMinute:540,toMinute:630},durationMinutes:90,
};
const interventionNeed={...need,start_date:'2026-10-19',end_date:'2026-10-19',staffing_status:'open',
 requested_hours:1.5,work:interventionWork};
const interventionEvidence:StaffingWorkWindowEvidence={
 organizationId,needId:interventionNeed.id,employeeId:id,date:'2026-10-19',siteId:interventionSite,timeZone:'Europe/Paris',
 available:{fromMinute:520,toMinute:650},inboundTravelMinutes:20,outboundTravelMinutes:20,mobility:'allowed',
};
function interventionCandidate(workWindowEvidence:readonly StaffingWorkWindowEvidence[]|undefined) {
 return {...candidate,qualification:staffingCandidateScope({
  organization_id:organizationId,staffing_need_id:interventionNeed.id,project_id:interventionNeed.project_id,
  start_date:interventionNeed.start_date,end_date:interventionNeed.end_date,requested_hours:1.5,
  required_skill_count:0,matched_skill_count:0,unknown_skill_count:0,skill_match_rate:0,
 },interventionNeed,organizationId),remaining:1.5,workWindowEvidence};
}

test('the existing simulation loads an exact timed intervention and retains activity hours separate from travel',()=>{
 const exact={...input,assignments:[],hours:'1.50',candidate:interventionCandidate([interventionEvidence])};
 assert.deepEqual(simulateResourceStaffing(exact),{
  status:'ready',from:interventionNeed.start_date,to:interventionNeed.end_date,capacity:8,
  assigned:{before:0,after:2.17},balance:{before:8,after:5.83},remaining:{before:1.5,after:0},
  work:{occurrences:1,travelMinutes:40},
 });
 assert.deepEqual(simulateResourceStaffing({...exact,candidate:interventionCandidate([{
  ...interventionEvidence,inboundTravelMinutes:0,outboundTravelMinutes:0,
 }])}),{
  status:'ready',from:interventionNeed.start_date,to:interventionNeed.end_date,capacity:8,
  assigned:{before:0,after:1.5},balance:{before:8,after:6.5},remaining:{before:1.5,after:0},
  work:{occurrences:1,travelMinutes:0},
 });
});

test('same site cannot imply a zero-minute itinerary and partially covered timed work cannot infer remaining occurrences',()=>{
 const exact={...input,person:{...person,site_id:interventionSite},assignments:[],hours:'1.50'};
 for(const evidence of [undefined,[],[{...interventionEvidence,inboundTravelMinutes:null}],
  [{...interventionEvidence,employeeId:need.id}],[{...interventionEvidence,siteId:need.id}],
  [{...interventionEvidence,organizationId:need.id}],[{...interventionEvidence,date:'2026-10-20'}]]){
  assert.deepEqual(simulateResourceStaffing({...exact,candidate:interventionCandidate(evidence)}),{status:'work',reason:'unverified'});
 }
 assert.deepEqual(simulateResourceStaffing({...exact,candidate:interventionCandidate([{
  ...interventionEvidence,mobility:'denied',
 }])}),{status:'work',reason:'blocked'});
 const valid=interventionCandidate([interventionEvidence]);
 assert.deepEqual(simulateResourceStaffing({...exact,candidate:valid,hours:'1'}),{status:'work-partial'});
 assert.deepEqual(simulateResourceStaffing({...exact,candidate:{...valid,remaining:1},hours:'1'}),{status:'work-partial'});
});

const localHypothesis:StaffingWorkHypothesis={
 siteId:interventionSite,timeZone:'Europe/Paris',recurrence:'once',date:'2026-10-19',
 start:'09:00',end:'10:30',duration:'90',availableFrom:'08:40',availableTo:'10:50',inbound:'20',outbound:'20',
};
const localInput={...input,person:{...person,site_id:interventionSite},hours:'',hypothesis:localHypothesis};
test('local intervention adds travel to the exact occurrence without consuming extra demand or changing sources',()=>{
 const snapshot=JSON.stringify({candidate,sources,assignments});
 const actual=simulateResourceStaffing(localInput);
 assert.equal(JSON.stringify({candidate,sources,assignments}),snapshot);
 assert.deepEqual(actual,{
  status:'ready',from:period.from,to:period.to,capacity:24,
  assigned:{before:14,after:16.17},balance:{before:10,after:24-16.17},
  remaining:{before:16,after:14.5},work:{occurrences:1,travelMinutes:40,hypothetical:true,overloadedDays:0},
 });
 const weekly=simulateResourceStaffing({...localInput,hypothesis:{...localHypothesis,recurrence:'weekly',inbound:'0',outbound:'0'}});
 assert.equal(weekly.status,'ready');
 if(weekly.status==='ready')assert.deepEqual(weekly.work,{occurrences:1,travelMinutes:0,hypothetical:true,overloadedDays:0});
});

test('explicit local time never bypasses canonical daily capacity, dates or source scope',()=>{
 const holiday=simulateResourceStaffing({...localInput,hypothesis:{...localHypothesis,date:'2026-10-20'}});
 assert.equal(holiday.status,'ready');
 if(holiday.status==='ready'){
  assert.ok(holiday.balance.after>0);
  assert.deepEqual(holiday.work,{occurrences:1,travelMinutes:40,hypothetical:true,overloadedDays:1});
 }
 const daily=simulateResourceStaffing({...localInput,hypothesis:{...localHypothesis,recurrence:'daily',inbound:'0',outbound:'0'}});
 assert.equal(daily.status,'ready');
 if(daily.status==='ready'){
  assert.equal(daily.remaining.after,8.5);
  assert.deepEqual(daily.work,{occurrences:5,travelMinutes:0,hypothetical:true,overloadedDays:2});
 }
 for(const changed of [{siteId:need.id},{date:'2026-11-01'},{timeZone:'unknown'},{inbound:''},{outbound:'-1'}]){
  assert.deepEqual(simulateResourceStaffing({...localInput,hypothesis:{...localHypothesis,...changed}}),{status:'hypothesis',reason:'invalid'});
 }
 assert.deepEqual(simulateResourceStaffing({...localInput,hypothesis:{...localHypothesis,inbound:'21'}}),{status:'hypothesis',reason:'blocked'});
 assert.deepEqual(simulateResourceStaffing({...localInput,candidate:{...candidate,organization_id:need.id}}),{status:'unavailable'});
 assert.deepEqual(simulateResourceStaffing({...localInput,candidate:interventionCandidate([interventionEvidence])}),{status:'hypothesis',reason:'invalid'});
 assert.deepEqual(simulateResourceStaffing({...localInput,candidate:{...candidate,remaining:1}}),{status:'hours'});
});
