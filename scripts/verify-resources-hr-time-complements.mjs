import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {sql,project,target} from './resources-hr-runtime.mjs';
import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
import {resourceTimeEntries} from '../src/lib/hr/resourceTime.ts';
const previous=process.argv.includes('--resume')&&existsSync(join(project,'time-complements-proof.json'))?JSON.parse(readFileSync(join(project,'time-complements-proof.json'),'utf8')):null;
const checks=previous?.checks??[];let stage='setup';const check=(name,value)=>{assert.equal(Boolean(value),true,name);checks.push({name,status:'PASS'});console.log(name+'=PASS');};
try{
 const f=fixtures(),writer=await login('writer'),staffing=JSON.parse(readFileSync(join(project,'staffing-proof.json'),'utf8'));
 const save=entries=>writer.client.rpc('p6one_hr_save_time_entries',{p_organization_id:f.tenantA,p_entries:entries});
 if(!checks.some(c=>c.name==='RH_TIME_NULL_BATCH_DENIED'))check('RH_TIME_NULL_BATCH_DENIED',!!(await save(null)).error);
 if(!checks.some(c=>c.name==='RH_TIME_EMPTY_BATCH_DENIED'))check('RH_TIME_EMPTY_BATCH_DENIED',!!(await save([])).error);
 if(!checks.some(c=>c.name==='RH_TIME_MISSING_VALUES_DENIED'))check('RH_TIME_MISSING_VALUES_DENIED',!!(await save([{id:randomUUID()}])).error);
 const date=sql('SELECT current_date'),next=sql("SELECT current_date+1");
 const person=await writer.client.rpc('create_hr_employee_with_contract',{target_organization_id:f.tenantA,employee_first_name:'QA Temps complément',employee_last_name:randomUUID().slice(0,8),contract_start_date:date,resource_payload:{request_id:randomUUID()}});
 if(person.error)throw Error('RH_TIME_COMPLEMENT_FIXTURE');const employee=person.data[0].employee_id;
 const current=randomUUID(),future=randomUUID(),uiEntry=randomUUID();
 const uiProject=randomUUID();
 sql(`INSERT INTO public.project_projects(id,organization_id,code,name) VALUES(${quote(uiProject)},${quote(f.tenantA)},${quote('QA-TIME-'+uiProject.slice(0,8))},'QA Temps autre projet');`);
 // Explicit synthetic input fixtures, not a fabricated user session or audit.
 sql(`INSERT INTO public.hr_time_activity_entries(id,organization_id,employee_id,canonical_project_id,activity_date,total_hours,production_hours,status,validation_manager_status) VALUES
 (${quote(current)},${quote(f.tenantA)},${quote(employee)},${quote(staffing.projectA)},${quote(date)},2,2,'submitted','submitted'),
 (${quote(future)},${quote(f.tenantA)},${quote(employee)},${quote(staffing.projectA)},${quote(next)},1,1,'submitted','submitted'),
 (${quote(uiEntry)},${quote(f.tenantA)},${quote(employee)},${quote(uiProject)},${quote(date)},0.5,0.5,'submitted','submitted');`);
 stage='approval';
 check('RH_TIME_FUTURE_ACTUAL_APPROVAL_DENIED',!!(await writer.client.from('hr_time_activity_entries').update({validation_manager_status:'approved'}).eq('id',future)).error);
 const approved=await writer.client.from('hr_time_activity_entries').update({validation_manager_status:'approved'}).eq('id',current).select('employee_id,canonical_project_id,activity_date,total_hours,validation_manager_status,manager_validated_at,manager_validated_by,status,time_entry_status').single();
 check('RH_TIME_CURRENT_INDEPENDENT_APPROVAL',!approved.error&&approved.data.manager_validated_by===writer.user.id&&approved.data.total_hours===2);
 check('RH_TIME_CANONICAL_STATES_SYNCHRONIZED',approved.data.status==='approved'&&approved.data.time_entry_status==='approved');
 const entries=resourceTimeEntries([approved.data],date);
 check('RH_TIME_CURRENT_ACTUAL_PROJECT_SOURCE_EXACT',entries.length===1&&entries[0].hours===2&&entries[0].project_id===staffing.projectA);
 check('RH_TIME_CURRENT_APPROVED_IMMUTABLE',!!(await writer.client.from('hr_time_activity_entries').update({total_hours:3,production_hours:3}).eq('id',current)).error);
 check('RH_TIME_AUDIT_CURRENT_APPROVAL',sql(`SELECT count(*)>0 FROM public.hr_audit_logs WHERE entity_type='time_activity' AND entity_id=${quote(current)} AND action='updated' AND performed_by=${quote(writer.user.id)}`)==='t');
 writeFileSync(join(project,'time-complements-proof.json'),JSON.stringify({target,status:'PASS',checks,employee,entry:current,uiEntry,date},null,2));
 console.log(JSON.stringify({RH_TIME_COMPLEMENTS:'PASS',checks:checks.length}));
}catch(error){writeFileSync(join(project,'time-complements-proof.json'),JSON.stringify({target,status:'FAIL',stage,checks}));console.error(JSON.stringify({stage,code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_TIME_COMPLEMENT_FAILED'}));process.exitCode=1;}
