import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {readFileSync,writeFileSync} from 'node:fs';import {join} from 'node:path';
import {sql,project,target} from './resources-hr-runtime.mjs';import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
const checks=[];const check=(name,value)=>{assert.equal(Boolean(value),true,name);checks.push({name,status:'PASS'});console.log(name+'=PASS');};
try{
 const f=fixtures(),writer=await login('writer'),ui=JSON.parse(readFileSync(join(project,'staffing-link-proof.json'),'utf8')),staffing=JSON.parse(readFileSync(join(project,'staffing-proof.json'),'utf8'));
 const other=sql(`SELECT id FROM public.project_projects WHERE organization_id=${quote(f.tenantA)} AND id<>${quote(staffing.projectA)} LIMIT 1`);
 const immutable=await writer.client.from('project_staffing_needs').update({project_id:other}).eq('id',ui.need);
 check('RH_NEED_SAME_TENANT_PROJECT_ANCHOR_IMMUTABLE',immutable.error?.message==='RH_NEED_PROJECT_IMMUTABLE');
 const id=randomUUID(),assignment=randomUUID();
 const made=await writer.client.rpc('p6one_hr_save_staffing_need',{p_organization_id:f.tenantA,p_id:id,p_expected_updated_at:null,p_values:{project_id:staffing.projectA,title:'QA need/assignment concurrent control',start_date:'2026-11-23',end_date:'2026-11-27',requested_hours:1,decision_comment:'QA concurrency synthetic fixture'},p_skills:[]});
 if(made.error)throw Error('SETUP_FAILED');
 const base={id:assignment,organization_id:f.tenantA,project_id:staffing.projectA,employee_id:staffing.employee,staffing_need_id:id,start_date:'2026-11-23',end_date:'2026-11-27',planned_hours:1,allocation_percent:0.1,assignment_status:'planned',assignment_reason:'QA need/assignment concurrent control'};
 const race=await Promise.all([writer.client.from('project_staffing_needs').update({start_date:'2026-11-24'}).eq('id',id),writer.client.from('project_staffing_assignments').insert(base)]);
 check('RH_NEED_ASSIGNMENT_CONCURRENCY_ONLY_COMPATIBLE_COMMIT',race.filter(r=>!r.error).length===1&&race.filter(r=>!!r.error).length===1&&sql(`SELECT NOT EXISTS(SELECT 1 FROM public.project_staffing_assignments a JOIN public.project_staffing_needs n ON n.id=a.staffing_need_id WHERE n.id=${quote(id)} AND (a.start_date<n.start_date OR a.end_date>n.end_date))`)==='t');
 if(!race[1].error){const cancelled=await writer.client.from('project_staffing_assignments').update({assignment_status:'cancelled',assignment_reason:'QA concurrent fixture ended'}).eq('id',assignment);if(cancelled.error)throw Error('END_FAILED');}
 const end=await writer.client.from('project_staffing_needs').update({staffing_status:'closed'}).eq('id',id);if(end.error)throw Error('END_FAILED');
 const after=await writer.client.from('project_staffing_assignments').insert({...base,id:randomUUID(),start_date:'2026-11-24'});
 check('RH_CLOSED_NEED_CANNOT_RECEIVE_NEW_ACTIVE_COMMITMENT',after.error?.message==='RH_ASSIGNMENT_NEED_PERIOD_DENIED');
 writeFileSync(join(project,'need-race-proof.json'),JSON.stringify({target,status:'PASS',checks},null,2));
}catch{writeFileSync(join(project,'need-race-proof.json'),JSON.stringify({target,status:'FAIL',checks}));console.error('RH_NEED_RACE_PROOF_FAILED');process.exitCode=1;}
