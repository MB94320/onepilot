import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {target,project,sql} from './resources-hr-runtime.mjs';
import {fixtures,login} from './resources-hr-fixtures.mjs';

// Additive, realistic synthetic product cohort. The 140-person technical volume
// dataset and its proven IDs/names remain unchanged. No account is provisioned
// or linked, and no membership/grant/role is changed.
const file=join(project,'product-fixtures.json');
const record=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{target,status:'PREPARING',people:Array.from({length:6},()=>({request:randomUUID()})),sites:Array.from({length:5},()=>({id:randomUUID(),calendar:randomUUID()})),department:randomUUID()};
assert.equal(record.target,target);
const persist=()=>writeFileSync(file,JSON.stringify(record,null,2));
const ok=result=>{if(result.error)throw Error('RH_PRODUCT_FIXTURE_'+(/^[A-Z0-9]{5}$/.test(result.error.code)?result.error.code:'UNKNOWN'));return result.data;};
const localities=[['FR','Europe/Paris','Lyon'],['ES','Europe/Madrid','Madrid'],['GB','Europe/London','Bristol'],['US','America/New_York','Boston'],['DE','Europe/Berlin','Berlin']];
const people=[['Camille','Laurent','Responsable delivery',0,0],['Inès','Morel','Ingénieure méthodes',0,0],['Lucía','Serrano','Responsable industrialisation',1,1],['Oliver','Bennett','Architecte systèmes',2,2],['Jordan','Brooks','Ingénieur logiciel',3,3],['Lena','Vogel','Responsable qualité',4,5]];
let stage='target';
try{
 assert.equal(sql('SELECT current_database()'),target);
 if(record.status==='FIXTURE_READY'){console.log('RH_PRODUCT_FIXTURE_PRESERVED');process.exit(0);}
 const f=fixtures(),writer=await login('writer');
 const first=JSON.parse(readFileSync(join(project,'scale-fixtures.json'),'utf8')),extension=JSON.parse(readFileSync(join(project,'scale-contract-extension.json'),'utf8'));
 assert.equal(first.status,'FIXTURE_READY');assert.equal(extension.status,'FIXTURE_READY');
 const referenceIds=[...first.schedules,...extension.schedules];
 const authority=()=>sql("SELECT md5(jsonb_build_array((SELECT jsonb_agg(m ORDER BY id) FROM public.canonical_access_grants m),(SELECT jsonb_agg(m ORDER BY organization_id,user_id) FROM public.organization_members m),(SELECT jsonb_agg(m ORDER BY user_id) FROM public.platform_superadmins m))::text)");
 const before=authority();persist();stage='references';
 if(!ok(await writer.client.from('hr_departments').select('id').eq('id',record.department)).length)ok(await writer.client.from('hr_departments').insert({id:record.department,organization_id:f.tenantA,code:'DEMO-DELIVERY',name:'ASTERIA · Ingénierie & delivery',is_active:true}));
 for(let index=0;index<localities.length;index++){
  const [country_code,timezone,city]=localities[index],site=record.sites[index];
  if(!ok(await writer.client.from('hr_sites').select('id').eq('id',site.id)).length)ok(await writer.client.from('hr_sites').insert({id:site.id,organization_id:f.tenantA,code:'DEMO-'+country_code,name:'ASTERIA · '+city,country_code,timezone,is_active:true}));
  if(!ok(await writer.client.from('hr_holiday_calendars').select('id').eq('id',site.calendar)).length)ok(await writer.client.from('hr_holiday_calendars').insert({id:site.calendar,organization_id:f.tenantA,site_id:site.id,code:'DEMO-CAL-'+country_code,name:'Calendrier explicite · '+city+' (synthétique)',country_code,is_default:true,is_active:true}));
 }
 stage='normal_resource_commands';
 for(let index=0;index<people.length;index++){
  const item=record.people[index];if(item.employee)continue;
  const [firstName,lastName,job,country,reference]=people[index],scheduleId=referenceIds[reference];
  const schedule=ok(await writer.client.from('hr_work_schedules').select('id,monday_hours,tuesday_hours,wednesday_hours,thursday_hours,friday_hours,saturday_hours,sunday_hours').eq('organization_id',f.tenantA).eq('id',scheduleId).single());
  const days=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'],ratio=reference===3?0.5:1;
  const daily=Object.fromEntries(days.map(day=>[day,Number(schedule[day+'_hours'])]));
  assert.ok(Object.values(daily).every(Number.isFinite));
  const pattern={days:Object.fromEntries(days.map(day=>[day,{morningHours:daily[day]*ratio/2,afternoonHours:daily[day]*ratio/2}])),fullTimeReference:{sourceScheduleId:scheduleId,dailyHours:daily}};
  const result=ok(await writer.client.rpc('create_hr_employee_with_contract',{target_organization_id:f.tenantA,employee_first_name:firstName,employee_last_name:lastName,employee_site_id:record.sites[country].id,employee_country_code:localities[country][0],employee_birth_country_code:null,employee_experience_years:null,employee_employment_status:'active',contract_start_date:'2026-01-01',contract_end_date:'2027-12-31',contract_activity_rate:ratio,contract_working_time_type:ratio===1?'full_time':'part_time',contract_weekly_hours:Object.values(daily).reduce((a,b)=>a+b,0)*ratio,resource_payload:{request_id:item.request,employee:{department_id:record.department,job_free_text:job,comments:'Personne entièrement synthétique de démonstration produit ASTERIA ; aucun compte ni donnée personnelle réelle.',...(index?{manager_employee_id:record.people[0].employee}:{})},contract:{work_schedule_id:scheduleId,weekly_pattern:pattern,weekly_work_pattern:pattern}}}));
  const row=Array.isArray(result)?result[0]:result;assert.ok(row?.employee_id&&row?.contract_id);item.employee=row.employee_id;item.contract=row.contract_id;persist();
 }
 assert.equal(authority(),before);
 record.status='FIXTURE_READY';record.summary={resources:6,countries:5,scope:'Existing synthetic tenant A only; canonical Resource IDs; technical volume cohort preserved; no Auth/account/role/grant mutation',purpose:'Filter the registry by ASTERIA department for realistic product UX; not evidence of six real employees or statutory calendars'};persist();console.log(JSON.stringify(record.summary));
}catch(error){record.stage=stage;persist();console.error(JSON.stringify({stage,code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_PRODUCT_FIXTURE_NOT_READY'}));process.exitCode=1;}
