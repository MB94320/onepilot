import test from 'node:test';
import assert from 'node:assert/strict';
import {projectResourceMonthlyProjection,projectResourceProjection} from '../../src/lib/projects/projectResourceProjection.ts';
import {resourceCapacity,resourceContractAt,type ResourceContract} from '../../src/lib/projects/resourceWorkloadEngine.ts';
import {timeMoneySources} from '../../src/lib/hr/resourceTimeValuation.ts';

const person={id:'EMP-000014',name:'Ressource synthétique',calendar_id:'calendar'};
const calendars=[{id:'calendar',site_id:null,country_code:null,is_active:true,is_default:true}];
const days=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const pattern=(morning:number,afternoon:number)=>({days:Object.fromEntries(days.map((day,index)=>[
 day,{morningHours:index<5?morning:0,afternoonHours:index<5?afternoon:0},
]))});
const initial:ResourceContract={
 id:'initial-contract',employee_id:person.id,is_primary:true,status:'active',start_date:'2026-12-01',
 weekly_work_pattern:pattern(3.5,3.5),loaded_hourly_cost:80,cost_currency:'EUR',
};
const amendment:ResourceContract={
 ...initial,id:'amendment-contract',start_date:'2027-04-01',weekly_work_pattern:pattern(2.8,2.8),activity_rate:0.8,
};
const revised=[{...initial,end_date:'2027-03-31',is_active:false},amendment];
const timeSnapshot={
 id:'approved-entry',status:'approved',validation_manager_status:'approved',
 organization_id:'nexa',employee_id:person.id,canonical_project_id:'project',activity_date:'2027-03-31',
 production_hours:2,production_cost:160,loaded_hourly_rate:80,cost_currency:'EUR',
};

test('a dated amendment changes capacity at the effective date in RH and Project while approved time keeps its cost',t=>{
 const originalTimeZone=process.env.TZ;
 t.after(()=>{if(originalTimeZone===undefined)delete process.env.TZ;else process.env.TZ=originalTimeZone;});
 process.env.TZ='America/New_York';

 const source={contracts:revised,calendars,schedules:[],holidays:[],absences:[]};
 const before=resourceCapacity(person,'2027-03-29','2027-03-31',source);
 const after=resourceCapacity(person,'2027-04-01','2027-04-02',source);
 assert.equal(resourceContractAt(person,'2027-03-31',revised)?.id,initial.id);
 assert.equal(resourceContractAt(person,'2027-04-01',revised)?.id,amendment.id);
 assert.equal(before.capacity,21);
 assert.equal(after.capacity,11.2);

 const input={...source,projectId:'project',startDate:'2027-03-29',endDate:'2027-04-02',people:[person],
  assignments:[{employee_id:person.id,project_id:'project',assignment_status:'planned',start_date:'2027-03-29',end_date:'2027-04-02',planned_hours:35}],
  timeEntries:[{employee_id:person.id,project_id:'project',entry_date:timeSnapshot.activity_date,hours:2,status:'manager_approved'}]};
 const full=projectResourceProjection(input);
 assert.equal(full.capacity,32.2);
 assert.ok(Math.abs(full.overload-2.8)<1e-8);
 assert.equal(full.actual,2);
 const months=projectResourceMonthlyProjection(input);
 assert.deepEqual(months.map(({month,startDate,endDate,capacity,actual})=>({month,startDate,endDate,capacity,actual})),[
  {month:'2027-03',startDate:'2027-03-29',endDate:'2027-03-31',capacity:21,actual:2},
  {month:'2027-04',startDate:'2027-04-01',endDate:'2027-04-02',capacity:11.2,actual:0},
 ]);
 const [cost]=timeMoneySources([{...timeSnapshot,real_loaded_hourly_cost:999}],'production');
 assert.deepEqual({date:cost.applicable_date,amount:cost.amount_decimal,currency:cost.currency_code},
  {date:'2027-03-31',amount:'160',currency:'EUR'});
});
