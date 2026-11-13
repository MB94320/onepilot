import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {readFileSync,writeFileSync} from 'node:fs';import {join} from 'node:path';
import {sql,project,target} from './resources-hr-runtime.mjs';import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
const checks=[];const check=(name,value)=>{assert.equal(Boolean(value),true,name);checks.push({name,status:'PASS'});console.log(name+'=PASS');};
try{
 const f=fixtures(),writer=await login('writer'),reader=await login('reader'),outside=await login('outsider');
 const staffing=JSON.parse(readFileSync(join(project,'staffing-proof.json'),'utf8')),skills=JSON.parse(readFileSync(join(project,'skills-proof.json'),'utf8')),role=JSON.parse(readFileSync(join(project,'assignment-role-proof.json'),'utf8'));
 const id=randomUUID(),values={project_id:staffing.projectA,title:'QA staffing need command '+id.slice(0,8),requested_function_id:role.role,start_date:'2026-11-23',end_date:'2026-11-27',requested_hours:14,staffing_status:'open',priority:'high',decision_comment:'QA synthetic atomic staffing need'};
 const call=(client,need,expected,p_values,p_skills)=>client.rpc('p6one_hr_save_staffing_need',{p_organization_id:f.tenantA,p_id:need,p_expected_updated_at:expected,p_values,p_skills});
 const bad=randomUUID();const invalid=await call(writer.client,bad,null,values,[{canonical_skill_id:randomUUID(),required_level:2}]);
 check('RH_NEED_PARENT_AND_SKILLS_ROLLBACK',!!invalid.error&&sql(`SELECT count(*) FROM public.project_staffing_needs WHERE id=${quote(bad)}`)==='0');
 const saved=await call(writer.client,id,null,values,[{canonical_skill_id:skills.catalog,required_level:2}]);
 check('RH_NEED_ATOMIC_CREATE_CANONICAL_ID',!saved.error&&saved.data===id&&sql(`SELECT count(*) FROM public.project_staffing_need_skills WHERE staffing_need_id=${quote(id)} AND canonical_skill_id=${quote(skills.catalog)}`)==='1');
 check('RH_NEED_REPLAY_REFUSED',!!(await call(writer.client,id,null,values,[])).error);
 check('RH_NEED_READ_ONLY_CANNOT_COMMAND',!!(await call(reader.client,randomUUID(),null,values,[])).error);
 check('RH_NEED_CROSS_TENANT_COMMAND_DENIED',!!(await call(outside.client,randomUUID(),null,values,[])).error);
 check('RH_NEED_FOREIGN_PROJECT_DENIED',!!(await call(writer.client,randomUUID(),null,{...values,project_id:staffing.projectB},[])).error);
 const before=await writer.client.from('project_staffing_needs').select('updated_at').eq('id',id).single();if(before.error)throw Error('READ_FAILED');
 const race=await Promise.all([call(writer.client,id,before.data.updated_at,{requested_hours:16},[{canonical_skill_id:skills.catalog,required_level:2}]),call(writer.client,id,before.data.updated_at,{requested_hours:17},[{canonical_skill_id:skills.catalog,required_level:2}])]);
 check('RH_NEED_CONCURRENT_EDIT_SINGLE_COMMIT',race.filter(r=>!r.error).length===1&&race.filter(r=>r.error?.message==='RH_NEED_CONCURRENT_UPDATE').length===1);
 const now=await writer.client.from('project_staffing_needs').select('updated_at,requested_hours').eq('id',id).single();if(now.error)throw Error('READ_FAILED');
 const badEdit=await call(writer.client,id,now.data.updated_at,{requested_hours:99},[{canonical_skill_id:randomUUID(),required_level:3}]);
 check('RH_NEED_EDIT_AND_LINKS_ROLLBACK',!!badEdit.error&&Number(sql(`SELECT requested_hours FROM public.project_staffing_needs WHERE id=${quote(id)}`))===now.data.requested_hours&&sql(`SELECT count(*) FROM public.project_staffing_need_skills WHERE staffing_need_id=${quote(id)} AND canonical_skill_id=${quote(skills.catalog)}`)==='1');
 const end=await call(writer.client,id,now.data.updated_at,{staffing_status:'closed',decision_comment:'QA synthetic control closed'},[]);
 check('RH_NEED_END_AND_UNLINK_ATOMIC',!end.error&&sql(`SELECT staffing_status FROM public.project_staffing_needs WHERE id=${quote(id)}`)==='closed'&&sql(`SELECT count(*) FROM public.project_staffing_need_skills WHERE staffing_need_id=${quote(id)}`)==='0');
 check('RH_NEED_COMMAND_AUDIT_SERVER',sql(`SELECT count(*)>=3 FROM public.project_staffing_audit_events WHERE entity_table='project_staffing_needs' AND entity_id=${quote(id)} AND actor_user_id=${quote(writer.user.id)}`)==='t');
 writeFileSync(join(project,'need-command-proof.json'),JSON.stringify({target,status:'PASS',checks,need:id},null,2));
}catch{writeFileSync(join(project,'need-command-proof.json'),JSON.stringify({target,status:'FAIL',checks}));console.error('RH_NEED_COMMAND_PROOF_FAILED');process.exitCode=1;}
