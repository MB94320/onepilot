import assert from 'node:assert/strict';import {randomUUID,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';import {join} from 'node:path';
import {sql,target,project} from './resources-hr-runtime.mjs';import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
assert.equal(target,'p6one_resources_hr_20261022');assert.equal(sql('SELECT current_database()'),target);
const path=join(project,'fte-reference-proof.json'),migration='supabase/migrations/20261024110000_p6one_resources_hr_fte_reference_integrity.sql',hash=createHash('sha256').update(readFileSync(migration)).digest('hex');
let proof=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):null;
if(proof?.status==='PASS'&&proof.migrationHash===hash){console.log('RH_FTE_REFERENCE_EXISTING_PROOF_PRESERVED');process.exit(0);}
assert.ok(!proof||proof.migrationHash===hash,'RH_FTE_TEST_DELTA_REQUIRES_FRESH_FIXTURE');
proof??={target,migrationHash:hash,status:'IN_PROGRESS',request:randomUUID(),schedule:randomUUID(),foreignSchedule:randomUUID(),checks:[]};
const save=()=>writeFileSync(path,JSON.stringify(proof,null,2));save();
const ok=result=>{if(result.error)throw Error('RH_FTE_NORMAL_OPERATION_REJECTED');return result.data;};
const check=(id,value)=>{assert.ok(value,id);proof.checks.push({id,status:'PASS'});save();console.log(id+'=PASS');};
const f=fixtures(),writer=await login('writer'),outside=await login('outsider'),reader=await login('reader');
const invariant=()=>sql("SELECT md5(jsonb_build_array((SELECT jsonb_agg(m ORDER BY id) FROM public.canonical_access_grants m),(SELECT jsonb_agg(m ORDER BY user_id,organization_id) FROM public.organization_members m),(SELECT jsonb_agg(m ORDER BY user_id) FROM public.platform_superadmins m))::text)");
const before=invariant();
const daily={monday:7.5,tuesday:7.5,wednesday:7.5,thursday:7.5,friday:7.5,saturday:0,sunday:0};
const schedule=(id,organization_id)=>({id,organization_id,code:'QA-ETP-'+id.slice(0,8),name:'QA ETP reference 37.5 h',schedule_type:'weekly_hours',weekly_hours:37.5,working_days_per_week:5,...Object.fromEntries(Object.entries(daily).map(([day,hours])=>[day+'_hours',hours]))});
for(const [session,id,organization_id]of [[writer,proof.schedule,f.tenantA],[outside,proof.foreignSchedule,f.tenantB]])if(!ok(await session.client.from('hr_work_schedules').select('id').eq('id',id)).length)ok(await session.client.from('hr_work_schedules').insert(schedule(id,organization_id)));
const reference={sourceScheduleId:proof.schedule,dailyHours:daily},pattern={days:Object.fromEntries(Object.keys(daily).map((day,i)=>[day,{morningHours:i<3?'2':'0',afternoonHours:i<3?'2':'0'}])),fullTimeReference:reference};
if(!proof.employee){
 const result=ok(await writer.client.rpc('create_hr_employee_with_contract',{target_organization_id:f.tenantA,employee_first_name:'QA ETP',employee_last_name:'Dated reference '+proof.request.slice(0,8),contract_start_date:'2026-10-01',contract_weekly_hours:12,resource_payload:{request_id:proof.request,contract:{work_schedule_id:proof.schedule,working_time_type:'part_time',activity_rate:0.32,weekly_hours:12,weekly_pattern:pattern,weekly_work_pattern:pattern}}}));
 const row=Array.isArray(result)?result[0]:result;assert.ok(row?.employee_id&&row?.contract_id);proof.employee=row.employee_id;proof.contract=row.contract_id;save();
}
const read=async()=>ok(await writer.client.from('hr_employee_contracts').select('id,organization_id,work_schedule_id,weekly_hours,activity_rate,weekly_work_pattern,updated_at,comments').eq('id',proof.contract).single());
const patch=async(contract_patch,session=writer)=>{const contract=await read();return session.client.rpc('update_hr_employee_with_contract',{target_employee_id:proof.employee,changes:{expected_contract_updated_at:contract.updated_at,contract_patch}});};
let row=await read();check('RH_FTE_EXPLICIT_PART_TIME_REFERENCE',row.weekly_hours===12&&row.activity_rate===0.32&&row.weekly_work_pattern.fullTimeReference.sourceScheduleId===proof.schedule);
for(const [id,changed]of [['RH_FTE_CONTRACT_ID_MISMATCH_REJECTED',{...reference,sourceScheduleId:randomUUID()}],['RH_FTE_FABRICATED_HOURS_REJECTED',{...reference,dailyHours:{...daily,monday:8}}]]){
 const original=await read(),result=await patch({weekly_work_pattern:{...pattern,fullTimeReference:changed}});check(id,!!result.error&&JSON.stringify(await read())===JSON.stringify(original));
}
const foreign=await patch({work_schedule_id:proof.foreignSchedule,weekly_work_pattern:{...pattern,fullTimeReference:{...reference,sourceScheduleId:proof.foreignSchedule}},weekly_pattern:{...pattern,fullTimeReference:{...reference,sourceScheduleId:proof.foreignSchedule}}});check('RH_FTE_CROSS_TENANT_REFERENCE_REJECTED',!!foreign.error);
ok(await writer.client.from('hr_work_schedules').update({monday_hours:10,weekly_hours:40}).eq('id',proof.schedule).select('id').single());
ok(await patch({comments:'QA existing snapshot preserved after reference catalogue revision'}));row=await read();check('RH_FTE_DATED_SNAPSHOT_NOT_RECALCULATED',row.weekly_work_pattern.fullTimeReference.dailyHours.monday===7.5);
const refreshed={...pattern,fullTimeReference:{...reference,dailyHours:{...daily,monday:10}}};ok(await patch({weekly_work_pattern:refreshed,weekly_pattern:refreshed}));row=await read();check('RH_FTE_EXPLICIT_REFERENCE_REFRESH_ACCEPTED',row.weekly_work_pattern.fullTimeReference.dailyHours.monday===10);
const denied=await patch({comments:'MUST_NOT_SAVE'},reader);check('RH_FTE_READ_ONLY_WRITE_REJECTED',!!denied.error&&(await read()).comments!=='MUST_NOT_SAVE');
const direct=await writer.client.rpc('p6one_hr_validate_fte_reference');check('RH_FTE_INTERNAL_FUNCTION_DIRECT_DENIED',!!direct.error);
check('RH_FTE_AUDIT_SERVER_RECORDED',Number(sql(`SELECT count(*) FROM public.hr_audit_logs WHERE entity_id IN(${quote(proof.employee)}::uuid,${quote(proof.contract)}::uuid)`))>=3);
check('RH_FTE_PERMISSIONS_UNCHANGED',invariant()===before);
proof.status='PASS';save();console.log(JSON.stringify({RH_FTE_REFERENCE_INTEGRATION:'PASS',checks:proof.checks.length}));
