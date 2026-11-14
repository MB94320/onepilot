import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const source=readFileSync(new URL('../../src/components/hr/HrTimeActivitiesPage.tsx',import.meta.url),'utf8');

test('the time resource summary drawer is persisted in the active workspace URL',()=>{
 assert.match(source,/timeResourceSummary:''/);
 assert.match(source,/selectedResourceId=\{workspace\.timeResourceSummary\}/);
 assert.match(source,/onSelectedResourceIdChange=\{timeResourceSummary=>setWorkspace\(\{timeResourceSummary\}\)\}/);
 assert.match(source,/onClose=\{\(\)=>onSelectedResourceIdChange\(''\)\}/);
});

test('a persisted resource id can only resolve from the filtered canonical time rows',()=>{
 assert.match(source,/const rows = buildResourceProjectSummaries\(entries\)/);
 assert.match(source,/const current=consolidated\.find\(resource=>resource\.id===selectedResourceId\)/);
 assert.doesNotMatch(source,/setSelected\(row\.id\)/);
});

test('the summary detail keeps measured project and money evidence',()=>{
 assert.match(source,/contextKey="rh-time-resource-projects"/);
 assert.match(source,/valueTimeScope\(row\.sourceEntries,money/);
 assert.match(source,/exportConfig=\{\{fileName:'rh_temps_ressource_projet'\}\}/);
});

test('a time alert opens only an exact matching entry and returns with the same filters',()=>{
 const original=new URLSearchParams({tab:'alerts',timeAlert:'draft',resource:'employee',project:'project:project-a',period:'current-month'});
 const defaults={timeAlert:'',timeAlertEntry:''};
 const opened=new URLSearchParams(mergeWorkspaceQuery(original,defaults,{timeAlertEntry:'entry-a'}));
 assert.equal(opened.get('timeAlertEntry'),'entry-a');
 assert.equal(mergeWorkspaceQuery(opened,defaults,{timeAlertEntry:''}),original.toString());
 assert.match(source,/const selectedAlertEntry=alertEntries\?\.find\(row=>row\.id===workspace\.timeAlertEntry\)\?\?null/);
 assert.match(source,/rows=\{alertEntries\} canCopy=\{false\} canExport=\{false\}/);
 assert.match(source,/setWorkspace\(\{timeAlertEntry:row\.id\}\)/);
 assert.match(source,/Time entry unavailable/);
});

test('the exact alert entry exposes a read-only Project source only in the active tenant with its module',()=>{
 assert.match(source,/selectedAlertEntry&&capabilities\.canRead&&active\?\.id===data\.organization\.id&&\(orgId===active\.id\|\|orgId===active\.slug\)&&allowedModules\.includes\('projects'\)/);
 assert.match(source,/resourceTimeProjectSourceHref\(orgId,data\.organization\.id,selectedAlertEntry,data\.projects\)/);
 assert.match(source,/alertProjectHref&&<Link[^>]+href=\{alertProjectHref\} prefetch=\{false\}>\{english\?'Open source project':'Ouvrir le projet source'\}/);
});
