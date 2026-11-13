import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

import {documentCatalogueSelectionState} from '../../src/lib/business/documentContextLinks.ts';

test('catalogue deep links never broaden the tenant-scoped result when a fiche is inaccessible',()=>{
 const rows=[{id:'doc-a'},{id:'doc-b'}];
 assert.equal(documentCatalogueSelectionState('',rows,true),'none');
 assert.equal(documentCatalogueSelectionState('doc-a',rows,false),'loading');
 assert.equal(documentCatalogueSelectionState('doc-a',rows,true),'accessible');
 assert.equal(documentCatalogueSelectionState('doc-private',rows,true),'unavailable');
 assert.equal(documentCatalogueSelectionState('  doc-b  ',rows,true),'accessible');
});

test('the active GED catalogue explains inaccessible fiches and clears only navigation context',()=>{
 const source=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(source,/documentCatalogueSelectionState\(requestedDocumentId,rows,catalogueReady\)/);
 assert.match(source,/selectionState==='unavailable'&&<P6CoverageNotice/);
 assert.match(source,/setWorkspace\(\{ged_document:row\?String\(row\.id\):"",ged_version:""\}\)/);
 for(const label of [
  'Fiche inaccessible','Retour au catalogue accessible',
  'Record inaccessible','Return to the accessible catalogue',
 ])assert.ok(source.includes(label),label);
 assert.doesNotMatch(source,/selectionState==='unavailable'[\s\S]{0,500}(?:supabase|fetch\()/);
});

test('selecting a version does not misrepresent the current master download as that exact file',()=>{
 const source=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(source,/verifiedSelectionNotice=\{<P6CoverageNotice/);
 assert.doesNotMatch(source,/workspace\.ged_version&&<P6CoverageNotice/);
 assert.ok(source.includes('ne prouve pas le fichier de cette version exacte'));
 assert.ok(source.includes('does not prove a file for that exact version'));
 assert.match(source,/download-reference\?documentId=/);
 assert.doesNotMatch(source,/download-reference\?[^'"`]*versionId=/);
 assert.match(source,/Télécharger le fichier maître/);
 assert.match(source,/Download the master file/);
 assert.match(source,/exportAuthority\.data!==true\|\|downloading/);
 assert.match(source,/const storageDenied=denial\?\.code==='DOCUMENT_MASTER_STORAGE_DENIED'/);
 assert.match(source,/response\.status===401\|\|\(response\.status===403&&!storageDenied\)\)queryClient\.setQueryData\(authorityKey,false\)/);
 assert.match(source,/response\.status===401\?'auth':response\.status===403\?\(storageDenied\?'storageDenied':'denied'\):response\.status===404\?'missing':'failed'/);
 assert.match(source,/link\.download=''/);
 assert.match(source,/href=\{externalMaster\.href\} target="_blank" rel="noopener noreferrer"/);
});
