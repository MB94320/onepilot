import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resourceSkillDecision,resourceSkillDecisionAcknowledged,resourceSkillDecisionReadback} from '../../src/lib/hr/resourceSkillDecision.ts';
const row={id:'aaaaaaaa-0000-4000-8000-000000000001',employee_id:'aaaaaaaa-0000-4000-8000-000000000002',updated_at:'2026-10-24T10:00:00Z',current_level:0,validation_status:'declared'};
test('skill decision preserves canonical identity/CAS and never supplies levels, actor or server attestation',()=>{
 const command=resourceSkillDecision(row,'manager_validated',' QA canonical evidence ',' Independent review ');
 assert.equal(command.id,row.id);assert.equal(command.expected_updated_at,row.updated_at);
 assert.deepEqual(command.values,{validation_status:'manager_validated',evidence:'QA canonical evidence',comments:'Independent review'});
});
test('missing/archived/invalid/repeated skill decisions fail before a request, including explicit unknown versus zero',()=>{
 for(const variant of [{...row,current_level:null},{...row,current_level:5},{...row,archived_at:'2026-10-24'},{...row,updated_at:''},{...row,updated_at:'version'},{...row,id:'wrong'},{...row,validation_status:'manager_validated'}])assert.throws(()=>resourceSkillDecision(variant,'manager_validated','proof','reason'));
 assert.throws(()=>resourceSkillDecision(row,'hr_validated','','reason'));assert.throws(()=>resourceSkillDecision(row,'hr_validated','proof',''));
});

test('a successful HTTP response counts as an acknowledgement only for the exact decision id',()=>{
 const command=resourceSkillDecision(row,'manager_validated','Evidence','Reason');
 assert.equal(resourceSkillDecisionAcknowledged(command,[row.id]),true);
 for(const malformed of [null,[],[row.employee_id],[row.id,row.id],{id:row.id}]){
  assert.equal(resourceSkillDecisionAcknowledged(command,malformed),false);
 }
});

test('a canonical read confirms the new level and independent attestation, never a stale or foreign decision',()=>{
 const organizationId='aaaaaaaa-0000-4000-8000-000000000003';
 const validator='aaaaaaaa-0000-4000-8000-000000000004';
 const skill='aaaaaaaa-0000-4000-8000-000000000005';
 const previous={...row,canonical_skill_id:skill,updated_at:'2026-10-24T10:00:00.123456+00:00',valid_until:'2026-11-25'};
 const command=resourceSkillDecision(previous,'hr_validated',' Evidence ',' QA decision ',2,null);
 const confirmed={...previous,organization_id:organizationId,validation_status:'hr_validated',current_level:2,valid_until:null,
  evidence:'Evidence',comments:'QA decision',validated_by_employee_id:validator,validated_at:'2026-10-24T10:00:00.123457Z',
  updated_at:'2026-10-24T10:00:00.123458Z',archived_at:null,status:'active'};
 assert.equal(resourceSkillDecisionReadback(organizationId,previous,command,confirmed),true);
 for(const invalid of [
  {...confirmed,id:skill},{...confirmed,organization_id:skill},{...confirmed,employee_id:validator},{...confirmed,canonical_skill_id:null},
  {...confirmed,validated_at:previous.updated_at},{...confirmed,validated_at:null},{...confirmed,updated_at:'2026-10-24T10:00:00.123456Z'},
  {...confirmed,validated_by_employee_id:row.employee_id},{...confirmed,validated_by_employee_id:'not-an-id'},{...confirmed,archived_at:'2026-10-25',status:'archived'},
  {...confirmed,valid_until:previous.valid_until},{...confirmed,current_level:0},{...confirmed,evidence:'Different evidence'},{...confirmed,comments:''},
  {...confirmed,validation_status:'manager_validated'},null,
 ])assert.equal(resourceSkillDecisionReadback(organizationId,previous,command,invalid),false);
 const unchangedLevel=resourceSkillDecision(row,'manager_validated','Evidence','QA decision');
 assert.equal(resourceSkillDecisionReadback(organizationId,row,unchangedLevel,{...confirmed,canonical_skill_id:null,
  validation_status:'manager_validated',current_level:0}),true);
});

test('an ambiguous save locks the form and retries only the exact protected read',()=>{
 const component=readFileSync('src/components/hr/ResourceSkillDecision.tsx','utf8');
 const retry=component.slice(component.indexOf('async function verifyOnly('),component.indexOf('async function save('));
 const read=component.slice(component.indexOf('async function verify('),component.indexOf('async function verifyOnly('));
 assert.match(retry,/activeScope\.current!==attempt\.scope\|\|pending\.current/);
 assert.match(component,/openedFor\.actorId===actorId&&openedFor\.organizationId===organizationId&&openedFor\.id===row\.id&&openedFor\.employeeId===row\.employee_id/);
 assert.match(retry,/await verify\(attempt\)/);
 assert.doesNotMatch(read+retry,/\.rpc\(/);
 assert.match(read,/\.eq\('organization_id',organizationId\)\.eq\('employee_id',row\.employee_id\)\.eq\('id',current\.command\.id\)\.is\('archived_at',null\)\.maybeSingle\(\)/);
 assert.match(read,/resourceSkillDecisionReadback[\s\S]*?setConfirmedAt/);
 assert.match(read,/activeScope\.current===current\.scope&&current\.acknowledged\)onClose\(\)/);
 assert.match(component,/const permitted=Boolean\(scope&&\(cap\.canWrite\|\|cap\.skillsApprovalOnly\)&&\(decision==='manager_validated'\?cap\.canValidate===true:decision==='hr_validated'\?cap\.canApprove===true:false\)\)/);
 assert.match(component,/if\(!permitted\|\|!scope\|\|activeScope\.current!==scope\|\|!decision\|\|pending\.current\|\|attempt\)return/);
 assert.match(component,/setAttempt\(next\);[\s\S]*?await verify\(next\)/);
 assert.match(component,/Relire l’évaluation.*Read the assessment again/);
 assert.equal(component.match(/\.rpc\('p6one_hr_save_skills'/g)?.length,1);
});
