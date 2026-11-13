import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceAssignedLoad,resourceCapacity,isEligibleEmployee} from '../../src/lib/projects/resourceWorkloadEngine.ts';
import {hasProjectResourceCapacity,projectResourceProjection,projectResourceMonthlyProjection} from '../../src/lib/projects/projectResourceProjection.ts';
import {readFileSync} from 'node:fs';
const pattern={days:Object.fromEntries(['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].map((day,index)=>[day,{morningHours:index<5?'3.5':'0',afternoonHours:index<5?'3.5':'0'}]))};
const calendar={id:'calendar',site_id:null,country_code:null,is_default:true,is_active:true};
const source=(id:string)=>({contracts:[{employee_id:id,status:'active',start_date:'2027-01-01',weekly_work_pattern:pattern}],absences:[],schedules:[],calendars:[calendar],holidays:[]});

test('Resource employee eligibility remains shared, never inferred from assigned hours',()=>{
 for(const employment_status of ['preboarding','probation','active','notice_period'])assert.equal(isEligibleEmployee({is_active:true,employment_status}),true);
 assert.equal(isEligibleEmployee({is_active:false,employment_status:'active'}),false);
 assert.equal(isEligibleEmployee({is_active:true,employment_status:'terminated'}),false);
});
test('canonical planned-hour allocation retains full precision across periods',()=>{
 const rows=[{employee_id:'p',project_id:'project',assignment_status:'planned',start_date:'2027-01-18',end_date:'2027-02-26',planned_hours:190}];
 let total=0;for(const [start,end] of [['2027-01-18','2027-01-24'],['2027-01-25','2027-01-31'],['2027-02-01','2027-02-07'],['2027-02-08','2027-02-14'],['2027-02-15','2027-02-21'],['2027-02-22','2027-02-26']])total+=resourceAssignedLoad({id:'p'},start,end,rows,source('p'))!;
 assert.ok(Math.abs(total-190)<1e-10);
});
test('project projection includes same-person other-project load but never invents actual or skill assessment',()=>{
 const base={projectId:'project',startDate:'2027-02-01',endDate:'2027-02-05',people:[{id:'person',name:'Synthetic QA'}],...source('person'),timeEntries:[]};
 const projected=projectResourceProjection({...base,assignments:[{employee_id:'person',project_id:'project',assignment_status:'planned',start_date:base.startDate,end_date:base.endDate,planned_hours:30},{employee_id:'person',project_id:'another',assignment_status:'active',start_date:base.startDate,end_date:base.endDate,planned_hours:10}]});
 assert.equal(projected.planned,30);assert.equal(projected.capacity,35);assert.equal(projected.overload,5);assert.equal(projected.actual,0);assert.equal(projected.available,0);assert.equal(projected.overloadedResources,1);
 assert.equal('skills' in projected,false);
 assert.throws(()=>projectResourceProjection({...base,people:[],assignments:[{employee_id:'hidden',project_id:'project',assignment_status:'planned',start_date:base.startDate,end_date:base.endDate,planned_hours:30}]}),/INCOMPLETE/);
});
test('Resource absence rules exclude telework and unapproved requests, respect half days',()=>{
 const common={employee_id:'p',status:'approved',absence_type_code:'leave',absence_type_name:'Congé',absence_category:'leave',reduces_capacity:true,start_date:'2027-02-01',end_date:'2027-02-01',start_period:'morning',end_period:'morning'};
 assert.equal(resourceCapacity({id:'p'},'2027-02-01','2027-02-05',{...source('p'),absences:[common]}).absence,3.5);
 assert.equal(resourceCapacity({id:'p'},'2027-02-01','2027-02-05',{...source('p'),absences:[{...common,status:'draft'},{...common,absence_type_code:'teletravail',reduces_capacity:false}]}).absence,0);
});
test('monthly analytics reconcile with Resource horizon and never derive capacity from assignments',()=>{
 const input={projectId:'project',startDate:'2027-01-18',endDate:'2027-02-26',people:[{id:'p',name:'Synthetic QA'}],...source('p'),timeEntries:[],assignments:[{employee_id:'p',project_id:'project',assignment_status:'planned',start_date:'2027-01-18',end_date:'2027-02-26',planned_hours:190}]};
 const total=projectResourceProjection(input),months=projectResourceMonthlyProjection(input);
 assert.equal(months.length,2);assert.ok(Math.abs(months.reduce((sum,row)=>sum+row.planned,0)-190)<1e-10);assert.equal(months.reduce((sum,row)=>sum+row.capacity,0),total.capacity);
 assert.equal(total.capacity,210);assert.equal(total.actual,0);
 const analytics=readFileSync(new URL('../../src/components/projects/ProjectAnalyticsPanel.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(analytics,/capacity\s*\*\s*1\.12|capacity_hours.*\|\|\s*planned/);
 assert.match(analytics,/assignmentPerformance\(data.resourceProjection\)/);
});
test('project projection cannot manufacture capacity from an organizational weekly total',()=>{
 assert.throws(()=>projectResourceProjection({projectId:'project',startDate:'2027-02-01',endDate:'2027-02-05',people:[{id:'p',name:'QA'}],contracts:[],absences:[],timeEntries:[],defaultWeeklyHours:35,assignments:[{employee_id:'p',project_id:'project',assignment_status:'planned',start_date:'2027-02-01',end_date:'2027-02-05',planned_hours:10}]}),/CAPACITY_UNAVAILABLE/);
});


test('chart-only workload cannot be displayed as a complete capacity register',()=>{
 const chartOnly={workloadChart:{monthly:[]},monthly:[]};
 assert.equal(hasProjectResourceCapacity({...chartOnly,capacity:35}),false);
 const complete=projectResourceProjection({projectId:'project',startDate:'2027-02-01',endDate:'2027-02-05',
  people:[{id:'p',name:'QA'}],...source('p'),assignments:[],timeEntries:[]});
 assert.equal(hasProjectResourceCapacity(complete),true);
 assert.equal(hasProjectResourceCapacity({...complete,capacity:NaN}),false);
});
