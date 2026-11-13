import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalAssessment,assessmentLevel,skillPeopleCoverage} from '../../src/lib/projects/skillAssessment.ts';
test('legacy UUID is not silently mapped to the canonical catalogue',()=>{
 assert.equal(canonicalAssessment([{employee_id:'e',skill_id:'s',level:4}],'e','s'),undefined);
 assert.equal(assessmentLevel(undefined),null);
});
test('canonical assessments retain zero, reject expired levels and choose the newest',()=>{
 const rows=[{employee_id:'e',canonical_skill_id:'s',level:0,updated_at:'2026-01-01'},{employee_id:'e',canonical_skill_id:'s',level:4,validation_status:'expired',updated_at:'2026-02-01'}];
 assert.equal(assessmentLevel(canonicalAssessment(rows,'e','s')),0);
 assert.equal(assessmentLevel({...rows[0],level:5}),null);
});
test('people coverage is distinct from hours and does not convert unknown into zero',()=>{
 assert.deepEqual(skillPeopleCoverage([],['e'],'s',3,1),{qualifying:0,unknown:1,percent:null});
 assert.equal(skillPeopleCoverage([{employee_id:'e',canonical_skill_id:'s',level:3}],['e','e','other'],'s',3,1).percent,100);
 assert.equal(skillPeopleCoverage([],[],'s',3,0).percent,null);
});
