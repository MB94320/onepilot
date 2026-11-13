import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {randomUUID,createHash} from 'node:crypto';
import {sql,project,target} from './resources-hr-runtime.mjs';import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
const f=fixtures(),writer=await login('writer'),reader=await login('reader'),other=await login('outsider'),q=quote;
const original=sql("SELECT pg_get_functiondef('public.p6one_hr_canonical_time_boundary()'::regprocedure)");
const hash=s=>createHash('sha256').update(s).digest('hex');
const before=sql("SELECT json_build_array((SELECT count(*) FROM public.hr_time_activity_entries),(SELECT count(*) FROM public.hr_audit_logs))");
const self=sql(`SELECT id FROM public.hr_employees WHERE organization_id=${q(f.tenantA)} AND user_id=${q(writer.user.id)}`);
const projectId=sql(`SELECT id FROM public.project_projects WHERE organization_id=${q(f.tenantA)} ORDER BY id LIMIT 1`);
const assigned=JSON.parse(sql(`SELECT row_to_json(a) FROM (SELECT employee_id,project_id,start_date FROM public.project_staffing_assignments WHERE organization_id=${q(f.tenantA)} AND assignment_status IN('active','planned','confirmed') ORDER BY start_date LIMIT 1)a`));
const migration=readFileSync('supabase/migrations/20261029100000_p6one_resources_hr_time_planning_context.sql','utf8').replace(/^BEGIN;/,'').replace(/COMMIT;\s*$/,'');
writeFileSync(join(project,'time-context-rollback.sql'),'BEGIN;'+original+';COMMIT;');
function actor(session){const claims=JSON.parse(Buffer.from(session.session.access_token.split('.')[1],'base64url').toString('utf8'));return `SET LOCAL ROLE authenticated;SELECT set_config('request.jwt.claims',${q(JSON.stringify(claims))},true);`;}
function body(values){return {employee_id:self,canonical_project_id:projectId,activity_date:'2027-01-05',activity_type:'project_delivery',total_hours:0.25,production_hours:0.25,status:'submitted',validation_manager_status:'submitted',...values};}
function command(values){return JSON.stringify([{id:randomUUID(),expected_updated_at:null,values:body(values)}]);}
function probe(label,{values={},session=writer,error=null,beforeProbe=''}={}){
 const call=`PERFORM public.p6one_hr_save_time_entries(${q(f.tenantA)}::uuid,${q(command(values))}::jsonb);`;
 const check=error?`BEGIN ${call} RAISE EXCEPTION 'RH_CONTEXT_EXPECTED_DENIAL_MISSING'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>${q(error)} THEN RAISE;END IF;END;`:call;
 return `SELECT 'RH_PORT_TIME_CONTEXT_${label.toUpperCase()}';SAVEPOINT probe;${beforeProbe}${actor(session)}DO $probe$ BEGIN ${check} END $probe$;ROLLBACK TO SAVEPOINT probe;SELECT '${label}:PASS';`;
}
const probes=[
 probe('outside_assignment_requires_reason',{error:'RH_TIME_UNPLANNED_REASON_REQUIRED'}),
 probe('blank_reason_refused',{values:{comments:'   '},error:'RH_TIME_UNPLANNED_REASON_REQUIRED'}),
 probe('explicit_unplanned_declaration',{values:{comments:'QA actual work outside staffing plan; independent validation required.'}}),
 `SELECT 'RH_PORT_TIME_CONTEXT_ASSIGNED_DECLARATION';SAVEPOINT probe;RESET ROLE;SELECT set_config('request.jwt.claims','{}',true);INSERT INTO public.hr_time_activity_entries(id,organization_id,employee_id,canonical_project_id,activity_date,activity_type,total_hours,production_hours,status,validation_manager_status) VALUES(${q(randomUUID())},${q(f.tenantA)},${q(assigned.employee_id)},${q(assigned.project_id)},${q(assigned.start_date)},'project_delivery',0.25,0.25,'submitted','submitted');ROLLBACK TO SAVEPOINT probe;SELECT 'assigned_guard_with_existing_synthetic_assignment:PASS';`,
 probe('outside_project_intercontract',{values:{canonical_project_id:null,activity_type:'intercontract',production_hours:0,intercontract_hours:0.25}}),
 probe('closed_project_denied',{values:{comments:'QA reason does not reopen a project.'},beforeProbe:`UPDATE public.project_projects SET status='closed' WHERE id=${q(projectId)};`,error:'RH_TIME_PROJECT_CLOSED'}),
 probe('read_not_write',{session:reader,error:'RH_TIME_WRITE_DENIED'}),
 probe('other_tenant_denied',{session:other,error:'RH_TIME_WRITE_DENIED'})
];
const output=sql(`BEGIN;SET LOCAL p6one.rh_apply_target='${target}';${migration}${probes.join('')}ROLLBACK;`);
const checks=output.split('\n').filter(x=>x.endsWith(':PASS'));assert.equal(checks.length,8);
assert.equal(sql("SELECT pg_get_functiondef('public.p6one_hr_canonical_time_boundary()'::regprocedure)"),original);
assert.equal(sql("SELECT json_build_array((SELECT count(*) FROM public.hr_time_activity_entries),(SELECT count(*) FROM public.hr_audit_logs))"),before);
const receipt={status:'PASS',target,checks,transactionRolledBack:true,originalFunctionRestored:true,businessAndAuditCountsUnchanged:true,originalFunctionHash:hash(original),rollbackPrepared:true};
writeFileSync(join(project,'time-context-preflight-receipt.json'),JSON.stringify(receipt,null,2));console.log(JSON.stringify(receipt));
