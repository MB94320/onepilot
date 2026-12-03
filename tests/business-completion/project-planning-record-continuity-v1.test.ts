import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {delegatedWbsPath,delegatedPlanningRequest,planningWorkspaceQuery,projectRecordSelectionQuery,readPlanningWorkspace,readProjectRecordSelection,timelineMilestoneMatches,timelineProjectMatches,timelineProjectSearchText} from '../../src/lib/projects/planningWorkspaceNavigation.ts';

test('a planning record drawer survives F5 without dropping view, project or filters',()=>{
 const initial=new URLSearchParams('view=critical&projectId=project-1&status=active&q=jalon&foreign=kept');
 const opened=new URLSearchParams(projectRecordSelectionQuery(initial,'milestone-1'));
 assert.equal(readProjectRecordSelection(opened),'milestone-1');
 assert.equal(opened.get('view'),'critical');
 assert.equal(opened.get('projectId'),'project-1');
 assert.equal(opened.get('status'),'active');
 assert.equal(opened.get('q'),'jalon');
 assert.equal(opened.get('foreign'),'kept');
 const closed=new URLSearchParams(projectRecordSelectionQuery(opened,''));
 assert.equal(readProjectRecordSelection(closed),'');
 assert.equal(closed.get('recordId'),null);
 assert.equal(closed.get('projectId'),'project-1');
});

test('invalid oversized record context fails closed and the active page derives the drawer from filtered rows',()=>{
 const oversized='x'.repeat(129);
 assert.equal(readProjectRecordSelection(new URLSearchParams({recordId:oversized})), '');
 assert.equal(readProjectRecordSelection(new URLSearchParams('recordId=first&recordId=second')), '');
 assert.equal(new URLSearchParams(projectRecordSelectionQuery(new URLSearchParams('projectId=p1'),oversized)).has('recordId'),false);
 const page=readFileSync('src/components/projects/ProjectManagementPage.tsx','utf8');
 assert.match(page,/readProjectRecordSelection\(searchParams\)/);
 assert.match(page,/selected=resolveProjectRecordSelection\(rows,selectedRecordId\)/);
 assert.match(page,/projectRecordSelectionQuery\(current,row\?String\(row\.id\):'',dependencyFrom\)/);
 assert.match(page,/L’objet demandé n’est pas accessible dans le périmètre Projet filtré/);
 assert.doesNotMatch(page,/const \[selected, setSelected\] = useState/);
});

