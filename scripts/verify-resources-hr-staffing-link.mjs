import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {readFileSync,writeFileSync} from 'node:fs';import {join} from 'node:path';
import {project,target,sql} from './resources-hr-runtime.mjs';import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
const checks=process.argv.includes('--resume')?JSON.parse(readFileSync(join(project,'staffing-link-proof.json'),'utf8')).checks:[];const check=(name,value)=>{assert.equal(Boolean(value),true,name);checks.push({name,status:'PASS'});console.log(name+'=PASS');};
try{
 const f=fixtures(),writer=await login('writer');
 // Exact unique synthetic test marker, never a nominal resource identity join.
 const saved=JSON.parse(sql(`SELECT coalesce(json_agg(row_to_json(a)),'[]') FROM public.project_staffing_assignments a WHERE organization_id=${quote(f.tenantA)} AND assignment_reason='QA UI Staffing 20261023 — affectation au besoin canonique'`));
 if(!checks.some(c=>c.name==='RH_STAFFING_UI_CANONICAL_NEED_LINK_PERSISTED'))check('RH_STAFFING_UI_CANONICAL_NEED_LINK_PERSISTED',saved.length===1&&!!saved[0].staffing_need_id&&saved[0].planned_hours===8.5);
 const a=saved[0],need=a.staffing_need_id;
 check('RH_NEED_CANNOT_SHRINK_PAST_COMMITMENT',(await writer.client.from('project_staffing_needs').update({start_date:'2026-11-24'}).eq('id',need)).error?.message==='RH_NEED_PERIOD_EXCLUDES_ASSIGNMENT');
 check('RH_NEED_PROJECT_ANCHOR_IMMUTABLE',(await writer.client.from('project_staffing_needs').update({project_id:randomUUID()}).eq('id',need)).error?.message==='RH_NEED_PROJECT_DENIED'||(await writer.client.from('project_staffing_needs').update({project_id:sql(`SELECT id FROM public.project_projects WHERE organization_id=${quote(f.tenantA)} AND id<>${quote(a.project_id)} LIMIT 1`)}).eq('id',need)).error?.message==='RH_NEED_PROJECT_IMMUTABLE');
 check('RH_ASSIGNMENT_OUTSIDE_NEED_PERIOD_DENIED',(await writer.client.from('project_staffing_assignments').update({start_date:'2026-11-22'}).eq('id',a.id)).error?.message==='RH_ASSIGNMENT_NEED_PERIOD_DENIED');
 check('RH_LINK_AUDIT_SAME_CANONICAL_ID',sql(`SELECT count(*) FROM public.project_staffing_audit_events WHERE entity_table='project_staffing_assignments' AND entity_id=${quote(a.id)} AND actor_user_id=${quote(writer.user.id)}`)==='1');
 writeFileSync(join(project,'staffing-link-proof.json'),JSON.stringify({target,status:'PASS',checks,assignment:a.id,need},null,2));
}catch{writeFileSync(join(project,'staffing-link-proof.json'),JSON.stringify({target,status:'FAIL',checks}));console.error('RH_STAFFING_LINK_PROOF_FAILED');process.exitCode=1;}
