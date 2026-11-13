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
 assert.match(source,/documentCatalogueSelectionState\(workspace\.ged_document,rows,catalogueReady\)/);
 assert.match(source,/selectionState==='unavailable'&&<P6CoverageNotice/);
 assert.match(source,/setWorkspace\(\{ged_document:'',ged_version:''\}\)/);
 for(const label of [
  'Fiche inaccessible','Retour au catalogue accessible',
  'Record inaccessible','Return to the accessible catalogue',
 ])assert.ok(source.includes(label),label);
 assert.doesNotMatch(source,/selectionState==='unavailable'[\s\S]{0,500}(?:supabase|fetch\()/);
});

test('selecting a version does not misrepresent the current master download as that exact file',()=>{
 const source=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(source,/workspace\.ged_version&&<P6CoverageNotice/);
 assert.ok(source.includes('ne prouve pas le fichier de cette version exacte'));
 assert.ok(source.includes('does not prove a file for that exact version'));
 assert.match(source,/download-reference\?documentId=/);
 assert.doesNotMatch(source,/download-reference\?[^'"`]*versionId=/);
});
