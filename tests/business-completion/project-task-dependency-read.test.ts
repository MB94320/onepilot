import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {projectPlanningDependencyMessage} from '../../src/lib/projects/projectCriticalPath.ts';
import {
  projectTaskDependencies,
  projectTaskDependencySelection,
  readProjectDependencyFrom,
} from '../../src/components/projects/projectTaskDependencyScope.ts';
import {projectDetailQuery, readProjectDetailContext} from '../../src/lib/projects/projectDetailNavigation.ts';

const uuid=(suffix: number)=>`7414c12d-a00e-4450-821f-${String(suffix).padStart(12,'0')}`;
const [project, otherProject, parent, task, child, archived, outside, unrelated, inaccessible]=Array.from({length:9}, (_,index)=>uuid(index+1));
const org='org-a';
const row=(id:string,project_id=project,organization_id=org)=>({id,project_id,organization_id,code:'WBS',name:id});
const dependency=(
  id: number,
  predecessor_task_id: string,
  successor_task_id: string,
  options: {projectId?: string; organizationId?: string; lag?: number | null} = {},
)=>({
  id: uuid(id), project_id:options.projectId??project, organization_id:options.organizationId??org,
  predecessor_task_id, successor_task_id, dependency_type:'FS', lag_days:options.lag === undefined ? 0 : options.lag, is_critical:id===11,
});
const tasks = [
  row(parent), row(task), row(child), row(unrelated), row(outside, otherProject),
  {...row(archived),archived_at:'2026-11-10'}, row(inaccessible, project, 'org-b'),
];
const links = [
  dependency(11,parent,task,{lag:-2}), dependency(12,task,child),
  dependency(13,task,archived), dependency(14,outside,task),
  dependency(15,task,unrelated,{projectId:otherProject}), dependency(16,task,unrelated,{organizationId:'org-b'}),
  dependency(17,task,inaccessible), dependency(18,task,task), dependency(19,uuid(99),task),
];

test('READ returns canonical incoming and outgoing links only from the current project and tenant', () => {
  const data = projectTaskDependencies(org, project, task, tasks, links, parent);
  assert.deepEqual(data.predecessors.map(x => [x.taskId, x.type, x.lagDays, x.critical]), [[parent, 'FS', -2, true]]);
  assert.deepEqual(data.successors.map(x => [x.taskId, x.type, x.lagDays, x.critical]), [[child, 'FS', 0, false]]);
  assert.equal(data.returnTask?.taskId, parent);
  assert.equal(data.returnTask?.taskLabel, `WBS · ${parent}`);
  const unknown=projectTaskDependencies(org,project,task,tasks,[dependency(20,task,child,{lag:null})],null);
  assert.equal(unknown.successors[0]?.lagDays,null);
});

test('following a dependency and refreshing retains project view and filters, and returns to the exact prior task', () => {
  const start = new URLSearchParams(`view=architecture&wbsView=table&q=QA&scopeStatus=active&ganttScale=week&planningTask=${task}`);
  const selected=projectTaskDependencies(org,project,task,tasks,links,null).successors[0];
  const follow = new URLSearchParams(projectDetailQuery(start,projectTaskDependencySelection(selected.taskId,task)));
  const reloaded = new URLSearchParams(follow.toString());
  const current = readProjectDetailContext(reloaded);
  assert.equal(current.view,'architecture');
  assert.equal(current.planningTask,child);
  const source = projectTaskDependencies(org,project,child,tasks,links,readProjectDependencyFrom(reloaded)).returnTask;
  assert.equal(source?.taskId, task);
  assert.equal(projectDetailQuery(reloaded,projectTaskDependencySelection(source!.taskId)),start.toString());
});

test('missing, unrelated, duplicate and newly filtered task context cannot create a return action', () => {
  for (const badSource of [outside, unrelated, archived, inaccessible, task, uuid(99), null]) {
    assert.equal(projectTaskDependencies(org,project,task,tasks,links,badSource).returnTask,null);
  }
  assert.equal(readProjectDependencyFrom(new URLSearchParams(`planningDependencyFrom=${parent}&planningDependencyFrom=${parent}`)),null);
  assert.equal(readProjectDependencyFrom(new URLSearchParams('planningDependencyFrom=external')),null);
  assert.equal(projectTaskDependencies(org,project,task,tasks.filter(x=>x.id!==parent),links,parent).returnTask,null);
  assert.equal(projectTaskDependencies(org,project,task,[...tasks,row(parent)],links,parent).returnTask,null);
  assert.deepEqual(projectTaskDependencies(org,project,task,tasks.filter(x=>x.id!==task),links,parent).successors,[]);
});

