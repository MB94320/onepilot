import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculatePlanningNetwork} from '../../src/lib/business/projectPlanning.ts';
import {projectCriticalPathScope} from '../../src/lib/projects/projectCriticalPath.ts';
import {projectRecordSelectionQuery,readPlanningWorkspace,readProjectRecordSelection} from '../../src/lib/projects/planningWorkspaceNavigation.ts';

const route=readFileSync('src/app/[orgId]/(protected)/projects/gantt/page.tsx','utf8');
const page=readFileSync('src/components/projects/ProjectManagementPage.tsx','utf8');
const group=readFileSync('src/components/projects/ProjectPertGroup.tsx','utf8');
const board=readFileSync('src/components/projects/ProjectPertBoard.tsx','utf8');
const drawer=readFileSync('src/components/projects/ProjectPlanningTaskDrawer.tsx','utf8');

test('the active critical path opens the exact scoped task and keeps project, filters and view on F5 and return',()=>{
 const task=(id:string,project_id:string)=>({id,project_id,status:'active',code:id,name:id,start_date:'2026-11-09',due_date:'2026-11-10'});
 const tasks=[task('design','atlas'),task('review','atlas'),task('outside','other')];
 const dependencies=[
  {project_id:'atlas',predecessor_task_id:'design',successor_task_id:'review'},
  {project_id:'atlas',predecessor_task_id:'review',successor_task_id:'outside'},
  {project_id:'other',predecessor_task_id:'review',successor_task_id:'design'},
 ];
 const scope=projectCriticalPathScope('atlas',tasks,dependencies);
 const network=calculatePlanningNetwork(scope.tasks,scope.dependencies);
 assert.equal(network.error,null);
 assert.equal(network.projectDuration,4);
 assert.deepEqual(network.nodes.find(node=>node.id==='review')?.predecessors,['design']);
 assert.equal(network.nodes.some(node=>node.id==='outside'),false);

 const initial=new URLSearchParams('view=critical&projectId=atlas&status=active&ganttScale=week');
 const opened=new URLSearchParams(projectRecordSelectionQuery(initial,'review'));
 const id=readProjectRecordSelection(opened);
 assert.equal(scope.tasks.find(task=>task.id===id)?.code,'review');
 assert.equal(readPlanningWorkspace(opened).view,'critical');
 assert.equal(projectRecordSelectionQuery(opened,''),initial.toString());
 assert.equal(projectCriticalPathScope('other',tasks,dependencies).tasks.some(task=>task.id===id),false);

 assert.match(route,/mode="gantt" \{\.\.\.capabilities\}/);
 assert.match(page,/selectedRecordId\?rows\.find\(row=>String\(row\.id\)===selectedRecordId\)/);
 assert.match(page,/selectedTaskId=\{selectedRecordId\} onViewTask=\{openRow\}/);
 assert.match(page,/calculatePlanningNetwork\(selectedPlanningScope\.tasks,selectedPlanningScope\.dependencies\)/);
 assert.match(group,/open \|\| tasks\.some\(task=>String\(task\.id\)===selectedTaskId\)/);
});

test('critical rows and SVG nodes offer consultation without WRITE and recover focus after expanded mode',()=>{
 assert.match(board,/role="button" tabIndex=\{0\}/);
 assert.match(board,/event\.key!=="Enter"&&event\.key!==" "/);
 assert.match(board,/critical\.map\(node=><P6Button key=\{node\.id\} onClick=\{\(\)=>openTask\(node\.id\)\}/);
 assert.match(board,/if\(row\)onViewTask\(row\)/);
 assert.match(group,/exitP6FullscreenSurface\(captureRef\.current\);\s+setOpen\(true\);\s+onViewTask\(task\)/);
 assert.match(group,/canCopy=\{canExport\}/);
 assert.match(page,/mode==='gantt'\?\(!taskEditing&&<ProjectPlanningTaskDrawer/);
 assert.match(page,/onEdit=\{canManage\?\(\)=>\{setTaskEditing\(selected\);setSelected\(null\);\}:undefined\}/);
 assert.match(drawer,/actions=\{onEdit\?<P6Button onClick=\{onEdit\}/);
 assert.match(drawer,/node\.predecessors/);
 assert.match(drawer,/node\.successors/);
});

test('critical terminology, missing measures and the return control are present in both locales',()=>{
 for(const text of ['Open task','Ouvrir la tâche','Critical activities','Activités critiques','Unavailable','Indisponible'])assert.ok(board.includes(text),text);
 for(const text of ['Back to planning','Revenir au planning','Total float','Marge totale','Not provided','Non renseigné'])assert.ok(drawer.includes(text),text);
 assert.match(board,/network\.projectDuration===null\?labels\.unknown/);
 assert.match(drawer,/p6MeasuredNumber\(row\.progress_percent\)/);
 assert.match(page,/No tasks in the current scope/);
 assert.match(page,/The requested record is unavailable in the current Project scope/);
});
