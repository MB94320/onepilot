import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

import {documentPulseSearchHref} from '../../src/lib/business/documentContextLinks.ts';
import {documentCataloguePath,documentCatalogueWorkspaceDefaults} from '../../src/lib/business/documentReferences.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const documentId='f5700000-0000-4000-8000-000000000042';

test('Pulse return URL restores the exact GED search intention',()=>{
 assert.equal(documentPulseSearchHref('asteria-industries',' PROC-42 '),
  '/asteria-industries/documents/automatisations?assistant_domain=ged&assistant_intent=ged-find&assistant_document=PROC-42');
 assert.equal(new URL(documentPulseSearchHref('nexa conseil','x'.repeat(121)),'http://localhost').searchParams.has('assistant_document'),false);
});

test('catalogue fiche and search survive F5 and closing the fiche preserves results',()=>{
 const href=documentCataloguePath('asteria-industries',documentId,'PROC-42');
 const initial=new URL(href,'http://localhost').searchParams;
 const restored=readWorkspaceQuery(initial,documentCatalogueWorkspaceDefaults);
 assert.equal(restored.ged_q,'PROC-42');
 assert.equal(restored.ged_document,documentId);
 const closed=new URLSearchParams(mergeWorkspaceQuery(initial,documentCatalogueWorkspaceDefaults,{ged_document:''}));
 assert.equal(closed.get('ged_q'),'PROC-42');
 assert.equal(closed.has('ged_document'),false);
});

test('GED fiche exposes contextual return, version history and inaccessible-source recovery',()=>{
 const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(page,/rows\.find\(row=>row\.id===workspace\.ged_document\)\?\?null/);
 assert.match(page,/P6DocumentVersionHistory orgId=\{orgId\} documentId=\{String\(selected\.id\)\}/);
 assert.match(page,/onClick=\{\(\)=>setSelected\(null\)\}>\{detailCopy\.backToResults\}/);
 assert.match(page,/documentPulseSearchHref\(orgId,search\)/);
 assert.match(page,/workspace\.ged_document&&!selected&&<P6EmptyState[^>]+title=\{copy\.states\.unavailableDocument\}/);
 assert.ok(page.includes('Back to P6ONE Pulse search'));
 assert.ok(page.includes('Retour à la recherche P6ONE Pulse'));
});
