import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

import {getDocumentVersionRecoveryCopy} from '../../src/components/platform/documentToolsCopy.ts';

const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
const route=readFileSync('src/app/api/organizations/[orgId]/documents/download-reference/route.ts','utf8');

test('a confirmed version exposes only the governed current-master download',()=>{
 assert.match(page,/renderVerifiedSelection=\{version=>\{/);
 assert.match(page,/const pulseHref=canOpenVersionInPulse&&pulseSourceQuery\?/);
 assert.match(page,/renderMasterDownloadActions\(versionRecoveryCopy\.downloadMaster,version\.id\)/);
 assert.match(page,/<VerifiedVersionMasterActions scope=\{selectedScope\} onLeave=\{abortMasterDownload\}>\{versionMaster\}<\/VerifiedVersionMasterActions>/);
 assert.match(page,/return pulseAction\|\|qualityCandidateAction\|\|masterAction\|\|shareAction\?<div[^>]*>\{pulseAction\}\{qualityCandidateAction\}\{masterAction\}\{shareAction\}<\/div>:null/);
 assert.match(page,/const verifiedVersionContext=!versionAddressPresent\|\|Boolean\(verifiedVersionId&&requestedVersion\.id===verifiedVersionId\)/);
 assert.match(page,/download-reference\?documentId='\+encodeURIComponent\(documentId\)/);
 assert.doesNotMatch(page,/download-reference\?[^'"`\n]*versionId/);
 assert.match(route,/query\.has\('versionId'\)/);
 assert.match(route,/await documentReadAuthority\(/);
 assert.match(route,/action:'export',authorizeMembershipRoles:false/);
});

test('the version view keeps the historical file unknown and names the current master explicitly in both languages',()=>{
 for(const language of ['FR','EN'] as const){
  const copy=getDocumentVersionRecoveryCopy(language);
  assert.match(copy.downloadMaster,language==='FR'?/maître courant/:/current master/);
  assert.match(copy.masterDetail,language==='FR'?/pas le fichier de la version historique/:/not the file of the selected historical version/);
  assert.match(copy.noMasterDetail,language==='FR'?/Aucun fichier maître courant/:/No current master file/);
 }
 assert.ok(page.includes('Le catalogue ne confirme pas de fichier physique pour cette version.'));
 assert.ok(page.includes('The catalogue does not confirm a physical file for this version.'));
});

test('partial source and revoked export keep the action unavailable without widening access',()=>{
 assert.match(page,/if\(!selected\?\.fileReferenced\)return null/);
 assert.match(page,/disabled=\{!masterExportReady\|\|downloading\}/);
 assert.match(page,/selectedScope=selectedId&&\(!versionAddressPresent\|\|requestedVersion\.id\)/);
 assert.match(page,/if\(!selectedScope\|\|!verifiedVersionContext\|\|String\(selectedId\)!==documentId\|\|!masterExportReady\|\|downloading\)return/);
 assert.match(page,/response\.status===401\|\|\(response\.status===403&&!storageDenied\)\)queryClient\.setQueryData\(authorityKey,false\)/);
});
