import assert from 'node:assert/strict';import fs from 'node:fs';import {join} from 'node:path';
import {sql,project,target} from './resources-hr-runtime.mjs';import {login,fixtures,quote} from './resources-hr-fixtures.mjs';
const seed=JSON.parse(fs.readFileSync(join(project,'employment-dates-proof.json'),'utf8')),f=fixtures(),checks=[];assert.equal(seed.status,'PASS');assert.equal(seed.target,target);
const read=()=>JSON.parse(sql(`select row_to_json(e) from public.hr_employees e where id=${quote(seed.fixtureId)}::uuid`));
const audit=()=>sql(`select count(*) from public.hr_employee_audit_history where employee_id=${quote(seed.fixtureId)}::uuid`);
try{
 const before=read();assert.equal(before.organization_id,f.tenantA);assert.match(before.first_name+' '+before.last_name,/^QA /);assert.equal(before.departure_date,'2030-12-31');
 const count=audit(),snapshot=JSON.stringify(before),{client}=await login('writer');
 if(process.argv.includes('--period-only')){
  for(const [name,patch]of [['INVALID_CALENDAR_DATE',{departure_date:'2030-02-30'}],['ARRIVAL_AFTER_RECORDED_DEPARTURE',{employee_patch:{arrival_date:'2031-01-01'}}]]){
   const result=await client.rpc('update_hr_employee_with_contract',{target_employee_id:before.id,changes:{...patch,expected_employee_updated_at:before.updated_at}});
   assert.ok(result.error);assert.equal(JSON.stringify(read()),snapshot);checks.push({name:'RH_DATE_'+name+'_REFUSED',status:'PASS'});
  }
  assert.equal(audit(),count);
  fs.writeFileSync(join(project,'employment-dates-period-proof.json'),JSON.stringify({target,status:'PASS',checks,ui:'PENDING_BROWSER'},null,2));
  console.log(JSON.stringify({target,status:'PASS',checks:checks.length,ui:'PENDING_BROWSER',mode:'period-only'}));process.exit(0);
 }

 for(const [name,patch]of [['top_null',{departure_date:null}],['top_empty',{departure_date:''}],['nested_null',{employee_patch:{departure_date:null}}],['nested_empty',{employee_patch:{departure_date:''}}]]){
  const r=await client.rpc('update_hr_employee_with_contract',{target_employee_id:before.id,changes:{...patch,expected_employee_updated_at:before.updated_at}});
  assert.ok(r.error?.message.includes('RH_EMPLOYMENT_DATE_CLEAR_REQUIRES_WORKFLOW'));assert.equal(JSON.stringify(read()),snapshot);checks.push({name:'RH_DATE_CLEAR_'+name.toUpperCase()+'_REFUSED',status:'PASS'});
 }
 assert.equal(audit(),count);checks.push({name:'RH_DATE_REFUSAL_NO_FALSE_SUCCESS_AUDIT',status:'PASS'});
 const allowed=await client.rpc('update_hr_employee_with_contract',{target_employee_id:before.id,changes:{comments:'QA intégrité période — garde serveur et date préservée',expected_employee_updated_at:before.updated_at}});assert.equal(allowed.error,null);assert.equal(read().departure_date,before.departure_date);checks.push({name:'RH_DATE_ABSENT_STILL_PRESERVES_RECORDED_BOUND',status:'PASS'});
 fs.writeFileSync(join(project,'employment-dates-boundary-proof.json'),JSON.stringify({target,status:'PASS',checks,ui:'PENDING_BROWSER',fixtureId:before.id},null,2));console.log(JSON.stringify({target,status:'PASS',checks:checks.length,ui:'PENDING_BROWSER'}));
}catch{fs.writeFileSync(join(project,'employment-dates-boundary-proof.json'),JSON.stringify({target,status:'FAIL',checks},null,2));console.error('RH_DATE_SERVER_BOUNDARY_FAILED');process.exitCode=1;}
