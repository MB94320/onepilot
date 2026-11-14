import assert from 'node:assert/strict';
import test from 'node:test';
import {staffingAssignmentCollection} from '../../src/lib/hr/staffingAssignmentCollection.ts';
import {resourceWorkforce} from '../../src/lib/hr/resourceWorkforce.ts';

const person={id:'operator',is_active:true,employment_status:'active'};
const project='second-project';
const sources={
 contracts:[{employee_id:person.id,start_date:'2026-01-01',status:'active',work_schedule_id:'default'}],
 schedules:[{id:'default',monday_hours:8,tuesday_hours:8,wednesday_hours:8,thursday_hours:8,friday_hours:8,saturday_hours:0,sunday_hours:0}],
 calendars:[{id:'calendar',site_id:null,country_code:null,is_default:true,is_active:true}],
 holidays:[],absences:[],
};
const assignment={id:'assignment',employee_id:person.id,project_id:project,start_date:'2026-11-02',end_date:'2026-11-06',assignment_status:'active',planned_hours:32,staffing_need_id:'need'};
const approved=[{employee_id:person.id,project_id:project,entry_date:'2026-11-04',hours:4,status:'manager_approved'}];

test('an engagement beyond the transport page cap still reduces remaining capacity',async()=>{
 const rows=Array.from({length:1251},(_,i)=>i===1250?assignment:{...assignment,id:String(i),employee_id:'someone-else'});
 const calls:number[]=[];
 const read=await staffingAssignmentCollection(async(from,to,withNeed)=>{
  assert.equal(withNeed,true);
  calls.push(from);
  return {data:rows.slice(from,to+1),count:rows.length,error:null};
 });
 assert.deepEqual(calls,[0,500,1000]);
 assert.equal(read.at(-1)?.staffing_need_id,'need');
 const report=resourceWorkforce(person,'2026-11-02','2026-11-06',sources,read,approved);
 assert.deepEqual([report.capacity,report.assigned,report.actual,report.mobilisable],[40,32,4,8]);
});

test('historical results restart from page zero only for a missing optional need column',async()=>{
 const missing={code:'42703',message:'column staffing_need_id does not exist'};
 const denied={code:'42501',message:'staffing_need_id denied'};
 const historical=Array.from({length:501},(_,i)=>({id:String(i)}));
 for(const error of [missing,denied]){
  const calls:[number,boolean][]=[];
  const reading=staffingAssignmentCollection(async(from,to,withNeed)=>{
   calls.push([from,withNeed]);
   if(withNeed&&from>0)return {data:null,count:null,error};
   return {data:historical.slice(from,to+1),count:historical.length,error:null};
  });
  if(error===missing){
   assert.deepEqual(await reading,historical);
   assert.deepEqual(calls,[[0,true],[500,true],[0,false],[500,false]]);
  }else{
   await assert.rejects(reading,{cause:denied});
   assert.deepEqual(calls,[[0,true],[500,true]]);
  }
 }
});

test('a transport page truncated below the requested range cannot produce a capacity total',async()=>{
 await assert.rejects(staffingAssignmentCollection(async()=>({data:[assignment],count:501,error:null})));
});
