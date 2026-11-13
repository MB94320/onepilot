import assert from 'node:assert/strict';import {readFileSync,writeFileSync,existsSync} from 'node:fs';import {join} from 'node:path';
import {project,target,sql} from './resources-hr-runtime.mjs';import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
const file=join(project,'absence-projection-proof.json'),previous=process.argv.includes('--resume')&&existsSync(file)?JSON.parse(readFileSync(file,'utf8')):null,checks=previous?.checks??[];let stage='setup';
const persist=status=>writeFileSync(file,JSON.stringify({target,status,stage,checks},null,2));
const step=async(name,fn)=>{if(checks.some(c=>c.name===name))return;stage=name;await fn();checks.push({name,status:'PASS'});persist('IN_PROGRESS');console.log(name+'=PASS');};
const ok=r=>{assert.equal(r.error,null);return r.data;};
try{
 const f=fixtures(),w=await login('writer'),r=await login('reader'),other=await login('outsider'),a=await login('platform'),ids=JSON.parse(readFileSync(join(project,'absence-workflow-proof.json'),'utf8')).ids;
 const read=async()=>ok(await w.client.from('hr_absence_requests').select('*').eq('id',ids.half).single());
 const projection=(actor,extra={})=>actor.client.rpc('p6one_hr_capacity_absences',{p_organization_id:f.tenantA,p_employee_id:ids.person,p_from:'2026-11-01',p_to:'2026-11-01',...extra});
 const decide=async(actor,action)=>{const row=await read();return actor.client.rpc('p6one_hr_decide_absence',{p_id:ids.half,p_expected_updated_at:row.updated_at,p_action:action,p_comment:'QA capacity-source decision'});};
 await step('RH_CAPACITY_PRIVATE_REQUEST_RLS_RETAINED',async()=>{const result=await r.client.from('hr_absence_requests').select('reason,employee_comment').eq('id',ids.half);assert.ok(result.error||result.data.length===0);});
 await step('RH_CAPACITY_DRAFT_NOT_UNAVAILABILITY',async()=>assert.equal(ok(await projection(r)).length,0));
 await step('RH_CAPACITY_SUBMIT_STILL_NOT_APPROVED',async()=>{const row=await read();ok(await w.client.rpc('p6one_hr_save_absence',{p_organization_id:f.tenantA,p_id:ids.half,p_expected_updated_at:row.updated_at,p_values:{status:'submitted'}}));assert.equal(ok(await projection(r)).length,0);});
 await step('RH_CAPACITY_BLOCKING_HR_PENDING_NOT_CONSUMED',async()=>{ok(await decide(w,'manager_approve'));assert.equal(ok(await projection(r)).length,0);});
 await step('RH_CAPACITY_FINAL_APPROVED_PROJECTION_AVAILABLE',async()=>{ok(await decide(a,'hr_approve'));const rows=ok(await projection(r));assert.equal(rows.length,1);assert.equal(rows[0].id,ids.half);assert.equal(rows[0].reduces_capacity,true);});
 await step('RH_CAPACITY_NO_PRIVATE_ABSENCE_DATA_LEAK',async()=>{const row=ok(await projection(r))[0];assert.deepEqual(Object.keys(row).sort(),['id','organization_id','employee_id','status','reduces_capacity','is_archived','hr_review_is_blocking','start_date','end_date','start_period','end_period','absence_type_code','absence_type_name','absence_category'].sort());assert.equal(row.absence_type_code,null);assert.equal(row.absence_category,null);assert.equal(row.absence_type_name,'Indisponibilité validée');});
 await step('RH_CAPACITY_PROJECTION_CROSS_TENANT_DENIED',async()=>assert.ok((await projection(other)).error));
 await step('RH_CAPACITY_PROJECTION_FOREIGN_PERSON_DENIED',async()=>{const foreign=sql(`SELECT id FROM public.hr_employees WHERE organization_id=${quote(f.tenantB)} LIMIT 1`);assert.ok((await projection(w,{p_employee_id:foreign})).error);});
 await step('RH_CAPACITY_PROJECTION_INVALID_PERIOD_DENIED',async()=>assert.ok((await projection(w,{p_to:'2026-10-01'})).error));
 persist('PASS');console.log(JSON.stringify({RH_ABSENCE_CAPACITY_PROJECTION:'PASS',checks:checks.length}));
}catch{persist('FAIL');console.error(JSON.stringify({stage,code:'RH_ABSENCE_CAPACITY_PROJECTION_FAILED'}));process.exitCode=1;}
