import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {project,target,sql} from './resources-hr-runtime.mjs';
import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
const checks=[];const check=(name,value)=>{assert.equal(Boolean(value),true,name);checks.push({name,status:'PASS'});console.log(name+'=PASS');};
try{
 const f=fixtures(),writer=await login('writer');
 const staffing=JSON.parse(readFileSync(join(project,'staffing-proof.json'),'utf8'));
 const assignment=JSON.parse(readFileSync(join(project,'assignment-role-proof.json'),'utf8'));
 const match=JSON.parse(readFileSync(join(project,'skill-matching-proof.json'),'utf8'));
 const original=JSON.parse(sql(`SELECT row_to_json(n) FROM public.project_staffing_needs n WHERE id=${quote(match.need)}`));
 for(const field of ['task_id','work_package_id','requested_job_id','requested_function_id']){
  check('RH_NEED_'+field.toUpperCase()+'_INVALID_SCOPE_DENIED',!!(await writer.client.from('project_staffing_needs').update({[field]:randomUUID()}).eq('id',match.need)).error);
 }
 const foreignFunction=sql(`SELECT id FROM public.hr_functions WHERE organization_id=${quote(f.tenantB)} LIMIT 1`);
 check('RH_NEED_FUNCTION_CROSS_TENANT_DENIED',!!foreignFunction&&!!(await writer.client.from('project_staffing_needs').update({requested_function_id:foreignFunction}).eq('id',match.need)).error);
 const own=sql(`SELECT id FROM public.hr_employees WHERE organization_id=${quote(f.tenantA)} AND user_id=${quote(writer.user.id)} LIMIT 1`);
 const spoof=await writer.client.from('project_staffing_needs').update({requested_by_employee_id:staffing.employee,approved_by_employee_id:staffing.employee,approved_at:'2000-01-01'}).eq('id',match.need).select('requested_by_employee_id,approved_by_employee_id,approved_at').single();
 check('RH_NEED_ATTRIBUTION_IMMUTABLE',!spoof.error&&spoof.data.requested_by_employee_id===original.requested_by_employee_id&&spoof.data.approved_at===original.approved_at&&spoof.data.approved_by_employee_id===original.approved_by_employee_id);
 const before=sql(`SELECT coalesce(proposed_by_employee_id::text,'NULL') FROM public.project_staffing_assignments WHERE id=${quote(assignment.assignment)}`);
 const edited=await writer.client.from('project_staffing_assignments').update({proposed_by_employee_id:staffing.employee}).eq('id',assignment.assignment);
 check('RH_ASSIGNMENT_PROPOSER_CANNOT_BE_SPOOFED',!edited.error&&sql(`SELECT coalesce(proposed_by_employee_id::text,'NULL') FROM public.project_staffing_assignments WHERE id=${quote(assignment.assignment)}`)===before);
 const good=await writer.client.from('project_staffing_needs').update({requested_function_id:assignment.role}).eq('id',match.need).select('requested_function_id').single();
 check('RH_NEED_CANONICAL_FUNCTION_SAVE',!good.error&&good.data.requested_function_id===assignment.role&&!!own);
 check('RH_NEED_NO_NONFINITE_DEMAND',!!(await writer.client.from('project_staffing_needs').update({requested_hours:'NaN'}).eq('id',match.need)).error);
 writeFileSync(join(project,'need-boundary-proof.json'),JSON.stringify({target,status:'PASS',checks},null,2));
}catch{writeFileSync(join(project,'need-boundary-proof.json'),JSON.stringify({target,status:'FAIL',checks}));console.error('RH_NEED_BOUNDARY_PROOF_FAILED');process.exitCode=1;}
