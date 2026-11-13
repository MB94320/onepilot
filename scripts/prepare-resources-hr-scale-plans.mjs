import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {existsSync,readFileSync,writeFileSync} from 'node:fs';import {join} from 'node:path';
import {project,target,sql} from './resources-hr-runtime.mjs';import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
import {resourceWorkloadInUnit,resourceUnitTotals} from '../src/lib/hr/resourceWorkloadUnits.ts';import {resourceTimeEntries} from '../src/lib/hr/resourceTime.ts';
const base=JSON.parse(readFileSync(join(project,'scale-fixtures.json'),'utf8')),extension=JSON.parse(readFileSync(join(project,'scale-contract-extension.json'),'utf8')),visual=JSON.parse(readFileSync(join(project,'visual-fixtures.json'),'utf8'));
for(const receipt of [base,extension,visual])assert.equal(receipt.target,target);
const file=join(project,'scale-plans-proof.json'),receipt=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{target,status:'PREPARING',plans:[{id:randomUUID(),person:base.resources[0].employee,hours:6},{id:randomUUID(),person:base.resources[3].employee,hours:4},{id:randomUUID(),person:extension.resources[0].employee,hours:9}]};
assert.equal(receipt.target,target);const persist=()=>writeFileSync(file,JSON.stringify(receipt,null,2));
const ok=(result,label)=>{if(result.error)throw Error('RH_SCALE_PLAN_READ_'+label+'_'+result.status+'_'+(/^[A-Z0-9]{5}$|^PGRST\d{3}$/.test(result.error.code)?result.error.code:'NETWORK_OR_PROVIDER'));return result.data;};
let stage='seed';
try{
 if(receipt.status==='PASS'){console.log('RH_SCALE_PLAN_PROOF_PRESERVED');process.exit(0);}
 assert.equal(sql('SELECT current_database()'),target);persist();
 for(const plan of receipt.plans)if(sql(`SELECT count(*) FROM public.project_tasks WHERE id=${quote(plan.id)}`)==='0')sql(`INSERT INTO public.project_tasks(id,organization_id,project_id,code,name,task_type,task_kind,status,priority,start_date,due_date,planned_hours,assignee_employee_id) VALUES(${quote(plan.id)},${quote(fixtures().tenantA)},${quote(visual.projects[0])},${quote('QA-VOL-'+plan.id.slice(0,8))},'QA synthetic dated planned effort','delivery','task','todo','normal','2026-10-19','2026-10-25',${plan.hours},${quote(plan.person)});`);
 stage='normal_auth_projection';const writer=await login('writer'),f=fixtures(),ids=[...base.resources,...extension.resources].filter(p=>p.profile!=='UNKNOWN').map(p=>p.employee);
 const [people,contracts,schedules,calendars,assignments,tasks,time]=await Promise.all([
  writer.client.from('hr_employees').select('id,site_id,country_code,arrival_date,departure_date').in('id',ids).then(r=>ok(r,'PEOPLE')),
  writer.client.from('hr_employee_contracts').select('id,employee_id,work_schedule_id,status,is_primary,start_date,end_date,working_time_type,activity_rate,weekly_hours,daily_working_hours,weekly_pattern,weekly_work_pattern').in('employee_id',ids).then(r=>ok(r,'CONTRACTS')),
  writer.client.from('hr_work_schedules').select('id,monday_hours,tuesday_hours,wednesday_hours,thursday_hours,friday_hours,saturday_hours,sunday_hours').eq('organization_id',f.tenantA).then(r=>ok(r,'SCHEDULES')),
  writer.client.from('hr_holiday_calendars').select('id,site_id,country_code,is_default,is_active,created_at').eq('organization_id',f.tenantA).then(r=>ok(r,'CALENDARS')),
  writer.client.from('project_staffing_assignments').select('employee_id,project_id,assignment_status,start_date,end_date,planned_hours').in('employee_id',ids).then(r=>ok(r,'ASSIGNMENTS')),
  writer.client.from('project_tasks').select('id,project_id,parent_task_id,task_kind,status,archived_at,assignee_employee_id,start_date,due_date,planned_hours').eq('organization_id',f.tenantA).then(r=>ok(r,'TASKS')),
  writer.client.from('hr_time_activity_entries').select('employee_id,canonical_project_id,activity_date,total_hours,validation_manager_status,manager_validated_at,archived_at').in('employee_id',ids).then(r=>ok(r,'TIME')),
 ]);
 assert.equal(people.length,130);const sources={contracts,schedules,calendars,holidays:[],absences:[]},actual=resourceTimeEntries(time),taskSource={available:true,rows:tasks,reason:null};
 const started=performance.now(),totals=Object.fromEntries(['hours','days','fte'].map(unit=>[unit,resourceUnitTotals(people.map(person=>resourceWorkloadInUnit(person,'2026-10-19','2026-10-25',sources,assignments,actual,unit,taskSource)))]));
 stage='aggregate_reconciliation';receipt.observed={capacity:totals.hours.capacity,planned:totals.hours.plannedRecorded,assigned:totals.hours.assigned,actual:totals.hours.actualRecorded,overload:totals.hours.overload,fte:totals.fte.capacity,days:totals.days.capacity};persist();
 const near=(actual,expected)=>assert.ok(actual!==null&&Math.abs(actual-expected)<1e-7);
 // Eight old 37.5h assignment amounts were persisted as 28.13 (the column's
 // two-decimal precision), not 28.125. Keep their real dated distribution.
 // Never round it away or rewrite a fixture to manufacture a round total.
 near(totals.hours.capacity,4280);near(totals.hours.assigned,369.0133333333333);near(totals.hours.plannedRecorded,19);near(totals.hours.actualRecorded,18);near(totals.hours.overload,18);near(totals.fte.capacity,120);near(totals.days.capacity,630);
 for(const result of Object.values(totals)){for(const key of ['capacity','plannedRecorded','assigned','actualRecorded','availability','overload'])assert.notEqual(result[key],null,key);assert.equal(result.planCoverage,3);assert.equal(result.actualCoverage,6);assert.equal(result.conversionFailures,0);}
 receipt.status='PASS';receipt.summary={scope:'130 explicit-capacity synthetic resources; 10 unknown resources remain separately visible',period:'2026-10-19/2026-10-25',source:'Project task leaf planned effort, canonical assignments, independently approved canonical Time; per-person dated conversion before aggregation',hours:totals.hours,days:totals.days,fte:totals.fte,measurementMs:Math.round(performance.now()-started)};persist();console.log(JSON.stringify({RH_VOLUME_FIVE_SERIES_INVARIANCE:'PASS',plannedHours:19,assignedHours:totals.hours.assigned,actualHours:18,capacityHours:4280,overloadHours:18,knownResources:130,measurementMs:receipt.summary.measurementMs}));
}catch(error){receipt.stage=stage;persist();console.error(JSON.stringify({stage,code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_SCALE_PLAN_NOT_READY'}));process.exitCode=1;}
