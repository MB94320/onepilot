import test from 'node:test';
import assert from 'node:assert/strict';
import {resourceSkillMatrixTeamCoverage} from '../../src/lib/hr/resourceSkillMatrixPresentation.ts';
import {resourceSkillAssessmentIndex} from '../../src/lib/hr/resourceSkills.ts';

const attested={canonical_skill_id:'skill',current_level:3,validation_status:'hr_validated',
 validated_at:'2026-10-25',validated_by_employee_id:'independent'};
const rows=[
 {...attested,id:'primary',employee_id:'primary'},
 {...attested,id:'backup',employee_id:'backup',current_level:4,valid_until:'2027-01-30'},
 {...attested,id:'recorded',employee_id:'recorded',current_level:4,validation_status:'declared'},
 {...attested,id:'zero',employee_id:'zero',current_level:0},
 {...attested,id:'outside',employee_id:'outside',current_level:4},
 {...attested,id:'conflict-a',employee_id:'conflict'},
 {...attested,id:'conflict-b',employee_id:'conflict',current_level:4},
];
const employees=['primary','backup','recorded','zero','conflict','backup'];
const index=resourceSkillAssessmentIndex(rows);

test('team coverage counts only unique in-scope, attested resources at the requirement horizon',()=>{
 assert.deepEqual(resourceSkillMatrixTeamCoverage('skill',employees,index,3,'2027-01-30'),
  {total:5,assessed:3,threshold:3,qualified:2,relays:1});
 assert.deepEqual(resourceSkillMatrixTeamCoverage('skill',employees,index,3,'2027-01-31'),
  {total:5,assessed:2,threshold:3,qualified:1,relays:0});
 assert.deepEqual(resourceSkillMatrixTeamCoverage('skill',employees,index,4,'2027-01-31'),
  {total:5,assessed:2,threshold:4,qualified:0,relays:0});
});

test('team coverage distinguishes unknown requirements and attested N0 from qualifying backups',()=>{
 assert.deepEqual(resourceSkillMatrixTeamCoverage('skill',['zero'],index,undefined,'2027-01-30'),
  {total:1,assessed:1,threshold:1,qualified:0,relays:0});
 assert.deepEqual(resourceSkillMatrixTeamCoverage('skill',['primary'],index,null,'2027-01-30'),
  {total:1,assessed:1,threshold:null,qualified:null,relays:null});
});
