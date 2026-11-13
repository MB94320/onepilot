import {test} from 'node:test';import assert from 'node:assert/strict';import {ImportTemplateRegistry,previewImport,DocumentImportContract} from '../../src/lib/business/importTemplates.ts';
const t=ImportTemplateRegistry.find(t=>t.key==='ORGANIZATIONS')!;
const input={headers:['Nom','E-mail'],rows:[['École projet','contact@example.test']],mapping:{Nom:'legalName','E-mail':'email'},templateVersion:1,sourceReference:'source-sha-001'};
test('pure preview returns no mutation; canonical confirmation is a separate guarded service',()=>{const p=previewImport(t,input,'a');assert.equal(p.readyForConfirmation,true);assert.equal(p.status,'PREVIEW');assert.equal(p.tenantId,'a');assert.equal(p.rows[0].cells[0].key,'legalName');assert.equal(DocumentImportContract.writeAvailable,true);assert.deepEqual(DocumentImportContract.writeTemplates,['ORGANIZATIONS','CONTACTS','OPPORTUNITIES']);});
test('missing columns, duplicate rows, invalid types and incompatible version rejected',()=>{
 assert.equal(previewImport(t,{...input,mapping:{}},'a').readyForConfirmation,false);
 assert.equal(previewImport(t,{...input,rows:[...input.rows,...input.rows]},'a').readyForConfirmation,false);
 assert.equal(previewImport(t,{...input,rows:[['Organisation','bad-email']]},'a').rows[0].cells[1].state,'INVALID');
 assert.equal(previewImport(t,{...input,templateVersion:2},'a').readyForConfirmation,false);
});
test('unmapped data is never silently confirmed; client identity substitution blocked',()=>{
 assert.equal(previewImport(t,{...input,headers:[...input.headers,'Mystère'],rows:[['Org','a@example.test','Unknown']]},'a').readyForConfirmation,false);
 assert.equal(previewImport(t,{...input,mapping:{...input.mapping,Nom:'tenantId'}},'a').readyForConfirmation,false);
 assert.throws(()=>previewImport(t,input,''),/CONTEXT_REQUIRED/);
});
test('preview is detached and cancelling it causes no mutation; no PDF extraction promised',()=>{const source=structuredClone(input);previewImport(t,source,'a');assert.deepEqual(source,input);assert.equal(DocumentImportContract.pdfExtractionAvailable,false);assert.equal(ImportTemplateRegistry.length,12);});
test('IDs require server review, zero decimal accepted, invalid calendar dates refused',()=>{
 const p=previewImport(ImportTemplateRegistry.find(t=>t.key==='QUOTE')!,{headers:['Opp','Client','Titre','Devise','Montant','Date'],mapping:{Opp:'opportunityId',Client:'clientId',Titre:'title',Devise:'currency',Montant:'amount',Date:'issuedOn'},rows:[['96700000-0000-4000-8000-000000000001','96700000-0000-4000-8000-000000000002','Devis','EUR','0','2026-02-30']],templateVersion:1,sourceReference:'sha'},'a');assert.equal(p.readyForConfirmation,false);assert.equal(p.rows[0].cells[4].state,'CONFIRMED');assert.equal(p.rows[0].cells[5].state,'INVALID');
});
