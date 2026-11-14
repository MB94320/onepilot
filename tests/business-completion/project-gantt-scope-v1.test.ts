import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {escapeP6CsvValue} from '../../src/lib/p6-ui/csvExport.ts';
import {p6WorksheetRows} from '../../src/lib/p6-ui/exportDisplay.ts';
import {groupProjectPlanningRows,isProjectPlanningSummary,planningDependencyIds,projectCriticalPathScope,projectPlanningNetworks,projectPlanningSummaryGroups} from '../../src/lib/projects/projectCriticalPath.ts';

const source=readFileSync('src/components/projects/ProjectGanttBoard.tsx','utf8');
const row=(id:string,project_id:string|null,start_date='2026-11-09',due_date='2026-11-10')=>({id,project_id,project_code:'DUPLICATE',start_date,due_date,status:'active'});

test('Gantt project view keeps overlapping display codes and unidentified projects in separate rows',()=>{
 const rows=[row('task-a','project-a'),row('task-b','project-b'),row('task-c',null),row('task-d',null)];
 const groups=groupProjectPlanningRows(rows);
 assert.deepEqual([...groups.keys()],['project-a','project-b','task:task-c','task:task-d']);
 assert.deepEqual([...groups.values()].map(group=>group.map(task=>task.id)),[['task-a'],['task-b'],['task-c'],['task-d']]);
 const networks=projectPlanningNetworks(rows,[]);
 assert.deepEqual(networks.map(network=>network.key),['project-a','project-b']);
 assert.match(source,/id: `project-\$\{projectKey\}`/);
 assert.match(source,/network\.projectDuration\?\?null/);
 assert.match(source,/item\.duration===null\?\(english\?'Unavailable':'Indisponible'\)/);
});

test('Gantt and PERT both evaluate the authorized in-project dependencies with no hidden successor',()=>{
 const tasks=[row('design','project-a'),row('review','project-a'),row('other','project-b')];
 const visible={project_id:'project-a',predecessor_task_id:'design',successor_task_id:'review',lag_days:1};
 const links=[visible,
  {project_id:'project-a',predecessor_task_id:'review',successor_task_id:'filtered-out'},
  {project_id:'project-b',predecessor_task_id:'review',successor_task_id:'design'},
  {project_id:'project-a',predecessor_task_id:'review',successor_task_id:'other'},
 ];
 const scope=projectCriticalPathScope('project-a',tasks,links);
 const [networkA,networkB]=projectPlanningNetworks(tasks,links);
 assert.deepEqual(networkA.dependencies,[visible]);
 assert.deepEqual(networkA.dependencies,scope.dependencies);
 assert.equal(networkA.network.error,null);
 assert.equal(networkA.network.projectDuration,5);
 assert.equal(networkB.network.projectDuration,2);
 assert.deepEqual(planningDependencyIds({predecessor_id:'before',successor_id:'after'}),{from:'before',to:'after'});
 assert.match(source,/scopedDependencies\.flatMap\(\(link\) =>/);
 assert.match(source,/const \{from,to\}=planningDependencyIds\(link\)/);
 assert.match(source,/predecessor\.source\.project_id!==link\.project_id/);
});

test('a true visible cycle still leaves the planned duration unavailable, and a milestone retains measured zero duration',()=>{
 const planned=[row('design','project-a'),row('review','project-a')];
 const cycle=[
  {project_id:'project-a',predecessor_task_id:'design',successor_task_id:'review'},
  {project_id:'project-a',predecessor_task_id:'review',successor_task_id:'design'},
 ];
 assert.equal(projectPlanningNetworks(planned,cycle)[0].network.projectDuration,null);
 const milestone={...row('gate','project-a'),task_kind:'milestone'};
 assert.equal(projectPlanningNetworks([milestone],[])[0].network.projectDuration,0);
 assert.match(source,/duration: typeof task\.duration_days==='number'\?task\.duration_days/);
});

test('Gantt export uses the displayed view and preserves missing versus measured zero duration',()=>{
 assert.match(source,/exportRows:GanttExportRow\[\]=items\.map\(item=>\(\{/);
 assert.match(source,/duration:item\.duration/);
 assert.match(source,/key:'duration',label:[^\n]+value:row=>row\.duration/);
 assert.match(source,/data=\{exportRows\}/);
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
 assert.equal(projectPlanningNetworks([summary,task],[])[0].network.projectDuration,2);
 assert.equal(projectPlanningNetworks([summary],[])[0].network.projectDuration,null);
 assert.match(source,/if \(view === "tasks"\) return normalized/);
 assert.match(source,/normalized\.filter\(item=>!isProjectPlanningSummary\(item\.source,summaries\)\)/);
 assert.match(source,/Figures reflect visible activities in the current scope/);
 assert.match(source,/agrégats portent sur les activités visibles du périmètre courant/);
});
