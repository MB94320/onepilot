import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceWorkforce,resourceWorkforceForNeed} from '../../src/lib/hr/resourceWorkforce.ts';
const person={id:'person',is_active:true,employment_status:'active'};
const sources={contracts:[{employee_id:'person',start_date:'2026-01-01',status:'active',work_schedule_id:'rhythm'}],schedules:[{id:'rhythm',monday_hours:8,tuesday_hours:8,wednesday_hours:8,thursday_hours:8,friday_hours:8,saturday_hours:0,sunday_hours:0}],calendars:[{id:'cal',site_id:null,country_code:null,is_default:true,is_active:true}],holidays:[],absences:[]};
const bookings=[{employee_id:'person',project_id:'project',assignment_status:'planned',start_date:'2026-10-19',end_date:'2026-10-23',planned_hours:60}];
test('candidate availability uses the exact need period and all other-project commitments',()=>{
 const measured=resourceWorkforceForNeed(person,'2026-10-19','2026-10-23',sources,bookings,[]);
 assert.equal(measured?.mobilisable,-20);
 assert.equal(resourceWorkforceForNeed(person,'2026-10-26','2026-10-30',sources,bookings,[])?.mobilisable,40);
});
test('candidate invalid period fails unavailable rather than crashing or declaring free capacity',()=>{
 assert.equal(resourceWorkforceForNeed(person,'2026-02-30','2026-03-05',sources,bookings,[]),null);
 assert.equal(resourceWorkforceForNeed(person,'2026-10-23','2026-10-19',sources,bookings,[]),null);
});
test('workforce occupation uses period capacity, keeps overload and no invented actual',()=>{
 const row=resourceWorkforce(person,'2026-10-19','2026-10-23',sources,bookings,[]);
 assert.equal(row.capacity,40);assert.equal(row.assigned,60);assert.equal(row.utilization,1.5);assert.equal(row.overload,20);assert.equal(row.mobilisable,-20);assert.equal(row.actual,null);
});
test('inactive assigned person remains visible but is not mobilisable',()=>{
 const row=resourceWorkforce({...person,is_active:false,employment_status:'departed'},'2026-10-19','2026-10-23',sources,bookings,[]);
 assert.equal(row.capacity,40);assert.equal(row.assigned,60);assert.equal(row.inactiveAssignment,true);assert.equal(row.mobilisable,null);
});
test('missing calendar cannot turn into zero load or green availability',()=>{
 const row=resourceWorkforce(person,'2026-10-19','2026-10-23',{...sources,calendars:[]},bookings,[]);
 assert.equal(row.capacity,null);assert.equal(row.assigned,60);assert.equal(row.utilization,null);assert.equal(row.mobilisable,null);
});
