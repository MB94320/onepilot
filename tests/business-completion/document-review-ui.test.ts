import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';

const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
const route=readFileSync('src/app/api/organizations/[orgId]/documents/review-queue/route.ts','utf8');

test('GED exposes the real tenant-scoped review queue as a Golden workflow view',()=>{
 assert.match(page,/type Tab = "pilotage" \| "review" \| "analyses" \| "alerts"/);
 assert.match(page,/documents\/review-queue/);
 assert.match(page,/queryKey:\['document-review-queue',orgId\]/);
 assert.match(page,/enabled:tab==='review'/);
 assert.match(page,/File de revue documentaire/);
 assert.match(page,/Cette file restitue un statut déclaré/);
});

test('review remains read-only until a governed validation command exists',()=>{
 assert.match(page,/Ouvrir la fiche/);
 assert.doesNotMatch(page,/VALIDATE_DOCUMENT|APPROVE_DOCUMENT|PUBLISH_DOCUMENT/);
 assert.match(route,/documentReadAuthority\(orgId,getUiContext\)/);
 assert.match(route,/\.eq\('organization_id',organizationId\)/);
 assert.match(route,/\.in\('status',documentReviewStatuses\)/);
 assert.doesNotMatch(route,/service_role|\.insert\(|\.update\(|\.delete\(/);
});
