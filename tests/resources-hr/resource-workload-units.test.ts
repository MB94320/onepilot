import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceWorkloadInUnit,resourceUnitTotals} from '../../src/lib/hr/resourceWorkloadUnits.ts';
import {resourceWeekReference,resourceWeekDays} from '../../src/lib/hr/resourceWeekReference.ts';
import {resourcePatternForSave} from '../../src/lib/hr/resourceContracts.ts';
import type {ResourceSources,ResourceAssignment,ResourceTimeEntry} from '../../src/lib/projects/resourceWorkloadEngine.ts';
const from='2026-10-19',to='2026-10-23',referenceId='aaaaaaaa-0000-4000-8000-000000000001';
const pattern=(values:number[])=>({days:Object.fromEntries(resourceWeekDays.map((day,i)=>[day,{morningHours:String(values[i]/2),afternoonHours:String(values[i]/2)}]))});
const person={id:'person',site_id:'site'},calendar={id:'calendar',site_id:'site',country_code:'ZZ',is_default:false,is_active:true};
type MutableSources={-readonly [K in keyof ResourceSources]:ResourceSources[K]};
const source=(values=[7.5,7.5,7.5,7.5,7.5,0,0]):MutableSources=>({contracts:[{id:'contract',employee_id:person.id,status:'active',is_primary:true,start_date:'2026-10-01',end_date:'2026-12-31',working_time_type:'full_time',activity_rate:1,weekly_hours:values.reduce((a,b)=>a+b,0),weekly_work_pattern:pattern(values)}],calendars:[calendar],schedules:[],holidays:[],absences:[]});
const booking=(employee_id='person',hours=15):ResourceAssignment=>({employee_id,project_id:'project',assignment_status:'active',start_date:from,end_date:to,planned_hours:hours});
const time=(employee_id='person',hours=7.5,date=from):ResourceTimeEntry=>({employee_id,project_id:'project',entry_date:date,hours,status:'manager_approved'});
test('FTE converts each distinct contractual reference before aggregation, never all hours by one divisor',()=>{
 const first=resourceWorkloadInUnit(person,from,to,source(),[booking()],[time()],'fte');
 assert.equal(first.capacity,1);assert.equal(first.assigned,0.4);assert.equal(first.actual,0.2);assert.equal(first.referenceHours,37.5);
 const other={...person,id:'other'},otherSource=source([10,10,10,10,0,0,0]);otherSource.contracts=otherSource.contracts.map(row=>({...row,employee_id:other.id}));
 const second=resourceWorkloadInUnit(other,from,to,otherSource,[booking(other.id,20)],[time(other.id,10)],'fte');
 const totals=resourceUnitTotals([first,second]);assert.equal(totals.capacity,2);assert.equal(totals.assigned,0.9);assert.equal(totals.actual,0.45);
});
test('part-time reference snapshot is explicit, stable and not multiplied by activity_rate twice',()=>{
 const schedule={id:referenceId,schedule_type:'weekly_hours',monday_hours:7.5,tuesday_hours:7.5,wednesday_hours:7.5,thursday_hours:7.5,friday_hours:7.5,saturday_hours:0,sunday_hours:0};
 const reference=resourceWeekReference(schedule)!;schedule.monday_hours=10;assert.equal(reference.dailyHours.monday,7.5);
 const actual=pattern([4,4,4,0,0,0,0]),s=source([4,4,4,0,0,0,0]);s.contracts=s.contracts.map(row=>({...row,working_time_type:'part_time',activity_rate:0.32,work_schedule_id:referenceId,weekly_work_pattern:{...actual,fullTimeReference:reference}}));
 const result=resourceWorkloadInUnit(person,from,to,s,[booking('person',6)],[time('person',3)],'fte');
 assert.equal(result.capacity,0.32);assert.equal(result.assigned,0.16);assert.equal(result.actual,0.08);
 const saved=resourcePatternForSave({...actual,fullTimeReference:reference});assert.deepEqual(saved?.fullTimeReference,reference);
 assert.equal(resourceWeekReference({...schedule,schedule_type:'part_time'}),null);
});
test('approved absence reduces FTE numerator, calendar exceptions also affect the full-time denominator',()=>{
 const s=source();s.absences=[{employee_id:'person',status:'approved',absence_type_code:null,absence_type_name:null,absence_category:null,reduces_capacity:true,start_date:from,end_date:from,start_period:'morning',end_period:'morning'}];
 const result=resourceWorkloadInUnit(person,from,to,s,[],[],'fte');assert.equal(result.capacity,0.9);assert.equal(result.actual,null);assert.equal(result.referenceHours,37.5);
 s.holidays=[{calendar_id:calendar.id,holiday_date:'2026-10-23',is_working_day:false,hours_override:null}];
 const shorter=resourceWorkloadInUnit(person,from,to,s,[],[],'fte');assert.equal(shorter.referenceHours,30);assert.equal(shorter.capacity,26.25/30);
});
test('equivalent days use each actual day duration and the canonical assignment distribution',()=>{
 const s=source([4,8,0,0,0,0,0]);s.absences=[{employee_id:'person',status:'approved',absence_type_code:null,absence_type_name:null,absence_category:null,reduces_capacity:true,start_date:from,end_date:from,start_period:'morning',end_period:'morning'}];
 const result=resourceWorkloadInUnit(person,from,to,s,[booking('person',6)],[time('person',2),time('person',2,'2026-10-20')],'days');
 assert.equal(result.gross,2);assert.equal(result.capacity,1.5);assert.equal(result.assigned,1);assert.equal(result.actual,0.75);assert.equal(result.availability,0.5);
});
test('each effective contract supplies its reference, without applying the latest week retroactively',()=>{
 const s=source();s.contracts=[{...s.contracts[0],end_date:'2026-10-20'},{...s.contracts[0],id:'second',start_date:'2026-10-21',weekly_hours:40,weekly_work_pattern:pattern([8,8,8,8,8,0,0])}];
 const result=resourceWorkloadInUnit(person,from,to,s,[booking('person',19.5)],[],'fte');assert.equal(result.referenceHours,39);assert.equal(result.capacity,1);assert.equal(result.assigned,0.5);
});
test('a partial availability window never becomes one full-window FTE by shrinking its denominator',()=>{
 const personArriving={...person,arrival_date:'2026-10-21'},s=source();
 const known=resourceWorkloadInUnit(personArriving,from,to,s,[],[],'fte');assert.equal(known.referenceHours,37.5);assert.equal(known.capacity,0.6);
 s.contracts=s.contracts.map(row=>({...row,start_date:'2026-10-21'}));
 const missing=resourceWorkloadInUnit(personArriving,from,to,s,[],[],'fte');assert.equal(missing.referenceHours,null);assert.equal(missing.capacity,null);assert.ok(missing.conversionReason);
 assert.equal(resourceWorkloadInUnit(personArriving,from,to,s,[],[],'hours').capacity,22.5);
});
test('missing, invalid and foreign reference stay unknown; hours and empty actual truth remain unchanged',()=>{
 const s=source([4,4,4,0,0,0,0]);s.contracts=s.contracts.map(row=>({...row,working_time_type:'part_time',activity_rate:0.32}));
 assert.equal(resourceWorkloadInUnit(person,from,to,s,[],[],'hours').capacity,12);assert.equal(resourceWorkloadInUnit(person,from,to,s,[],[],'fte').capacity,null);
 s.contracts=s.contracts.map(row=>({...row,work_schedule_id:referenceId,weekly_work_pattern:{...pattern([4,4,4,0,0,0,0]),fullTimeReference:{sourceScheduleId:'foreign',dailyHours:{monday:8}}}}));
 assert.equal(resourceWorkloadInUnit(person,from,to,s,[],[],'fte').capacity,null);
 assert.equal(resourceUnitTotals([]).capacity,null);assert.equal(resourceUnitTotals([]).actualRecorded,null);
 assert.equal(resourceWeekReference({id:referenceId}),null);
});
