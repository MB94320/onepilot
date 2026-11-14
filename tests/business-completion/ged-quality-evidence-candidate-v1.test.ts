import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {documentQualityEvidenceCandidateHref,qualityEvidenceDocumentHref,readQualityEvidenceReturn} from '../../src/lib/business/documentContextLinks.ts';

const documentId='11111111-1111-4111-8111-111111111111';
const versionId='22222222-2222-4222-8222-222222222222';

test('a verified GED version can only become an exact read candidate in Quality',()=>{
 const href=documentQualityEvidenceCandidateHref('Asteria Industries',documentId,versionId);
 assert.ok(href);
 const url=new URL(href,'https://test.invalid');
 assert.equal(url.pathname,'/Asteria%20Industries/qualite/documents');
 assert.deepEqual(Object.fromEntries(url.searchParams),{view:'register',ged_document:documentId,quality_version:versionId});
 const gedReturn=new URL(qualityEvidenceDocumentHref('Asteria Industries',documentId,url.searchParams,versionId)!,'https://test.invalid');
 const qualityReturn=new URL(readQualityEvidenceReturn('Asteria Industries',documentId,gedReturn.searchParams)!,'https://test.invalid');
 assert.equal(qualityReturn.pathname,url.pathname);
 assert.deepEqual(Object.fromEntries(qualityReturn.searchParams),{ged_document:documentId,quality_version:versionId,view:'register'});
 for(const input of [
  ['',documentId,versionId],['asteria','invalid',versionId],['asteria',documentId,'invalid'],
 ] as const)assert.equal(documentQualityEvidenceCandidateHref(input[0],input[1],input[2]),null);
});

test('the active GED action requires fresh tenant catalogue, Quality entitlement and an exact version read',()=>{
 const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(page,/const canCandidateQualityEvidence=mode==='library'&&!isReview&&catalogueSelectionReady&&selected\?\.module_key==='quality'/);
 assert.match(page,/active\.id===orgId\|\|active\.slug===orgId/);
 assert.match(page,/allowedModules\.includes\('documents'\)&&allowedModules\.includes\('quality'\)/);
 const history=page.slice(page.indexOf('<P6DocumentVersionHistory orgId='),page.indexOf('verifiedSelectionNotice=',page.indexOf('<P6DocumentVersionHistory orgId=')));
 assert.match(history,/renderVerifiedSelection=\{version=>\{/);
 assert.match(history,/documentQualityEvidenceCandidateHref\(orgId,String\(selected\.id\),version\.id\)/);
 assert.match(history,/Examiner cette version comme preuve Qualité/);
 assert.doesNotMatch(history,/\.insert\(|\.update\(|\.upsert\(|requestDocumentExportAuthority|downloadMaster\(/);
});

test('the candidate does not claim publication, validation or a physical version file',()=>{
 const helper=readFileSync('src/lib/business/documentContextLinks.ts','utf8');
 const start=helper.indexOf('export function documentQualityEvidenceCandidateHref');
 const candidate=helper.slice(helper.lastIndexOf('/**',start),helper.indexOf('export function readQualityEvidenceReturn'));
 assert.match(candidate,/navigation only:[\s\S]*Quality must re-read/);
 assert.doesNotMatch(candidate,/published|approved|validated|storage|download|file_reference/i);
});
