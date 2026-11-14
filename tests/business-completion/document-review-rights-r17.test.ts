import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const page=readFileSync(new URL('../../src/components/platform/DocumentToolsPage.tsx',import.meta.url),'utf8');
const route=readFileSync(new URL('../../src/app/api/organizations/[orgId]/documents/review-queue/route.ts',import.meta.url),'utf8');

test('review queue failures retain authentication, authorization and availability distinctions',()=>{
 assert.match(page,/class DocumentReviewQueueError extends Error/);
 assert.match(page,/if\(!response\.ok\)throw new DocumentReviewQueueError\(response\.status\)/);
 assert.match(page,/reviewQuery\.error\.status===401\?reviewCopy\.unauthorized/);
 assert.match(page,/reviewQuery\.error\.status===403\?reviewCopy\.forbidden/);
 assert.match(page,/Sign in again to read the document review queue/);
 assert.match(page,/You do not have permission to read the document review queue/);
 assert.match(page,/Reconnectez-vous pour lire la file de revue documentaire/);
 assert.match(page,/Vous n’avez pas le droit de lire la file de revue documentaire/);
});

test('opening a review record waits for the separately authorized catalogue read',()=>{
 const open=page.match(/function openReviewRecord\(row:DocumentReviewEntry\) \{[\s\S]*?\n  \}/)?.[0]??'';
 assert.match(page,/const reviewSelectionLoading=reviewQuery\.isFetching\|\|query\.isFetching\|\|reviewQuery\.isPending\|\|query\.isPending/);
 assert.match(open,/if\(reviewSelectionLoading\)\{setReviewOpenError\(reviewRecordLabels\.waiting\);return;\}/);
 assert.match(open,/if\(!reviewSelectionReady\)\{setReviewOpenError\(reviewRecordLabels\.unavailable\);return;\}/);
 assert.match(open,/const document=documentReviewCatalogueRecord\(row\.id,reviewRows,selectionRows\)/);
 assert.match(open,/if\(!document\)\{setReviewOpenError\(reviewRecordLabels\.missing\);return;\}/);
 assert.ok(open.indexOf('if(!reviewSelectionReady)')<open.indexOf('documentReviewCatalogueRecord'));
});

test('the server route keeps canonical tenant READ and no-store without a write fallback',()=>{
 assert.match(route,/documentReadAuthority\(orgId,getUiContext\)/);
 assert.match(route,/\.eq\('organization_id',organizationId\)/);
 assert.match(route,/Cache-Control':'private, no-store/);
 assert.match(route,/code==='AUTH_REQUIRED'.*status:401/);
 assert.match(route,/code==='DOCUMENT_READ_DENIED'.*status:403/);
 assert.doesNotMatch(route,/service_role|\.insert\(|\.update\(|\.delete\(/);
});
