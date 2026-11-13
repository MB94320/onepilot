import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceSkillMatrixCell as cell,resourceSkillRequirementLevels as levels} from '../../src/lib/hr/resourceSkillMatrixPresentation.ts';
test('all matrix dimensions preserve initial/current/target and explicit zero',()=>{
 const row={initial_level:0,current_level:2,target_level:4,validation_status:'declared'};
 assert.equal(cell(row,'initial',3).label,'N0');assert.equal(cell(row,'current',3).label,'N2 · déclaré');assert.equal(cell(row,'target',3).label,'N4');assert.equal(cell(row,'required',3).label,'N3 requis');assert.equal(cell(row,'gap',3).gap,null);assert.equal(cell(undefined,'initial',3).label,'Non renseigné');
});
test('a staffing gap requires independent current validation; expired and ambiguous evidence cannot cover',()=>{
 const row={current_level:0,validation_status:'manager_validated',validated_at:'2026-10-24',validated_by_employee_id:'reviewer'};
 assert.equal(cell(row,'gap',3).gap,3);assert.equal(cell({...row,current_level:3},'gap',3).label,'Exigence couverte');
 assert.equal(cell({...row,validation_status:'expired'},'gap',3).gap,null);assert.equal(cell(row,'gap',3,true).tone,'danger');assert.equal(cell(row,'required',undefined).label,'Non requis');assert.equal(cell(row,'required',0).label,'N0 requis');
});
test('requirements use canonical skill/project ids and the maximum explicit open need, not display names',()=>{
 const needs=[{id:'a',project_id:'project-a',title:'Same name',staffing_status:'open'},{id:'b',project_id:'project-b',title:'Same name',staffing_status:'open'},{id:'c',project_id:'project-a',title:'Cancelled',staffing_status:'cancelled'}];
 const links=[{staffing_need_id:'a',canonical_skill_id:'skill',required_level:1},{staffing_need_id:'b',canonical_skill_id:'skill',required_level:3},{staffing_need_id:'c',canonical_skill_id:'other',required_level:4}];
 assert.equal(levels(needs,links).get('skill'),3);assert.equal(levels(needs,links,'project-a').get('skill'),1);assert.equal(levels(needs,links).has('other'),false);
 assert.equal(levels(needs,[...links,{staffing_need_id:'a',canonical_skill_id:'skill',required_level:null}]).get('skill'),null);
});
