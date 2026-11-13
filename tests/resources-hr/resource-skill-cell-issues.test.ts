import test from 'node:test';
import assert from 'node:assert/strict';
import {resourceSkillBatchIssues,resourceSkillBatchCommand} from '../../src/lib/hr/resourceSkillWorkspace.ts';
const edit={id:'new',skillId:'canonical',expected_updated_at:null};
test('new observations identify the missing cells and accept explicit N0 without changing command semantics',()=>{
 assert.deepEqual(Object.keys(resourceSkillBatchIssues({...edit,target:3})),['initial','self']);
 assert.deepEqual(Object.keys(resourceSkillBatchIssues({...edit,initial:0})),['self']);
 assert.deepEqual(resourceSkillBatchIssues({...edit,initial:0,self:0}),{});
 assert.equal(resourceSkillBatchCommand({...edit,initial:0,self:0}).values.current_level,0);
 assert.ok(resourceSkillBatchIssues({...edit,initial:0,self:4,target:5}).target);
});
test('a declaration/evidence error points to self while attested fields and canonical conflicts stay protected',()=>{
 const existing={id:'row',employee_id:'person',canonical_skill_id:'canonical',updated_at:'version',initial_level:0,current_level:3,validation_status:'manager_validated',validated_at:'stamp',validated_by_employee_id:'independent',evidence:'validated proof'};
 assert.ok(resourceSkillBatchIssues({...edit,evidence:'new self evidence'},existing).self);
 assert.deepEqual(resourceSkillBatchIssues({...edit,self:0,evidence:'new self evidence'},existing),{});
 assert.deepEqual(resourceSkillBatchCommand({...edit,self:0,evidence:'new self evidence'},existing).values,{self_assessed_level:0,self_assessment_evidence:'new self evidence'});
 assert.ok(resourceSkillBatchIssues({...edit,self:2},null).reference);
});
