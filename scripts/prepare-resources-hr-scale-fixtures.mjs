import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {project,target,sql} from './resources-hr-runtime.mjs';
import {fixtures,login} from './resources-hr-fixtures.mjs';
import {resourceCapacity,resourceFullTimeReference} from '../src/lib/projects/resourceWorkloadEngine.ts';

// Synthetic business records only: no new Auth account, key, role or entitlement.
// Persist every request ID BEFORE sending it, and resume by canonical IDs only.
const file=join(project,'scale-fixtures.json');
let receipt=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{target,status:'PREPARING',sites:Array.from({length:4},()=>({id:randomUUID(),calendar:randomUUID()})),schedules:Array.from({length:5},()=>randomUUID()),resources:Array.from({length:110},(_,index)=>({request:randomUUID(),index,assignments:[randomUUID(),randomUUID()]}))};
if(receipt.target!==target)throw Error('RH_SCALE_TARGET_MISMATCH');
const persist=()=>writeFileSync(file,JSON.stringify(receipt,null,2));persist();
const ok=result=>{if(result.error)throw Error('RH_SCALE_CANONICAL_OPERATION_FAILED_'+(/^[A-Z0-9]{5}$/.test(result.error.code)?result.error.code:'UNKNOWN'));return result.data;};
const days=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const locale=[['FR','Europe/Paris'],['ES','Europe/Madrid'],['GB','Europe/London'],['US','America/New_York']];
const profiles=[
 {key:'35H',country:0,reference:[7,7,7,7,7,0,0],actual:[7,7,7,7,7,0,0]},
 {key:'37H',country:1,reference:[7.4,7.4,7.4,7.4,7.4,0,0],actual:[7.4,7.4,7.4,7.4,7.4,0,0]},
 {key:'37.5H',country:2,reference:[7.5,7.5,7.5,7.5,7.5,0,0],actual:[7.5,7.5,7.5,7.5,7.5,0,0]},
 {key:'PART20',country:3,reference:[8,8,8,8,8,0,0],actual:[4,4,4,4,4,0,0]},
 {key:'CUSTOM28',country:3,reference:[7,7,7,0,0,0,7],actual:[7,7,7,0,0,0,7]},
];
let stage='setup';
try{
 if(receipt.status==='FIXTURE_READY'){console.log('RH_EXISTING_SCALE_FIXTURE_PRESERVED');process.exit(0);}
 assert.equal(sql('SELECT current_database()'),target);
 const f=fixtures(),writer=await login('writer');
 const authority=()=>sql("SELECT md5(jsonb_build_array((SELECT jsonb_agg(m ORDER BY id) FROM public.canonical_access_grants m),(SELECT jsonb_agg(m ORDER BY organization_id,user_id) FROM public.organization_members m),(SELECT jsonb_agg(m ORDER BY user_id) FROM public.platform_superadmins m))::text)");
 const before=authority();
 stage='explicit_reference_data';
 for(let i=0;i<locale.length;i++){
  const [country_code,timezone]=locale[i],site=receipt.sites[i];
  if(!ok(await writer.client.from('hr_sites').select('id').eq('id',site.id)).length)ok(await writer.client.from('hr_sites').insert({id:site.id,organization_id:f.tenantA,code:'QA-SCALE-'+country_code,name:'QA Scale '+country_code+' · synthetic',country_code,timezone,is_active:true}));
  if(!ok(await writer.client.from('hr_holiday_calendars').select('id').eq('id',site.calendar)).length)ok(await writer.client.from('hr_holiday_calendars').insert({id:site.calendar,organization_id:f.tenantA,site_id:site.id,code:'QA-SCALE-CAL-'+country_code,name:'QA Scale '+country_code+' · explicit pattern, no statutory holiday claim',country_code,is_default:true,is_active:true}));
 }
 for(let i=0;i<profiles.length;i++){
  const profile=profiles[i],id=receipt.schedules[i];
  if(!ok(await writer.client.from('hr_work_schedules').select('id').eq('id',id)).length)ok(await writer.client.from('hr_work_schedules').insert({id,organization_id:f.tenantA,code:'QA-SCALE-'+profile.key,name:'QA Scale reference '+profile.key,schedule_type:profile.key==='CUSTOM28'?'custom':'weekly_hours',weekly_hours:profile.reference.reduce((a,b)=>a+b,0),working_days_per_week:profile.reference.filter(n=>n>0).length,...Object.fromEntries(days.map((day,index)=>[day+'_hours',profile.reference[index]])),is_active:true,is_default:false}));
 }
 stage='normal_resource_commands';
 for(const item of receipt.resources){
  if(item.employee)continue;
  const unknown=item.index>=100,profile=profiles[item.index%profiles.length],site=receipt.sites[profile.country],country_code=locale[profile.country][0],schedule=receipt.schedules[item.index%profiles.length];
  const pattern=unknown?null:{days:Object.fromEntries(days.map((day,index)=>[day,{morningHours:String(profile.actual[index]/2),afternoonHours:String(profile.actual[index]/2)}])),fullTimeReference:{sourceScheduleId:schedule,dailyHours:Object.fromEntries(days.map((day,index)=>[day,profile.reference[index]]))}};
  const result=ok(await writer.client.rpc('create_hr_employee_with_contract',{
   target_organization_id:f.tenantA,employee_first_name:'QA SCALE '+(unknown?'UNKNOWN':profile.key),employee_last_name:'Resource '+String(item.index+1).padStart(3,'0'),employee_site_id:site.id,employee_country_code:country_code,employee_birth_country_code:null,employee_experience_years:null,employee_employment_status:'active',
   contract_start_date:'2026-01-01',contract_end_date:'2027-12-31',contract_activity_rate:profile.key==='PART20'&&!unknown?0.5:1,contract_working_time_type:profile.key==='PART20'&&!unknown?'part_time':'full_time',contract_weekly_hours:unknown?null:profile.actual.reduce((a,b)=>a+b,0),
   resource_payload:{request_id:item.request,contract:{work_schedule_id:unknown?null:schedule,weekly_pattern:pattern,weekly_work_pattern:pattern}},
  }));
  const row=Array.isArray(result)?result[0]:result;
  if(!row?.employee_id||!row?.contract_id)throw Error('RH_SCALE_CANONICAL_ID_REQUIRED');
  item.employee=row.employee_id;item.contract=row.contract_id;item.profile=unknown?'UNKNOWN':profile.key;persist();
  if((item.index+1)%20===0)console.log('RH_SCALE_CREATED='+String(item.index+1));
 }
 stage='capacity_source_reconciliation';
 const ids=receipt.resources.map(row=>row.employee);
 const [people,contracts,schedules,calendars]=await Promise.all([
  writer.client.from('hr_employees').select('id,site_id,country_code,arrival_date,departure_date').eq('organization_id',f.tenantA).in('id',ids).then(ok),
  writer.client.from('hr_employee_contracts').select('id,employee_id,work_schedule_id,status,is_primary,start_date,end_date,working_time_type,activity_rate,weekly_hours,daily_working_hours,weekly_pattern,weekly_work_pattern').eq('organization_id',f.tenantA).in('employee_id',ids).then(ok),
  writer.client.from('hr_work_schedules').select('id,monday_hours,tuesday_hours,wednesday_hours,thursday_hours,friday_hours,saturday_hours,sunday_hours').eq('organization_id',f.tenantA).in('id',receipt.schedules).then(ok),
  writer.client.from('hr_holiday_calendars').select('id,site_id,country_code,is_default,is_active,created_at').eq('organization_id',f.tenantA).in('id',receipt.sites.map(row=>row.calendar)).then(ok),
 ]);
 assert.equal(people.length,110);assert.equal(contracts.length,110);
 const sources={contracts,schedules,calendars,holidays:[],absences:[]};
 const start=performance.now();let capacity=0,fte=0,unknown=0;
 for(const person of people){const measured=resourceCapacity(person,'2026-10-19','2026-10-25',sources),reference=resourceFullTimeReference(person,'2026-10-19','2026-10-25',sources);if(measured.capacity===null){unknown++;continue;}capacity+=measured.capacity;assert.ok(reference.gross>0);fte+=measured.capacity/reference.gross;}
 assert.equal(unknown,10);assert.ok(Math.abs(capacity-3150)<1e-8);assert.ok(Math.abs(fte-90)<1e-8);
 receipt.capacity={period:'2026-10-19/2026-10-25',knownResources:100,unknownResources:10,knownHours:capacity,knownFte:fte,measurementMs:performance.now()-start,source:'Existing dated canonical Resource engine, per-person reference; unknown cohort excluded explicitly, never treated zero'};
 stage='assignments';
 const visual=JSON.parse(readFileSync(join(project,'visual-fixtures.json'),'utf8')),role=JSON.parse(readFileSync(join(project,'assignment-role-proof.json'),'utf8')).role;
 if(visual.target!==target||!role)throw Error('RH_SCALE_VISUAL_REFERENCE_REQUIRED');
 for(const item of receipt.resources.slice(0,20))for(let index=0;index<2;index++){
  const id=item.assignments[index];if(ok(await writer.client.from('project_staffing_assignments').select('id').eq('id',id)).length)continue;
  const person=people.find(p=>p.id===item.employee),measured=resourceCapacity(person,'2026-10-19','2026-11-06',sources);assert.ok(measured.capacity>0);
  ok(await writer.client.from('project_staffing_assignments').insert({id,organization_id:f.tenantA,project_id:visual.projects[index],employee_id:item.employee,function_id:role,start_date:'2026-10-19',end_date:'2026-11-06',planned_hours:measured.capacity*0.25,allocation_percent:0.25,assignment_status:'planned',assignment_reason:'QA synthetic volume fixture · quarter of the dated period capacity per canonical project'}));
 }
 assert.equal(authority(),before);
 receipt.status='FIXTURE_READY';receipt.assignmentCount=40;receipt.scope='110 synthetic resources, existing normal Auth writer, 4 explicit country/timezone sites, 5 full-time references, 20 part-time resources, 10 unknown capacities; no real identity, role, grant or frozen environment mutated';persist();
 console.log(JSON.stringify({target,status:receipt.status,resources:110,assignments:40,knownCapacityHours:receipt.capacity.knownHours,knownFte:receipt.capacity.knownFte,unknownCapacityResources:10,measurementMs:Math.round(receipt.capacity.measurementMs)}));
}catch(error){receipt.status='PREPARING';receipt.stage=stage;persist();console.error(JSON.stringify({stage,code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_SCALE_FIXTURE_NOT_READY'}));process.exitCode=1;}
