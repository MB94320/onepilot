import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceSkillDecision} from '../../src/lib/hr/resourceSkillDecision.ts';
const row={id:'aaaaaaaa-0000-4000-8000-000000000001',employee_id:'aaaaaaaa-0000-4000-8000-000000000002',updated_at:'2026-10-24T10:00:00Z',current_level:0,validation_status:'declared'};
test('skill decision preserves canonical identity/CAS and never supplies levels, actor or server attestation',()=>{
 const command=resourceSkillDecision(row,'manager_validated',' QA canonical evidence ',' Independent review ');
 assert.equal(command.id,row.id);assert.equal(command.expected_updated_at,row.updated_at);
 assert.deepEqual(command.values,{validation_status:'manager_validated',evidence:'QA canonical evidence',comments:'Independent review'});
});
test('missing/archived/invalid/repeated skill decisions fail before a request, including explicit unknown versus zero',()=>{
 for(const variant of [{...row,current_level:null},{...row,current_level:5},{...row,archived_at:'2026-10-24'},{...row,updated_at:''},{...row,id:'wrong'},{...row,validation_status:'manager_validated'}])assert.throws(()=>resourceSkillDecision(variant,'manager_validated','proof','reason'));
 assert.throws(()=>resourceSkillDecision(row,'hr_validated','','reason'));assert.throws(()=>resourceSkillDecision(row,'hr_validated','proof',''));
});
