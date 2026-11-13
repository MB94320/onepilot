import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {project,target,sql} from './resources-hr-runtime.mjs';
import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
const checks=[];let stage='setup';
const check=(name,value)=>{assert.equal(Boolean(value),true,name);checks.push({name,status:'PASS'});console.log(name+'=PASS');};
try{
 const f=fixtures(),writer=await login('writer'),reader=await login('reader'),denied=await login('adminDenied'),other=await login('outsider');
 const run=randomUUID(),projectA=randomUUID(),projectB=randomUUID(),task=randomUUID(),otherTask=randomUUID();
 // Only synthetic project shells needed to exercise the RH assignment master.
 sql(`INSERT INTO public.project_projects(id,organization_id,code,name) VALUES(${quote(projectA)},${quote(f.tenantA)},${quote('QA-RH-'+run.slice(0,8))},'QA RH staffing control'),(${quote(projectB)},${quote(f.tenantB)},${quote('QA-RH-'+run.slice(0,8))},'QA RH other tenant');
 INSERT INTO public.project_tasks(id,organization_id,project_id,code,name,start_date,due_date) VALUES(${quote(task)},${quote(f.tenantA)},${quote(projectA)},'QA-RH-TASK','QA staffing task','2026-11-01','2026-11-30'),(${quote(otherTask)},${quote(f.tenantB)},${quote(projectB)},'QA-RH-TASK','QA other task','2026-11-01','2026-11-30');`);
 const create=await writer.client.rpc('create_hr_employee_with_contract',{target_organization_id:f.tenantA,employee_first_name:'QA staffing',employee_last_name:run.slice(0,8),contract_start_date:'2026-11-01',contract_end_date:'2026-11-30',contract_weekly_hours:24,resource_payload:{request_id:randomUUID()}});
 if(create.error)throw Error('RH_STAFFING_PERSON_SETUP');const employee=create.data[0].employee_id;
 const base={id:randomUUID(),organization_id:f.tenantA,project_id:projectA,task_id:task,employee_id:employee,start_date:'2026-11-02',end_date:'2026-11-06',allocation_percent:0.5,planned_hours:12,assignment_reason:'QA isolated staffing test'};
 stage='permission';
 for(const [label,session]of[['READ_ONLY',reader],['ADMIN_DENIED',denied],['CROSS_TENANT',other]])check(`RH_ASSIGNMENT_${label}_WRITE_DENIED`,!!(await session.client.from('project_staffing_assignments').insert({...base,id:randomUUID()})).error);
 check('RH_ASSIGNMENT_BAD_PROJECT_DENIED',!!(await writer.client.from('project_staffing_assignments').insert({...base,id:randomUUID(),project_id:projectB,task_id:otherTask})).error);
 check('RH_ASSIGNMENT_BAD_TASK_DENIED',!!(await writer.client.from('project_staffing_assignments').insert({...base,id:randomUUID(),task_id:otherTask})).error);
 check('RH_ASSIGNMENT_OUTSIDE_CONTRACT_DENIED',!!(await writer.client.from('project_staffing_assignments').insert({...base,id:randomUUID(),start_date:'2026-10-20'})).error);
 const inactive=await writer.client.rpc('set_hr_employee_archived',{target_employee_id:employee,archived:true});if(inactive.error)throw Error('RH_STAFFING_ARCHIVE_SETUP');
 check('RH_ASSIGNMENT_INACTIVE_RESOURCE_DENIED',!!(await writer.client.from('project_staffing_assignments').insert({...base,id:randomUUID()})).error);
 const active=await writer.client.rpc('set_hr_employee_archived',{target_employee_id:employee,archived:false});if(active.error)throw Error('RH_STAFFING_RESTORE_SETUP');
 stage='concurrency';
 const concurrent=await Promise.all([writer.client.from('project_staffing_assignments').insert(base).select('id').single(),writer.client.from('project_staffing_assignments').insert({...base,id:randomUUID()}).select('id').single()]);
 check('RH_ASSIGNMENT_CONCURRENT_DUPLICATE_PROTECTED',concurrent.filter(r=>!r.error).length===1&&concurrent.filter(r=>!!r.error).length===1);
 const id=concurrent.find(r=>!r.error).data.id;
 const before=await writer.client.from('project_staffing_assignments').select('id,updated_at').eq('id',id).single();
 const cas=await Promise.all(['QA CAS first','QA CAS second'].map(reason=>writer.client.from('project_staffing_assignments').update({assignment_reason:reason}).eq('id',id).eq('updated_at',before.data.updated_at).select('id')));
 check('RH_ASSIGNMENT_STALE_UPDATE_PROTECTED',cas.filter(r=>!r.error&&r.data.length===1).length===1&&cas.some(r=>!r.error&&r.data.length===0));
 stage='override';
 const temporaryDeny=randomUUID();
 sql(`INSERT INTO public.canonical_access_grants(id,organization_id,user_id,module_key,permission_key,effect,scope_key,reason) VALUES(${quote(temporaryDeny)},${quote(f.tenantA)},${quote(f.accounts.writer.id)},'resources','VALIDATE','deny','tenant','QA temporary negative authority case');`);
 try{
  check('RH_OVERALLOCATION_REQUIRES_CANONICAL_VALIDATION',!!(await writer.client.from('project_staffing_assignments').insert({...base,id:randomUUID(),start_date:'2026-11-03',end_date:'2026-11-07',allocation_percent:0.75})).error);
 }finally{sql(`DELETE FROM public.canonical_access_grants WHERE id=${quote(temporaryDeny)} AND reason='QA temporary negative authority case'`);}
 check('RH_OVERALLOCATION_AUTHORIZED_REASONED_OVERRIDE',!(await writer.client.from('project_staffing_assignments').insert({...base,id:randomUUID(),start_date:'2026-11-03',end_date:'2026-11-07',allocation_percent:0.75})).error);
 stage='audit';
 const audit=await writer.client.from('project_staffing_audit_events').select('*').eq('organization_id',f.tenantA);
 check('RH_STAFFING_SERVER_AUDIT_READ',!audit.error&&audit.data.length>=3);
 check('RH_STAFFING_AUDIT_CLIENT_WRITE_DENIED',!!(await writer.client.from('project_staffing_audit_events').insert({organization_id:f.tenantA})).error);
 const otherAudit=await other.client.from('project_staffing_audit_events').select('id').eq('organization_id',f.tenantA);
 check('RH_STAFFING_AUDIT_CROSS_TENANT_DENIED',!!otherAudit.error||otherAudit.data.length===0);
 stage='time';
 const entry={id:randomUUID(),organization_id:f.tenantA,project_id:projectA,task_id:task,employee_id:employee,assignment_id:id,entry_date:'2026-11-03',hours:4,status:'draft'};
 check('RH_TIME_REAL_DRAFT_SAVE',!(await writer.client.from('project_time_entries').insert(entry)).error);
 check('RH_TIME_BAD_ASSIGNMENT_DENIED',!!(await writer.client.from('project_time_entries').insert({...entry,id:randomUUID(),project_id:projectB,task_id:otherTask})).error);
 check('RH_TIME_MANAGER_VALIDATION',!(await writer.client.from('project_time_entries').update({status:'manager_approved'}).eq('id',entry.id)).error);
 check('RH_TIME_APPROVED_VALUE_IMMUTABLE',!!(await writer.client.from('project_time_entries').update({hours:7}).eq('id',entry.id)).error);
 check('RH_TIME_HR_APPROVAL_NOT_IMPLICIT_ADMIN',!!(await writer.client.from('project_time_entries').update({status:'hr_approved'}).eq('id',entry.id)).error);
 const end=await writer.client.from('project_staffing_assignments').update({assignment_status:'completed'}).eq('id',id).select('assignment_status').single();
 check('RH_ASSIGNMENT_END_PERSISTED',!end.error&&end.data.assignment_status==='completed');
 writeFileSync(join(project,'staffing-proof.json'),JSON.stringify({target,status:'PASS',checks,projectA,projectB,task,employee},null,2));
 console.log(JSON.stringify({RH_STAFFING_INTEGRATION:'PASS',checks:checks.length}));
}catch(error){writeFileSync(join(project,'staffing-proof.json'),JSON.stringify({target,status:'FAIL',stage,checks}));console.error(JSON.stringify({stage,code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_STAFFING_CASE_FAILED'}));process.exitCode=1;}
