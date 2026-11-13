import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {project,target,sql} from './resources-hr-runtime.mjs';
import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
const checks=[];const check=(name,value)=>{assert.equal(Boolean(value),true,name);checks.push({name,status:'PASS'});console.log(name+'=PASS');};
try{
 const f=fixtures(),writer=await login('writer'),staffing=JSON.parse(readFileSync(join(project,'staffing-proof.json'),'utf8'));
 const before=sql(`SELECT coalesce(user_id::text,'NULL') FROM public.hr_employees WHERE id=${quote(staffing.employee)}`);
 const denied=await writer.client.from('hr_employees').update({user_id:f.accounts.reader.id}).eq('id',staffing.employee);
 check('RH_WRITE_CANNOT_REBIND_SAME_TENANT_ACCOUNT',denied.error?.code==='42501'&&denied.error.message==='RH_ACCOUNT_LINK_ADMIN_CHANNEL_REQUIRED'&&sql(`SELECT coalesce(user_id::text,'NULL') FROM public.hr_employees WHERE id=${quote(staffing.employee)}`)===before);
 const command=await writer.client.rpc('update_hr_employee_with_contract',{target_employee_id:staffing.employee,changes:{employee_patch:{user_id:f.accounts.reader.id}}});
 check('RH_RESOURCE_RPC_CANNOT_PROXY_ACCOUNT_BINDING',!!command.error&&sql(`SELECT coalesce(user_id::text,'NULL') FROM public.hr_employees WHERE id=${quote(staffing.employee)}`)===before);
 const own=sql(`SELECT id FROM public.hr_employees WHERE organization_id=${quote(f.tenantA)} AND user_id=${quote(writer.user.id)} LIMIT 1`);
 const updated=await writer.client.rpc('update_hr_employee_with_contract',{target_employee_id:own,changes:{employee_patch:{comments:'QA account boundary unrelated HR update '+randomUUID().slice(0,8)}}});
 check('RH_LINKED_RESOURCE_NORMAL_UPDATE_PRESERVED',!updated.error&&sql(`SELECT user_id=${quote(writer.user.id)} FROM public.hr_employees WHERE id=${quote(own)}`)==='t');
 writeFileSync(join(project,'account-boundary-proof.json'),JSON.stringify({target,status:'PASS',checks,adminCompatibility:'STATIC_EXISTING_PRODUCT_COMMAND_SECURITY_DEFINER_POSTGRES_UNCHANGED'},null,2));
 console.log(JSON.stringify({RH_ACCOUNT_BOUNDARY:'PASS',checks:checks.length}));
}catch(error){writeFileSync(join(project,'account-boundary-proof.json'),JSON.stringify({target,status:'FAIL',checks}));console.error(/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_ACCOUNT_BOUNDARY_FAILED');process.exitCode=1;}
