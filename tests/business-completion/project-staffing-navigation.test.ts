import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectStaffingHref} from '../../src/lib/business/projectStaffingNavigation.ts';
import {
 projectTaskStaffingHref,projectTaskStaffingReceipt,projectTaskStaffingReturnHref,
 readProjectTaskStaffing,scopedProjectTaskStaffing,validProjectTaskStaffingInput,
} from '../../src/lib/projects/projectTaskStaffing.ts';
import type {ProjectStaffingAssignment} from '../../src/lib/projects/projectStaffingRead.ts';

test('Project 360 staffing links preserve tenant, exact project and canonical registry view',()=>{
 const needs=new URL(projectStaffingHref('org / one','project&A','needs')!,'http://localhost');
 assert.equal(needs.pathname,'/org%20%2F%20one/rh/charge');
 assert.deepEqual(Object.fromEntries(needs.searchParams),{charge_view:'needs',projectId:'project&A'});
 const assignments=new URL(projectStaffingHref('org / one','project&A','assignments')!,'http://localhost');
 assert.deepEqual(Object.fromEntries(assignments.searchParams),{charge_view:'assignments',projectId:'project&A'});
 assert.equal(projectStaffingHref('','project&A','needs'),null);
 assert.equal(projectStaffingHref('asteria','','needs'),null);
});

test('Project 360 exposes staffing only for the active tenant and both entitled modules',()=>{
 const source=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(source,/active\?\.id === data\.organization\.id[\s\S]{0,120}allowedModules\.includes\("projects"\) && allowedModules\.includes\("resources"\)[\s\S]{0,100}projectStaffingHref\(orgId,id,"needs"\)/);
 assert.match(source,/projectStaffingHref\(orgId,id,"assignments"\)/);
 assert.match(source,/staffingNeedsHref && <Link[^>]+href=\{staffingNeedsHref\}/);
 assert.match(source,/staffingAssignmentsHref && <Link[^>]+href=\{staffingAssignmentsHref\}/);
});

test('Staffing workspace consumes the exact URL project scope in both canonical registries',()=>{
 const page=readFileSync('src/app/[orgId]/(protected)/rh/charge/page.tsx','utf8');
 const needs=readFileSync('src/components/hr/ResourceStaffingNeeds.tsx','utf8');
 const assignments=readFileSync('src/components/hr/ResourceStaffingAssignments.tsx','utf8');
 assert.match(page,/projectId:'projectId'/);
 assert.match(page,/workspace\.projectId/);
 assert.match(page,/activeTab=.*workspace\.tab/);
 assert.match(page,/activeTab==='needs'&&<ResourceStaffingNeeds[^>]+projectId=\{filters\.projectId\}/);
 assert.match(page,/activeTab==='assignments'&&<ResourceStaffingAssignments[^>]+projectId=\{filters\.projectId\}/);
 assert.match(needs,/if\(projectId&&projectId!=='all'\)request=request\.eq\('project_id',projectId\)/);
 assert.match(assignments,/if\(projectId&&projectId!=='all'\)assignments=assignments\.eq\('project_id',projectId\)/);
});

const projectId='b0000000-0000-4000-8000-000000000001',otherProject='b0000000-0000-4000-8000-000000000002';
const taskId='b0000000-0000-4000-8000-000000000003',otherTask='b0000000-0000-4000-8000-000000000004';
const assignmentId='b0000000-0000-4000-8000-000000000005',personId='b0000000-0000-4000-8000-000000000006';
const task={id:taskId,name:'Integrate line',startDate:'2026-11-16',dueDate:'2026-11-20',plannedHours:26};
const input={id:assignmentId,taskId,employeeId:personId,needId:'',startDate:'2026-11-16',endDate:'2026-11-20',plannedHours:7.5,allocationPercent:23.47/100,reason:' Test allocation '};
const persisted:ProjectStaffingAssignment={id:assignmentId,task_id:taskId,employee_id:personId,staffing_need_id:null,assignment_status:'planned',
 start_date:input.startDate,end_date:input.endDate,planned_hours:input.plannedHours,allocation_percent:0.2347,assignment_reason:'Test allocation',updated_at:'2026-11-15T12:00:00Z'};
const taskHref=projectTaskStaffingHref('asteria-industries',projectId,taskId,'architecture',new URLSearchParams('wbsView=table&wbsFilters=code%3DWBS&q=test&return=%2Fother'));
const taskURL=new URL(taskHref!,'http://localhost');
const source={project:{id:projectId},tasks:[task,{...task,id:otherTask,plannedHours:10}],assignments:[persisted,
 {...persisted,id:'other',task_id:otherTask,planned_hours:10},
 {...persisted,id:'cancelled',assignment_status:'cancelled',planned_hours:10},
]};

