import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceComparableWorkload} from '../../src/lib/hr/resourceComparableWorkload.ts';
import {resourceWorkloadCapacityDisplay,resourceWorkloadComparisonBands} from '../../src/lib/hr/resourceWorkloadChart.ts';
import {resourceWeekDays} from '../../src/lib/hr/resourceWeekReference.ts';
import type {ResourceSources} from '../../src/lib/projects/resourceWorkloadEngine.ts';
const from='2026-10-19',to='2026-10-25';
function fixture(hours:number,index:number,partTime=false){
 const id='person-'+index,reference='reference-'+index;
 const actual=Array.from({length:7},(_,i)=>i<5?hours/5:0),full=actual.map(n=>partTime?n*2:n);
 const sources:ResourceSources={contracts:[{id:'contract-'+index,employee_id:id,status:'active',is_primary:true,start_date:'2026-01-01',end_date:'2027-12-31',work_schedule_id:reference,working_time_type:partTime?'part_time':'full_time',weekly_hours:hours,activity_rate:partTime?0.5:1,weekly_work_pattern:{days:Object.fromEntries(resourceWeekDays.map((d,i)=>[d,{morningHours:String(actual[i]/2),afternoonHours:String(actual[i]/2)}])),fullTimeReference:{sourceScheduleId:reference,dailyHours:Object.fromEntries(resourceWeekDays.map((d,i)=>[d,full[i]]))}}}],schedules:[],calendars:[{id:'calendar',site_id:'site',country_code:'ZZ',is_active:true,is_default:false}],holidays:[],absences:[]};
 return {person:{id,site_id:'site'},sources,assignments:[{employee_id:id,project_id:'project',assignment_status:'active',start_date:from,end_date:to,planned_hours:hours/2}],entries:[{employee_id:id,project_id:'project',entry_date:from,hours:actual[0]/2,status:'manager_approved'}]};
}

function project(fixtures:ReturnType<typeof fixture>[],overrides:Partial<Parameters<typeof resourceComparableWorkload>[0]>={}){
 return resourceComparableWorkload({people:fixtures.map(f=>f.person),from,to,sources:{contracts:fixtures.flatMap(f=>f.sources.contracts),schedules:[],calendars:fixtures[0].sources.calendars,holidays:[],absences:[]},assignments:fixtures.flatMap(f=>f.assignments),entries:fixtures.flatMap(f=>f.entries),taskPlans:{available:true,reason:null,rows:fixtures.map((f,i)=>({id:'task-'+i,project_id:'project',assignee_employee_id:f.person.id,start_date:from,due_date:to,planned_hours:8,status:'todo'}))},...overrides});
}
test('one missing contract does not erase known bars and curves, nor become a false complete total',()=>{
 const good=fixture(36,1),bad=fixture(35,2);bad.sources={...bad.sources,contracts:[]};const p=project([good,bad]);
 for(const unit of ['hours','days','fte'] as const){assert.equal(p[unit].comparablePopulation,1);assert.equal(p[unit].totalPopulation,2);assert.equal(p[unit].excludedPopulation,1);assert.notEqual(p[unit].capacity,null);assert.notEqual(p[unit].assigned,null);assert.equal(p[unit].totals.capacity,null);assert.ok(p[unit].reasons.length);}
 assert.equal(p.hours.capacity,36);assert.equal(p.days.capacity,5);assert.equal(p.fte.capacity,1);
});
test('missing FTE reference selects exactly the same qualified people in hours, days and FTE',()=>{
 const good=fixture(36,1),bad=fixture(20,2,true);bad.sources={...bad.sources,contracts:bad.sources.contracts.map(contract=>({...contract,weekly_work_pattern:{days:(contract.weekly_work_pattern as {days:unknown}).days}}))};const p=project([good,bad]);
 assert.equal(p.hours.totals.capacity,56);for(const unit of ['hours','days','fte'] as const){assert.equal(p[unit].comparablePopulation,1);assert.equal(p[unit].excludedAssignedHours,10);}
 assert.equal(p.hours.assigned,18);assert.ok(Math.abs(p.days.assigned!-2.5)<1e-10);assert.equal(p.fte.assigned,0.5);
});
test('overload, equality and underload compare like quantities; individual overload is never netted away',()=>{
 const over=fixture(36,1),under=fixture(35,2);over.assignments[0].planned_hours=54;under.assignments[0].planned_hours=0;const p=project([over,under]);
 assert.equal(p.hours.overload,18);assert.equal(p.hours.availability,17);
 const b=resourceWorkloadComparisonBands({capacity:p.hours.capacity,observedCapacity:p.hours.capacity,planned:16,assigned:p.hours.assigned,available:p.hours.availability});assert.equal(b.actualUnderload,17);assert.equal(p.hours.overload,18);
 for(const value of [0,36,54]){over.assignments[0].planned_hours=value;const q=project([over]);for(const unit of ['hours','days','fte'] as const){const v=q[unit];const band=resourceWorkloadComparisonBands({capacity:v.capacity,observedCapacity:v.capacity,planned:v.plannedRecorded,assigned:v.assigned,available:v.availability});assert.equal(band.actualOverloaded,value>36);if(value===36)assert.equal(band.actualDeltaBand,null);}}
});
test('approved absence reduces capacity while part-time uses its own dated reference and approved Time stays separate',()=>{
 const part=fixture(20,1,true);const p=project([part],{sources:{...part.sources,absences:[{employee_id:part.person.id,start_date:from,end_date:from,status:'approved',reduces_capacity:true,absence_type_code:'training',absence_type_name:'Formation',absence_category:'training',start_period:'full',end_period:'full'}]}});
 assert.equal(p.hours.capacity,16);assert.equal(p.days.capacity,4);assert.equal(p.fte.capacity,0.4);assert.equal(p.hours.assigned,10);assert.notEqual(p.hours.actualRecorded,p.hours.assigned);
});
test('known hours remain visible without inventing comparison bands across incomplete units',()=>{
 const part=fixture(28,1,true);
 part.sources={...part.sources,contracts:part.sources.contracts.map(contract=>({...contract,weekly_work_pattern:{days:(contract.weekly_work_pattern as {days:unknown}).days}}))};
 const workload=project([part]).hours;
 assert.equal(workload.comparablePopulation,0);
 assert.equal(resourceWorkloadCapacityDisplay(workload.capacity,workload.totals.capacity,true),28);
 assert.equal(resourceWorkloadCapacityDisplay(workload.capacity,workload.totals.capacity,false),null);
 assert.equal(resourceWorkloadCapacityDisplay(null,null,true),null);
 const bands=resourceWorkloadComparisonBands({capacity:28,observedCapacity:28,planned:null,assigned:14,available:null,forecastComparable:false,assignmentComparable:false});
 assert.equal(bands.actualDeltaBand,null);
 assert.equal(bands.forecastDeltaBand,null);
});
test('project bars are scoped while availability includes other commitments, without mutating any source',()=>{
 const f=fixture(36,1);f.assignments.push({...f.assignments[0],project_id:'other',planned_hours:40});const before=structuredClone(f);const p=project([f],{selectedAssignments:[f.assignments[0]]});assert.equal(p.hours.assigned,18);assert.equal(p.hours.totals.assigned,18);assert.equal(p.hours.availability,-22);assert.equal(p.hours.overload,22);assert.deepEqual(f,before);
});
test('unknown-only scope stays unknown; missing plan never produces forecast hatching',()=>{
 const f=fixture(36,1);const partial=project([f],{taskPlans:{available:true,reason:null,rows:[]}});assert.equal(partial.hours.forecastComparable,false);assert.equal(resourceWorkloadComparisonBands({capacity:36,observedCapacity:36,planned:8,assigned:18,available:18,forecastComparable:false}).forecastDeltaBand,null);
 f.sources={...f.sources,contracts:[]};const p=project([f]);for(const unit of ['hours','days','fte'] as const){assert.equal(p[unit].comparablePopulation,0);assert.equal(p[unit].capacity,null);assert.equal(p[unit].assigned,null);}
});

