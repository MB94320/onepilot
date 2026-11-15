import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {financeCollectionFollowUpCoverage,financeCollectionsAlertMatches} from '../../src/lib/finance/collectionFollowUp.ts';
import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';

const base={invoiceReference:'INV-2026-001',invoiced:100,outstanding:50,dueDate:'2026-11-01',owner:'Alice',nextReminder:'2026-11-20',status:'due'};

test('reminder readiness measures only overdue issued invoices with qualified sources',()=>{
  const rows=[
    {...base,status:'reminded'},
    {...base,invoiceReference:'INV-2026-002',owner:''},
    {...base,invoiceReference:'INV-2026-003',nextReminder:'2026-11-15'},
    {...base,invoiceReference:'INV-2026-004',dueDate:'2026-11-16'},
    {...base,invoiceReference:'',invoiced:null,outstanding:null,dueDate:null},
    {...base,invoiceReference:'INV-2026-005',status:'collected',outstanding:0},
  ];
  assert.deepEqual(financeCollectionFollowUpCoverage(rows,'2026-11-15'),{
    state:'complete',candidate:3,ready:1,action:2,unavailable:0,coverage:100/3,
  });
});

test('unknown invoice measures make coverage partial without manufacturing zero performance',()=>{
  const partial=financeCollectionFollowUpCoverage([
    base,
    {...base,invoiceReference:'INV-2026-006',outstanding:null},
    {...base,invoiceReference:'INV-2026-007',invoiced:null},
    {...base,invoiceReference:'INV-2026-008',dueDate:'invalid'},
  ],'2026-11-15');
  assert.deepEqual(partial,{state:'partial',candidate:1,ready:1,action:0,unavailable:3,coverage:null});
  assert.deepEqual(financeCollectionFollowUpCoverage([{...base,invoiceReference:'',invoiced:null}], '2026-11-15'),{
    state:'empty',candidate:0,ready:0,action:0,unavailable:0,coverage:null,
  });
  assert.equal(financeCollectionFollowUpCoverage([base],'not-a-date').coverage,null);
});

test('the summary CTA filters the exact action population while historical follow-up stays compatible',()=>{
  const rows=[
    {id:'legacy',...base,invoiceReference:'',invoiced:null,owner:''},
    {id:'action',...base,invoiceReference:'INV-2026-009',owner:''},
    {id:'ready',...base,invoiceReference:'INV-2026-010'},
    {id:'unknown',...base,invoiceReference:'INV-2026-011',outstanding:null},
  ];
  const exact=rows.filter(row=>financeCollectionsAlertMatches(row,'followup_coverage','2026-11-15')).map(row=>row.id);
  const historical=rows.filter(row=>financeCollectionsAlertMatches(row,'followup','2026-11-15')).map(row=>row.id);
  assert.deepEqual(exact,['action']);
  assert.deepEqual(historical,['legacy','action']);
  assert.equal(financeCollectionFollowUpCoverage(rows,'2026-11-15').action,exact.length);
});

test('the active Finance alert localizes readiness, exposes gaps and opens the existing governed subset',()=>{
  const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
  const fr=getFinanceCollectionsCopy('FR').followupCoverage;
  const en=getFinanceCollectionsCopy('EN').followupCoverage;
  assert.match(page,/financeCollectionFollowUpCoverage\(scopedRows\.flatMap/);
  assert.match(page,/followUpCoverage\.state==='partial'\?collectionsCopy\.followupCoverage\.partial/);
  assert.match(page,/formatP6Percent\(followUpCoverage\.coverage/);
  assert.match(page,/followUpCoverage\.action>0&&<P6Button onClick=\{\(\)=>setWorkspace\(\{finance_view:'pilotage',finance_alert:'followup_coverage'\}\)\}/);
  assert.match(page,/collectionsCopy\.alerts\.items\[collectionAlert\]\.title/);
  assert.match(fr.limit,/ne prouvent qu’une relance a été exécutée/);
  assert.match(en.limit,/proves that a reminder was executed/);
  assert.match(fr.source,/Factures émises/);
  assert.match(en.source,/Issued invoices/);
});
