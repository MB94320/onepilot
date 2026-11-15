import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {readProjectDetailContext} from '../../src/lib/projects/projectDetailNavigation.ts';
import {projectStaffingSelectedAssignment,projectStaffingTimeHref,projectStaffingTimeOriginKey,staffingAssignmentTimeHref,staffingTimeContext} from '../../src/lib/hr/staffingRecordNavigation.ts';

const source=readFileSync(new URL('../../src/components/projects/ProjectStaffingPanel.tsx',import.meta.url),'utf8');
const assignment={
 id:'11111111-1111-4111-8111-111111111111',
 project_id:'22222222-2222-4222-8222-222222222222',
 employee_id:'33333333-3333-4333-8333-333333333333',
 assignment_status:'active',
 start_date:'2026-11-02',
 end_date:'2026-11-27',
};

test('project staffing opens the exact authorized assignment perimeter in Time',()=>{
 const href=staffingAssignmentTimeHref('asteria-industries',assignment);
 assert.ok(href);
 const url=new URL(href,'https://p6one.test');
 assert.equal(url.pathname,'/asteria-industries/rh/temps-activites');
 assert.equal(url.searchParams.get('timeAssignmentId'),assignment.id);
 assert.equal(url.searchParams.get('resource'),assignment.employee_id);
 assert.equal(url.searchParams.get('project'),`project:${assignment.project_id}`);
 assert.equal(url.searchParams.get('timeAssignmentFrom'),assignment.start_date);
 assert.equal(url.searchParams.get('timeAssignmentTo'),assignment.end_date);
});

test('the Project action remains gated by tenant module, visible resource and eligible status',()=>{
 assert.match(source,/allowedModules\.includes\('resources'\)/);
 assert.match(source,/peopleById\.has\(r\.employee_id\)/);
 assert.match(source,/staffingTimeEligibleStatuses\.some\(status=>status===row\.assignment_status\)/);
 assert.match(source,/projectStaffingTimeHref\(resourcesOrgId,\{\.\.\.row,project_id:projectId\},search\)/);
 assert.match(source,/Open time entries.*Ouvrir les temps/);
});

test('Project 360 restores the same visible staffing assignment and source filters after Time and F5',()=>{
 const org='asteria-industries';
 const original=new URLSearchParams('view=team&q=Atlas&scopeStatus=active&scopeFrom=2026-11-01&redirect=https://outside.invalid');
 const href=projectStaffingTimeHref(org,assignment,original);
 assert.ok(href);
 const time=new URL(href,'http://localhost');
 const filters=Object.fromEntries(time.searchParams) as Parameters<typeof staffingTimeContext>[1];
 const context=staffingTimeContext(org,filters,[assignment],new URL(time.href).searchParams);
 assert.equal(context?.returnModule,'projects');
 const back=new URL(context!.returnHref,'http://localhost');
 assert.equal(back.pathname,`/${org}/projects/${assignment.project_id}`);
 assert.equal(readProjectDetailContext(back.searchParams).view,'team');
 assert.deepEqual(Object.fromEntries(back.searchParams),{view:'team',q:'Atlas',scopeStatus:'active',scopeFrom:'2026-11-01',projectStaffingAssignment:assignment.id});
 assert.equal(projectStaffingSelectedAssignment([assignment],back.searchParams),assignment);
 assert.equal(projectStaffingSelectedAssignment([],back.searchParams),null);
 assert.equal(projectStaffingSelectedAssignment([assignment,{...assignment}],back.searchParams),null);
 back.searchParams.append('projectStaffingAssignment',assignment.id);
 assert.equal(projectStaffingSelectedAssignment([assignment],back.searchParams),null);
 assert.match(source,/const visibleAssignments=taskStaffing\.requested\?taskScope\?\.assignments\?\?\[\]:data\?\.assignments\?\?\[\]/);
 assert.match(source,/assignmentsReady\?projectStaffingSelectedAssignment\(visibleAssignments,search\)/);
 assert.match(source,/requestedAssignment&&assignmentsReady&&!selectedAssignment/);
 assert.match(source,/onView=\{\(\)=>selectAssignment\(r\.id\)\}/);
});

test('the Project detail route mounts the canonical assignment panel in the team view',()=>{
 const route=readFileSync(new URL('../../src/app/[orgId]/(protected)/projects/[id]/page.tsx',import.meta.url),'utf8');
 const detail=readFileSync(new URL('../../src/components/projects/ProjectDetailPage.tsx',import.meta.url),'utf8');
 assert.match(route,/<ProjectDetailPage params=\{params\} \{\.\.\.capabilities\}/);
 assert.match(detail,/const context=readProjectDetailContext\(searchParams,initialTab\),tab:TabKey=context\.view/);
 assert.match(detail,/\{tab === "team" && <ProjectStaffingPanel key=\{taskStaffingSelection\.id\?\?'project'\} orgId=\{orgId\} projectId=\{id\}/);
});

test('Project origin rejects malformed, conflicting and changed references while plain Time links keep the RH return',()=>{
 const org='asteria-industries';
 const href=projectStaffingTimeHref(org,assignment,new URLSearchParams('q=Atlas'));
 assert.ok(href);
 const time=new URL(href,'http://localhost');
 const filters=Object.fromEntries(time.searchParams) as Parameters<typeof staffingTimeContext>[1];
 for(const invalid of [
  `project=${assignment.employee_id}`,
  `project=${assignment.project_id}&project=${assignment.project_id}`,
  'https://outside.invalid',
 ]){
  const params=new URLSearchParams(time.search);
  params.set(projectStaffingTimeOriginKey,invalid);
  assert.equal(staffingTimeContext(org,filters,[assignment],params),null);
 }
 time.searchParams.set('timeAssignmentOrigin','charge_view=assignments');
 assert.equal(staffingTimeContext(org,filters,[assignment],time.searchParams),null);
 time.searchParams.delete(projectStaffingTimeOriginKey);
 assert.equal(staffingTimeContext(org,filters,[assignment],time.searchParams)?.returnModule,'resources');
});

test('malformed assignment references and periods never produce a Time link',()=>{
 assert.equal(staffingAssignmentTimeHref('asteria-industries',{...assignment,id:'not-an-id'}),null);
 assert.equal(staffingAssignmentTimeHref('asteria-industries',{...assignment,employee_id:'not-an-id'}),null);
 assert.equal(staffingAssignmentTimeHref('asteria-industries',{...assignment,start_date:'2026-12-01',end_date:'2026-11-01'}),null);
});
