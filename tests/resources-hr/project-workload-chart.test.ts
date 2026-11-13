import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectWorkloadChartProjection,type ProjectWorkloadChartInput} from '../../src/lib/projects/projectWorkloadChartProjection.ts';
import {resourceWeekDays} from '../../src/lib/hr/resourceWeekReference.ts';
const from='2026-10-19',to='2026-10-25';
function fixture(hours=35,partTime=false,id='person'){
 const daily=hours/5,reference='schedule-'+id;
 const pattern={days:Object.fromEntries(resourceWeekDays.map((day,index)=>[day,{morningHours:String(index<5?daily/2:0),afternoonHours:String(index<5?daily/2:0)}])),fullTimeReference:{sourceScheduleId:reference,dailyHours:Object.fromEntries(resourceWeekDays.map((day,index)=>[day,index<5?daily*(partTime?2:1):0]))}};
 return {person:{id},contract:{employee_id:id,status:'active',is_primary:true,start_date:'2026-01-01',end_date:'2026-12-31',working_time_type:partTime?'part_time':'full_time',weekly_hours:hours,activity_rate:partTime?0.5:1,work_schedule_id:reference,weekly_work_pattern:pattern},assignment:{employee_id:id,project_id:'project',assignment_status:'active',start_date:from,end_date:to,planned_hours:hours/2},entry:{employee_id:id,project_id:'project',entry_date:from,hours:daily/2,status:'manager_approved'},task:{id:'task-'+id,project_id:'project',assignee_employee_id:id,start_date:from,due_date:to,planned_hours:hours/4}};
}
function input(fixtures=[fixture()]):ProjectWorkloadChartInput{return {projectId:'project',startDate:from,endDate:to,measurementDate:'2026-10-26',people:fixtures.map(f=>f.person),sources:{contracts:fixtures.map(f=>f.contract),schedules:[],calendars:[{id:'calendar',site_id:null,country_code:null,is_default:true,is_active:true}],holidays:[],absences:[]},assignments:fixtures.map(f=>f.assignment),timeEntries:fixtures.map(f=>f.entry),taskPlans:{available:true,reason:null,rows:fixtures.map(f=>f.task)}};}
const close=(actual:number|null,expected:number)=>assert.ok(actual!==null&&Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);

test('Project aggregate converts mixed contracts individually and preserves every RH series in all units',()=>{
 const chart=projectWorkloadChartProjection(input([fixture(35,false,'a'),fixture(37.5,false,'b'),fixture(20,true,'c')]));
 for(const rows of Object.values(chart.units)){assert.equal(rows.length,1);const row=rows[0];for(const key of ['capacity','observedCapacity','planned','assigned','actual','available','overload'] as const)assert.notEqual(row[key],null,key);assert.equal(row.planCoverage,3);assert.equal(row.actualCoverage,3);assert.equal(row.population,3);assert.deepEqual(row.conversionReasons,[]);}
 close(chart.units.hours[0].capacity,92.5);close(chart.units.days[0].capacity,15);close(chart.units.fte[0].capacity,2.5);
 close(chart.units.hours[0].planned,23.125);close(chart.units.days[0].planned,3.75);close(chart.units.fte[0].planned,0.625);
 close(chart.units.fte[0].actual,0.25);close(chart.units.fte[0].assigned,1.25);
});

test('Project forecast is task effort; availability keeps other-project commitments without leaking their IDs',()=>{
 const f=fixture(),data=input([f]);data.assignments=[{...f.assignment,planned_hours:30},{...f.assignment,project_id:'private-other-project',planned_hours:10}];data.taskPlans.rows=[{...f.task,planned_hours:12},{...f.task,id:'hidden-task',project_id:'private-other-project',planned_hours:100}];
 const chart=projectWorkloadChartProjection(data),row=chart.units.hours[0];
 assert.equal(row.planned,12);assert.equal(row.assigned,30);assert.equal(row.available,-5);assert.equal(row.overload,5);assert.equal(row.actual,3.5);
 assert.doesNotMatch(JSON.stringify(chart),/private-other-project|hidden-task|schedule-person/);
});

test('approved Time and canonical task-only people remain visible without an assignment; missing reference never fabricates FTE',()=>{
 const f=fixture(),data=input([f]);data.assignments=[];data.sources={...data.sources,contracts:[]};
 const chart=projectWorkloadChartProjection(data);
 assert.equal(chart.units.hours[0].population,1);assert.equal(chart.units.hours[0].capacity,null);assert.equal(chart.units.hours[0].actual,3.5);
 assert.equal(chart.units.fte[0].actual,null);assert.ok(chart.units.fte[0].conversionReasons.length>0);
 assert.throws(()=>projectWorkloadChartProjection({...data,people:[]}),/INCOMPLETE/);
});

test('absent plan, unapproved/future Time and open-period reconstruction remain explicitly unavailable',()=>{
 const f=fixture(),data=input([f]);data.taskPlans={available:false,rows:[],reason:'Planning non accessible.'};data.timeEntries=[{...f.entry,status:'draft'},{...f.entry,entry_date:'2026-10-27'}];data.measurementDate='2026-10-24';
 for(const row of Object.values(projectWorkloadChartProjection(data).units).map(rows=>rows[0])){assert.equal(row.planned,null);assert.equal(row.actual,null);assert.equal(row.observedCapacity,null);assert.equal(row.actualCoverage,0);assert.deepEqual(row.planningReasons,['Planning non accessible.']);}
});

test('chart months conserve dated effort rather than summing period FTE; empty populations stay unknown',()=>{
 const f=fixture(),data=input([f]);data.startDate='2026-10-19';data.endDate='2026-11-08';data.assignments=[{...f.assignment,end_date:data.endDate,planned_hours:70}];data.taskPlans.rows=[{...f.task,due_date:data.endDate,planned_hours:50}];
 const chart=projectWorkloadChartProjection(data);assert.equal(chart.units.hours.length,2);close(chart.units.hours.reduce((sum,row)=>sum+(row.planned??0),0),50);close(chart.units.hours.reduce((sum,row)=>sum+(row.assigned??0),0),70);
 const empty=projectWorkloadChartProjection({...data,people:[],assignments:[],timeEntries:[],taskPlans:{available:true,rows:[],reason:null}});
 assert.equal(empty.units.hours[0].capacity,null);assert.equal(empty.units.hours[0].actual,null);assert.equal(empty.units.hours[0].planned,null);
});

test('a summary-task owner is not a staffed participant when only another person owns its leaf plan',()=>{
 const leaf=fixture(35,false,'leaf-owner'),parent=fixture(35,false,'summary-owner'),data=input([leaf,parent]);data.assignments=[];data.timeEntries=[];
 data.taskPlans.rows=[{...parent.task,id:'summary',planned_hours:100},{...leaf.task,parent_task_id:'summary',planned_hours:12}];
 const row=projectWorkloadChartProjection(data).units.hours[0];assert.equal(row.population,1);assert.equal(row.capacity,35);assert.equal(row.planned,12);
});
