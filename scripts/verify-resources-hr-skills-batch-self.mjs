import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {sql,project,target} from './resources-hr-runtime.mjs';
import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
const file=join(project,'skills-batch-self-proof.json'),checks=[];
let stage='install';
const check=(name,condition)=>{assert.ok(condition,name);checks.push({name,status:'PASS'});console.log(name+'=PASS');};
const ok=result=>{if(result.error)throw Error('RH_SKILL_BATCH_OPERATION_'+(/^[A-Z0-9]{5}$/.test(result.error.code)?result.error.code:'UNKNOWN'));return result.data;};
try{
 assert.equal(sql('SELECT current_database()'),target);
 const f=fixtures(),writer=await login('writer'),reader=await login('reader'),outside=await login('outsider');
 const authority=()=>sql("SELECT md5(jsonb_build_array((SELECT jsonb_agg(m ORDER BY id) FROM public.canonical_access_grants m),(SELECT jsonb_agg(m ORDER BY organization_id,user_id) FROM public.organization_members m),(SELECT jsonb_agg(m ORDER BY user_id) FROM public.platform_superadmins m))::text)");
 const before=authority();
 if(sql("SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='hr_employee_skills' AND column_name='self_assessed_level'")==='0'){
  const fingerprint=sql('SELECT md5(coalesce(jsonb_agg(to_jsonb(s) ORDER BY id)::text,\'[]\')) FROM public.hr_employee_skills s');
  sql(`SET p6one.rh_apply_target=${quote(target)};\n`+readFileSync(new URL('../supabase/migrations/20261025100000_p6one_resources_hr_skills_batch_self.sql',import.meta.url),'utf8'));
  const unchanged=sql("SELECT md5(coalesce(jsonb_agg(to_jsonb(s)-ARRAY['self_assessed_level','self_assessed_at','self_assessed_by','self_assessment_evidence','valid_until'] ORDER BY id)::text,'[]')) FROM public.hr_employee_skills s");
  check('RH_SKILLS_BATCH_INSTALL_PRESERVES_EXISTING_VALUES',fingerprint===unchanged);
 }
 stage='batch';
 const scale=JSON.parse(readFileSync(join(project,'scale-contract-extension.json'),'utf8')),person=scale.resources[0].employee;
 const catalog=ok(await writer.client.from('hr_skill_catalog').select('id').eq('organization_id',f.tenantA).eq('source_version','P6ONE_V7_CANONICAL').limit(830));
 // Seed version differs across old imports: IDs remain the canonical catalogue.
 const skills=catalog.length>=201?catalog:ok(await writer.client.from('hr_skill_catalog').select('id').eq('organization_id',f.tenantA).eq('is_active',true).order('code').limit(201));
 assert.ok(skills.length>=201);
 const receiptFile=join(project,'skills-batch-self-fixture.json');
 const receipt=existsSync(receiptFile)?JSON.parse(readFileSync(receiptFile,'utf8')):{target,person,commands:skills.slice(0,201).map((skill,index)=>({id:randomUUID(),expected_updated_at:null,values:{canonical_skill_id:skill.id,initial_level:index%5,current_level:index%5,level:index%5,self_assessed_level:index%5,validation_status:'declared',status:'active'}}))};
 assert.equal(receipt.target,target);writeFileSync(receiptFile,JSON.stringify(receipt,null,2));
 const save=(session,commands,employee=receipt.person)=>session.client.rpc('p6one_hr_save_skills',{p_organization_id:f.tenantA,p_employee_id:employee,p_entries:commands});
 const existing=ok(await writer.client.from('hr_employee_skills').select('id').eq('id',receipt.commands[0].id));
 if(!existing.length){const result=await save(writer,receipt.commands);check('RH_SKILLS_201_INLINE_COMMANDS_ONE_TRANSACTION',!result.error&&result.data.length===201);}
 let row=ok(await writer.client.from('hr_employee_skills').select('*').eq('id',receipt.commands[0].id).single());
 check('RH_SKILLS_DECLARATION_STAMPED_NOT_VALIDATED',row.self_assessed_level===0&&row.self_assessed_by===writer.user.id&&!!row.self_assessed_at&&!row.validated_at&&!row.validated_by_employee_id);
 const validated=ok(await save(writer,[{id:row.id,expected_updated_at:row.updated_at,values:{current_level:2,validation_status:'manager_validated',evidence:'QA synthetic independent observation',valid_until:'2027-10-25'}}]));
 assert.equal(validated.length,1);row=ok(await writer.client.from('hr_employee_skills').select('*').eq('id',row.id).single());
 const stamp=[row.validated_at,row.validated_by_employee_id];
 ok(await save(writer,[{id:row.id,expected_updated_at:row.updated_at,values:{self_assessed_level:4,self_assessment_evidence:null}}]));
 row=ok(await writer.client.from('hr_employee_skills').select('*').eq('id',row.id).single());
 check('RH_SKILLS_SELF_DOES_NOT_OVERWRITE_VALIDATED',row.self_assessed_level===4&&row.current_level===2&&row.validation_status==='manager_validated'&&JSON.stringify([row.validated_at,row.validated_by_employee_id])===JSON.stringify(stamp));
 const count=sql(`SELECT count(*) FROM public.hr_audit_logs WHERE entity_id=${quote(row.id)}`);
 const rejected=await save(writer,[{id:row.id,expected_updated_at:row.updated_at,values:{self_assessed_level:3}},{id:receipt.commands[1].id,expected_updated_at:'2000-01-01T00:00:00Z',values:{self_assessed_level:4}}]);
 const after=ok(await writer.client.from('hr_employee_skills').select('*').eq('id',row.id).single());
 check('RH_SKILLS_BATCH_CONFLICT_ROLLS_BACK_DECLARATIONS_AND_AUDIT',!!rejected.error&&after.self_assessed_level===4&&after.updated_at===row.updated_at&&sql(`SELECT count(*) FROM public.hr_audit_logs WHERE entity_id=${quote(row.id)}`)===count);
 for(const [name,session] of [['READ',reader],['CROSS_TENANT',outside]])check('RH_SKILLS_BATCH_'+name+'_DENIED',!!(await save(session,[{id:row.id,expected_updated_at:row.updated_at,values:{self_assessed_level:1}}])).error);
 const forged=await save(writer,[{id:row.id,expected_updated_at:row.updated_at,values:{self_assessed_by:randomUUID()}}]);
 check('RH_SKILLS_SELF_ACTOR_NOT_CLIENT_WRITABLE',!!forged.error);
 const invalid=await save(writer,[{id:row.id,expected_updated_at:row.updated_at,values:{self_assessed_level:5}}]);
 check('RH_SKILLS_SELF_LEVEL_RANGE_ENFORCED',!!invalid.error);
 const race=await Promise.all([1,3].map(level=>save(writer,[{id:row.id,expected_updated_at:row.updated_at,values:{self_assessed_level:level}}])));
 check('RH_SKILLS_BATCH_DOUBLE_SUBMIT_CAS',race.filter(r=>!r.error).length===1&&race.filter(r=>r.error).length===1);
 const own=sql(`SELECT id FROM public.hr_employees WHERE organization_id=${quote(f.tenantA)} AND user_id=${quote(writer.user.id)} LIMIT 1`);
 const ownId=randomUUID(),ownCommand={id:ownId,expected_updated_at:null,values:{canonical_skill_id:skills[200].id,initial_level:0,current_level:0,self_assessed_level:0,validation_status:'manager_validated',evidence:'QA own declaration'}};
 check('RH_SKILLS_BATCH_SELF_VALIDATION_STILL_DENIED',!!(await save(writer,[ownCommand],own)).error);
 check('RH_SKILLS_BATCH_AUDIT_REAL',Number(sql(`SELECT count(*) FROM public.hr_audit_logs WHERE entity_id=${quote(row.id)} AND performed_by=${quote(writer.user.id)}`))>=4);
 check('RH_SKILLS_BATCH_NO_ENTITLEMENT_MUTATION',authority()===before);
 writeFileSync(file,JSON.stringify({target,status:'PASS',checks,person:receipt.person,assessment:row.id,commands:201},null,2));console.log(JSON.stringify({RH_SKILLS_BATCH_SELF:'PASS',checks:checks.length}));
}catch(error){writeFileSync(file,JSON.stringify({target,status:'FAIL',checks,stage},null,2));console.error(JSON.stringify({stage,code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_SKILL_BATCH_NOT_READY'}));process.exitCode=1;}
