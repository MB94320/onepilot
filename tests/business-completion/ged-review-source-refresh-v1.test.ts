import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');

test('a stale review entry can refresh both authorized reads without mutating data',()=>{
 assert.match(page,/if\(!document\)\{setReviewOpenError\(reviewCopy\.missingRecord\);return;\}/);
 assert.match(page,/async function refreshReviewSources\(\)\{\s*setReviewOpenError\(''\);\s*await Promise\.all\(\[reviewQuery\.refetch\(\),query\.refetch\(\)\]\);\s*\}/);
 assert.match(page,/onClick=\{\(\)=>void refreshReviewSources\(\)\}>\{reviewCopy\.refreshSources\}/);
 const refresh=page.slice(page.indexOf('async function refreshReviewSources'),page.indexOf('const tableRef'));
 assert.doesNotMatch(refresh,/(?:insert\(|update\(|delete\(|mutate\(|\bfetch\()/);
});

test('review recovery action is explicit in FR and EN',()=>{
 assert.ok(page.includes("refreshSources:'Actualiser les sources de revue'"));
 assert.ok(page.includes("refreshSources:'Refresh review sources'"));
});
