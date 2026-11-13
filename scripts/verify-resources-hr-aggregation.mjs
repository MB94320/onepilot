import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {sql,project,target} from './resources-hr-runtime.mjs';
import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
const checks=[];const check=(name,value)=>{assert.equal(Boolean(value),true,name);checks.push({name,status:'PASS'});console.log(name+'=PASS');};
try{
 const f=fixtures(),writer=await login('writer'),outside=await login('outsider');
 const staffing=JSON.parse(readFileSync(join(project,'staffing-proof.json'),'utf8'));
 const read=await writer.client.from('project_staffing_project_overview').select('*').eq('project_id',staffing.projectA).single();
 if(read.error)throw Error('RH_AGGREGATION_READ_FAILED');
 const expected=JSON.parse(sql(`SELECT json_build_object('needs',(SELECT count(*) FROM public.project_staffing_needs WHERE project_id=${quote(staffing.projectA)} AND staffing_status IN('open','partially_staffed','staffed')),'requested',(SELECT sum(requested_hours) FROM public.project_staffing_needs WHERE project_id=${quote(staffing.projectA)} AND staffing_status IN('open','partially_staffed','staffed')),'assignments',(SELECT count(*) FROM public.project_staffing_assignments WHERE project_id=${quote(staffing.projectA)} AND assignment_status IN('planned','confirmed','active')),'assigned',(SELECT coalesce(sum(planned_hours),0) FROM public.project_staffing_assignments WHERE project_id=${quote(staffing.projectA)} AND assignment_status IN('planned','confirmed','active')))`));
 check('RH_STAFFING_NEEDS_NOT_MULTIPLIED_BY_ASSIGNMENTS',read.data.requested_hours===expected.requested&&read.data.staffing_need_count===expected.needs);
 check('RH_STAFFING_ONLY_APPLICABLE_COMMITMENTS_COUNTED',read.data.assigned_hours===expected.assigned&&read.data.assignment_count===expected.assignments);
 check('RH_STAFFING_REMAINING_EQUALS_REAL_DEMAND_MINUS_COMMITMENTS',read.data.remaining_to_staff_hours===Math.max(expected.requested-expected.assigned,0));
 const none=await outside.client.from('project_staffing_project_overview').select('requested_hours,remaining_to_staff_hours,staffing_coverage_rate').eq('project_id',staffing.projectB).single();
 check('RH_STAFFING_NO_DEMAND_NOT_FALSE_ZERO_OR_COVERAGE',!none.error&&none.data.requested_hours===null&&none.data.remaining_to_staff_hours===null&&none.data.staffing_coverage_rate===null);
 const employee=await writer.client.from('project_staffing_employee_overview').select('assigned_hours,loaded_hourly_cost,loaded_daily_cost').eq('employee_id',staffing.employee).single();
 check('RH_STAFFING_EMPLOYEE_COMMITMENTS_RECONCILE',!employee.error&&employee.data.assigned_hours===expected.assigned);
 check('RH_STAFFING_COST_UNKNOWN_NOT_ZERO',employee.data.loaded_hourly_cost===null&&employee.data.loaded_daily_cost===null);
 writeFileSync(join(project,'aggregation-proof.json'),JSON.stringify({target,status:'PASS',checks,expected},null,2));
 console.log(JSON.stringify({RH_STAFFING_AGGREGATION:'PASS',checks:checks.length}));
}catch(error){writeFileSync(join(project,'aggregation-proof.json'),JSON.stringify({target,status:'FAIL',checks}));console.error(/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_AGGREGATION_FAILED');process.exitCode=1;}
