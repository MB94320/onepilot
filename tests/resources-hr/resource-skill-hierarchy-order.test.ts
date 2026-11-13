import test from 'node:test';
import assert from 'node:assert/strict';
import {resourceSkillHierarchy} from '../../src/lib/hr/resourceSkillWorkspace.ts';
test('an explicit leaf order preserves chapter/subchapter boundaries and every canonical skill ID',()=>{
 const skills=[{id:'a',name:'A',family:'Chapter',category:'One'},{id:'b',name:'B',family:'Chapter',category:'One'},{id:'c',name:'C',family:'Chapter',category:'Two'}];
 const tree=resourceSkillHierarchy(skills,new Set(['Chapter']),new Set([JSON.stringify(['Chapter','One']),JSON.stringify(['Chapter','Two'])]),new Map([['b',0],['c',1],['a',2]]));
 assert.deepEqual(tree.map(r=>r.kind==='skill'?r.id:r.label),['Chapter','One','b','a','Two','c']);
 assert.equal(new Set(tree.filter(r=>r.kind==='skill').map(r=>r.id)).size,skills.length);
});
test('unranked skills stay present and ties keep canonical alphabetical order',()=>{
 const skills=[{id:'b',name:'B',family:'C',category:'S'},{id:'a',name:'A',family:'C',category:'S'},{id:'c',name:'C',family:'C',category:'S'}];
 const tree=resourceSkillHierarchy(skills,new Set(['C']),new Set([JSON.stringify(['C','S'])]),new Map([['b',0],['a',0]]));
 assert.deepEqual(tree.filter(r=>r.kind==='skill').map(r=>r.id),['a','b','c']);
});
