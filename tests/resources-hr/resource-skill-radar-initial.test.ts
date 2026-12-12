import test from 'node:test';
import assert from 'node:assert/strict';
import {resourceSkillRadar} from '../../src/lib/hr/resourceSkillRadar.ts';

test('initial radar levels preserve N0, exclude conflicts and do not imply validation',()=>{
 const catalog=[{id:'a',family:'Project'},{id:'b',family:'HR'}];
 const rows=[
  {id:'zero',employee_id:'one',canonical_skill_id:'a',initial_level:0},
  {id:'two',employee_id:'two',canonical_skill_id:'a',initial_level:2},
  {id:'unknown',employee_id:'three',canonical_skill_id:'a',initial_level:null},
  {id:'conflict-a',employee_id:'four',canonical_skill_id:'a',initial_level:4},
  {id:'conflict-b',employee_id:'four',canonical_skill_id:'a',initial_level:3},
 ];
 const axes=resourceSkillRadar({catalog,rows,needs:[],links:[],includeCatalog:true});
 const project=axes.find(axis=>axis.id==='Project')!;
 const hr=axes.find(axis=>axis.id==='HR')!;
 assert.deepEqual([project.initial,project.initialCount,project.current,project.conflicts],[1,2,null,1]);
 assert.deepEqual([hr.initial,hr.initialCount],[null,0]);
});
