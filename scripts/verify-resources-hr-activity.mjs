import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {project,target} from './resources-hr-runtime.mjs';
import {fixtures,login} from './resources-hr-fixtures.mjs';
const checks=[];
const check=(name,value)=>{assert.equal(Boolean(value),true,name);checks.push({name,status:'PASS'});console.log(name+'=PASS');};
try{
 const f=fixtures(),writer=await login('writer'),outside=await login('outsider'),denied=await login('adminDenied');
 const staffing=JSON.parse(readFileSync(join(project,'staffing-proof.json'),'utf8'));
 const rows=await writer.client.from('p6one_hr_resource_activity').select('*').eq('organization_id',f.tenantA).eq('employee_id',staffing.employee);
 check('RH_ACTIVITY_READ_EXISTING_SERVER_EVENTS',!rows.error&&rows.data.length>0&&rows.data.some(r=>r.entity_type==='assignment'));
 check('RH_ACTIVITY_METADATA_ONLY',rows.data.every(r=>!('before_data' in r)&&!('after_data' in r)&&!('password' in r)));
 const leak=await outside.client.from('p6one_hr_resource_activity').select('id').eq('organization_id',f.tenantA);
 check('RH_ACTIVITY_CROSS_TENANT_DENIED',!!leak.error||leak.data.length===0);
 const anon=await fetch('http://127.0.0.1:56630/rest/v1/p6one_hr_resource_activity?select=id');
 check('RH_ACTIVITY_ANON_DENIED',anon.status===401||anon.status===403);
 const changed=await writer.client.from('p6one_hr_resource_activity').update({action:'created'}).eq('id',rows.data[0].id);
 check('RH_ACTIVITY_CLIENT_WRITE_DENIED',!!changed.error);
 const read=await denied.client.from('p6one_hr_resource_activity').select('id').eq('organization_id',f.tenantA).limit(1);
 check('RH_ACTIVITY_READ_NOT_IMPLICIT_WRITE',!read.error&&!!(await denied.client.from('p6one_hr_resource_activity').delete().eq('id',rows.data[0].id)).error);
 writeFileSync(join(project,'activity-proof.json'),JSON.stringify({target,status:'PASS',checks},null,2));
}catch{writeFileSync(join(project,'activity-proof.json'),JSON.stringify({target,status:'FAIL',checks}));console.error('RH_ACTIVITY_PROOF_FAILED');process.exitCode=1;}
