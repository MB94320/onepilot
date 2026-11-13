import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {taskEditPatch,taskPredecessorPatch} from '../../src/lib/projects/taskEditPatch.ts';
import {projectFieldOptions} from '../../src/lib/projects/projectFieldReferences.ts';
const initial={name:'QA',priority:'critical',status:'completed',planned_hours:'800',remaining_hours:'350',actual_hours:'',milestone:false,critical:true};
test('unrelated edit preserves critical priority, status and time absence',()=>assert.deepEqual(taskEditPatch(initial,{...initial,name:'QA revised'}),{name:'QA revised'}));
test('explicit priority and remaining estimate remain independently editable',()=>assert.deepEqual(taskEditPatch(initial,{...initial,priority:'low',remaining_hours:'355'}),{priority:'low',remaining_hours:355}));
test('WBS editing never writes the canonical real-time register or overwrites its legacy value',()=>assert.deepEqual(taskEditPatch(initial,{...initial,actual_hours:'40'}),{}));
test('cleared estimate remains unknown, not a fabricated zero',()=>assert.deepEqual(taskEditPatch(initial,{...initial,remaining_hours:''}),{remaining_hours:null}));

test('ordinary WBS save never sends unchanged dependency IDs, even reordered',()=>{
 assert.deepEqual(taskPredecessorPatch(['before-2','before-1'],['before-1','before-2']),{});
 assert.deepEqual(taskPredecessorPatch([],[]),{});
 assert.deepEqual(taskPredecessorPatch(['a'],[]),{dependencies:[]});
 assert.deepEqual(taskPredecessorPatch(['a'],['a','b','b']),{dependencies:['a','b']});
 const drawer=readFileSync(new URL('../../src/components/projects/ProjectTaskEditDrawer.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(drawer,/dependencies: predecessors/);
 assert.match(drawer,/taskDependencyPatch\(initialLinks,predecessors,linkEdits\)/);
 assert.match(drawer,/\.\.\.dependencyPatch/);
});

test('fractional progress is saved exactly, not rounded to an integer or two decimals',()=>{
 assert.deepEqual(taskEditPatch({...initial,progress_percent:'0'},{...initial,progress_percent:'37.375'}),{progress_percent:37.375});
});
test('numeric limits reject negative time and physical progress over 100',()=>{assert.throws(()=>taskEditPatch(initial,{...initial,planned_hours:'-1'}));assert.throws(()=>taskEditPatch({...initial,progress_percent:'0'},{...initial,progress_percent:'101'}));});
test('task type is independently editable and all historical schema statuses stay supported',()=>{
 assert.deepEqual(taskEditPatch({...initial,task_type:'delivery'},{...initial,task_type:'quality'}),{task_type:'quality'});
 assert.ok(projectFieldOptions('project_tasks','status','completed')?.some(option=>option.value==='completed'));
 assert.ok(projectFieldOptions('project_tasks','task_type','quality')?.some(option=>option.value==='quality'));
});

test('decimal task values remain valid for an unrelated narrative edit and status labels stay unique',()=>{
 const fractional={...initial,planned_hours:'64.5',remaining_hours:'40.25',progress_percent:'37.375'};
 assert.deepEqual(taskEditPatch(fractional,{...fractional,description:'QA narrative only'}),{description:'QA narrative only'});
 for(const status of ['todo','open','completed','done']){
  const choices=projectFieldOptions('project_tasks','status',status)!;
  assert.ok(choices.some(option=>option.value===status));
  assert.equal(new Set(choices.map(option=>option.label)).size,choices.length);
 }
 const drawer=readFileSync(new URL('../../src/components/projects/ProjectTaskEditDrawer.tsx',import.meta.url),'utf8');
 for(const field of ['planned_hours','remaining_hours','progress_percent'])assert.match(drawer,new RegExp('step="any"\\s+value=\\{values\\.'+field+'\\}'));
 assert.match(drawer,/projectFieldOptions\('project_tasks','status',values\.status\)/);
});
