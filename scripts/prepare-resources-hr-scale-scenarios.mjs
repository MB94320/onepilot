import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {existsSync,readFileSync,writeFileSync} from 'node:fs';import {join} from 'node:path';
import {project,target,sql} from './resources-hr-runtime.mjs';import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
const file=join(project,'scale-scenarios.json');
const original=JSON.parse(readFileSync(join(project,'scale-fixtures.json'),'utf8')),extension=JSON.parse(readFileSync(join(project,'scale-contract-extension.json'),'utf8')),visual=JSON.parse(readFileSync(join(project,'visual-fixtures.json'),'utf8'));
for(const receipt of [original,extension,visual])assert.equal(receipt.target,target);
const receipt=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{target,status:'PREPARING',entries:[...original.resources.slice(0,5),extension.resources[0]].map((person,i)=>({id:randomUUID(),employee:person.employee,hours:i+0.5})),assignments:[randomUUID(),randomUUID()]};
assert.equal(receipt.target,target);const persist=()=>writeFileSync(file,JSON.stringify(receipt,null,2));
const ok=result=>{if(result.error)throw Error('RH_SCALE_SCENARIO_'+(/^[A-Z0-9]{5}$/.test(result.error.code)?result.error.code:'UNKNOWN'));return result.data;};
let stage='target';
try{
 if(receipt.status==='FIXTURE_READY'){console.log('RH_SCALE_SCENARIOS_PRESERVED');process.exit(0);}
 assert.equal(sql('SELECT current_database()'),target);persist();
 const f=fixtures(),writer=await login('writer');
 const authority=()=>sql("SELECT md5(jsonb_build_array((SELECT jsonb_agg(m ORDER BY id) FROM public.canonical_access_grants m),(SELECT jsonb_agg(m ORDER BY organization_id,user_id) FROM public.organization_members m),(SELECT jsonb_agg(m ORDER BY user_id) FROM public.platform_superadmins m))::text)");
 const before=authority();stage='assisted_time_then_independent_subject_approval';
 for(const entry of receipt.entries){
  let row=ok(await writer.client.from('hr_time_activity_entries').select('id,status').eq('id',entry.id).maybeSingle());
  // The existing writer cannot impersonate another employee's time submission.
  // Prepare synthetic submitted records as fixtures, without actor/JWT claims.
  // Approval below still uses normal Auth and the official server transition.
  if(!row){sql(`INSERT INTO public.hr_time_activity_entries(id,organization_id,employee_id,canonical_project_id,activity_date,activity_type,total_hours,production_hours,status,validation_manager_status,comments) VALUES(${quote(entry.id)},${quote(f.tenantA)},${quote(entry.employee)},${quote(visual.projects[0])},'2026-10-20','project_delivery',${entry.hours},${entry.hours},'submitted','submitted','QA synthetic seed, no employee login or self-submission claimed');`);row={id:entry.id,status:'submitted'};}
  if(row.status!=='approved')ok(await writer.client.from('hr_time_activity_entries').update({validation_manager_status:'approved'}).eq('id',entry.id));
  const approved=ok(await writer.client.from('hr_time_activity_entries').select('status,total_hours,manager_validated_by,manager_validated_at').eq('id',entry.id).single());assert.equal(approved.status,'approved');assert.equal(approved.total_hours,entry.hours);assert.equal(approved.manager_validated_by,writer.user.id);assert.ok(approved.manager_validated_at);
 }
 stage='reasoned_synthetic_overallocation';
 const role=JSON.parse(readFileSync(join(project,'assignment-role-proof.json'),'utf8')).role;
 for(let i=0;i<2;i++)if(!ok(await writer.client.from('project_staffing_assignments').select('id').eq('id',receipt.assignments[i])).length)ok(await writer.client.from('project_staffing_assignments').insert({id:receipt.assignments[i],organization_id:f.tenantA,project_id:visual.projects[i],employee_id:extension.resources[0].employee,function_id:role,start_date:'2026-10-19',end_date:'2026-10-25',planned_hours:27,allocation_percent:0.75,assignment_status:'planned',assignment_reason:'QA synthetic overload scenario · two explicit 75% commitments for the same dated 36h resource; requires manager arbitration'}));
 assert.equal(authority(),before);receipt.status='FIXTURE_READY';receipt.summary={approvedEntries:receipt.entries.length,approvedHours:receipt.entries.reduce((n,r)=>n+r.hours,0),overallocatedPerson:extension.resources[0].employee,assignedHours:54,capacityHours:36,overloadHours:18,source:'Synthetic submitted Time seed with no actor claim, followed by normal Auth official approval independent of the subjects; no Auth or privilege mutation. This is not proof of employee UI submission.'};persist();console.log(JSON.stringify({RH_SCALE_RICH_SCENARIOS:'READY',approvedEntries:receipt.summary.approvedEntries,approvedHours:receipt.summary.approvedHours,overloadHours:18}));
}catch(error){receipt.stage=stage;persist();console.error(JSON.stringify({stage,code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_SCALE_SCENARIOS_NOT_READY'}));process.exitCode=1;}
