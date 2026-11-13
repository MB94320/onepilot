import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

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
