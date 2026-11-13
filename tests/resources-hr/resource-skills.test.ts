import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceSkillLevel,resourceSkillGap,resourceSkillColumns} from '../../src/lib/hr/resourceSkills.ts';
test('unknown assessment and target never become zero or a green gap',()=>{
 for(const value of [null,undefined,'',NaN,-1,5])assert.equal(resourceSkillLevel(value),null);
 assert.equal(resourceSkillLevel(0),0);assert.equal(resourceSkillGap(null,3),null);assert.equal(resourceSkillGap(2,null),null);assert.equal(resourceSkillGap(0,3),3);
});
test('homonyms stay distinct in resource x canonical-skill matrix',()=>{
 const cols=resourceSkillColumns([{employee_id:'a',full_name:'QA homonyme',employee_number:'A'},{employee_id:'b',full_name:'QA homonyme',employee_number:'B'},{employee_id:'a',full_name:'QA homonyme',employee_number:'A'}]);
 assert.equal(cols.length,2);assert.notEqual(cols[0].label,cols[1].label);assert.deepEqual(cols.map(c=>c.id),['a','b']);
});
