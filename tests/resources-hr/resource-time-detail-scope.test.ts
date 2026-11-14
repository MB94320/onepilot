import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {readTimeProjectDetail,resourceTimeScopeIncludes} from '../../src/lib/hr/resourceTimeProjects.ts';

const source=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
const tenant='org-a';
const employee='resource-a';
const annotations=[
 {id:'old-absence',organization_id:tenant,employee_id:employee,activity_date:'2026-10-30'},
 {id:'other-absence',organization_id:tenant,employee_id:'resource-b',activity_date:'2026-11-10'},
 {id:'start-holiday',organization_id:tenant,employee_id:employee,activity_date:'2026-11-09'},
 {id:'end-absence',organization_id:tenant,employee_id:employee,activity_date:'2026-11-13'},
 {id:'new-holiday',organization_id:tenant,employee_id:employee,activity_date:'2026-11-16'},
];

test('Ressource 360 or Staffing to Time detail cannot widen resource or inclusive period',()=>{
 const scope={resource:employee,period:'all',from:'2026-11-09',to:'2026-11-13'};
 const summary={id:'summary-project:atlas',detailRows:[{employee_id:employee,activity_date:'2026-11-10'}]};
 const restored=readTimeProjectDetail([summary],['summary-project:atlas']);
 assert.equal(restored,summary);
 const included=annotations.filter(row=>resourceTimeScopeIncludes(scope,row.employee_id,row.activity_date));
 assert.deepEqual(included.map(row=>row.id),['start-holiday','end-absence']);
 assert.equal(restored?.detailRows.length,1);
 assert.match(source,/from:assignmentContext\?\.from\?\?resourceContext\?\.from,to:assignmentContext\?\.to\?\?resourceContext\?\.to/);
 assert.match(source,/selectedTimeProject&&<ProjectDrawer[^>]+availabilityScope=\{availabilityScope\}/);
 assert.match(source,/mode=\{drawer\.mode\}\s+availabilityScope=\{availabilityScope\}/);
 assert.match(source,/const availability = availabilityRows\(summary,data,availabilityScope\)/);
});

test('time period filtering is shared by actual rows and contextual annotations before expansion',()=>{
 const now=new Date(2026,10,18,12);
 assert.equal(resourceTimeScopeIncludes({resource:'all',period:'previous_month'},employee,'2026-10-31',now),true);
 assert.equal(resourceTimeScopeIncludes({resource:'all',period:'previous_month'},employee,'2026-11-01',now),false);
 assert.equal(resourceTimeScopeIncludes({resource:employee,period:'current_month',from:'2026-10-28',to:'2026-11-02'},employee,'2026-10-31',now),false);
 assert.equal(resourceTimeScopeIncludes({resource:employee,period:'current_month',from:'2026-10-28',to:'2026-11-02'},employee,'2026-11-02',now),true);
 assert.equal(resourceTimeScopeIncludes({resource:employee,period:'all'},null,'2026-11-02',now),false);
 assert.equal(resourceTimeScopeIncludes({resource:'all',period:'all'},null,'2026-11-02',now),true);
 assert.match(source,/return resourceTimeScopeIncludes\(filters,entry\.employee_id,entry\.activity_date,now\)/);
 assert.match(source,/const employees = summary\.assignedEmployeeIds\s+\.filter\(id=>scope\.resource==='all'\|\|id===scope\.resource\)/);
 assert.match(source,/const start=scope\.from&&scope\.from>absence\.start_date\?scope\.from:absence\.start_date/);
 assert.match(source,/if\(!resourceTimeScopeIncludes\(scope,employee\.id,date,now\)\)return/);
});
