import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planningOverdueTaskCount} from '../../src/lib/business/projectPlanning.ts';
import {projectPlanningNetworks,readProjectPlanningCollection} from '../../src/lib/projects/projectCriticalPath.ts';
import {projectRecordDependencies,projectRecordSelectionQuery,readPlanningWorkspace,readProjectRecordDependencyFrom,readProjectRecordSelection,resolveProjectRecordSelection} from '../../src/lib/projects/planningWorkspaceNavigation.ts';

test('standard and delegated Planning share the task alerts panel and overdue computation',()=>{
 const asOf='2026-12-03';
 const overdue={status:'in_progress',due_date:'2026-12-01'};
 const excluded=[
  {status:'done'}, {status:'closed'}, {status:'completed'}, {status:'cancelled'}, {archived_at:'2026-12-02'},
  {due_date:asOf}, {due_date:null}, {due_date:'2026-11-31'}, {due_date:'2026-12-08'},
 ];
 assert.equal(planningOverdueTaskCount([overdue,...excluded.map(item=>({...overdue,...item}))],asOf),1);
 assert.throws(()=>planningOverdueTaskCount([overdue],'unknown'),RangeError);
 const standard=readFileSync('src/components/projects/ProjectManagementPage.tsx','utf8');
 const delegated=readFileSync('src/components/projects/DelegatedProjectWbs.tsx','utf8');
 assert.match(standard,/<ProjectPlanningAlerts tasks=\{rows\} asOf=\{today\(\)\}/);
 assert.match(delegated,/view==="alerts"&&<ProjectPlanningAlerts tasks=\{tasks\}/);
 assert.doesNotMatch(delegated,/from\(.+(risks|deliverables)/);
});

const route=readFileSync('src/app/[orgId]/(protected)/(project-planning-access)/projects/gantt/page.tsx','utf8');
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
 assert.match(page,/selected=resolveProjectRecordSelection\(rows,selectedRecordId\)/);
 assert.match(page,/selectedTaskId=\{selectedRecordId\} onViewTask=\{openRow\}/);
 assert.match(page,/projectPlanningNetworks\(rows,planningDependencies,rawRows\)/);
 assert.match(page,/network=\{selectedPlanningNetwork\}/);
 assert.match(group,/open \|\| tasks\.some\(task=>String\(task\.id\)===selectedTaskId\)/);
});

test('critical task dependencies reopen only the exact allowed adjacent task and return after F5',()=>{
 const task=(id:string)=>({id,project_id:'atlas',organization_id:'tenant',status:'active',code:id,name:id,start_date:'2026-11-09',due_date:'2026-11-10'});
 const design=task('design'),review=task('review'),publish=task('publish');
 const third=task('unlinked');
 const tasks=[design,review,publish,third];
 const dependencies=[
  {project_id:'atlas',predecessor_task_id:design.id,successor_task_id:review.id},
  {project_id:'atlas',predecessor_task_id:review.id,successor_task_id:publish.id},
 ];
 const {network}=projectPlanningNetworks(tasks,dependencies,tasks)[0];
 const initial=new URLSearchParams('view=critical&projectId=atlas&status=active&ganttScale=week&q=kept');
 const first=new URLSearchParams(projectRecordSelectionQuery(initial,review.id));
 const initialTargets=projectRecordDependencies(review,tasks,network,'tenant');
 assert.deepEqual([...initialTargets.keys()],[design.id,publish.id]);
 const followed=new URLSearchParams(projectRecordSelectionQuery(first,design.id,review.id));
 const current=resolveProjectRecordSelection(tasks,readProjectRecordSelection(followed));
 const returnTask=projectRecordDependencies(current,tasks,network,'tenant').get(readProjectRecordDependencyFrom(followed));
 assert.equal(returnTask,review);
 assert.equal(projectRecordSelectionQuery(followed,returnTask!.id),first.toString());
 assert.equal(projectRecordSelectionQuery(followed,''),initial.toString());
 assert.equal(projectRecordDependencies(current,tasks,network,'tenant').has(third.id),false);
 assert.equal(projectRecordDependencies(current,tasks,network,'other').size,0);
 assert.equal(projectRecordDependencies(current,tasks,undefined,'tenant').size,0);
 assert.equal(projectRecordDependencies(current,tasks,{...network,error:'incomplete'},'tenant').size,0);
 assert.equal(projectRecordDependencies(current,tasks.filter(row=>row!==review),network,'tenant').size,0);
 for(const duplicate of [{...review},{...review,project_id:'other'},{...review,organization_id:'other'},{...review,status:'archived'}]){
  assert.equal(projectRecordDependencies(current,[duplicate,...tasks],network,'tenant').size,0);
  assert.equal(projectRecordDependencies(current,[...tasks,duplicate],network,'tenant').size,0);
 }
 followed.append('recordDependencyFrom','unlinked');
 assert.equal(readProjectRecordDependencyFrom(followed),'');
 assert.match(page,/dependencyTargets\.get\(taskId\);if\(task\)setSelected\(task,String\(selected\.id\)\)/);
 assert.match(page,/dependencyReturn\?[^}]+setSelected\(dependencyReturn\)/);
 assert.match(drawer,/<P6Button onClick=\{\(\)=>onOpenDependency\(id\)\}/);
 assert.match(drawer,/Back to the previous task/);
 assert.match(drawer,/Revenir à la tâche précédente/);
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
 assert.match(page,/canEditTask=Boolean\(data\.planningWritableProjects\?\.length\)&&data\.dependenciesAvailable/);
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
 assert.match(page,/onEdit=\{canEditTask&&canWritePlanningProject\(selected\.project_id\)\?\(\)=>\{setTaskEditing\(selected\);setSelected\(null\);\}:undefined\}/);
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
