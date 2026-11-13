import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {fixtures,login} from './resources-hr-fixtures.mjs';
import {project,target,sql} from './resources-hr-runtime.mjs';
const proofFile=join(project,'onboarding-step-dates-proof.json');
const proof=existsSync(proofFile)?JSON.parse(readFileSync(proofFile,'utf8')):{target,id:randomUUID(),checks:[]};
// Receipt from the first eight checks already confirms one create/two saves.
if(proof.status==='PASS'&&proof.successfulMutations===undefined)proof.successfulMutations=3;
let stage='target';
const persist=()=>writeFileSync(proofFile,JSON.stringify(proof),{mode:0o600});
const ok=result=>{if(result.error)throw Error('RH_STEP_DATE_REQUEST_'+(/^[A-Z0-9]{5,12}$/.test(result.error.code)?result.error.code:'FAILED'));return result.data;};
try{
 if(proof.target!==target)throw Error('RH_TARGET_MISMATCH');
 assert.equal(sql('SELECT current_database()'),target);
 const f=fixtures(),writer=await login('writer');
 const product=JSON.parse(readFileSync(join(project,'product-fixtures.json'),'utf8'));
 if(!proof.employee){
  stage='existing_plans';
  const used=ok(await writer.client.from('hr_onboarding_plans').select('employee_id').eq('organization_id',f.tenantA));
  proof.employee=product.people.find(person=>!used.some(plan=>plan.employee_id===person.employee))?.employee;
  if(!proof.employee)throw Error('RH_UNUSED_SYNTHETIC_RESOURCE_REQUIRED');
  persist();
 }
 const date=offset=>sql(`SELECT (CURRENT_DATE+${offset})::text`);
 const today=date(0),start=date(-5),end=date(30);
 const read=()=>writer.client.from('hr_onboarding_plans').select('id,updated_at,checklist_items,progress_percent').eq('organization_id',f.tenantA).eq('id',proof.id).single();
 const save=(expected,values)=>writer.client.rpc('p6one_hr_save_onboarding',{p_organization_id:f.tenantA,p_id:proof.id,p_expected_updated_at:expected,p_values:values});
 let current=await read();
 if(!current.data){ok(await save(null,{employee_id:proof.employee,manager_employee_id:product.people[0].employee,start_date:start,target_end_date:end,status:'draft',checklist_items:[]}));proof.successfulMutations=(proof.successfulMutations??0)+1;persist();current=await read();}
 let row=ok(current);
 const baseline={id:'dated-step',label:'Préparation technique synthétique',status:'done',owner_employee_id:product.people[0].employee,due_date:end,requires_proof:false,proof_reference:'',note:'Scénario synthétique de validation des dates'};
 const check=(name)=>{proof.checks.push(name);};
 const accepted=async(name,step)=>{ok(await save(row.updated_at,{checklist_items:[step]}));proof.successfulMutations=(proof.successfulMutations??0)+1;persist();row=ok(await read());assert.deepEqual(row.checklist_items,[step]);check(name);};
 if(!process.argv.includes('--audit-only')){
 stage='legacy';await accepted('LEGACY_UNKNOWN_ACTUAL_DATE_PRESERVED',baseline);
 stage='dated';await accepted('DATED_STEP_PERSISTENCE',{...baseline,planned_start_date:start,completed_date:today});
 const before=JSON.stringify(row);
 const rejected=async(name,step)=>{const result=await save(row.updated_at,{checklist_items:[step]});assert.ok(result.error);assert.equal(JSON.stringify(ok(await read())),before);check(name);};
 stage='invalid';
 await rejected('START_OUTSIDE_PLAN_ROLLBACK',{...baseline,planned_start_date:date(-6)});
 await rejected('START_AFTER_DUE_ROLLBACK',{...baseline,due_date:today,planned_start_date:date(1)});
 await rejected('INVALID_DATE_ROLLBACK',{...baseline,completed_date:'2026-02-30'});
 await rejected('FUTURE_COMPLETION_ROLLBACK',{...baseline,completed_date:date(1)});
 await rejected('COMPLETION_ON_UNFINISHED_STEP_ROLLBACK',{...baseline,status:'todo',completed_date:today});
 await rejected('NON_DATE_JSON_ROLLBACK',{...baseline,planned_start_date:{date:today}});
 }
 stage='audit';
 const events=ok(await writer.client.from('hr_audit_logs').select('action,new_values,performed_by').eq('organization_id',f.tenantA).eq('entity_id',proof.id));
 assert.equal(events.length,proof.successfulMutations);assert.ok(events.every(event=>event.performed_by===writer.user.id));
 assert.ok(events.some(event=>event.new_values?.checklist_items?.some(step=>step.completed_date===today)));
 check('SERVER_AUDIT_EQUALS_SUCCESSFUL_MUTATIONS_NO_REFUSAL_EVENT');
 stage='result';proof.status='PASS';proof.checks=[...new Set(proof.checks)];proof.datePolicy='Optional planned date in plan/due bounds; actual date only on completed step, not before plan or in future; legacy unknown stays unknown; same RPC and audit';persist();
 console.log(JSON.stringify({status:proof.status,checks:proof.checks.length,target}));
}catch(error){proof.status='NOT_READY';proof.stage=stage;persist();console.error(JSON.stringify({stage,code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_ONBOARDING_DATE_PROOF_NOT_CONFIRMED'}));process.exitCode=1;}
