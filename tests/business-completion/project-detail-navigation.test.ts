import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readProjectDetailContext,readProjectPlanningMilestone,projectDetailQuery,projectDetailViewUpdate,projectDetailViews,projectPlanningTaskId,projectResourceProjectionHref,projectResourceProjectionReturnHref} from '../../src/lib/projects/projectDetailNavigation.ts';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
test('all Project 360 views restore their context from the URL without a Home fallback',()=>{
 for(const view of projectDetailViews){const query=new URLSearchParams({view,q:'QA',scopeStatus:'open',scopeFrom:'2026-10-01',scopeTo:'2026-10-31',skillChapter:'engineering',skillResource:'resource-id'});const current=readProjectDetailContext(query,'team');assert.equal(current.view,view);assert.equal(current.search,'QA');assert.equal(current.status,'open');assert.equal(current.from,'2026-10-01');assert.equal(current.to,'2026-10-31');assert.equal(current.skillChapter,'engineering');assert.equal(current.skillResource,'resource-id');}
 assert.equal(readProjectDetailContext(new URLSearchParams('view=unknown'),'quality').view,'quality');
});
test('changing a view or resetting filters preserves the project route and unrelated object links',()=>{
 const initial=new URLSearchParams('view=team&q=QA&scopeStatus=open&requirementId=existing&skillLevel=3');
 const next=new URLSearchParams(projectDetailQuery(initial,{view:'quality'}));
 assert.equal(next.get('q'),'QA');assert.equal(next.get('scopeStatus'),'open');assert.equal(next.get('requirementId'),'existing');
 const reset=new URLSearchParams(projectDetailQuery(next,{q:'',scopeStatus:''}));assert.equal(reset.get('q'),null);assert.equal(reset.get('view'),'quality');assert.equal(reset.get('skillLevel'),'3');
 const page=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');assert.match(page,/readProjectDetailContext\(searchParams,initialTab\)/);assert.doesNotMatch(page,/\[tab, setTab\] = useState/);assert.match(page,/window\.history\.replaceState/);
});

test('Planning returns from the exact project resource projection after F5 and a sub-view change',()=>{
 const project='30000000-0000-4000-8000-000000000001';
 const org='asteria-industries';
 const initial=new URLSearchParams('q=review&scopeStatus=open&scopeFrom=2026-11-01&scopeTo=2026-11-30&ganttScale=month&ganttView=projects&ganttDetails=no&ganttCritical=yes&planningTask=ignored');
 const entry=projectResourceProjectionHref(org,project,'planning',initial);
 assert.ok(entry);
 const url=new URL(entry,'http://local-test');
 assert.equal(url.pathname,'/'+org+'/projects/'+project+'/ressources');
 assert.equal(url.searchParams.get('returnView'),'planning');
 assert.equal(url.searchParams.get('planningTask'),null);
 url.search=mergeWorkspaceQuery(url.searchParams,{resource_projection:'capacity',resource_skill:''},{resource_projection:'skills',resource_skill:'local-skill'});
 const reloaded=new URL(url.toString());
 const destination=projectResourceProjectionReturnHref(org,project,reloaded.searchParams);
 assert.ok(destination);
 const returned=new URL(destination,'http://local-test');
 assert.equal(returned.pathname,'/'+org+'/projects/'+project);
 const context=readProjectDetailContext(returned.searchParams);
 assert.equal(context.view,'planning');
 for(const key of ['q','scopeStatus','scopeFrom','scopeTo','ganttScale','ganttView','ganttDetails','ganttCritical']){
  assert.equal(returned.searchParams.get(key),initial.get(key),key);
 }
 for(const key of ['resource_projection','resource_skill','returnView','planningTask']){
  assert.equal(returned.searchParams.get(key),null,key);
 }
 const detail=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 const resource=readFileSync('src/components/projects/ProjectResourceProjectionPage.tsx','utf8');
 assert.match(detail,/projectResourceProjectionHref\(orgId,id,tab,searchParams\)/);
 assert.match(detail,/<Link[^>]+href=\{resourceProjectionHref\}/);
 assert.match(resource,/const search=useSearchParams\(\)/);
 assert.match(resource,/projectResourceProjectionReturnHref\(organizationId,projectId,search\)/);
 assert.match(resource,/<Link[^>]+href=\{returnHref\}/);
});