test('the active Timeline opens the exact visible milestone and uses the same filtered URL selection after F5',()=>{
 const route=readFileSync(new URL('../../src/app/[orgId]/(protected)/projects/timeline/page.tsx',import.meta.url),'utf8');
 const board=readFileSync(new URL('../../src/components/projects/ProjectTimelineBoard.tsx',import.meta.url),'utf8');
 const drawer=readFileSync(new URL('../../src/components/projects/ProjectTimelineMilestoneDrawer.tsx',import.meta.url),'utf8');
 const page=readFileSync(new URL('../../src/components/projects/ProjectManagementPage.tsx',import.meta.url),'utf8');
 assert.match(route,/mode="timeline"/);
 assert.match(board,/milestones\.filter\(\(row\) => !row\.archived_at\)/);
 assert.match(board,/milestonesByProject\.get\(String\(project\.id\)\)/);
 assert.match(board,/aria-label=\{`\$\{english\?'Open milestone':'Ouvrir le jalon'\}[^`]*`\} onClick=\{\(\)=>onOpenMilestone\(nextMilestone\)\}/);
 assert.match(page,/<ProjectTimelineBoard\s+projects=\{projectScope\}\s+milestones=\{rows\}\s+onOpenMilestone=\{openRow\}/);
 assert.match(page,/selected && \(mode==='timeline'\?\(!editing&&<ProjectTimelineMilestoneDrawer row=\{selected\} onClose=\{\(\)=>setSelected\(null\)\}\s+onEdit=\{timelineEditingAllowed&&selected\.archived_at===null\?/);
 assert.match(drawer,/label:copy\.planned,value:timelineDate\(row\.planned_date,english\)/);
 assert.match(drawer,/label:copy\.actual,value:timelineDate\(row\.actual_date,english\)/);
 const filters=new URLSearchParams('view=pilotage&projectId=atlas&status=active');
 const deepLink=new URLSearchParams(projectRecordSelectionQuery(filters,'milestone-atlas'));
 assert.equal(readProjectRecordSelection(deepLink),'milestone-atlas');
 assert.equal(projectRecordSelectionQuery(deepLink,''),filters.toString());
});

test('Timeline edits the exact milestone through the shared versioned form and reloads the same detail',()=>{
 const page=readFileSync('src/components/projects/ProjectManagementPage.tsx','utf8');
 const form=readFileSync('src/components/projects/ProjectEntityForm.tsx','utf8');
 assert.match(page,/mode==='timeline'&&editing \? \(\s*timelineEditProject&&<ProjectEntityForm[^>]+table="project_milestones"/);
 assert.match(page,/timelineEditingAllowed=Boolean\(canManage&&!tenant\.loading&&!tenant\.switching&&!tenant\.error&&\s*tenant\.active\?\.id===data\.organization\.id/);
 assert.match(page,/stored\.id!==editing\.id\|\|stored\.project_id!==editing\.project_id\|\|\s*stored\.organization_id!==data\.organization\.id\|\|stored\.archived_at!==null/);
 assert.match(page,/milestones:current\.milestones\.map\(item=>item\.id===stored\.id&&item\.project_id===stored\.project_id\?stored:item\)/);
 assert.match(page,/setSelected\(stored\)/);
 assert.match(page,/if \(row && mode === 'timeline'\) return;[^\r\n]*\r?\n\s+if \(row && mode !== "performance"\)/);
 assert.match(form,/versioned&&typeof row\.updated_at==='string'\?\{expectedUpdatedAt:row\.updated_at\}/);
 assert.match(form,/if\(table==='project_milestones'\)onVerifiedMilestone\?\.\(stored\)/);
});

test('Timeline defaults retain a scheduled milestone, including when no forecast date is recorded',()=>{
 const scope=readPlanningWorkspace(new URLSearchParams()).filters;
 assert.equal(timelineMilestoneMatches({planned_date:'2026-11-14',forecast_date:null,critical:true},scope),true);
});

test('Timeline URL date and criticality filters use the same milestone fields for the card and detail',()=>{
 const scope=readPlanningWorkspace(new URLSearchParams('start=2026-11-13&end=2026-11-14&critical=yes')).filters;
 const milestone={planned_date:'2026-11-14',forecast_date:null,critical:true};
 assert.equal(timelineMilestoneMatches(milestone,scope),true);
 assert.equal(timelineMilestoneMatches({...milestone,forecast_date:'2026-11-15'},scope),false);
 assert.equal(timelineMilestoneMatches({...milestone,planned_date:'2026-11-12'},scope),false);
 assert.equal(timelineMilestoneMatches({...milestone,critical:false},scope),false);
 assert.equal(timelineMilestoneMatches({...milestone,critical:false},{...scope,critical:'no'}),true);
 assert.equal(timelineMilestoneMatches({...milestone,critical:null},{...scope,critical:'no'}),false);
 assert.equal(timelineMilestoneMatches({critical:true},scope),false);
 const page=readFileSync(new URL('../../src/components/projects/ProjectManagementPage.tsx',import.meta.url),'utf8');
 const board=readFileSync(new URL('../../src/components/projects/ProjectTimelineBoard.tsx',import.meta.url),'utf8');
 assert.match(page,/mode==='timeline'\?timelineMilestoneMatches\(row,filters\)/);
 assert.match(page,/onChange\('critical',event\.target\.value\)/);
 assert.match(page,/Jalons prévus à partir du/);
 assert.match(board,/No milestone in the current scope/);
});

test('Timeline keeps a readable parent card for a milestone matched independently of the project title, status or owner',()=>{
 const scope=readPlanningWorkspace(new URLSearchParams('q=Kickoff&status=planned&managerId=milestone-owner&projectId=atlas&clientId=client-a')).filters;
 const atlas={id:'atlas',name:'Atlas Engineering',status:'active',project_manager_employee_id:'project-manager'};
 assert.equal(timelineProjectMatches(atlas,scope,'client-a',new Set(['atlas'])),true);
 assert.equal(timelineProjectMatches(atlas,scope,'client-a',new Set()),false);
 assert.equal(timelineProjectMatches(atlas,scope,'client-b',new Set(['atlas'])),false);
 assert.equal(timelineProjectMatches({...atlas,id:'orion'},scope,'client-a',new Set(['atlas','orion'])),false);
 assert.equal(timelineProjectMatches({...atlas,id:undefined},scope,'client-a',new Set(['atlas'])),false);
 const byProject=readPlanningWorkspace(new URLSearchParams('q=%20ATLAS%20&status=active&managerId=project-manager')).filters;
 assert.equal(timelineProjectMatches(atlas,byProject,'client-a',new Set()),true);
 assert.ok(timelineProjectSearchText(atlas).includes('atlas'));
 const page=readFileSync('src/components/projects/ProjectManagementPage.tsx','utf8');
 assert.match(page,/mode==='timeline'\?timelineProjectSearchText\(parent\):''/);
 assert.match(page,/enriched\.projects\.filter\(row=>timelineProjectMatches\(row,filters,projectClientFilterKey\(row\),visibleProjectIds\)\)/);
});

test('one project Planning grant selects WBS, Gantt and critical path on the same scoped route',()=>{
 const projectId='50000000-0000-4000-8000-000000000067';
 const legacyQuery=new URLSearchParams({access:'wbs',projectId});
 assert.deepEqual(delegatedPlanningRequest(Object.fromEntries(legacyQuery)),{kind:'delegated',projectId,view:'wbs'});
 for(const view of ['wbs','gantt','critical'] as const){
  const query=new URLSearchParams(planningWorkspaceQuery(legacyQuery,{view}));
  assert.deepEqual(delegatedPlanningRequest(Object.fromEntries(query)),{kind:'delegated',projectId,view});
  assert.deepEqual(delegatedPlanningRequest({view,projectId}),{kind:'standard'});
 }
 for(const query of [{access:'wbs'},{access:'wbs',projectId:'all'},{access:['wbs','wbs'],projectId},
  {access:'wbs',projectId,view:['gantt','wbs']},{access:'wbs',projectId:[projectId,projectId],view:'gantt'},
  {access:'wbs',projectId,view:'alerts'},{access:'wbs',projectId,view:'edit'}]){
  assert.deepEqual(delegatedPlanningRequest(query),{kind:'invalid'});
 }
 const route=readFileSync('src/app/[orgId]/(protected)/(project-planning-access)/projects/gantt/page.tsx','utf8');
 const page=readFileSync('src/components/projects/ProjectManagementPage.tsx','utf8');
 assert.match(route,/if\(request.kind==="invalid"\)return <DelegatedProjectWbs result=\{\{status:"denied"\}\}/);
 assert.match(page,/project_projects!project_tasks_project_id_fkey!inner\(id\)/);
 assert.match(page,/project_projects!project_dependencies_project_id_fkey!inner\(id\)/);
});

test('a confirmed delegation can link to the authenticated WBS route without granting authority',()=>{
 const projectId='50000000-0000-4000-8000-000000000075';
 const path=delegatedWbsPath('nexa-demo',projectId);
 assert.ok(path);
 const url=new URL(path,'https://p6one.example');
 assert.equal(url.pathname,'/nexa-demo/projects/gantt');
 assert.deepEqual(delegatedPlanningRequest(Object.fromEntries(url.searchParams)),{kind:'delegated',projectId,view:'wbs'});
 assert.equal(delegatedWbsPath('../asteria',projectId),null);
 assert.equal(delegatedWbsPath('nexa-demo','project-1'),null);
 const dialog=readFileSync('src/components/admin/AdminAccessDelegationDialog.tsx','utf8');
 assert.match(dialog,/active&&isAdminProjectDelegationOption\(rule\)&&rule\.scope_key==="projects\.planning"/);
 assert.match(dialog,/<Link href=\{href\} prefetch=\{false\}/);
});
