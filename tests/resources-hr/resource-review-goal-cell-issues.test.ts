import test from 'node:test';
import assert from 'node:assert/strict';
import {resourceReviewGoalCellIssues,resourceReviewGoalsCancel} from '../../src/lib/hr/resourceReviewGoalCellIssues.ts';
import {resourceReviewGoalsError,type ResourceReviewGoal} from '../../src/lib/hr/resourceReviewGoals.ts';
const row:ResourceReviewGoal={id:'0c25cec1-97d6-4702-a439-c3dca1120224',kind:'objective',title:'Objectif',expected_result:'Résultat attendu',indicator:'',target_value:null,unit:'',start_date:'',due_date:'',owner_employee_id:null,project_id:null,skill_id:null,action_id:null,method:null};
test('Unknown target is not zero; explicit zero still requires an explicit unit',()=>{
 assert.deepEqual(resourceReviewGoalCellIssues(row),{});
 assert.equal(resourceReviewGoalCellIssues({...row,target_value:0}).unit,'Une cible chiffrée nécessite une unité.');
 assert.deepEqual(resourceReviewGoalCellIssues({...row,target_value:0,unit:'écart restant'}),{});
});
test('Required matrix cells identify the local error and agree with the existing batch validator',()=>{
 for(const [patch,key] of [[{title:''},'title'],[{expected_result:''},'expected_result'],[{kind:'development'},'method'],[{start_date:'2028-03-31',due_date:'2028-01-01'},'due_date']] as const){
  const item={...row,...patch};assert.ok(resourceReviewGoalCellIssues(item)[key]);assert.ok(resourceReviewGoalsError([item]));
 }
});
test('Cancel restores the selected matrix in its original order and preserves other unsaved work',()=>{
 const development={...row,id:'0c25cec1-97d6-4702-a439-c3dca1120225',kind:'development' as const,method:'mentoring' as const},added={...row,id:'0c25cec1-97d6-4702-a439-c3dca1120226'};
 assert.deepEqual(resourceReviewGoalsCancel([{...row,title:'changed'},development],[row,development],['objective']),[row,development]);
 assert.deepEqual(resourceReviewGoalsCancel([added,{...development,title:'keep other edit'}],[row,development],['objective']),[row,{...development,title:'keep other edit'}]);
});
