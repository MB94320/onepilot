import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {commercialDocumentStatus,getCommercialDocumentsCopy} from '../../src/components/p6/p6CommercialDocumentsCopy.ts';

test('commercial document type and lifecycle copy preserves identifiers in French and English',()=>{
 const fr=getCommercialDocumentsCopy('FR'),en=getCommercialDocumentsCopy('EN');
 assert.deepEqual(Object.keys(fr),Object.keys(en));
 assert.deepEqual(Object.keys(en.types),['quote','order','contract']);
 assert.equal(en.registry.order,'Orders and contracts');
 assert.equal(en.registry.quote,'Offers and quotes');
 assert.equal(en.reconcile,'Lines and reconciliation');
 assert.equal(commercialDocumentStatus('ACTIVE','EN'),'Active');
 assert.equal(commercialDocumentStatus('DRAFT','FR'),'Brouillon');
 assert.equal(commercialDocumentStatus('__proto__','EN'),'Unknown status');
 assert.match(en.acceptanceHelp('Q-2026-1'),/Q-2026-1/);
});

test('the mounted order and quote pages share the localized header, register, facets and audited forms',()=>{
 const workspace=readFileSync('src/components/p6/P6BusinessWorkspace.tsx','utf8');
 const documents=readFileSync('src/components/p6/P6CommercialDocuments.tsx','utf8');
 assert.match(readFileSync('src/app/[orgId]/(protected)/commandes/page.tsx','utf8'),/document=\{\{type:'order'\}\}/);
 assert.match(readFileSync('src/app/[orgId]/(protected)/avant-vente/page.tsx','utf8'),/document=\{\{type:'quote'\}\}/);
 assert.match(workspace,/documentsCopy\.registry\[documentType\?\?'all'\]/);
 assert.match(workspace,/view==='documents'\?\{page:'business-documents',\.\.\.documentsCopy\.help\}/);
 assert.match(documents,/value:r=>r\.document_type,displayValue:r=>labels\[r\.document_type\]/);
 assert.match(documents,/value:r=>r\.status,displayValue:r=>statusLabel\(r\.status\)/);
 assert.match(documents,/exportConfig=\{\{fileName:'p6one-documents-commerciaux',sheetName:contextLabel,columns:/);
 assert.match(documents,/copy\.acceptanceHelp\(accept\.reference\)/);
 assert.match(documents,/formCommand\('ACCEPT_QUOTE',accept\.id,\{evidenceReference:evidence\.trim\(\)\},reason\)/);
 assert.match(documents,/locale,precision:2/);
});
