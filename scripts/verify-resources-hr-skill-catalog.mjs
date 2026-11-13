import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {sql,target,project} from './resources-hr-runtime.mjs';
import {fixtures,login} from './resources-hr-fixtures.mjs';
const file=join(project,'skill-catalog-proof.json');
const previous=process.argv.includes('--resume')&&existsSync(file)?JSON.parse(readFileSync(file,'utf8')):null;
if(previous&&previous.target!==target)throw Error('RH_SKILL_CATALOG_TARGET_MISMATCH');
const ids=previous?.ids??{skill:randomUUID(),duplicate:randomUUID()},checks=previous?.checks??[];
let stage='setup';
const acquired=name=>checks.some(row=>row.name===name&&row.status==='PASS');
const persist=status=>writeFileSync(file,JSON.stringify({target,status,stage,checks,ids},null,2));
const pass=name=>{if(!acquired(name))checks.push({name,status:'PASS'});persist('IN_PROGRESS');console.log(name+'=PASS');};
const ok=result=>{if(result.error)throw Error('RH_SKILL_CATALOG_OPERATION_FAILED');return result.data;};
const authority=()=>sql("SELECT md5(jsonb_build_array((SELECT jsonb_agg(m ORDER BY id) FROM public.canonical_access_grants m),(SELECT jsonb_agg(m ORDER BY organization_id,user_id) FROM public.organization_members m))::text)");
const assessments=()=>sql("SELECT md5(coalesce(jsonb_agg(m ORDER BY id)::text,'[]')) FROM public.hr_employee_skills m");
try{
 if(sql('SELECT current_database()')!==target)throw Error('RH_SKILL_CATALOG_TARGET_MISMATCH');
 const beforeAuthority=authority(),beforeAssessments=assessments();
 const existing=()=>sql("SELECT md5(coalesce(jsonb_agg(m ORDER BY id)::text,'[]')) FROM public.hr_skill_catalog m");
 if(!acquired('RH_SKILL_CATALOG_INSTALL_PRESERVES_EXISTING')){
  const before=existing();
  if(sql("SELECT to_regprocedure('public.p6one_hr_skill_catalog_integrity()') IS NOT NULL")==='f')sql("SET p6one.rh_apply_target='"+target+"';"+readFileSync(new URL('../supabase/migrations/20261024130000_p6one_resources_hr_skill_catalog_integrity.sql',import.meta.url),'utf8'));
  assert.equal(existing(),before);pass('RH_SKILL_CATALOG_INSTALL_PRESERVES_EXISTING');
 }
 const f=fixtures(),writer=await login('writer'),reader=await login('reader'),denied=await login('adminDenied'),outsider=await login('outsider');
 const table=actor=>actor.client.from('hr_skill_catalog');
 if(!acquired('RH_SKILL_CATALOG_CANONICAL_CREATE')){
  stage='create';persist('IN_PROGRESS');
  const row=ok(await table(writer).insert({id:ids.skill,organization_id:f.tenantA,code:'QA-MASTER-'+ids.skill,name:'QA catalogue master · synthetic',criticality:'important',level_expectations:{0:'N0 explicite',1:'Sensibilisé',2:'Autonome',3:'Confirmé',4:'Expert'},level_evidence:{0:'Observation datée',4:'Preuve indépendante'},created_by:outsider.user.id}).select('*').single());
  assert.equal(row.id,ids.skill);assert.equal(row.created_by,writer.user.id);assert.equal(row.updated_by,writer.user.id);assert.equal(row.level_expectations['0'],'N0 explicite');pass('RH_SKILL_CATALOG_CANONICAL_CREATE');
 }
 const current=()=>table(writer).select('*').eq('id',ids.skill).single().then(ok);
 const compat=()=>writer.client.from('hr_skills').select('id,name,is_active,description,organization_id').eq('id',ids.skill).single().then(ok);
 if(!acquired('RH_SKILL_CATALOG_PROJECT_SAME_ID')){const row=await current(),linked=await compat();assert.equal(linked.id,row.id);assert.equal(linked.name,row.name);assert.equal(linked.organization_id,f.tenantA);pass('RH_SKILL_CATALOG_PROJECT_SAME_ID');}
 if(!acquired('RH_SKILL_CATALOG_READ_ADMIN_CROSS_TENANT_DENIED')){
  stage='denied';for(const actor of [reader,denied,outsider]){const r=await table(actor).update({description:'MUST_NOT_SAVE'}).eq('id',ids.skill).select('id');assert.ok(r.error||!r.data?.length);}
  assert.notEqual((await current()).description,'MUST_NOT_SAVE');
  assert.ok((await table(writer).insert({id:randomUUID(),organization_id:f.tenantB,code:'QA-FOREIGN',name:'MUST_NOT_SAVE'})).error);
  const foreignRead=ok(await table(outsider).select('id').eq('id',ids.skill));assert.equal(foreignRead.length,0);pass('RH_SKILL_CATALOG_READ_ADMIN_CROSS_TENANT_DENIED');
 }
 if(!acquired('RH_SKILL_CATALOG_ID_CODE_TENANT_IMMUTABLE')){
  for(const patch of [{id:randomUUID()},{organization_id:f.tenantB},{code:'MUST_NOT_REKEY'}])assert.ok((await table(writer).update(patch).eq('id',ids.skill)).error);pass('RH_SKILL_CATALOG_ID_CODE_TENANT_IMMUTABLE');
 }
 if(!acquired('RH_SKILL_CATALOG_LEVELS_VALIDATED')){
  for(const patch of [{level_expectations:{5:'MUST_NOT_SAVE'}},{level_evidence:{2:123}},{level_expectations:[]},{chapter_code:'UNREGISTERED',subchapter_code:'UNREGISTERED',family:'Parallel taxonomy',category:'MUST_NOT_SAVE'}])assert.ok((await table(writer).update(patch).eq('id',ids.skill)).error);pass('RH_SKILL_CATALOG_LEVELS_VALIDATED');
 }
 if(!acquired('RH_SKILL_CATALOG_CONCURRENT_CAS')){
  stage='concurrency';const row=await current();
  const results=await Promise.all(['QA master first edit','QA master second edit'].map(name=>table(writer).update({name}).eq('id',ids.skill).eq('updated_at',row.updated_at).select('id')));
  assert.equal(results.filter(r=>!r.error&&r.data?.length===1).length,1);assert.equal(results.filter(r=>!r.error&&r.data?.length===0).length,1);assert.equal((await current()).name,(await compat()).name);pass('RH_SKILL_CATALOG_CONCURRENT_CAS');
 }
 if(!acquired('RH_SKILL_CATALOG_DUPLICATE_CODE_ROLLBACK')){
  const row=await current();assert.ok((await table(writer).insert({id:ids.duplicate,organization_id:f.tenantA,code:row.code.toLowerCase(),name:'MUST_NOT_DUPLICATE'})).error);
  assert.equal(ok(await writer.client.from('hr_skills').select('id').eq('id',ids.duplicate)).length,0);pass('RH_SKILL_CATALOG_DUPLICATE_CODE_ROLLBACK');
 }
 if(!acquired('RH_SKILL_CATALOG_LEGACY_WRITE_DENIED')){
  stage='compatibility';const result=await writer.client.from('hr_skills').update({name:'MUST_NOT_DIVERGE'}).eq('id',ids.skill).select('id');assert.ok(result.error||!result.data?.length);assert.equal((await compat()).name,(await current()).name);pass('RH_SKILL_CATALOG_LEGACY_WRITE_DENIED');
 }
 if(!acquired('RH_SKILL_CATALOG_INACTIVE_REACTIVATE_PRESERVES_LEVELS')){
  const before=await current();ok(await table(writer).update({is_active:false}).eq('id',ids.skill));let row=await current();assert.equal(row.is_active,false);assert.ok(row.archived_at);assert.equal((await compat()).is_active,false);
  assert.deepEqual(row.level_expectations,before.level_expectations);ok(await table(writer).update({is_active:true}).eq('id',ids.skill));row=await current();assert.equal(row.archived_at,null);assert.equal((await compat()).is_active,true);assert.deepEqual(row.level_evidence,before.level_evidence);pass('RH_SKILL_CATALOG_INACTIVE_REACTIVATE_PRESERVES_LEVELS');
 }
 if(!acquired('RH_SKILL_CATALOG_HARD_DELETE_DENIED')){assert.ok((await table(writer).delete().eq('id',ids.skill)).error);await current();await compat();pass('RH_SKILL_CATALOG_HARD_DELETE_DENIED');}
 if(!acquired('RH_SKILL_CATALOG_AUDIT_SERVER_ACTOR')){
  stage='audit';const rows=ok(await writer.client.from('p6one_hr_resource_activity').select('id,entity_id,entity_type,action,performed_by').eq('organization_id',f.tenantA).eq('entity_id',ids.skill));
  for(const action of ['created','updated','archived','reactivated'])assert.ok(rows.some(row=>row.action===action));assert.ok(rows.every(row=>row.performed_by===writer.user.id&&row.entity_type==='hr_reference'));const forged=await writer.client.from('hr_audit_logs').update({action:'FORGED'}).eq('entity_id',ids.skill).select('id');assert.ok(forged.error||!forged.data?.length);pass('RH_SKILL_CATALOG_AUDIT_SERVER_ACTOR');
 }
 assert.equal(assessments(),beforeAssessments);pass('RH_SKILL_CATALOG_NO_ASSESSMENT_MUTATION');
 assert.equal(authority(),beforeAuthority);pass('RH_SKILL_CATALOG_NO_PERMISSION_MUTATION');
 const executable=sql("SELECT has_function_privilege('anon','public.p6one_hr_skill_catalog_audit_compat()','EXECUTE') OR has_function_privilege('authenticated','public.p6one_hr_skill_catalog_audit_compat()','EXECUTE')");assert.equal(executable,'f');pass('RH_SKILL_CATALOG_NO_DIRECT_DEFINER_EXECUTE');
 persist('PASS');console.log(JSON.stringify({target,status:'PASS',checks:checks.length}));
}catch(error){persist('FAIL');console.error(JSON.stringify({stage,code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_SKILL_CATALOG_PROOF_NOT_COMPLETE'}));process.exitCode=1;}
