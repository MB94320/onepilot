import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {sql,target,project} from './resources-hr-runtime.mjs';
import {fixtures,login} from './resources-hr-fixtures.mjs';
const receipt=join(project,'cost-currency-proof.json'),fixturePath=join(project,'cost-currency-self-fixture.json');
const previous=existsSync(receipt)?JSON.parse(readFileSync(receipt,'utf8')):null;
const checks=previous?.checks??[];let stage='target';const restorations=[];
const passed=name=>checks.some(row=>row.name===name&&row.status==='PASS');
const check=(name,value)=>{if(passed(name))return;assert.equal(Boolean(value),true,name);checks.push({name,status:'PASS'});console.log(name+'=PASS');};
const safeFailure=(error,fallback)=>/^RH_[A-Z_]+$/.test(error?.message??'')?error.message:fallback;
const fields=['cost_currency','compensation_mode','annual_gross_salary','employer_charge_rate','employer_charge_profile_id','external_daily_rate','external_hourly_rate','external_overhead_rate'];
let saved,writer,f;
try{
 if(sql('SELECT current_database()')!==target)throw Error('RH_TARGET_MISMATCH');
 f=fixtures();writer=await login('writer');const reader=await login('reader');
 saved=existsSync(fixturePath)?JSON.parse(readFileSync(fixturePath,'utf8')):null;
 if(saved&&saved.target!==target)throw Error('RH_CURRENCY_FIXTURE_TARGET_MISMATCH');
 if(saved?.completed)throw Error('RH_CURRENCY_PROOF_ALREADY_ACQUIRED_NO_REPLAY');
 const own=await writer.client.from('hr_employees').select('id').eq('organization_id',f.tenantA).eq('user_id',writer.user.id).single();
 if(own.error)throw Error('RH_EXISTING_SELF_REFERENCE_UNAVAILABLE');
 const date='2026-10-07';
 const applicable=async(employee,date)=>{const result=await writer.client.from('hr_employee_contracts').select('*').eq('organization_id',f.tenantA).eq('employee_id',employee).in('status',['active','signed','current','confirmed']).lte('start_date',date).or(`end_date.is.null,end_date.gte.${date}`);if(result.error)throw Error('RH_CURRENCY_CONTRACT_READ_DENIED');const primary=result.data.filter(row=>row.is_primary);const rows=primary.length?primary:result.data;if(rows.length!==1)throw Error('RH_CURRENCY_UNAMBIGUOUS_CONTRACT_REQUIRED');return rows[0];};
 const ownContract=await applicable(own.data.id,date);
 if(!saved){saved={target,employee:own.data.id,contract:ownContract.id,rows:{},before:{}};}
 if(saved.employee!==own.data.id||saved.contract!==ownContract.id)throw Error('RH_CURRENCY_SELF_FIXTURE_DRIFT');
 const remember=()=>writeFileSync(fixturePath,JSON.stringify(saved),{mode:0o600});
 const patch=async(employee,body)=>{const result=await writer.client.rpc('update_hr_employee_with_contract',{target_employee_id:employee,changes:{contract_patch:body}});if(result.error)throw Error(safeFailure(result.error,'RH_CURRENCY_CONTRACT_PATCH_NOT_CONFIRMED'));};
 const protect=async(employee,contract)=>{if(!saved.before[contract.id]){saved.before[contract.id]={employee,values:Object.fromEntries(fields.map(key=>[key,contract[key]??null]))};remember();}if(!restorations.some(row=>row.contract===contract.id))restorations.push({contract:contract.id,...saved.before[contract.id]});};
 await protect(saved.employee,ownContract);
 await patch(saved.employee,{compensation_mode:'hourly_rate',external_hourly_rate:25,external_overhead_rate:0,cost_currency:'EUR'});
 const read=async id=>{const result=await writer.client.from('hr_time_activity_entries').select('*').eq('organization_id',f.tenantA).eq('id',id).single();if(result.error)throw Error('RH_CURRENCY_TIME_RELOAD_DENIED');return result.data;};
 const values=(date)=>({employee_id:saved.employee,activity_date:date,activity_type:'intercontract',canonical_project_id:null,avv_hours:0,management_hours:0,production_hours:0,rework_hours:0,training_hours:0,intercontract_hours:2,total_hours:2,purchase_cost:0,expense_cost:0,status:'draft',validation_manager_status:'draft',loaded_hourly_rate:999,intercontract_cost:1998,total_cost:1998});
 const save=async(key,body={},onDate=date)=>{if(!saved.rows[key]){saved.rows[key]=randomUUID();remember();}const id=saved.rows[key],existing=await writer.client.from('hr_time_activity_entries').select('updated_at').eq('id',id).eq('organization_id',f.tenantA).maybeSingle();if(existing.error)throw Error('RH_CURRENCY_TIME_VERSION_UNAVAILABLE');const result=await writer.client.rpc('p6one_hr_save_time_entries',{p_organization_id:f.tenantA,p_entries:[{id,expected_updated_at:existing.data?.updated_at??null,values:{...values(onDate),...body}}]});if(result.error)throw Error(safeFailure(result.error,'RH_CURRENCY_SELF_TIME_SAVE_NOT_CONFIRMED'));return read(id);};
 stage='self_save';let current=passed('RH_TIME_COST_NORMAL_SELF_CREATE')?await read(saved.rows.source):await save('source');
 check('RH_TIME_COST_NORMAL_SELF_CREATE',current.employee_id===own.data.id&&current.created_by===writer.user.id);
 check('RH_TIME_COST_DATED_REFERENCE',current.cost_contract_id===saved.contract&&current.cost_currency==='EUR'&&current.loaded_hourly_rate===25&&current.cost_reference_recorded_at);
 check('RH_TIME_CLIENT_RATE_COST_NOT_TRUSTED',current.intercontract_cost===50&&current.total_cost===50);
 if(!passed('RH_TIME_SOURCE_FIELDS_NOT_CLIENT_WRITABLE')){const forged=await writer.client.rpc('p6one_hr_save_time_entries',{p_organization_id:f.tenantA,p_entries:[{id:randomUUID(),expected_updated_at:null,values:{...values(date),cost_currency:'USD',cost_contract_id:randomUUID()}}]});check('RH_TIME_SOURCE_FIELDS_NOT_CLIENT_WRITABLE',forged.error?.message==='RH_TIME_BATCH_FIELDS_INVALID');}
 if(!passed('RH_TIME_COST_SELF_APPROVAL_REMAINS_DENIED')){const selfApproval=await writer.client.from('hr_time_activity_entries').update({validation_manager_status:'approved'}).eq('id',current.id).eq('organization_id',f.tenantA);check('RH_TIME_COST_SELF_APPROVAL_REMAINS_DENIED',Boolean(selfApproval.error)&&!(await read(current.id)).manager_validated_at);}
 current=await save('mixed',{purchase_cost:3,purchase_currency:'USD',expense_cost:4,expense_currency:'EUR'},'2026-10-10');
 check('RH_TIME_MIXED_MONEY_NOT_SCALAR_TOTAL',current.purchase_currency==='USD'&&current.cost_currency==='EUR'&&current.intercontract_cost===50&&current.total_cost===null);
 const invalid=await writer.client.rpc('p6one_hr_save_time_entries',{p_organization_id:f.tenantA,p_entries:[{id:current.id,expected_updated_at:current.updated_at,values:{purchase_currency:'invalid'}}]});
 check('RH_TIME_INVALID_CURRENCY_ROLLBACK',Boolean(invalid.error)&&(await read(current.id)).updated_at===current.updated_at);
 const denied=await reader.client.rpc('update_hr_employee_with_contract',{target_employee_id:saved.employee,changes:{contract_patch:{cost_currency:'USD'}}});
 check('RH_CONTRACT_CURRENCY_READ_NOT_WRITE',Boolean(denied.error));
 stage='independent_existing_submission';
 if(!saved.independent){
  const pending=await writer.client.from('hr_time_activity_entries').select('id,employee_id,activity_date').eq('organization_id',f.tenantA).neq('employee_id',own.data.id).in('validation_manager_status',['draft','submitted']).is('archived_at',null).lte('activity_date','2026-10-26').limit(10);
  if(pending.error||!pending.data.length)throw Error('RH_EXISTING_INDEPENDENT_TIME_FIXTURE_REQUIRED');
  saved.independent=pending.data[0];remember();
 }
 const subject=await writer.client.from('hr_employees').select('id,user_id').eq('organization_id',f.tenantA).eq('id',saved.independent.employee_id).single();
 if(subject.error||subject.data.user_id===writer.user.id)throw Error('RH_INDEPENDENT_TIME_SUBJECT_REQUIRED');
 const otherContract=await applicable(subject.data.id,saved.independent.activity_date);await protect(subject.data.id,otherContract);
 await patch(subject.data.id,{compensation_mode:'hourly_rate',external_hourly_rate:25,external_overhead_rate:0,cost_currency:'EUR'});
 let independent=await read(saved.independent.id);
 if(independent.validation_manager_status!=='approved'){
  const result=await writer.client.rpc('p6one_hr_save_time_entries',{p_organization_id:f.tenantA,p_entries:[{id:independent.id,expected_updated_at:independent.updated_at,values:{loaded_hourly_rate:999}}]});if(result.error)throw Error('RH_EXISTING_TIME_SOURCE_REFRESH_DENIED');
  const approval=await writer.client.from('hr_time_activity_entries').update({validation_manager_status:'approved'}).eq('id',independent.id).eq('organization_id',f.tenantA).select('id').single();if(approval.error)throw Error('RH_CURRENCY_INDEPENDENT_APPROVAL_NOT_CONFIRMED');
 }
 independent=await read(independent.id);
 check('RH_TIME_COST_INDEPENDENT_APPROVED_SNAPSHOT',independent.validation_manager_status==='approved'&&independent.manager_validated_by===writer.user.id&&independent.cost_currency==='EUR'&&independent.loaded_hourly_rate===25&&independent.cost_contract_id===otherContract.id);
 const frozen={currency:independent.cost_currency,rate:independent.loaded_hourly_rate,reference:independent.cost_reference_recorded_at,amount:independent.total_cost};
 await patch(subject.data.id,{cost_currency:'GBP',external_hourly_rate:40});independent=await read(independent.id);
 check('RH_TIME_APPROVED_NO_RETROACTIVE_REPRICING',independent.cost_currency===frozen.currency&&independent.loaded_hourly_rate===frozen.rate&&independent.cost_reference_recorded_at===frozen.reference&&independent.total_cost===frozen.amount);
 const mutate=await writer.client.from('hr_time_activity_entries').update({purchase_currency:'GBP'}).eq('id',independent.id).eq('organization_id',f.tenantA);
 check('RH_TIME_APPROVED_CURRENCY_IMMUTABLE',Boolean(mutate.error)&&(await read(independent.id)).cost_currency==='EUR');
 stage='missing_and_zero';await patch(saved.employee,{external_hourly_rate:null,external_overhead_rate:null,cost_currency:null});current=await save('missing',{},'2026-10-11');
 check('RH_TIME_WITHOUT_COST_STILL_SAVES',current.total_hours===2&&current.loaded_hourly_rate===null&&current.cost_currency===null&&current.intercontract_cost===null&&current.total_cost===null);
 await patch(saved.employee,{external_hourly_rate:0,external_overhead_rate:0,cost_currency:'GBP'});current=await save('zero',{},'2026-10-12');
 check('RH_TIME_COST_EXPLICIT_ZERO_PRESERVED',current.loaded_hourly_rate===0&&current.intercontract_cost===0&&current.total_cost===0&&current.cost_currency==='GBP');
 const audit=await writer.client.from('hr_audit_logs').select('id,new_values').eq('organization_id',f.tenantA).eq('employee_id',saved.employee).eq('entity_type','time_activity');
 check('RH_TIME_COST_CURRENCY_SERVER_AUDIT',!audit.error&&audit.data.some(row=>row.new_values?.cost_currency==='EUR'));
 stage='restore_contract_sources';
 for(const source of restorations)await patch(source.employee,source.values);restorations.length=0;
 saved.completed=true;remember();writeFileSync(receipt,JSON.stringify({target,status:'PASS',checks,employee:saved.employee,contract:saved.contract,rows:saved.rows,independent:saved.independent,contractSourcesRestored:true},null,2),{mode:0o600});
 console.log(JSON.stringify({RH_COST_CURRENCY_SOURCE_DELTA:'PASS',checks:checks.length}));
}catch(error){
 let restored=true;
 for(const source of restorations){try{const result=await writer.client.rpc('update_hr_employee_with_contract',{target_employee_id:source.employee,changes:{contract_patch:source.values}});if(result.error)restored=false;}catch{restored=false;}}
 writeFileSync(receipt,JSON.stringify({target,status:'FAIL',stage,checks,contractSourcesRestored:restored}),{mode:0o600});console.error(JSON.stringify({stage,code:safeFailure(error,'RH_CURRENCY_DELTA_NOT_CONFIRMED'),contractSourcesRestored:restored}));process.exitCode=1;
}
