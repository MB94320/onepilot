import test from 'node:test';import assert from 'node:assert/strict';
import {resourceReviewGoalsDetails,resourceReviewGoalsError,resourceReviewGoals} from '../../src/lib/hr/resourceReviewGoals.ts';
const goal={id:'a0000000-0000-4000-8000-000000000001',kind:'objective' as const,title:'Fiabiliser la revue',expected_result:'Démonstration reproductible',indicator:'Revues avec preuves complètes',target_value:null,unit:'',start_date:'2026-10-26',due_date:'2026-11-26',owner_employee_id:null,project_id:null,skill_id:null,action_id:null,method:null};
test('structured proposals preserve annual narratives and exact locked preparation without inventing actuals',()=>{
 const original={annual_preparation:{successes:'Conservé'},current_year:{objectives:'Narratif historique'}};
 const saved=resourceReviewGoalsDetails(original,[goal]);assert.deepEqual(saved.annual_preparation,original.annual_preparation);assert.deepEqual(resourceReviewGoals(saved),[goal]);assert.equal(resourceReviewGoalsDetails(original,[],true),original);assert.equal(resourceReviewGoalsDetails(original,[]),original);assert.equal('completed' in resourceReviewGoals(saved)[0],false);
});
test('targets retain unknown and explicit zero, while units, dates and canonical references are checked',()=>{
 assert.equal(resourceReviewGoalsError([goal]),null);assert.ok(resourceReviewGoalsError([{...goal,target_value:0}]));assert.equal(resourceReviewGoalsError([{...goal,target_value:0,unit:'écart'}]),null);assert.ok(resourceReviewGoalsError([{...goal,due_date:'2026-02-30'}]));assert.ok(resourceReviewGoalsError([{...goal,project_id:'name-instead-of-id'}]));assert.ok(resourceReviewGoalsError([goal,goal]));
});
test('development requires an operational method and does not automatically assess a skill',()=>{
 assert.ok(resourceReviewGoalsError([{...goal,kind:'development'}]));assert.equal(resourceReviewGoalsError([{...goal,kind:'development',method:'tutoring'}]),null);assert.equal(resourceReviewGoalsError([{...goal,kind:'development',method:'reassessment'}]),null);
});
