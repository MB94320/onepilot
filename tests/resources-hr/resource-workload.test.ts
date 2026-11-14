import test from 'node:test';
import assert from 'node:assert/strict';
import {resourceCapacity,resourceWorkload,resourceActualLoad,resourceAssignedLoad,type ResourceSources} from '../../src/lib/projects/resourceWorkloadEngine.ts';
import {resource360Measurements} from '../../src/lib/hr/resource360Measurements.ts';
const person={id:'employee',site_id:'site'};
const pattern=(morning:string,afternoon:string)=>({days:Object.fromEntries(['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].map(d=>[d,{morningHours:morning,afternoonHours:afternoon}]))});
const sources:ResourceSources={contracts:[{employee_id:'employee',status:'active',is_primary:true,start_date:'2026-01-01',weekly_work_pattern:pattern('2','3')}],schedules:[],calendars:[{id:'cal',site_id:'site',country_code:null,is_default:false,is_active:true}],holidays:[],absences:[]};
const absence={employee_id:'employee',status:'approved',absence_type_code:null,absence_type_name:null,absence_category:null,reduces_capacity:true,start_date:'2026-10-24',end_date:'2026-10-24',start_period:'morning',end_period:'morning'};
test('capacity has no 35h, weekday or France holiday fallback',()=>{
 assert.equal(resourceCapacity(person,'2026-10-24','2026-10-25',sources).capacity,10); // weekend is explicitly scheduled
 assert.equal(resourceCapacity(person,'2026-07-14','2026-07-14',sources).capacity,5); // no invented holiday
 assert.equal(resourceCapacity(person,'2026-10-24','2026-10-24',{...sources,calendars:[]}).capacity,null);
 assert.equal(resourceCapacity(person,'2026-10-24','2026-10-24',{...sources,contracts:[{employee_id:'employee',status:'active',start_date:'2026-01-01',weekly_hours:35}]}).capacity,null);
});
test('contract is selected on measurement date; ambiguous calendars/contracts fail neutral',()=>{
 const contracts=[{...sources.contracts[0],end_date:'2026-10-24'},{...sources.contracts[0],start_date:'2026-10-25',weekly_work_pattern:pattern('1','1')}];
 assert.equal(resourceCapacity(person,'2026-10-24','2026-10-25',{...sources,contracts}).capacity,7);
 assert.equal(resourceCapacity(person,'2026-10-24','2026-10-24',{...sources,contracts:[sources.contracts[0],sources.contracts[0]]}).capacity,null);
 assert.equal(resourceCapacity(person,'2026-10-24','2026-10-24',{...sources,calendars:[sources.calendars[0],{...sources.calendars[0],id:'other'}]}).capacity,null);
});
test('canonical exceptions and unequal half days; overlapping absences never double count',()=>{
 assert.equal(resourceCapacity(person,'2026-10-24','2026-10-24',{...sources,absences:[absence,absence]}).capacity,3);
 assert.equal(resourceCapacity(person,'2026-10-24','2026-10-24',{...sources,absences:[{...absence,status:'submitted'}]}).capacity,5);
 assert.equal(resourceCapacity(person,'2026-10-24','2026-10-24',{...sources,holidays:[{calendar_id:'cal',holiday_date:'2026-10-24',is_working_day:false,hours_override:null}]}).capacity,0);
});
test('explicit zero capacity is valid; incomplete pattern and invalid horizon are not',()=>{
 assert.equal(resourceCapacity(person,'2026-10-24','2026-10-24',{...sources,contracts:[{...sources.contracts[0],weekly_work_pattern:pattern('0','0')}]}).capacity,0);
 assert.equal(resourceCapacity(person,'2026-10-24','2026-10-24',{...sources,contracts:[{...sources.contracts[0],weekly_work_pattern:{days:{saturday:{morningHours:'2',afternoonHours:'3'}}}}]}).capacity,null);
 assert.throws(()=>resourceCapacity(person,'2026-02-30','2026-03-01',sources));
});
test('assigned, actual, planned, capacity and availability are not conflated',()=>{
 const assignments=[{employee_id:'employee',project_id:'project',assignment_status:'active',start_date:'2026-10-24',end_date:'2026-10-24',planned_hours:8}];
 const entries=[{employee_id:'employee',project_id:'project',entry_date:'2026-10-24',hours:12,status:'hr_approved'}];
 const result=resourceWorkload(person,'2026-10-24','2026-10-24',sources,assignments,entries);
 assert.equal(result.capacity,5);assert.equal(result.assigned,8);assert.equal(result.actual,12);assert.equal(result.planned,null);assert.equal(result.availability,-3);assert.equal(result.overload,3);
 assert.equal(resourceActualLoad('employee','2026-10-24','2026-10-24',[]).actual,null);
 assert.equal(resourceActualLoad('employee','2026-10-24','2026-10-24',[{...entries[0],hours:0}]).actual,0);
 assert.equal(resourceActualLoad('employee','2026-10-24','2026-10-24',[{...entries[0],status:'draft'}]).actual,null);
});
test('prorating assignments respects actual schedule and does not redistribute absences',()=>{
 const assignment={employee_id:'employee',project_id:'project',assignment_status:'active',start_date:'2026-10-24',end_date:'2026-10-25',planned_hours:10};
 assert.equal(resourceAssignedLoad(person,'2026-10-24','2026-10-24',[assignment],{...sources,absences:[absence]}),5);
 assert.equal(resourceAssignedLoad(person,'2026-10-24','2026-10-24',[{...assignment,planned_hours:null}],sources),null);
});

test('unavailable absence source preserves gross hours and leaves net capacity unknown',()=>{
 const result=resourceCapacity(person,'2026-10-24','2026-10-24',{...sources,absencesAvailable:false});
 assert.equal(result.gross,5);
 assert.equal(result.absence,null);
 assert.equal(result.capacity,null);
});

test('Resource 360 keeps independent authoritative measures and never turns an unavailable source into zero',()=>{
 const day='2026-10-24';
 const booking={employee_id:person.id,project_id:'project',assignment_status:'active',start_date:day,end_date:day,planned_hours:8};
 const actual={employee_id:person.id,canonical_project_id:'project',activity_date:day,total_hours:12,validation_manager_status:'approved',manager_validated_at:day+'T09:00:00Z'};
 const unavailable=resource360Measurements(person,day,day,{...sources,absencesAvailable:false},true,[booking],[actual]);
 assert.deepEqual(unavailable,{capacity:null,assigned:8,actual:12,availability:null,overload:null});
 const missingBookings=resource360Measurements(person,day,day,sources,true,null,[actual]);
 assert.deepEqual(missingBookings,{capacity:5,assigned:null,actual:12,availability:null,overload:null});
 const unverifiedSchedule=resource360Measurements(person,day,day,{...sources,contracts:[]},false,[booking],null);
 assert.deepEqual(unverifiedSchedule,{capacity:null,assigned:8,actual:null,availability:null,overload:null});
 const knownEmpty=resource360Measurements(person,day,day,sources,true,[],[]);
 assert.deepEqual(knownEmpty,{capacity:5,assigned:0,actual:null,availability:5,overload:0});
});
