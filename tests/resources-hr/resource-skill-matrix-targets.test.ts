import test from 'node:test';
import assert from 'node:assert/strict';
import {resourceSkillMatrixTargetCell,resourceSkillMatrixTargetsSaved} from '../../src/lib/hr/resourceSkillMatrixTargets.ts';
import {resourceSkillAssessmentIndex} from '../../src/lib/hr/resourceSkills.ts';

const row={id:'assessment-a',employee_id:'person-a',canonical_skill_id:'skill-a',status:'active',updated_at:'2026-12-12T10:00:00.123456Z'};
const allowed=new Set(['person-a']);

test('collective target input is restricted to authorized exact and versioned active cells',()=>{
 const cell={employee_id:'person-a',assessment_id:'assessment-a',expected_updated_at:row.updated_at};
 assert.deepEqual(resourceSkillMatrixTargetCell(row,'person-a',allowed),cell);
 assert.equal(resourceSkillMatrixTargetCell(row,'person-a',new Set()),null);
 assert.equal(resourceSkillMatrixTargetCell(row,'person-b',allowed),null);
 assert.equal(resourceSkillMatrixTargetCell({...row,updated_at:null},'person-a',allowed),null);
 assert.equal(resourceSkillMatrixTargetCell({...row,status:'inactive'},'person-a',allowed),null);
 assert.equal(resourceSkillMatrixTargetCell({...row,archived_at:'2026-12-12'},'person-a',allowed),null);
 assert.equal(resourceSkillMatrixTargetCell(resourceSkillAssessmentIndex([row,{...row,id:'duplicate'}]).get(JSON.stringify(['person-a','skill-a'])),'person-a',allowed),null);
});

test('confirmation requires the complete set of assessments including zero and cleared targets',()=>{
 const base={employee_id:'person-a',expected_updated_at:row.updated_at};
 const edit=[{...base,assessment_id:'assessment-a',target_level:0},{...base,assessment_id:'assessment-b',target_level:null}];
 assert.equal(resourceSkillMatrixTargetsSaved(['assessment-b','assessment-a'],edit),true);
 assert.equal(resourceSkillMatrixTargetsSaved(['assessment-a'],edit),false);
 assert.equal(resourceSkillMatrixTargetsSaved(['assessment-a','assessment-a'],edit),false);
 assert.equal(resourceSkillMatrixTargetsSaved(['assessment-a','outside'],edit),false);
});
