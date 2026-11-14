import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectPlanningNetworks,readProjectPlanningCollection} from '../../src/lib/projects/projectCriticalPath.ts';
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
 ];
 const [{network,visibleTasks}]=projectPlanningNetworks(tasks.filter(row=>row.project_id==='atlas'),dependencies,tasks);
 assert.equal(network.error,null);
 assert.equal(network.projectDuration,4);
 assert.deepEqual(network.nodes.find(node=>node.id==='review')?.predecessors,['design']);
 assert.equal(network.nodes.some(node=>node.id==='outside'),false);

 const initial=new URLSearchParams('view=critical&projectId=atlas&status=active&ganttScale=week');
 const opened=new URLSearchParams(projectRecordSelectionQuery(initial,'review'));
 const id=readProjectRecordSelection(opened);
 assert.equal(visibleTasks.find(task=>task.id===id)?.code,'review');
 assert.equal(readPlanningWorkspace(opened).view,'critical');
 assert.equal(projectRecordSelectionQuery(opened,''),initial.toString());
 assert.equal(projectPlanningNetworks(tasks.filter(row=>row.project_id==='other'),dependencies,tasks)[0].visibleTasks.some(task=>task.id===id),false);

 assert.match(route,/mode="gantt" \{\.\.\.capabilities\}/);
 assert.match(page,/selectedRecordId\?rows\.find\(row=>String\(row\.id\)===selectedRecordId\)/);
 assert.match(page,/selectedTaskId=\{selectedRecordId\} onViewTask=\{openRow\}/);
 assert.match(page,/projectPlanningNetworks\(rows,planningDependencies,rawRows\)/);
 assert.match(page,/network=\{selectedPlanningNetwork\}/);
 assert.match(group,/open \|\| tasks\.some\(task=>String\(task\.id\)===selectedTaskId\)/);
});

test('a missing dependency endpoint outside the authorized scope invalidates the whole network',()=>{
 const visible={id:'review',project_id:'atlas',start_date:'2026-11-09',due_date:'2026-11-10'};
 const foreign={id:'other',project_id:'another',start_date:'2026-11-09',due_date:'2026-11-10'};
 const [result]=projectPlanningNetworks([visible],[
  {project_id:'atlas',predecessor_task_id:'other',successor_task_id:'review'},
 ],[visible,foreign]);
 assert.match(result.network.error??'',/tâche absente/);
 assert.equal(result.network.projectDuration,null);
 assert.deepEqual(result.network.nodes,[]);
 assert.deepEqual(result.network.links,[]);
});

test('an unavailable dependency collection preserves authorized tasks without implying an empty network source',()=>{
 const activity={id:'review',project_id:'atlas',start_date:'2026-11-09',due_date:'2026-11-10'};
 const bad=projectPlanningNetworks([activity],null,[activity])[0];
 assert.equal(bad.visibleTasks[0],activity);
 assert.match(bad.network.error??'',/lecture des dépendances/);
 assert.equal(bad.network.projectDuration,null);
 assert.deepEqual(bad.network.links,[]);
 assert.equal(projectPlanningNetworks([activity],[],[activity])[0].network.projectDuration,2);
 assert.match(page,/canEditTask=canManage&&data\.dependenciesAvailable/);
});

test('network inputs paginate beyond the transport cap and reject truncated reads',async()=>{
 const tasks=Array.from({length:1201},(_,i)=>({id:String(i),project_id:'atlas'}));
 const calls:number[]=[];
 const loaded=await readProjectPlanningCollection(async(from,to)=>{
  calls.push(from);
  return {data:tasks.slice(from,to+1),count:tasks.length,error:null};
 });
 assert.equal(loaded.length,1201);
 assert.deepEqual(calls,[0,500,1000]);
 await assert.rejects(readProjectPlanningCollection(async(from,to)=>({
  data:from>0?[]:tasks.slice(from,to+1),count:tasks.length,error:null,
 })));
 await assert.rejects(readProjectPlanningCollection(async()=>({data:[],count:20001,error:null})));
 assert.match(page,/readProjectPlanningCollection\(\(from,to\)=>supabase\.from\(name\)/);
 const detail=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(detail,/readProjectPlanningCollection\(\(from,to\)=>supabase\.from\('project_tasks'\)/);
 assert.match(detail,/readProjectPlanningCollection\(\(from,to\)=>supabase\.from\('project_dependencies'\)/);
 assert.match(detail,/authorizedTasks=\{data\.tasks\}/);
});

test('critical rows and SVG nodes offer consultation without WRITE and recover focus after expanded mode',()=>{
 assert.match(board,/role="button" tabIndex=\{0\}/);
 assert.match(board,/event\.key!=="Enter"&&event\.key!==" "/);
 assert.match(board,/critical\.map\(node=><P6Button key=\{node\.id\} onClick=\{\(\)=>openTask\(node\.id\)\}/);
 assert.match(board,/if\(row\)onViewTask\(row\)/);
 assert.match(group,/exitP6FullscreenSurface\(captureRef\.current\);\s+setOpen\(true\);\s+onViewTask\(task\)/);
 assert.match(group,/canCopy=\{canExport&&!network\.error\}/);
 assert.match(page,/mode==='gantt'\?\(!taskEditing&&<ProjectPlanningTaskDrawer/);
 assert.match(page,/onEdit=\{canEditTask\?\(\)=>\{setTaskEditing\(selected\);setSelected\(null\);\}:undefined\}/);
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
