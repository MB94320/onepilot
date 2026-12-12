import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resourceWeeklyTimeReview,type WeeklyTimeReviewRow} from '../../src/lib/hr/resourceWeeklyTimeReview.ts';

const row=(id:string,date:string,org='org-a',person='colleague',hours:number|null=2):WeeklyTimeReviewRow=>
  ({id,date,organizationId:org,resourceId:person,project:'PRJ-001',hours,status:'approved'});
const visible=[
  row('sunday','2026-11-29'),
  row('monday','2026-11-23','org-a','colleague',0),
  row('outside','2026-11-30'),
  row('other-tenant','2026-11-25','org-b'),
  row('other-person','2026-11-25','org-a','outside-roster'),
  row('missing-hours','2026-11-25','org-a','colleague',null),
  row('invalid-date','2026-11-31'),
];
const allowed=[{id:'current-user'},{id:'colleague'}];

test('reads only exact organization, resource and week, including weekend and an explicit recorded zero',()=>{
  const result=resourceWeeklyTimeReview(visible,allowed,'org-a','colleague','2026-11-25','2026-12-12');
  assert.equal(result.from,'2026-11-23');
  assert.equal(result.to,'2026-11-29');
  assert.deepEqual(result.rows.map(entry=>[entry.id,entry.hours]),[['monday',0],['missing-hours',null],['sunday',2]]);
});

test('rejects a forged or revoked resource key without selecting another resource',()=>{
  const result=resourceWeeklyTimeReview(visible,[allowed[1]],'org-a','outside-roster','2026-11-25','2026-12-12');
  assert.equal(result.resourceId,'');
  assert.deepEqual(result.rows,[]);
  assert.deepEqual(resourceWeeklyTimeReview(visible,[],'org-a','colleague','2026-11-25','2026-12-12').rows,[]);
});

test('uses the latest valid recorded week for a sole authorized team member',()=>{
  const result=resourceWeeklyTimeReview(visible,[allowed[1]],'org-a','','2026-11-31','2026-12-12');
  assert.equal(result.resourceId,'colleague');
  assert.equal(result.from,'2026-11-30');
  assert.deepEqual(result.rows.map(entry=>entry.id),['outside']);
});

test('dates whose calendar week falls outside the supported ISO years cannot crash or expose other weeks',()=>{
  for(const invalid of ['0000-01-01','9999-12-31']){
    const result=resourceWeeklyTimeReview(visible,[allowed[1]],'org-a','colleague',invalid,'2026-12-12');
    assert.equal(result.from,'2026-11-30');
    assert.deepEqual(result.rows.map(entry=>entry.id),['outside']);
  }
});

test('the route connectors only pass current read candidates and keep the weekly write modal separate',()=>{
  const normal=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
  const founder=readFileSync('src/components/hr/NexaFounderRecordViews.tsx','utf8');
  const review=readFileSync('src/components/hr/ResourceWeeklyTimeReview.tsx','utf8');
  assert.match(normal,/timeScopeAvailable&&!query\.isFetching&&!query\.isPlaceholderData&&<ResourceWeeklyTimeReview[\s\S]+?rows=\{entries\.flatMap/);
  assert.match(normal,/const canOpenWeek=canWriteWeek&&!!selfEmployee/);
  assert.match(founder,/!query\.isFetching&&!query\.isError&&!employee\.isFetching&&!employee\.isError&&row&&resource&&\s*<ResourceWeeklyTimeReview[\s\S]+?rows=\{matches\?\[/);
  assert.match(review,/canExport=\{false\} canCopy=\{false\}/);
});
