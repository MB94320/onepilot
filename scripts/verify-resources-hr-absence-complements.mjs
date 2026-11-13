import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {readFileSync,writeFileSync} from 'node:fs';import {join} from 'node:path';
import {project,target,sql} from './resources-hr-runtime.mjs';import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
const checks=[];let stage='setup';const pass=name=>{checks.push({name,status:'PASS'});console.log(name+'=PASS');};
const ok=r=>{assert.equal(r.error,null);return r.data;};
try{
 const f=fixtures(),w=await login('writer'),a=await login('platform'),reader=await login('reader'),ids=JSON.parse(readFileSync(join(project,'absence-workflow-proof.json'),'utf8')).ids;
 stage='immutability';const log=ok(await w.client.from('hr_absence_approvals').select('id').eq('request_id',ids.half).limit(1))[0];
 assert.ok((await w.client.from('hr_absence_approvals').update({comment:'QA denied mutation'}).eq('id',log.id)).error);pass('RH_ABSENCE_AUDIT_UPDATE_DENIED');
 assert.ok((await w.client.from('hr_absence_approvals').delete().eq('id',log.id)).error);pass('RH_ABSENCE_AUDIT_DELETE_DENIED');
 const decide=async(actor,id,action)=>{const row=ok(await a.client.from('hr_absence_requests').select('*').eq('id',id).single());return actor.client.rpc('p6one_hr_decide_absence',{p_id:id,p_expected_updated_at:row.updated_at,p_action:action,p_comment:'QA operational complementary decision'});};
 stage='historical-archive';const past=randomUUID();ok(await a.client.rpc('p6one_hr_save_absence',{p_organization_id:f.tenantA,p_id:past,p_expected_updated_at:null,p_values:{employee_id:ids.person,absence_type_id:ids.type,start_date:'2026-10-21',end_date:'2026-10-21',status:'submitted'}}));pass('RH_ABSENCE_CANONICAL_PLATFORM_APPROVAL_AUTHORITY_CREATE');
 ok(await decide(w,past,'manager_approve'));ok(await decide(a,past,'hr_approve'));ok(await decide(a,past,'archive'));
 const rows=ok(await reader.client.rpc('p6one_hr_capacity_absences',{p_organization_id:f.tenantA,p_employee_id:ids.person,p_from:'2026-10-21',p_to:'2026-10-21'}));assert.equal(rows.some(r=>r.id===past&&r.is_archived&&r.status==='approved'),true);pass('RH_ABSENCE_ARCHIVE_PRESERVES_HISTORICAL_CAPACITY_SOURCE');
 stage='self-fixture';const self=ok(await w.client.from('hr_employees').select('id,first_name,site_id').eq('organization_id',f.tenantA).eq('user_id',w.user.id).single());assert.match(self.first_name,/^QA /);
 const contract=ok(await w.client.from('hr_employee_contracts').select('*').eq('employee_id',self.id).eq('is_primary',true).single());
 const pattern={days:Object.fromEntries(['sunday','monday','tuesday','wednesday','thursday','friday','saturday'].map(name=>[name,{morningHours:1,afternoonHours:3}]))};let selfRequest;
 try{
  ok(await w.client.rpc('update_hr_employee_with_contract',{target_employee_id:self.id,changes:{employee_patch:{site_id:ids.site},contract_patch:{weekly_work_pattern:pattern}}}));
  selfRequest=randomUUID();ok(await w.client.rpc('p6one_hr_save_absence',{p_organization_id:f.tenantA,p_id:selfRequest,p_expected_updated_at:null,p_values:{employee_id:self.id,absence_type_id:ids.type,start_date:'2026-11-04',end_date:'2026-11-04',status:'submitted'}}));
  const result=await decide(w,selfRequest,'manager_approve');assert.match(result.error?.message??'',/INDEPENDENT_AUTHORITY_REQUIRED/);pass('RH_ABSENCE_SELF_APPROVAL_REJECTED_WITH_NORMAL_AUTH');
  const row=ok(await w.client.from('hr_absence_requests').select('*').eq('id',selfRequest).single());assert.equal(row.status,'submitted');assert.equal(row.manager_reviewed_at,null);pass('RH_ABSENCE_SELF_DENIAL_NO_FALSE_PROOF');
 }finally{
  if(selfRequest){const result=await decide(w,selfRequest,'cancel');assert.equal(result.error,null);}
  ok(await w.client.rpc('update_hr_employee_with_contract',{target_employee_id:self.id,changes:{employee_patch:{site_id:self.site_id},contract_patch:{weekly_work_pattern:contract.weekly_work_pattern}}}));
 }
 assert.equal(ok(await w.client.from('hr_employees').select('site_id,user_id').eq('id',self.id).single()).site_id,self.site_id);
 const after=ok(await w.client.from('hr_employee_contracts').select('*').eq('id',contract.id).single());
 const business=row=>Object.fromEntries(Object.entries(row).filter(([key])=>!['updated_at','updated_by'].includes(key)));assert.deepEqual(business(after),business(contract));pass('RH_ABSENCE_SELF_FIXTURE_BUSINESS_SOURCES_RESTORED');
 assert.equal(sql("SELECT has_table_privilege('anon','public.hr_absence_approvals','SELECT') OR has_function_privilege('anon','public.p6one_hr_capacity_absences(uuid,uuid,date,date)','EXECUTE')"),'f');pass('RH_ABSENCE_ANON_NO_DATA_OR_RPC_ACCESS');
 writeFileSync(join(project,'absence-complements-proof.json'),JSON.stringify({target,status:'PASS',checks},null,2));console.log(JSON.stringify({RH_ABSENCE_COMPLEMENTS:'PASS',checks:checks.length}));
}catch{writeFileSync(join(project,'absence-complements-proof.json'),JSON.stringify({target,status:'FAIL',stage,checks},null,2));console.error(JSON.stringify({stage,code:'RH_ABSENCE_COMPLEMENT_FAILED'}));process.exitCode=1;}
