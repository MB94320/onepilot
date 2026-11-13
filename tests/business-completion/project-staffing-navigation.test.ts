import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectStaffingHref} from '../../src/lib/business/projectStaffingNavigation.ts';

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
