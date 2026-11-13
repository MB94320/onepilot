import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {project,target,sql} from './resources-hr-runtime.mjs';
import {login,quote} from './resources-hr-fixtures.mjs';
try{
 const writer=await login('writer'),a=JSON.parse(readFileSync(join(project,'staffing-proof.json'),'utf8')).employee,b=JSON.parse(readFileSync(join(project,'skills-proof.json'),'utf8')).employee;
 const results=await Promise.all([[a,b],[b,a]].map(([id,manager])=>writer.client.rpc('update_hr_employee_with_contract',{target_employee_id:id,changes:{employee_patch:{manager_employee_id:manager}}})));
 assert.equal(results.filter(r=>!r.error).length,1);assert.equal(results.filter(r=>r.error).length,1);
 assert.equal(sql(`SELECT EXISTS(SELECT 1 FROM public.hr_employees a JOIN public.hr_employees b ON b.id=a.manager_employee_id AND b.manager_employee_id=a.id WHERE a.id IN(${quote(a)},${quote(b)}))`),'f');
 const checks=[{name:'RH_MANAGER_CONCURRENT_CYCLE_PREVENTED',status:'PASS'}];
 writeFileSync(join(project,'manager-concurrency-proof.json'),JSON.stringify({target,status:'PASS',checks},null,2));
 console.log('RH_MANAGER_CONCURRENT_CYCLE_PREVENTED=PASS');
}catch{writeFileSync(join(project,'manager-concurrency-proof.json'),JSON.stringify({target,status:'FAIL'}));console.error('RH_MANAGER_CONCURRENT_CYCLE_NOT_PROVEN');process.exitCode=1;}