test('WBS opens task staffing scoped to one verified task and returns to the exact selection after an independent URL read',()=>{
 const selection=readProjectTaskStaffing(new URLSearchParams(taskURL.search));
 const scope=scopedProjectTaskStaffing(projectId,source,selection);
 assert.equal(taskURL.pathname,`/asteria-industries/projects/${projectId}`);
 assert.equal(scope?.task.name,task.name);
 assert.deepEqual(scope?.assignments.map(row=>row.id),[assignmentId,'cancelled']);
 assert.equal(scope?.committedHours,7.5);
 assert.equal(scope?.remainingHours,18.5);
 assert.equal(projectTaskStaffingReturnHref('asteria-industries',projectId,selection,scope!.task),
  `/asteria-industries/projects/${projectId}?q=test&wbsView=table&wbsFilters=code%3DWBS&view=architecture&planningTask=${taskId}`);
 const zero=scopedProjectTaskStaffing(projectId,{...source,tasks:[{...task,plannedHours:0}],assignments:[]},selection);
 assert.equal(zero?.plannedHours,0);
 assert.equal(zero?.committedHours,0);
 assert.equal(scopedProjectTaskStaffing(projectId,{...source,tasks:[{...task,plannedHours:-1}]},selection)?.remainingHours,null);
});

test('unknown, repeated or wrong-project selections never show assignment rows or a forged exact return',()=>{
 const selection=readProjectTaskStaffing(taskURL.searchParams);
 assert.equal(scopedProjectTaskStaffing(otherProject,source,selection),null);
 assert.equal(scopedProjectTaskStaffing(projectId,undefined,selection),null);
 assert.equal(scopedProjectTaskStaffing(projectId,{...source,tasks:[task,task]},selection),null);
 assert.equal(projectTaskStaffingReturnHref('asteria-industries',projectId,selection,{...task,id:otherTask}),null);
 for(const key of ['view','projectStaffingTask','projectStaffingOrigin']){
  const duplicated=new URLSearchParams(taskURL.search);
  duplicated.append(key,duplicated.get(key)!);
  const scoped=readProjectTaskStaffing(duplicated);
  assert.equal(scoped.requested,true);
  assert.equal(scopedProjectTaskStaffing(projectId,source,scoped),null);
 }
});

test('task prefill respects the Planning dates; the read verifies exact committed contents before opening an assignment',()=>{
 assert.equal(validProjectTaskStaffingInput(input,task),true);
 assert.equal(validProjectTaskStaffingInput({...input,startDate:'2026-11-15'},task),false);
 assert.equal(validProjectTaskStaffingInput({...input,endDate:'2026-11-21'},task),false);
 assert.equal(validProjectTaskStaffingInput({...input,taskId:otherTask},task),false);
 assert.equal(validProjectTaskStaffingInput(input,{...task,startDate:''}),false);
 assert.equal(projectTaskStaffingReceipt(source.assignments,input)?.id,assignmentId);
 for(const rows of [[],[persisted,persisted],[{...persisted,employee_id:otherTask}],[{...persisted,task_id:otherTask}],[{...persisted,planned_hours:7.51}]]){
  assert.equal(projectTaskStaffingReceipt(rows,input),null);
 }
});

test('Project 360 mounts verified task staffing separately from the legacy team sources and uses read-only recovery',()=>{
 const detail=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 const panel=readFileSync('src/components/projects/ProjectStaffingPanel.tsx','utf8');
 const route=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/staffing/route.ts','utf8');
 assert.match(detail,/active\?\.id===data\.organization\.id[\s\S]{0,180}allowedModules\.includes\('projects'\) && allowedModules\.includes\('resources'\)/);
 assert.match(detail,/taskStaffingHref&&<Link href=\{taskStaffingHref\}/);
 assert.match(detail,/tab === "team" && !taskStaffingView && \([\s\S]{0,110}Affectations détaillées par tâche/);
 assert.match(panel,/enabled:!taskStaffing\.requested\|\|taskStaffingAuthorized/);
 assert.match(panel,/taskScope&&hasProjectTaskStaffingPeriod\(taskScope\.task\)&&data\?\.canWrite/);
 assert.match(panel,/if\(pendingTask\)\{await verifyTaskAssignment\(pendingTask\);return;\}\s+const persistedId=[^\r\n]*projectStaffingAssignmentId[^\r\n]*;\s+const response=await fetch\(url,\{method:'POST'/);
 assert.match(panel,/const fresh=await query\.refetch\(\);[\s\S]{0,350}projectTaskStaffingReceipt\(scope\.assignments,input\)/);
 const post=route.slice(route.indexOf('export async function POST'));
 assert.match(post,/^export async function POST[\s\S]*?if\(!sameOriginBusinessRequest\(request\)\)throw new OrganizationAuthorizationError\('INVALID_REQUEST',403\)/);
 assert.match(post,/const s=await scoped\(context,true\);await requireProjectEditAccess\(s\.orgId,s\.id\)/);
 assert.ok(post.indexOf('sameOriginBusinessRequest(request)')<post.indexOf('scoped(context,true)'));
});