test('resource return ignores foreign ids, arbitrary URLs and ambiguous filter values',()=>{
 const project='30000000-0000-4000-8000-000000000001';
 const org='asteria-industries';
 const foreign=new URLSearchParams('returnView=planning&projectId=nexa&organizationId=orion&returnHref=https%3A%2F%2Fexample.test&planningTask=outside&ganttScale=day&ganttScale=week&q=retained');
 assert.equal(projectResourceProjectionReturnHref(org,project,foreign),'/'+org+'/projects/'+project+'?q=retained&view=planning');
 const ambiguous=new URLSearchParams('returnView=planning&returnView=quality&ganttView=projects&q=discarded');
 assert.equal(projectResourceProjectionReturnHref(org,project,ambiguous),'/'+org+'/projects/'+project+'?view=team');
 assert.equal(projectResourceProjectionReturnHref(org,'../../../outside',foreign),null);
});

test('Project 360 assigns the active workflow and existing editors to Golden shell slots', () => {
 const path = 'src/components/projects/ProjectDetailPage.tsx';
 const page = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
 function findComposition(node: ts.Node): ts.ObjectLiteralExpression | undefined {
  if (ts.isJsxOpeningElement(node) && node.tagName.getText(page) === 'P6PageShell') {
   for (const attribute of node.attributes.properties) {
    if (!ts.isJsxAttribute(attribute) || attribute.name.getText(page) !== 'composition') continue;
    const initializer = attribute.initializer;
    if (initializer && ts.isJsxExpression(initializer) && initializer.expression && ts.isObjectLiteralExpression(initializer.expression)) {
     return initializer.expression;
    }
   }
  }
  return ts.forEachChild(node, findComposition);
 }
 const composition = findComposition(page);
 assert.ok(composition);
 const slots = new Map(composition.properties.filter(ts.isPropertyAssignment).map(property => [
  property.name.getText(page), property.initializer.getText(page),
 ]));
 assert.match(slots.get('header') ?? '', /primaryAction=\{tab === "team"/);
 assert.match(slots.get('kpis') ?? '', /Avancement physique/);
 assert.match(slots.get('scope') ?? '', /<GoldenFilterBlock/);
 assert.match(slots.get('selector') ?? '', /<P6WorkflowSelector[^>]*label="Section du workflow"/);
 const form = slots.get('form') ?? '';
 assert.match(form, /^hasOpenForm &&/);
 for (const name of ['CanonicalQualityRecordForm', 'ProjectEntityForm', 'SatisfactionForm', 'ProjectTaskEditDrawer', 'ProjectSkillRequirementsForm', 'ProjectDeliverableCreateForm']) {
  assert.ok(form.includes('<' + name), name + ' must render through the form slot');
 }
 assert.match(form, /\(tab==='quality'\|\|canCreatePlanningDeliverable\)&&canManage&&deliverableCreating/);
 assert.match(form, /canSave=\{canManage\}/);
});

test('the Project 360 assistant shortcut scopes the exact dossier to its tenant and both modules', () => {
 const page = readFileSync('src/components/projects/ProjectDetailPage.tsx', 'utf8');
 assert.match(page, /const assistantHref = active\?\.id === data\.organization\.id\s*&& allowedModules\.includes\("projects"\) && allowedModules\.includes\("documents"\)\s*\? pulseProjectLaunchHref\(orgId,id,tab\) : null/);
 assert.match(page, /assistantHref && <Link className=\{goldenSecondaryButtonClassName\} href=\{assistantHref\} prefetch=\{false\}/);
 assert.match(page, /<P6PulseIcon className="h-4 w-4" aria-hidden \/>\s*\{english\?'Prepare a summary with P6ONE Pulse':'Préparer le résumé avec P6ONE Pulse'\}/);
});

test('Project 360 opens the nonconformities register in the current project scope', () => {
 const page = readFileSync('src/components/projects/ProjectDetailPage.tsx', 'utf8');
 const destination = readFileSync('src/app/[orgId]/(protected)/qualite/non-conformite/page.tsx','utf8');
 const registry = readFileSync('src/components/platform/OperationalModulePage.tsx','utf8');
 assert.match(page, /qualite\/non-conformite\?projectId=\$\{encodeURIComponent\(id\)\}&view=pilotage/);
 assert.match(destination, /<OperationalModulePage params=\{params\} mode="nonconformities"/);
 assert.match(registry, /qualityContextAliases=\{search:'q',project:'projectId'\}/);
 assert.match(registry, /const allowedQualityViews:Tab\[\]=\['summary','pilotage'/);
 assert.match(registry, /\(!project \|\| row.project_id === project\)/);
});

test('Project 360 opens a scoped Gantt task in READ and restores planning on close and F5',()=>{
 const task='7414c12d-a00e-4450-821f-7f09455b868e';
 const start=new URLSearchParams('view=planning&q=Integration&scopeStatus=active&ganttScale=month&ganttCritical=yes');
 const selected=new URLSearchParams(projectDetailQuery(start,{view:'planning',planningTask:task}));
 assert.equal(projectPlanningTaskId(readProjectDetailContext(selected).planningTask),task);
 assert.equal(projectPlanningTaskId(task.toUpperCase()),task);
 assert.equal(projectPlanningTaskId('T-1001'),null);
 assert.equal(projectDetailQuery(selected,{planningTask:''}),start.toString());
 const detail=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 const gantt=readFileSync('src/components/projects/ProjectGanttBoard.tsx','utf8');
 assert.match(detail,/const taskInProject=\(task:AnyRow\)=>task\.organization_id===data\.organization\.id&&task\.project_id===project\.id/);
 assert.match(detail,/scopedTasks\.find\(\(task:AnyRow\)=>taskInProject\(task\)&&projectPlanningTaskId\(task.id\)===planningTaskId\)/);
 assert.match(detail,/if\(planningTask&&taskInProject\(task\)\)replaceContext/);
 assert.match(detail,/onViewTask=\{openPlanningTask\}\s+onEditTask=\{canEditTask \? setTaskEditing : undefined\}/);
 assert.match(detail,/canOpenTaskStaffing=!tenantLoading&&!tenantSwitching&&!tenantError&&active\?\.id===data\.organization\.id\s*&& \(active\?\.id===orgId\|\|active\?\.slug===orgId\) && allowedModules\.includes\('projects'\) && allowedModules\.includes\('resources'\)/);
 assert.match(detail,/taskStaffingHref=canOpenTaskStaffing&&planningTask&&!planningTask\.archived_at\s*\?projectTaskStaffingHref\(orgId,id,planningTask\.id,taskView,searchParams\):null/);
 assert.match(detail,/actions=\{planningTask&&<>\{taskStaffingHref&&<Link href=\{taskStaffingHref\}[\s\S]*?<\/Link>\}\{canEditTask&&<P6Button/);
 assert.match(detail,/canEditTask=canManage&&data\.dependenciesAvailable/);
 assert.match(detail,/planningTaskRequested&&!taskEditing&&!deliverableCreating&&!projectDeliverableRequested&&!milestoneCreating&&<P6Drawer/);
 assert.match(detail,/canEditTask && taskEditing && \(\s*<ProjectTaskEditDrawer/);
 assert.match(detail,/onClose=\{\(\) => setTaskEditing\(null\)\}/);
 assert.match(detail,/Task unavailable/);
 assert.match(gantt,/const openTask=onViewTask\?\?onEditTask/);
 assert.match(gantt,/onClick=\{\(\) => openTask\(item.source\)\}/);
});


test('Gantt lists unscheduled tasks outside the timeline with the same consult action',()=>{
 const gantt=readFileSync('src/components/projects/ProjectGanttBoard.tsx','utf8');
 assert.match(gantt,/const plotted = new Set\(normalized\.map\(task => task\.id\)\)/);
 assert.match(gantt,/!plotted\.has\(text\(task\.id\)\)/);
 assert.match(gantt,/undated\.map\(task =>[\s\S]*?onClick=\{\(\) => openTask\(task\)\}/);
 assert.match(gantt,/Select a task to view its details/);
 assert.doesNotMatch(gantt,/Double-cliquer une tâche pour la modifier/);
});

test('both WBS representations use the canonical task consultation and retain a separate write action',()=>{
 const board=readFileSync('src/components/projects/ProjectWbsBoard.tsx','utf8');
 const page=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(board,/onClick=\{\(\)=>onOpenTask\(task\)\}/);
 assert.match(board,/onOpenTask=\{onView\?\?onEdit\?\?setViewed\}/);
 assert.match(board,/onSelect=\{viewTask\}/);
 assert.match(board,/onView=\{\(\) => viewTask\(row\)\}/);
 assert.match(board,/onEdit=\{onEdit \? \(\) => onEdit\(row\) : undefined\}/);
 assert.match(page,/<ProjectWbsBoard[^>]+onView=\{task=>openTask\(task,'architecture'\)\}/);
 assert.match(page,/planningTaskRequested=\(tab==='planning'\|\|tab==='architecture'\)&&Boolean\(context\.planningTask\)/);
 const task='7414c12d-a00e-4450-821f-7f09455b868e';
 const url=new URLSearchParams({view:'architecture',planningTask:task,wbsView:'table'});
 const refreshed=readProjectDetailContext(url);
 assert.equal(refreshed.view,'architecture');
 assert.equal(refreshed.planningTask,task);
 const ambiguous=new URLSearchParams(url);
 ambiguous.append('planningTask',task);
 assert.equal(readProjectDetailContext(ambiguous).planningTask,'');
 const next=new URLSearchParams(projectDetailQuery(url,projectDetailViewUpdate('quality')));
 assert.equal(next.get('planningTask'),null);
 assert.equal(next.get('wbsView'),'table');
});

test('Project Planning opens the selected milestone, restores it after F5 and retains the planning scope on close',()=>{
 const milestone='7414c12d-a00e-4450-821f-7f09455b868e';
 const params=new URLSearchParams({view:'planning',planningMilestone:milestone,q:'qa',ganttScale:'month'});
 assert.deepEqual(readProjectPlanningMilestone(params),{requested:true,id:milestone});
 const closed=new URLSearchParams(projectDetailQuery(params,{planningMilestone:''}));
 assert.deepEqual(readProjectPlanningMilestone(closed),{requested:false,id:null});
 assert.equal(closed.get('q'),'qa');
 const changed=new URLSearchParams(projectDetailQuery(params,projectDetailViewUpdate('architecture')));
 assert.equal(changed.has('planningMilestone'),false);
 params.append('planningMilestone',milestone);
 assert.deepEqual(readProjectPlanningMilestone(params),{requested:true,id:null});
 const page=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(page,/scopedMilestones\.find\(\(row:AnyRow\)=>projectPlanningTaskId\(row\.id\)===milestoneSelection\.id\)/);
 assert.match(page,/planningMilestoneRequested&&!entityEditing&&!deliverableCreating&&!projectDeliverableRequested&&!milestoneCreating&&\(planningMilestone\?<ProjectTimelineMilestoneDrawer/);
 assert.match(page,/onEdit=\{deliveryEditorCanSave\?\(\)=>setEntityEditing\(\{table:'project_milestones',row:planningMilestone\}\):undefined\}/);
 assert.match(page,/onView=\{row=>row\.sourceTable==='project_milestones'\?openPlanningMilestone\(row\):openProjectDeliverable\(row,'cockpit'\)\}/);
 assert.match(page,/if\(!onView\|\|onView\(row\)===false\)setSelected\(row\)/);
});

test('Golden cockpit and dedicated cost curves occupy standard chart tracks', () => {
  const cockpit = readFileSync(new URL('../../src/components/projects/ProjectDetailPage.tsx', import.meta.url), 'utf8');
  const pair = cockpit.match(/tab === "cockpit" && \([\s\S]*?<P6ChartGrid>([\s\S]*?)<\/P6ChartGrid>/)?.[1];
  assert.ok(pair);
  assert.match(pair, /Courbe en S du projet[\s\S]*?Radar de satisfaction client/);
  assert.doesNotMatch(pair, /width="full"/);
  const portfolio = readFileSync(new URL('../../src/components/projects/ProjectAnalyticsPanel.tsx', import.meta.url), 'utf8');
  assert.match(portfolio, /<P6ChartGrid><ProjectCostSCurve.*?canExport=\{projectActions\?\.canExport === true\}/);
  const curve = readFileSync(new URL('../../src/components/projects/ProjectCostSCurve.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(curve, /width="full"/);
  assert.match(curve, /<ProjectChartPanel[^>]*canExport=\{canExport\}[^>]*exportConfig/);
  assert.match(curve, /<P6ChartTooltip\s*\/>/);
  assert.match(curve, /<P6Accordion title=\{t\("Périodes sources dans Finance"/);
});
