import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {documentCatalogueSelectionReady} from '../../src/components/platform/documentCatalogueFilters.ts';
import {documentCatalogueSelectionState} from '../../src/lib/business/documentContextLinks.ts';

const route='asteria';
const active={id:'11111111-1111-4111-8111-111111111111',slug:route};
const settled={catalogueSuccess:true,isFetching:false,isPlaceholderData:false,tenantLoading:false,tenantSwitching:false,tenantError:false,routeOrganization:route,activeOrganization:active};

test('a catalogue fiche and its version history require a fresh read in the stable route tenant',()=>{
 assert.equal(documentCatalogueSelectionReady(settled),true);
 for(const patch of [
  {catalogueSuccess:false},{isFetching:true},{isPlaceholderData:true},{tenantLoading:true},{tenantSwitching:true},{tenantError:true},
  {activeOrganization:null},{activeOrganization:{id:'22222222-2222-4222-8222-222222222222',slug:'orion'}},
 ])assert.equal(documentCatalogueSelectionReady({...settled,...patch}),false);
 assert.equal(documentCatalogueSelectionReady({...settled,routeOrganization:active.id}),true);
});

test('revalidation keeps the URL cursor pending instead of treating stale catalogue data as accessible',()=>{
 const rows=[{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}];
 assert.equal(documentCatalogueSelectionState(rows[0].id,rows,false),'loading');
 assert.equal(documentCatalogueSelectionState(rows[0].id,rows,true),'accessible');
});

test('the active library binds fiche and version rendering to freshness while keeping a bilingual pending state',()=>{
 const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(page,/const catalogueSelectionReady=documentCatalogueSelectionReady\(\{/);
 assert.match(page,/catalogueSelectionReady\?selectionRows\.find\(row=>row\.id===requestedDocumentId\)\?\?null:null/);
 assert.match(page,/documentCatalogueSelectionState\(requestedDocumentId,selectionRows,catalogueSelectionReady\)/);
 assert.match(page,/selectionState==='loading'&&requestedDocumentValues\.length===1/);
 assert.match(page,/Checking the record in the current authorized catalogue/);
 assert.match(page,/Vérification de la fiche dans le catalogue autorisé courant/);
});