test('high task forecast and low assignment remain different measures in all units',()=>{
 const f=fixture(36,1);f.assignments[0].planned_hours=8;const p=project([f],{taskPlans:{available:true,reason:null,rows:[{id:'forecast',project_id:'project',assignee_employee_id:f.person.id,start_date:from,due_date:to,planned_hours:90,status:'todo'}]}});
 for(const unit of ['hours','days','fte'] as const){const v=p[unit];assert.equal(v.forecastComparable,true);assert.ok(v.plannedRecorded!>v.capacity!);assert.ok(v.assigned!<v.capacity!);const bands=resourceWorkloadComparisonBands({capacity:v.capacity,observedCapacity:v.capacity,planned:v.plannedRecorded,assigned:v.assigned,available:v.availability,forecastComparable:v.forecastComparable});assert.equal(bands.forecastOverloaded,true);assert.equal(bands.actualOverloaded,false);}
 assert.equal(p.hours.plannedRecorded,90);assert.equal(p.hours.assigned,8);assert.notEqual(p.hours.actualRecorded,8);
});

test('excluded assignment hours use the selected project while global commitments stay separate',()=>{
 const good=fixture(36,1),excluded=fixture(20,2,true);
 excluded.sources={...excluded.sources,contracts:excluded.sources.contracts.map(contract=>({...contract,weekly_work_pattern:{days:(contract.weekly_work_pattern as {days:unknown}).days}}))};
 const other={...excluded.assignments[0],project_id:'other',planned_hours:40};
 const assignments=[...good.assignments,...excluded.assignments,other];
 const selectedAssignments=assignments.filter(row=>row.project_id==='project');
 const scoped=project([good,excluded],{assignments,selectedAssignments});
 assert.equal(scoped.hours.assigned,18);
 assert.equal(scoped.hours.totals.assigned,28);
 assert.equal(scoped.hours.excludedAssignedHours,10);
 assert.equal(project([good,excluded],{assignments}).hours.excludedAssignedHours,50);
});
