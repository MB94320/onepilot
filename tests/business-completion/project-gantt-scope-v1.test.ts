import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import * as planningSource from '../../src/lib/projects/projectCriticalPath.ts';
import {canonicalDuration} from '../../src/lib/business/projectPlanning.ts';
import test from 'node:test';
import {escapeP6CsvValue} from '../../src/lib/p6-ui/csvExport.ts';
import {p6WorksheetRows} from '../../src/lib/p6-ui/exportDisplay.ts';
import {groupProjectPlanningRows,isProjectPlanningSummary,projectPlanningNetworks,projectPlanningSummaryGroups} from '../../src/lib/projects/projectCriticalPath.ts';

const source=readFileSync('src/components/projects/ProjectGanttBoard.tsx','utf8');
const row=(id:string,project_id:string|null,start_date='2026-11-09',due_date='2026-11-10')=>({id,project_id,project_code:'DUPLICATE',start_date,due_date,status:'active'});


test('fixed Project 360 Gantt preserves the project label for empty results and bounds rows, dependencies and clicks',()=>{
 const detail=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(detail,/projectScope=\{\{organizationId:data\.organization\.id,projectId:project\.id,label:/);
 for(const table of ['project_tasks','project_dependencies']){
  assert.match(detail,new RegExp("supabase\\.from\\('"+table+"'\\)\\.select\\('\\*',\\{count:'exact'\\}\\)\\s+\\.eq\\('organization_id',organization\\.id\\)\\.eq\\('project_id',projectId\\)"));
 }
 const updates:Record<string,string>[]=[];
 const opened:string[]=[];
 const context={ganttScale:'week',ganttView:'tasks',ganttDetails:'yes',ganttCritical:'no'};
 let language='FR';
 const button=({children,title}:React.PropsWithChildren<{title?:string}>)=>React.createElement('button',{title},children);
 const visual=({betweenActions}:React.PropsWithChildren<{betweenActions?:React.ReactNode}>)=>React.createElement('div',null,betweenActions);
 const compilerOptions={module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022};
 const compiled=ts.transpileModule(source,{compilerOptions}).outputText;
 const component={} as typeof import('../../src/components/projects/ProjectGanttBoard');
 const require=createRequire(import.meta.url);
 const stubs:Record<string,unknown>={
  react:{useMemo:(calculate:()=>unknown)=>calculate(),useEffect:()=>{},useRef:()=>({current:null}),useId:()=>':gantt:'},
  '@/components/p6/P6Primitives':{P6Button:button},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
  '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:()=>[context,(patch:Record<string,string>)=>{updates.push(patch);Object.assign(context,patch);}]},
  '@/components/hr/HrReferenceUi':{HrStatusBadge:()=>null},
  '@/components/golden/GoldenPage':{goldenSectionTitleClassName:'title',goldenPanelClassName:'panel'},
  '@/components/ui/ActionMenu':{default:()=>null},
  '@/components/ui/DataExportMenu':{default:()=>React.createElement('span',null,'Extract result')},
  '@/components/projects/ProjectVisualActions':{default:visual},
  '@/lib/p6-ui/formatters':formatters,
  '@/lib/projects/projectCriticalPath':planningSource,
  '@/lib/business/projectPlanning':{canonicalDuration},
 };
 new Function('require','exports',compiled)((id:string)=>stubs[id]??require(id),component);
 const projectScope={organizationId:'asteria',projectId:'project-a',label:'AST-42 · Atlas'};
 const visible={...row('task-a','project-a'),organization_id:'asteria',code:'WBS-1',name:'Authorized Atlas activity'};
 const foreignProject={...row('task-a','project-b'),organization_id:'asteria',code:'WBS-2',name:'Other project'};
 const foreignTenant={...row('task-b','project-a'),organization_id:'nexa',code:'WBS-3',name:'Foreign tenant'};
 const alienEdge={project_id:'project-a',organization_id:'nexa',predecessor_task_id:'unknown',successor_task_id:visible.id};
 const props={projectScope,tasks:[],authorizedTasks:[visible,foreignProject,foreignTenant],dependencies:[alienEdge],onRetryDependencies:()=>{},canExport:true,onViewTask:(row:Record<string,unknown>)=>opened.push(String(row.id))};
 const html=(tree:React.ReactNode)=>renderToStaticMarkup(tree);
 const empty=html(component.default(props));
 assert.match(empty,/Planification détaillée · AST-42 · Atlas/);
 assert.match(empty,/Aucune tâche datée à afficher/);
 assert.match(empty,/data-visual-kind="gantt"/);
 assert.doesNotMatch(empty,/Tous les projets/);
 assert.match(empty,/Synthèse du projet/);
 language='EN';
 assert.match(html(component.default(props)),/Detailed schedule · AST-42 · Atlas/);
 assert.match(html(component.default({...props,projectScope:undefined})),/Detailed schedule · All projects/);
 const tree=component.default({...props,tasks:[visible,foreignProject,foreignTenant]});
 const mark=html(tree);
 assert.match(mark,/Authorized Atlas activity/);
 assert.match(mark,/Extract result/);
 assert.doesNotMatch(mark,/Other project|Foreign tenant|Critical path unavailable/);
 type ActionProps={children?:React.ReactNode;title?:string;onClick?:()=>void};
 function action(node:React.ReactNode,match:(props:ActionProps)=>boolean):ActionProps|undefined{
  if(!React.isValidElement<ActionProps>(node))return;
  if(match(node.props)&&node.props.onClick)return node.props;
  return React.Children.toArray(node.props.children).map(child=>action(child,match)).find(Boolean);
 }
 const open=action(tree,value=>value.title==='WBS-1 · Authorized Atlas activity');
 assert.ok(open);
 open.onClick?.();
 assert.deepEqual(opened,['task-a']);
 const summary=action(tree,value=>React.Children.toArray(value.children).includes('Project summary'));
 assert.ok(summary);
 summary.onClick?.();
 assert.deepEqual(updates,[{ganttView:'projects'},{ganttCritical:'no'}]);
 const grouped=html(component.default({...props,tasks:[visible,foreignProject,foreignTenant]}));
 assert.match(grouped,/AST-42 · Atlas/);
 assert.doesNotMatch(grouped,/Other project|Foreign tenant/);
 const missingEdge={...alienEdge,organization_id:'asteria'};
 const missing=html(component.default({...props,tasks:[visible],dependencies:[missingEdge]}));
 assert.match(missing,/Critical path unavailable/);
 assert.doesNotMatch(missing,/Extract result/);
});

test('Gantt project view keeps overlapping display codes and unidentified projects in separate rows',()=>{
 const rows=[row('task-a','project-a'),row('task-b','project-b'),row('task-c',null),row('task-d',null)];
 const groups=groupProjectPlanningRows(rows);
 assert.deepEqual([...groups.keys()],['project-a','project-b','task:task-c','task:task-d']);
 assert.deepEqual([...groups.values()].map(group=>group.map(task=>task.id)),[['task-a'],['task-b'],['task-c'],['task-d']]);
 const networks=projectPlanningNetworks(rows,[],rows);
 assert.deepEqual(networks.map(network=>network.key),['project-a','project-b']);
 assert.match(source,/id: `project-\$\{projectKey\}`/);
 assert.match(source,/network\.projectDuration\?\?null/);
 assert.match(source,/item\.duration===null\?\(english\?'Unavailable':'Indisponible'\)/);
});

test('display filters do not recalculate CPM, but only visible dependency endpoints can open',()=>{
 const tasks=[row('design','project-a'),row('review','project-a'),row('hidden','project-a'),row('other','project-b')];
 const visibleTasks=[tasks[1],tasks[3]];
 const visible={project_id:'project-a',predecessor_id:'design',successor_id:'review',lag_days:1};
 const links=[visible,{project_id:'project-a',predecessor_task_id:'review',successor_task_id:'hidden'}];
 const [networkA,networkB]=projectPlanningNetworks(visibleTasks,links,tasks);
 assert.equal(networkA.hiddenActivities,2);
 assert.deepEqual(networkA.visibleTasks.map(task=>task.id),['review']);
 assert.deepEqual(networkA.network.nodes.map(task=>task.id),['review']);
 assert.deepEqual(networkA.network.links,[]);
 assert.deepEqual(networkA.network.nodes[0].successors,[]);
 assert.equal(networkA.network.nodes[0].earliestStart,3);
 assert.equal(networkA.network.error,null);
 assert.equal(networkA.network.projectDuration,7);
 assert.equal(networkB.network.projectDuration,2);
 assert.match(source,/scopedDependencies\.flatMap\(\(link\) =>/);
 assert.match(source,/const \{from,to\}=link/);
 assert.match(source,/predecessor\.source\.project_id!==link\.projectId/);
 assert.match(source,/critical: link\.critical/);
 assert.match(source,/const predecessorStarts=link\.type==='SS'\|\|link\.type==='SF'/);
 assert.match(source,/const successorFinishes=link\.type==='FF'\|\|link\.type==='SF'/);
});

test('a true visible cycle still leaves the planned duration unavailable, and a milestone retains measured zero duration',()=>{
 const planned=[row('design','project-a'),row('review','project-a')];
 const cycle=[
  {project_id:'project-a',predecessor_task_id:'design',successor_task_id:'review'},
  {project_id:'project-a',predecessor_task_id:'review',successor_task_id:'design'},
 ];
 assert.equal(projectPlanningNetworks(planned,cycle,planned)[0].network.projectDuration,null);
 const milestone={...row('gate','project-a'),task_kind:'milestone'};
 assert.equal(projectPlanningNetworks([milestone],[],[milestone])[0].network.projectDuration,0);
 assert.match(source,/duration: canonicalDuration\(task\)/);
});

test('Gantt export uses the displayed view and preserves missing versus measured zero duration',()=>{
 assert.match(source,/exportRows:GanttExportRow\[\]=items\.map\(item=>\(\{/);
 assert.match(source,/duration:item\.duration/);
 assert.match(source,/key:'duration',label:[^\n]+value:row=>row\.duration/);
 assert.match(source,/data=\{exportRows\}/);
 assert.match(source,/canExtract=canExport&&networks\.length>0&&networks\.every\(item=>!item\.network\.error\)/);
 assert.match(source,/betweenActions=\{canExtract&&<DataExportMenu/);
 assert.equal(escapeP6CsvValue(null),'');
 assert.equal(escapeP6CsvValue(0),'0');
 assert.deepEqual(p6WorksheetRows([{duration:null},{duration:0}],[{label:'Duration',value:row=>row.duration}]).values,[['Duration'],[null],[0]]);
 const serializer=readFileSync('src/components/ui/DataExportMenu.tsx','utf8');
 assert.match(serializer,/p6WorksheetRows\(data,columns\)/);
});

test('project Gantt aggregates only activity dates and workload in its current scope',()=>{
 const summary={...row('package','project-a','2026-11-02','2026-11-27'),task_kind:'summary'};
 const task=row('activity','project-a');
 const sameIdOtherProject=row('package','project-b');
 const legacyParent=row('legacy','project-b');
 const legacyChild={...row('child','project-b'),parent_task_id:'legacy'};
 const groups=projectPlanningSummaryGroups([summary,task,sameIdOtherProject,legacyParent,legacyChild]);
 assert.equal(isProjectPlanningSummary(summary,groups),true);
 assert.equal(isProjectPlanningSummary(task,groups),false);
 assert.equal(isProjectPlanningSummary(sameIdOtherProject,groups),false);
 assert.equal(isProjectPlanningSummary(legacyParent,groups),true);
 assert.equal(isProjectPlanningSummary(legacyChild,groups),false);
 assert.equal(projectPlanningNetworks([summary,task],[],[summary,task])[0].network.projectDuration,2);
 assert.equal(projectPlanningNetworks([summary],[],[summary])[0].network.projectDuration,null);
 assert.match(source,/if \(view === "tasks"\) return normalized/);
 assert.match(source,/normalized\.filter\(item=>!isProjectPlanningSummary\(item\.source,summaries\)\)/);
 assert.match(source,/projectPlanningSummaryGroups\(authorizedTasks\)/);
 assert.match(source,/Figures reflect visible activities in the current scope/);
 assert.match(source,/agrégats portent sur les activités visibles du périmètre courant/);
});
