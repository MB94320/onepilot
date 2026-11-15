import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {taskEditPatch,taskPredecessorPatch} from '../../src/lib/projects/taskEditPatch.ts';
import {projectFieldOptions} from '../../src/lib/projects/projectFieldReferences.ts';
import {taskDependencyAvailability,taskDependencyPatch} from '../../src/lib/projects/taskDependencies.ts';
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

test('archived or missing predecessors can be removed without rewriting retained links',()=>{
 const organizationId='tenant-a',projectId='project-a',otherProject='project-b';
 const owner='80000000-0000-4000-8000-000000000001',activeId='80000000-0000-4000-8000-000000000002',archivedId='80000000-0000-4000-8000-000000000003';
 const missingId='80000000-0000-4000-8000-000000000004',ambiguousId='80000000-0000-4000-8000-000000000005';
 const active={id:activeId,organization_id:organizationId,project_id:projectId,archived_at:null,name:'Live'};
 const archived={...active,id:archivedId,archived_at:'2026-11-15',name:'Inactive'};
 const other={...active,id:missingId,project_id:otherProject,name:'Another project'};
 const duplicated={...active,id:ambiguousId,name:'Ambiguous'};
 const foreign={...archived,id:missingId,organization_id:'tenant-b',name:'Another tenant'};
 const predecessors=[activeId,archivedId,missingId,ambiguousId];
 const state=taskDependencyAvailability(organizationId,projectId,owner,[active,archived,other,foreign,duplicated,duplicated,{...active,id:owner}],predecessors);
 assert.deepEqual(state.candidates,[active]);
 assert.deepEqual(state.unavailable,[{id:archivedId,archived},{id:missingId,archived:null},{id:ambiguousId,archived:null}]);
 assert.deepEqual(state.availablePredecessors,[activeId]);
 const initialLinks=predecessors.map(id=>({id,predecessor_task_id:id,dependency_type:'SS',lag_days:3,is_critical:true}));
 // A narrative-only edit sends no predecessor change, even for a damaged network.
 assert.deepEqual(taskDependencyPatch(initialLinks,predecessors),{});
 // Explicit removal retains the existing active relation and its settings.
 assert.deepEqual(taskDependencyPatch(initialLinks,state.availablePredecessors),{dependencies:[activeId],expectedDependencies:initialLinks});
 assert.deepEqual(taskDependencyPatch(initialLinks,state.availablePredecessors,{[activeId]:{lag_days:-2}}),
  {dependencies:[{predecessor_task_id:activeId,lag_days:-2}],expectedDependencies:initialLinks});
 const drawer=readFileSync(new URL('../../src/components/projects/ProjectTaskEditDrawer.tsx',import.meta.url),'utf8');
 assert.match(drawer,/onClick=\{\(\)=>setPredecessors\(availablePredecessors\)\}/);
 assert.match(drawer,/dependencyPatch\.dependencies!==undefined&&unavailable\.length>0/);
 assert.match(drawer,/if\(saving\|\|createsCycle\|\|dependencyRepairRequired\)return/);
 assert.match(drawer,/Remove unavailable links.*Retirer les liens indisponibles/);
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
