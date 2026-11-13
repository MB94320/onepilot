import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {project,target,sql} from './resources-hr-runtime.mjs';
import {fixtures,login} from './resources-hr-fixtures.mjs';
import {resourceWorkloadInUnit,resourceUnitTotals} from '../src/lib/hr/resourceWorkloadUnits.ts';

// Additive cohort. The 110 previously proven resources and their receipt are
// read-only here. Normal existing fixture Auth; no account or grant mutation.
const previous=JSON.parse(readFileSync(join(project,'scale-fixtures.json'),'utf8'));
assert.equal(previous.target,target);assert.equal(previous.status,'FIXTURE_READY');
const file=join(project,'scale-contract-extension.json');
const receipt=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{target,status:'PREPARING',site:randomUUID(),calendar:randomUUID(),schedules:[randomUUID(),randomUUID(),randomUUID()],resources:Array.from({length:30},(_,index)=>({index,request:randomUUID()}))};
assert.equal(receipt.target,target);
const persist=()=>writeFileSync(file,JSON.stringify(receipt,null,2));
const ok=result=>{if(result.error)throw Error('RH_SCALE_EXTENSION_OPERATION_'+(/^[A-Z0-9]{5}$/.test(result.error.code)?result.error.code:'UNKNOWN'));return result.data;};
const days=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
let stage='target';
try{
 if(receipt.status==='FIXTURE_READY'){console.log('RH_SCALE_EXTENSION_PRESERVED');process.exit(0);}
 assert.equal(sql('SELECT current_database()'),target);persist();
 const f=fixtures(),writer=await login('writer');
 const authority=()=>sql("SELECT md5(jsonb_build_array((SELECT jsonb_agg(m ORDER BY id) FROM public.canonical_access_grants m),(SELECT jsonb_agg(m ORDER BY organization_id,user_id) FROM public.organization_members m),(SELECT jsonb_agg(m ORDER BY user_id) FROM public.platform_superadmins m))::text)");
 const before=authority();stage='explicit_germany_calendar';
 if(!ok(await writer.client.from('hr_sites').select('id').eq('id',receipt.site)).length)ok(await writer.client.from('hr_sites').insert({id:receipt.site,organization_id:f.tenantA,code:'QA-SCALE-DE',name:'QA Scale DE · synthetic',country_code:'DE',timezone:'Europe/Berlin',is_active:true}));
 if(!ok(await writer.client.from('hr_holiday_calendars').select('id').eq('id',receipt.calendar)).length)ok(await writer.client.from('hr_holiday_calendars').insert({id:receipt.calendar,organization_id:f.tenantA,site_id:receipt.site,code:'QA-SCALE-CAL-DE',name:'QA Scale DE · explicit, no statutory holiday claim',country_code:'DE',is_default:true,is_active:true}));
 stage='explicit_contract_references';
 for(let index=0;index<3;index++){
  const hours=[36,38,39][index],id=receipt.schedules[index];
  if(!ok(await writer.client.from('hr_work_schedules').select('id').eq('id',id)).length)ok(await writer.client.from('hr_work_schedules').insert({id,organization_id:f.tenantA,code:'QA-SCALE-'+hours+'H',name:'QA Scale reference '+hours+'H',schedule_type:'weekly_hours',weekly_hours:hours,working_days_per_week:5,...Object.fromEntries(days.map((day,i)=>[day+'_hours',i<5?hours/5:0])),is_active:true,is_default:false}));
 }
 stage='normal_resource_commands';
 for(const item of receipt.resources){
  if(item.employee)continue;
  const profile=item.index%3,hours=[36,38,39][profile],schedule=receipt.schedules[profile];
  const daily=days.map((_,i)=>i<5?hours/5:0),pattern={days:Object.fromEntries(days.map((day,i)=>[day,{morningHours:String(daily[i]/2),afternoonHours:String(daily[i]/2)}])),fullTimeReference:{sourceScheduleId:schedule,dailyHours:Object.fromEntries(days.map((day,i)=>[day,daily[i]]))}};
  const result=ok(await writer.client.rpc('create_hr_employee_with_contract',{target_organization_id:f.tenantA,employee_first_name:'QA SCALE '+hours+'H',employee_last_name:'DE Resource '+String(item.index+1).padStart(3,'0'),employee_site_id:receipt.site,employee_country_code:'DE',employee_birth_country_code:null,employee_experience_years:null,employee_employment_status:'active',contract_start_date:'2026-01-01',contract_end_date:'2027-12-31',contract_activity_rate:1,contract_working_time_type:'full_time',contract_weekly_hours:hours,resource_payload:{request_id:item.request,contract:{work_schedule_id:schedule,weekly_pattern:pattern,weekly_work_pattern:pattern}}}));
  const row=Array.isArray(result)?result[0]:result;if(!row?.employee_id||!row?.contract_id)throw Error('RH_CANONICAL_ID_REQUIRED');
  item.employee=row.employee_id;item.contract=row.contract_id;item.profile=hours+'H';persist();
 }
 stage='mixed_unit_reconciliation';
 const ids=[...previous.resources,...receipt.resources].map(row=>row.employee),schedules=[...previous.schedules,...receipt.schedules],calendars=[...previous.sites.map(row=>row.calendar),receipt.calendar];
 const [people,contracts,refs,cals,assignments]=await Promise.all([
  writer.client.from('hr_employees').select('id,site_id,country_code,arrival_date,departure_date').in('id',ids).then(ok),
  writer.client.from('hr_employee_contracts').select('id,employee_id,work_schedule_id,status,is_primary,start_date,end_date,working_time_type,activity_rate,weekly_hours,daily_working_hours,weekly_pattern,weekly_work_pattern').in('employee_id',ids).then(ok),
  writer.client.from('hr_work_schedules').select('id,monday_hours,tuesday_hours,wednesday_hours,thursday_hours,friday_hours,saturday_hours,sunday_hours').in('id',schedules).then(ok),
  writer.client.from('hr_holiday_calendars').select('id,site_id,country_code,is_default,is_active,created_at').in('id',calendars).then(ok),
  writer.client.from('project_staffing_assignments').select('employee_id,project_id,assignment_status,start_date,end_date,planned_hours').in('employee_id',ids).then(ok),
 ]);
 // No synthetic approved Time is inserted directly. Its independently approved
 // workflow remains in the existing visual fixtures and is not replayed here.
 assert.equal(people.length,140);assert.equal(contracts.length,140);
 const sources={contracts,schedules:refs,calendars:cals,holidays:[],absences:[]};
 const knownIds=new Set([...previous.resources.filter(row=>row.profile!=='UNKNOWN'),...receipt.resources].map(row=>row.employee));
 const known=people.filter(row=>knownIds.has(row.id));
 const totals=Object.fromEntries(['hours','days','fte'].map(unit=>[unit,resourceUnitTotals(known.map(person=>resourceWorkloadInUnit(person,'2026-10-19','2026-10-25',sources,assignments,[],unit)))]));
 assert.ok(Math.abs(totals.hours.capacity-4280)<1e-7);assert.equal(totals.fte.capacity,120);assert.equal(totals.days.capacity,630);
 for(const result of Object.values(totals)){assert.equal(result.conversionFailures,0);assert.notEqual(result.assigned,null);assert.notEqual(result.availability,null);assert.equal(result.actualRecorded,null);}
 assert.equal(authority(),before);
 receipt.status='FIXTURE_READY';receipt.summary={resources:140,known:130,unknown:10,countries:['FR','ES','GB','US','DE'],weeklyHours:totals.hours.capacity,weeklyDays:totals.days.capacity,weeklyFte:totals.fte.capacity,period:'2026-10-19/2026-10-25',preservedOriginalResources:110,added:30,approvedTime:'Existing independently approved Time fixtures preserved; not invented in the scale cohort'};persist();console.log(JSON.stringify(receipt.summary));
}catch(error){receipt.stage=stage;persist();console.error(JSON.stringify({stage,code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_SCALE_EXTENSION_NOT_READY'}));process.exitCode=1;}
