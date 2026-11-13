import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {staffingAssignmentTimeHref} from '../../src/lib/hr/staffingRecordNavigation.ts';

const source=readFileSync(new URL('../../src/components/projects/ProjectStaffingPanel.tsx',import.meta.url),'utf8');
const assignment={
 id:'11111111-1111-4111-8111-111111111111',
 project_id:'22222222-2222-4222-8222-222222222222',
 employee_id:'33333333-3333-4333-8333-333333333333',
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
 assert.match(source,/staffingTimeEligibleStatuses\.some\(status=>status===r\.assignment_status\)/);
 assert.match(source,/staffingAssignmentTimeHref\(resourcesOrgId,\{\.\.\.r,project_id:projectId\}\)/);
 assert.match(source,/>Ouvrir les temps<\/Link>/);
});

test('malformed assignment references and periods never produce a Time link',()=>{
 assert.equal(staffingAssignmentTimeHref('asteria-industries',{...assignment,id:'not-an-id'}),null);
 assert.equal(staffingAssignmentTimeHref('asteria-industries',{...assignment,employee_id:'not-an-id'}),null);
 assert.equal(staffingAssignmentTimeHref('asteria-industries',{...assignment,start_date:'2026-12-01',end_date:'2026-11-01'}),null);
});
