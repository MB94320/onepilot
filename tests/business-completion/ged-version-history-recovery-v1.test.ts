import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {documentVersionReadProjection} from '../../src/lib/business/documentReferences.ts';

const first={id:'f5800000-0000-4000-8000-000000000042',version_number:2,status:'review',created_at:'2026-11-14T09:00:00.000Z'};

test('historical rows cannot reuse one version identifier for two version numbers',()=>{
 assert.throws(()=>documentVersionReadProjection([first,{...first,version_number:1,created_at:'2026-11-01T09:00:00.000Z'}]),/DOCUMENT_VERSION_SOURCE_INCOMPATIBLE/);
});

test('a failed comparison-only address can return to the current record without retrying or changing rights',()=>{
 const history=readFileSync('src/components/p6/P6DocumentVersionHistory.tsx','utf8');
 assert.match(history,/const clearFailedAddress=onClearVersion&&\(selectedVersionId\|\|comparisonVersionId\|\|invalidComparison\)/);
 assert.match(history,/versions\.isError\?<div className="space-y-2">[\s\S]+?\{clearFailedAddress\}/);
 assert.match(history,/returnToRecord:'Return to current record'/);
 assert.match(history,/returnToRecord:'Revenir à la fiche courante'/);
 assert.match(history,/const confirmed=versions\.isSuccess&&!versions\.isFetching&&!versions\.isPlaceholderData/);
 assert.doesNotMatch(history,/service_role|insert\(|update\(|delete\(/i);
});