test('the active Project 360 READ drawer mounts the dependency card outside the WRITE action', () => {
  const route=readFileSync('src/app/[orgId]/(protected)/projects/[id]/[section]/page.tsx','utf8');
  const page=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
  const card=readFileSync('src/components/projects/ProjectTaskDependencyRead.tsx','utf8');
  assert.match(route,/architecture: "architecture",[\s\S]*?planning: "planning"/);
  assert.match(route,/<ProjectDetailPage key=\{resolved\.section\}/);
  assert.match(page,/const planningDependencies=planningTask&&data\.dependenciesAvailable\?projectTaskDependencies\(data\.organization\.id,id,planningTask\.id,scopedTasks,data\.dependencies,readProjectDependencyFrom\(searchParams\)\)/);
  const drawer=page.match(/\{(planningTaskRequested&&[^<]*<P6Drawer[\s\S]*?<\/P6Drawer>)\}/)?.[1];
  assert.ok(drawer,'Active task drawer exists');
  const compilerOptions={module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022};
  const require=createRequire(import.meta.url);
  const exports:Record<string,unknown>={};
  const button=({children}:React.PropsWithChildren)=>React.createElement('button',null,children);
  const section=({children,title}:React.PropsWithChildren<{title:string}>)=>React.createElement('section',null,title,children);
  const readCard=ts.transpileModule(card,{compilerOptions}).outputText;
  new Function('require','exports',readCard)((name:string)=>{
    if(name==='@/components/p6/P6Primitives')return {P6Button:button,P6SectionCard:section};
    if(name==='@/lib/p6-ui/formatters')return formatters;
    return require(name);
  },exports);
  const drawerCode=ts.transpileModule(`const content=(${drawer});`,{compilerOptions}).outputText;
  const render=(english:boolean,dependenciesAvailable:boolean,milestoneCreating=false,canManage=false,canReadStaffing=true)=>{
    const values={
      planningTaskRequested:true,taskEditing:false,deliverableCreating:false,projectDeliverableRequested:false,milestoneCreating,
      planningTask:row(task),english,canManage,canEditTask:canManage,canCreatePlanningDeliverable:false,closePlanningTask:()=>{},
      taskMilestones:[],
      taskStaffingHref:canReadStaffing?'/project?view=team':null,
      Link:({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children),
      goldenSecondaryButtonClassName:'',Users:()=>null,
      P6Drawer:({children,actions}:React.PropsWithChildren<{actions:React.ReactNode}>)=>React.createElement('section',null,actions,children),
      P6PropertyGrid:()=>null,P6Button:button,canReadPlanningDeliverables:false,
      formatP6Date:formatters.formatP6Date,formatP6Percent:formatters.formatP6Percent,measuredNumber:()=>null,
      data:{dependenciesAvailable},projectPlanningDependencyMessage,ProjectTaskDependencyRead:exports.ProjectTaskDependencyRead,
      planningDependencies:dependenciesAvailable?projectTaskDependencies(org,project,task,tasks,links,parent):null,
    };
    const build=new Function('require','exports',...Object.keys(values),`${drawerCode}\nreturn content;`);
    return renderToStaticMarkup(build(require,{},...Object.values(values)));
  };
  const readOnly=render(true,true);
  assert.match(readOnly,/Predecessors/);
  assert.match(readOnly,/Successors/);
  assert.match(readOnly,/Back to the previous task/);
  assert.match(readOnly,/Lag in days -2/);
  assert.doesNotMatch(readOnly,/Edit task/);
  assert.match(readOnly,/View task assignments/);
  assert.doesNotMatch(render(true,true,false,false,false),/View task assignments/);
  assert.match(render(true,true,false,true),/Edit task/);
  assert.equal(render(true,true,true),'');
  const availableFrench=render(false,true);
  for(const label of ['Prédécesseurs','Successeurs','Revenir à la tâche précédente'])assert.ok(availableFrench.includes(label),label);
  assert.doesNotMatch(availableFrench,/Modifier la tâche/);
  assert.match(availableFrench,/Voir les affectations de la tâche/);
  for(const english of [true,false]){
    const unavailable=render(english,false);
    assert.ok(unavailable.includes(projectPlanningDependencyMessage(english)));
    assert.doesNotMatch(unavailable,/Predecessors|Prédécesseurs|Successors|Successeurs/);
  }
  assert.match(page,/onOpenTask=\{taskId=>replaceContext\(projectTaskDependencySelection\(taskId,planningTask\.id\)\)\}/);
  assert.match(page,/onReturnTask=\{taskId=>replaceContext\(projectTaskDependencySelection\(taskId\)\)\}/);
});
