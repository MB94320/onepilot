import assert from 'node:assert/strict';
import test from 'node:test';
import {buildOnepilotPdf, downloadOnepilotPdf} from '../../src/lib/projects/onepilotPdf.ts';
import {billingIssuedBdfPdfConfig, billingIssuedBlPdfConfig} from '../../src/lib/finance/billingIssuedBlPdf.ts';

const id = '10000000-0000-0000-0000-000000000051';
const org = '10000000-0000-0000-0000-000000000001';
const ref = 'BL-2026-001';
const payload = {
  id, version: 3, kind: 'bl', clientId: '10000000-0000-0000-0000-000000000021', currency: 'EUR',
  reference: ref, issuedAt: '2026-12-01T22:43:00Z', customerName: 'Client de recette',
  lineProjectsVersion: 1, lineProjectsStored:true,
  lines: [{
    lineNumber: 1, projectId: '10000000-0000-0000-0000-000000000031', projectCode: 'PRJ-2026-007',
    orderId: '10000000-0000-0000-0000-000000000041', orderReference: 'ORDER-2026-047',
    orderLineId: '10000000-0000-0000-0000-000000000042', lotLabel: 'A', description: 'Prestation de recette',
    quantity: '2', unitPriceExcludingTax: '100', unit: 'day', totalCents: 20000,
  }],
};

test('BL émis réutilise le PDF Golden depuis les références et montants gelés', () => {
  const config = billingIssuedBlPdfConfig(payload, org, {id,version:3}, ref,'FR');
  assert.equal(config.subtitle,ref);
  assert.equal(config.tables[0].columns.length,9);
  assert.deepEqual(config.tables[0].rows[0].slice(0,4),[1,'PRJ-2026-007','ORDER-2026-047','A']);
  assert.match(String(config.kpis[0].value),/200,00/);
  assert.doesNotMatch(JSON.stringify(config),/BROUILLON/);
});
test('BL émis refuse le mauvais numéro, la révision périmée ou le total différent', () => {
  assert.throws(() => billingIssuedBlPdfConfig(payload,org,{id,version:2},ref,'EN'));
  assert.throws(() => billingIssuedBlPdfConfig(payload,org,{id,version:3},'BL-2026-002','EN'));
  assert.throws(() => billingIssuedBlPdfConfig({...payload,lines:[{...payload.lines[0],totalCents:19999}]},
    org,{id,version:3},ref,'EN'));
});

test('BdF émis fige le numéro BFA, le montant partiel et les lignes BL sources', () => {
  const bdf = 'BFA-2026-001';
  const data = {...payload,kind:'bdf',reference:bdf,blAllocations:[{blReference:ref,blLineNumber:2}],
    lines:[{...payload.lines[0],quantity:'0.3',totalCents:3000}]};
  const config = billingIssuedBdfPdfConfig(data,org,{id,version:3},bdf,'FR');
  assert.equal(config.title,'Bon de facturation');
  assert.deepEqual(config.tables.at(-1)?.rows,[[1,ref,2]]);
  assert.match(String(config.kpis[0].value),/30,00/);
  assert.throws(() => billingIssuedBdfPdfConfig({...data,blAllocations:[]},org,{id,version:3},bdf,'FR'));
  assert.throws(() => billingIssuedBdfPdfConfig({...data,blAllocations:[{blReference:'BL-2026-000',blLineNumber:2}]},
    org,{id,version:3},bdf,'FR'));
});

test('les PDF gardent le numéro officiel élargi du BL et du BFA et la source allouée', () => {
  const bl = 'BL-2026-1000';
  const bdf = 'BFA-2026-1000';
  const receipt = {id,version:3};
  assert.equal(billingIssuedBlPdfConfig({...payload,reference:bl},org,receipt,bl,'FR').subtitle,bl);
  const config=billingIssuedBdfPdfConfig({...payload,kind:'bdf',reference:bdf,
    blAllocations:[{blReference:bl,blLineNumber:1}]},org,receipt,bdf,'FR');
  assert.equal(config.subtitle,bdf);
  assert.deepEqual(config.tables.at(-1)?.rows,[[1,bl,1]]);
});

test('le téléchargement officiel écrit un seul suffixe PDF pour BL et BFA', async () => {
  const anchors: string[] = [];
  const previous = Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement() {
      return {download:'',href:'',click(){anchors.push(this.download);},remove(){}};
    },
    body:{appendChild(){}},
  }});
  try {
    const config=billingIssuedBlPdfConfig(payload,org,{id,version:3},ref,'FR');
    const bdf='BFA-2026-001';
    const bdfConfig=billingIssuedBdfPdfConfig({...payload,kind:'bdf',reference:bdf,
      blAllocations:[{blReference:ref,blLineNumber:1}]},org,{id,version:3},bdf,'FR');
    await downloadOnepilotPdf(config,ref);
    await downloadOnepilotPdf(bdfConfig,bdf+'.pdf');
    assert.deepEqual(anchors,[ref+'.pdf',bdf+'.pdf']);
  } finally {
    if (previous) Object.defineProperty(globalThis,'document',previous);
    else Reflect.deleteProperty(globalThis,'document');
  }
});

test('le rendu des documents émis garde la date figée dans le PDF et les métadonnées', async () => {
  const receipt = {id,version:3};
  const bdf = 'BFA-2026-001';
  const configurations = [
    billingIssuedBlPdfConfig(payload,org,receipt,ref,'FR'),
    billingIssuedBdfPdfConfig({...payload,kind:'bdf',reference:bdf,
      blAllocations:[{blReference:ref,blLineNumber:1}]},org,receipt,bdf,'EN'),
  ];
  for (const config of configurations) {
    assert.equal(config.generatedAt,payload.issuedAt);
    const bytes = await buildOnepilotPdf(config);
    assert.deepEqual(await buildOnepilotPdf(config),bytes);
  }
});


test('the anticipatory BDF PDF identifies the published contract and does not invent an accepted delivery note',()=>{
  const reference='BFA-2026-009';
  const config=billingIssuedBdfPdfConfig({...payload,kind:'bdf',reference,billingPurpose:'contractual_advance',
    periodStart:'2027-01-01',periodEnd:'2027-01-15',blAllocations:[]},org,{id,version:3},reference,'EN');
  assert.equal(config.title,'Deposit billing request');
  assert.match(JSON.stringify(config),/ORDER-2026-047/);
  assert.doesNotMatch(JSON.stringify(config),/Source delivery notes/);
});
