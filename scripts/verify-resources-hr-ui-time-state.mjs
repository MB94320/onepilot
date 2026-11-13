import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {project,target,sql} from './resources-hr-runtime.mjs';
import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
const checks=[];const check=(name,value)=>{assert.equal(Boolean(value),true,name);checks.push({name,status:'PASS'});console.log(name+'=PASS');};
try{
 const f=fixtures(),writer=await login('writer'),proof=JSON.parse(readFileSync(join(project,'time-complements-proof.json'),'utf8'));
 const current=await writer.client.from('hr_time_activity_entries').select('id,status,validation_manager_status,total_hours,manager_validated_by,manager_validated_at').eq('id',proof.uiEntry).single();
 check('RH_TIME_UI_INDEPENDENT_APPROVAL_PERSISTED',!current.error&&current.data.status==='approved'&&current.data.validation_manager_status==='approved'&&current.data.total_hours===0.5&&current.data.manager_validated_by===writer.user.id&&!!current.data.manager_validated_at);
 const own=JSON.parse(sql(`SELECT coalesce(json_agg(json_build_object('id',t.id,'hours',t.total_hours,'status',t.validation_manager_status,'comment',t.comments)),'[]') FROM public.hr_time_activity_entries t JOIN public.hr_employees e ON e.id=t.employee_id WHERE t.organization_id=${quote(f.tenantA)} AND e.user_id=${quote(writer.user.id)} AND t.comments LIKE 'QA UI Temps 20261023%' AND t.archived_at IS NULL`));
 check('RH_TIME_UI_EDIT_SAME_CANONICAL_ID',own.length===1&&own[0].hours===1.25&&own[0].comment==='QA UI Temps 20261023 — édition 1,25 h persistée');
 check('RH_TIME_UI_SELF_APPROVAL_DID_NOT_COMMIT',own[0].status==='submitted');
 check('RH_TIME_UI_SAVE_AUDIT_REAL',sql(`SELECT count(*)>=2 FROM public.hr_audit_logs WHERE entity_type='time_activity' AND entity_id=${quote(own[0].id)} AND performed_by=${quote(writer.user.id)}`)==='t');
 writeFileSync(join(project,'ui-time-state-proof.json'),JSON.stringify({target,status:'PASS',checks,uiOwnEntry:own[0].id,approvedEntry:proof.uiEntry,uiReference:'IAB localhost3003 create0.75/edit1.25/approval0.5/self-approval-refusal/F5'},null,2));
}catch{writeFileSync(join(project,'ui-time-state-proof.json'),JSON.stringify({target,status:'FAIL',checks}));console.error('RH_UI_TIME_READBACK_NOT_PROVEN');process.exitCode=1;}
