import test from 'node:test';import assert from 'node:assert/strict';
import {recruitmentScope,type RecruitmentRecord} from '../../src/lib/hr/resourceRecruitment.ts';
const row=(id:string,values:Record<string,unknown>):RecruitmentRecord=>({id,organization_id:'tenant',version:1,created_at:'2026-10-27',...values});
const needs=[row('need-a',{title:'Same title',manager_employee_id:'manager-a',recruiter_employee_id:'recruiter'}),row('need-b',{title:'Same title',manager_employee_id:'manager-b',recruiter_employee_id:'recruiter'})];
const applications=[row('one',{requisition_id:'need-a',candidate_name:'Person A',stage:'new'}),row('two',{requisition_id:'need-b',candidate_name:'Person B',stage:'selected'}),row('parent-unknown',{requisition_id:'unknown',candidate_name:'Visible dossier',stage:'new'})];
const all={need:'all',manager:'all',recruiter:'all',stage:'all',search:''};
test('structural scope uses IDs despite duplicate labels and never accepts an out-of-scope parent',()=>{
 assert.deepEqual(recruitmentScope(needs,applications,{...all,need:'need-b'}).applications.map(r=>r.id),['two']);
 assert.deepEqual(recruitmentScope(needs,applications,{...all,manager:'manager-a'}).applications.map(r=>r.id),['one']);
 assert.deepEqual(recruitmentScope(needs,applications,{...all,need:'foreign'}),{requisitions:[],applications:[]});
});
test('search and stage produce the same cohort while default scope preserves visible dossiers with missing parent',()=>{
 assert.equal(recruitmentScope(needs,applications,all).applications.length,3);
 const found=recruitmentScope(needs,applications,{...all,search:'person b'});assert.deepEqual(found.applications.map(r=>r.id),['two']);assert.deepEqual(found.requisitions.map(r=>r.id),['need-b']);
 const stage=recruitmentScope(needs,applications,{...all,stage:'selected'});assert.deepEqual(stage.applications.map(r=>r.id),['two']);assert.deepEqual(stage.requisitions.map(r=>r.id),['need-b']);
 assert.equal(recruitmentScope(needs,applications,{...all,search:'not found'}).applications.length,0);
});
