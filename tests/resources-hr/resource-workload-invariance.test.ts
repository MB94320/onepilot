import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceWorkloadInUnit,resourceUnitTotals} from '../../src/lib/hr/resourceWorkloadUnits.ts';
import {resourceWorkloadSeries,resourceSeriesMark} from '../../src/lib/hr/resourceWorkloadChart.ts';
import {resourceWeekDays} from '../../src/lib/hr/resourceWeekReference.ts';
import {resourceTaskPlanLoad,type ResourceTaskPlanSource} from '../../src/lib/hr/resourceTaskPlans.ts';
import type {ResourceSources} from '../../src/lib/projects/resourceWorkloadEngine.ts';
const from='2026-10-19',to='2026-10-25';
function fixture(hours:number,index:number,partTime=false){
 const id='person-'+index,reference='reference-'+index;
 const actual=Array.from({length:7},(_,i)=>i<5?hours/5:0),full=actual.map(n=>partTime?n*2:n);
 const sources:ResourceSources={contracts:[{id:'contract-'+index,employee_id:id,status:'active',is_primary:true,start_date:'2026-01-01',end_date:'2027-12-31',work_schedule_id:reference,working_time_type:partTime?'part_time':'full_time',weekly_hours:hours,activity_rate:partTime?0.5:1,weekly_work_pattern:{days:Object.fromEntries(resourceWeekDays.map((d,i)=>[d,{morningHours:String(actual[i]/2),afternoonHours:String(actual[i]/2)}])),fullTimeReference:{sourceScheduleId:reference,dailyHours:Object.fromEntries(resourceWeekDays.map((d,i)=>[d,full[i]]))}}}],schedules:[],calendars:[{id:'calendar',site_id:'site',country_code:'ZZ',is_active:true,is_default:false}],holidays:[],absences:[]};
 return {person:{id,site_id:'site'},sources,assignments:[{employee_id:id,project_id:'project',assignment_status:'active',start_date:from,end_date:to,planned_hours:hours/2}],entries:[{employee_id:id,project_id:'project',entry_date:from,hours:actual[0]/2,status:'manager_approved'}]};
}
test('all measured dimensions survive h/days/FTE for mixed 35/36/37/37.5/38/39/part-time contracts',()=>{
 const fixtures=[35,36,37,37.5,38,39,20].map((hours,i)=>fixture(hours,i,i===6));
 const tasks:ResourceTaskPlanSource={available:true,reason:null,rows:fixtures.map((f,i)=>({id:'task-'+i,project_id:'project',assignee_employee_id:f.person.id,start_date:from,due_date:to,planned_hours:f.assignments[0].planned_hours/2,task_kind:'task',status:'todo'}))};
 const totals=['hours','days','fte'].map(unit=>resourceUnitTotals(fixtures.map(f=>resourceWorkloadInUnit(f.person,from,to,f.sources,f.assignments,f.entries,unit as 'hours'|'days'|'fte',tasks))));
 for(const value of totals){for(const key of ['capacity','plannedRecorded','assigned','actualRecorded','availability','overload'] as const)assert.notEqual(value[key],null,key);assert.equal(value.actualCoverage,7);assert.equal(value.planCoverage,7);assert.deepEqual(value.conversionReasons,[]);}
 assert.equal(totals[0].capacity,242.5);assert.equal(totals[1].capacity,35);assert.equal(totals[2].capacity,6.5);
 assert.equal(totals[2].assigned,3.25);assert.ok(Math.abs(totals[2].actualRecorded!-0.65)<1e-10);
 assert.equal(totals[0].plannedRecorded,60.625);assert.equal(totals[1].plannedRecorded,8.75);assert.equal(totals[2].plannedRecorded,1.625);
 assert.deepEqual(resourceWorkloadSeries.map(s=>s.key),['capacity','observedCapacity','planned','assigned','actual','available','overload']);
});
test('Project plans use dated leaf effort, not parents, staffing assignments, remaining or actual hours',()=>{
 const f=fixture(35,0),source:ResourceTaskPlanSource={available:true,reason:null,rows:[{id:'parent',project_id:'project',assignee_employee_id:f.person.id,start_date:from,due_date:to,planned_hours:100},{id:'leaf',parent_task_id:'parent',project_id:'project',assignee_employee_id:f.person.id,start_date:from,due_date:to,planned_hours:10,status:'done'},{id:'cancelled',project_id:'project',assignee_employee_id:f.person.id,start_date:from,due_date:to,planned_hours:50,status:'cancelled'}]};
 const value=resourceTaskPlanLoad(f.person,from,to,f.sources,source);assert.equal(value.planned,10);assert.equal(value.entries,1);
 source.rows=[source.rows[1],{...source.rows[1],id:'later',parent_task_id:null,start_date:'2027-01-01',due_date:'2027-01-31',planned_hours:null}];assert.equal(resourceTaskPlanLoad(f.person,from,to,f.sources,source).planned,10);
 source.rows=[source.rows[0]];
 source.rows=[{...source.rows[0],planned_hours:0}];assert.equal(resourceTaskPlanLoad(f.person,from,to,f.sources,source).planned,0);
 source.rows=[{...source.rows[0],planned_hours:null}];assert.equal(resourceTaskPlanLoad(f.person,from,to,f.sources,source).planned,null);
 assert.ok(resourceTaskPlanLoad(f.person,from,to,f.sources,{available:false,reason:'Access denied',rows:[]}).reason);
});
test('approved Time with an impossible conversion invalidates the total explicitly, not a silently smaller actual',()=>{
 const good=fixture(35,1),unknown=fixture(12,2,true);
 const missing={...unknown.sources,contracts:unknown.sources.contracts.map(c=>({...c,weekly_work_pattern:{days:(c.weekly_work_pattern as {days:unknown}).days}}))};
 const measured=(unit:'hours'|'fte')=>resourceUnitTotals([resourceWorkloadInUnit(good.person,from,to,good.sources,good.assignments,good.entries,unit),resourceWorkloadInUnit(unknown.person,from,to,missing,unknown.assignments,unknown.entries,unit)]);
 assert.ok(measured('hours').actualRecorded!>0);const result=measured('fte');assert.equal(result.actualRecorded,null);assert.equal(result.actualCoverage,2);assert.equal(result.conversionFailures,1);assert.match(result.conversionReasons.join(' '),/Référence temps plein/);
});
test('combined rendering keeps every load in bars and both capacities in curves; other modes preserve canonical keys',()=>{
 assert.deepEqual(resourceWorkloadSeries.map(s=>resourceSeriesMark('combined',s.key)),['line','line','bar','bar','bar','line','line']);
 for(const s of resourceWorkloadSeries){assert.equal(resourceSeriesMark('bars',s.key),'bar');assert.equal(resourceSeriesMark('lines',s.key),'line');}
});
