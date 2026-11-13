import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {readFileSync,writeFileSync} from 'node:fs';import {join} from 'node:path';
import {project,target} from './resources-hr-runtime.mjs';import {fixtures,login} from './resources-hr-fixtures.mjs';
const checks=[];const check=(name,condition)=>{assert.ok(condition,name);checks.push({name,status:'PASS'});console.log(name+'=PASS');};
const ok=result=>{if(result.error)throw Error('RH_VALIDITY_OPERATION_'+(/^[A-Z0-9]{5}$/.test(result.error.code)?result.error.code:'UNKNOWN'));return result.data;};
let stage='setup';
try{
 const f=fixtures(),writer=await login('writer'),outside=await login('outsider');
 const batch=JSON.parse(readFileSync(join(project,'skills-batch-self-proof.json'),'utf8')),visual=JSON.parse(readFileSync(join(project,'visual-fixtures.json'),'utf8')),role=JSON.parse(readFileSync(join(project,'assignment-role-proof.json'),'utf8')).role;
 assert.equal(batch.target,target);assert.equal(visual.target,target);
 let assessment=ok(await writer.client.from('hr_employee_skills').select('*').eq('id',batch.assessment).single());
 const need=randomUUID();
 ok(await writer.client.rpc('p6one_hr_save_staffing_need',{p_organization_id:f.tenantA,p_id:need,p_expected_updated_at:null,p_values:{project_id:visual.projects[0],title:'QA dated skill coverage '+need.slice(0,8),requested_function_id:role,start_date:'2026-11-01',end_date:'2026-11-30',requested_hours:12,staffing_status:'open',priority:'normal',decision_comment:'QA synthetic validity across the required period'},p_skills:[{canonical_skill_id:assessment.canonical_skill_id,required_level:1}]}));
 const read=()=>writer.client.from('project_staffing_skill_match_overview').select('skill_match_rate,unknown_skill_count,matched_skill_count').eq('staffing_need_id',need).eq('employee_id',batch.person).single();
 async function validity(date){ok(await writer.client.rpc('p6one_hr_save_skills',{p_organization_id:f.tenantA,p_employee_id:batch.person,p_entries:[{id:assessment.id,expected_updated_at:assessment.updated_at,values:{valid_until:date}}]}));assessment=ok(await writer.client.from('hr_employee_skills').select('*').eq('id',assessment.id).single());}
 stage='dated_projection';
 await validity('2026-11-15');const short=ok(await read());check('RH_SKILL_VALIDITY_MUST_COVER_NEED_END',short.skill_match_rate===null&&short.unknown_skill_count===1);
 await validity('2026-11-30');const covered=ok(await read());check('RH_SKILL_VALIDITY_END_INCLUSIVE',Number(covered.skill_match_rate)===1&&covered.matched_skill_count===1);
 await validity('2026-10-24');const expired=ok(await read());check('RH_SKILL_VALIDITY_EXPIRED_NOT_COVERED',expired.skill_match_rate===null);
 await validity(null);check('RH_SKILL_VALIDITY_UNSPECIFIED_NO_INVENTED_EXPIRY',Number(ok(await read()).skill_match_rate)===1);
 const leak=await outside.client.from('project_staffing_skill_match_overview').select('employee_id').eq('staffing_need_id',need);check('RH_SKILL_VALIDITY_VIEW_CROSS_TENANT_DENIED',!!leak.error||leak.data.length===0);
 writeFileSync(join(project,'skill-validity-proof.json'),JSON.stringify({target,status:'PASS',checks,need,assessment:assessment.id},null,2));console.log(JSON.stringify({RH_SKILL_VALIDITY:'PASS',checks:checks.length}));
}catch(error){writeFileSync(join(project,'skill-validity-proof.json'),JSON.stringify({target,status:'FAIL',checks,stage},null,2));console.error(JSON.stringify({stage,code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_VALIDITY_NOT_READY'}));process.exitCode=1;}
