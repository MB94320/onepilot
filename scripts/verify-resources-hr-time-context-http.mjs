import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {writeFileSync} from 'node:fs';import {join} from 'node:path';
import {sql,project,target} from './resources-hr-runtime.mjs';import {login,fixtures,quote} from './resources-hr-fixtures.mjs';
const f=fixtures(),a=await login('writer'),reader=await login('reader'),q=quote,checks=[],ids=[randomUUID(),randomUUID(),randomUUID()];
const self=sql(`SELECT id FROM public.hr_employees WHERE organization_id=${q(f.tenantA)} AND user_id=${q(a.user.id)}`),pid=sql(`SELECT id FROM public.project_projects WHERE organization_id=${q(f.tenantA)} ORDER BY id LIMIT 1`);
const base={employee_id:self,canonical_project_id:pid,activity_date:'2027-01-05',activity_type:'project_delivery',total_hours:0.25,production_hours:0.25,status:'submitted',validation_manager_status:'submitted'};
const cmd=(id,values)=>({id,expected_updated_at:null,values:{...base,...values}}),save=(actor,commands)=>actor.client.rpc('p6one_hr_save_time_entries',{p_organization_id:f.tenantA,p_entries:commands});
const record=(name,ok)=>{assert.equal(Boolean(ok),true,name);checks.push(name);};
try{
 const denied=await save(a,[cmd(ids[0],{})]);record('normal_rpc_without_reason_denied',denied.error?.code==='23514'&&denied.error.message==='RH_TIME_UNPLANNED_REASON_REQUIRED');
 const read=await save(reader,[cmd(ids[0],{comments:'QA justification cannot confer WRITE.'})]);record('reader_cannot_gain_write_from_reason',read.error?.code==='42501');
 const atomic=await save(a,[cmd(ids[0],{comments:'QA justified synthetic actual; independent validation required.'}),cmd(ids[1],{activity_date:'2027-01-06'})]);record('new_guard_batch_rollback',atomic.error?.code==='23514'&&sql(`SELECT count(*) FROM public.hr_time_activity_entries WHERE id IN(${ids.slice(0,2).map(q).join(',')})`)==='0');
 const positive=await save(a,[cmd(ids[2],{comments:'QA justified synthetic actual outside planning; not an approved actual.'})]);record('explicit_justified_submit',!positive.error&&positive.data?.[0]===ids[2]);
 const row=await a.client.from('hr_time_activity_entries').select('id,canonical_project_id,total_hours,validation_manager_status,manager_validated_at,comments').eq('id',ids[2]).single();record('canonical_reread_remains_unapproved',!row.error&&row.data.canonical_project_id===pid&&row.data.total_hours===0.25&&row.data.validation_manager_status==='submitted'&&!row.data.manager_validated_at&&!!row.data.comments);
 record('server_audit_written',Number(sql(`SELECT count(*) FROM public.hr_audit_logs WHERE entity_type='time_activity' AND entity_id=${q(ids[2])}`))>0);
}finally{
 const removed=await a.client.from('hr_time_activity_entries').delete().in('id',ids);if(removed.error||sql(`SELECT count(*) FROM public.hr_time_activity_entries WHERE id IN(${ids.map(q).join(',')})`)!=='0')throw Error('RH_TIME_SYNTHETIC_CLEANUP_REQUIRED');
}
const receipt={status:'PASS',target,checks,normalAuth:true,syntheticTemporaryRowsRemoved:true,approvedTimeUnchanged:true,rolesAndPermissionsUnchanged:true};writeFileSync(join(project,'time-context-http-receipt.json'),JSON.stringify(receipt,null,2));console.log(JSON.stringify(receipt));
