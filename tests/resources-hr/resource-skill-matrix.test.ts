import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceSkillMatrixIndex,resourceSkillAssessmentIndex,resourceSkillLevel} from '../../src/lib/hr/resourceSkills.ts';
test('skill matrix is ID indexed and preserves unknown versus explicit zero',()=>{
 const rows=[{id:'one',employee_id:'person',canonical_skill_id:'skill',current_level:0},{id:'two',employee_id:'other',canonical_skill_id:'skill',current_level:null}];
 const index=resourceSkillMatrixIndex(rows);assert.equal(resourceSkillLevel(index.get(JSON.stringify(['person','skill']))?.current_level),0);assert.equal(resourceSkillLevel(index.get(JSON.stringify(['other','skill']))?.current_level),null);assert.equal(index.has(JSON.stringify(['missing','skill'])),false);
});

test('editing targets the active canonical assessment ID, retains expired records and rejects ambiguous active versions',()=>{
 const expired={id:'actual-version',employee_id:'person',canonical_skill_id:'skill',validation_status:'expired'};
 const archived={...expired,id:'old-version',archived_at:'2026-01-01'};
 const key=JSON.stringify(['person','skill']);
 assert.equal(resourceSkillAssessmentIndex([archived,expired]).get(key)?.id,'actual-version');
 assert.equal(resourceSkillAssessmentIndex([expired,{...expired,id:'conflicting'}]).get(key),null);
});
test('ambiguous, expired and archived matrix cells never claim skill coverage',()=>{
 const rows=[{id:'one',employee_id:'person',canonical_skill_id:'skill'},{id:'two',employee_id:'person',canonical_skill_id:'skill'},{id:'old',employee_id:'person',canonical_skill_id:'expired',validation_status:'expired'},{id:'archive',employee_id:'person',canonical_skill_id:'archived',archived_at:'date'}];
 const index=resourceSkillMatrixIndex(rows);assert.equal(index.get(JSON.stringify(['person','skill'])),null);assert.equal(index.has(JSON.stringify(['person','expired'])),false);assert.equal(index.has(JSON.stringify(['person','archived'])),false);
 const unidentified=resourceSkillMatrixIndex([{employee_id:'person',canonical_skill_id:'skill'},{employee_id:'person',canonical_skill_id:'skill'}]);assert.equal(unidentified.get(JSON.stringify(['person','skill'])),null);
});
