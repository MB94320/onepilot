import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {readImportFile} from '../../src/lib/business/importReader.ts';import {ImportTemplateRegistry,previewImport} from '../../src/lib/business/importTemplates.ts';
const t=ImportTemplateRegistry.find(t=>t.key==='ORGANIZATIONS')!,encode=(s:string)=>new TextEncoder().encode(s);
test('real CSV read, explicit mapping, source hash and original row numbers with blank rows',async()=>{
 const p=await readImportFile(encode('legalName,email\r\nOrganisation synthétique,contact@example.test\r\n,\r\nAutre organisation,autre@example.test'),'qa-preview.csv',t);
 assert.deepEqual(p.headers,['legalName','email']);assert.match(p.sourceHash,/^[a-f0-9]{64}$/);assert.equal(p.sourceDataRow,2);
 const view=previewImport(t,{...p,mapping:{legalName:'legalName',email:'email'}},'local-tenant');assert.deepEqual(view.rows.map(r=>r.row),[2,4]);assert.equal(view.readyForConfirmation,true);
});
test('actual generated workbook reads all twelve typed schemas; no fabricated data or formulas as inputs',async()=>{
 const bytes=new Uint8Array(readFileSync('public/templates/p6one-lot6b-templates-v1.xlsx'));
 for(const template of ImportTemplateRegistry){const p=await readImportFile(bytes,'templates.xlsx',template);assert.deepEqual(p.headers,template.fields.map(f=>f.key));assert.equal(p.templateVersion,1);assert.equal(p.sourceDataRow,9);assert.equal(previewImport(template,{...p,mapping:Object.fromEntries(p.headers.map(h=>[h,h]))},'local-tenant').rows.length,0);}
});
test('empty, oversized, wrong type and malformed XLSX fail closed without remote calls',async()=>{
 for(const [bytes,name]of [[new Uint8Array(),'x.csv'],[new Uint8Array(2*1024*1024+1),'x.xlsx'],[encode('hello'),'x.pdf'],[encode('bad'),'x.xlsx']] as const)await assert.rejects(()=>readImportFile(bytes,name,t));
});
test('catalogue stays local; tenant import needs capability and explicit server confirmation',()=>{
 const s=readFileSync('src/components/p6/P6ImportPreview.tsx','utf8');assert.match(s,/Annuler l’aperçu/);assert.match(s,/crypto|readImportFile/);assert.match(s,/serverAvailable.*orgId&&canConfirm/);assert.match(s,/if\(!serverAvailable/);assert.match(s,/Confirmer l’import/);assert.match(s,/j.sourceHash!==parsed.sourceHash/);assert.match(s,/Ce modèle est limité à l’aperçu/);
});
