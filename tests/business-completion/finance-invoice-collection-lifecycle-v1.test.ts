import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getFinanceBillingCopy} from '../../src/components/finance/financeBillingCopy.ts';
import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';
import {financeBillingCollectionsRecordHref,financeCollectionsBillingRecordHref} from '../../src/lib/finance/billingCollectionsNavigation.ts';
import {financeInvoiceCollectionState} from '../../src/lib/finance/invoiceCollectionWorkflow.ts';
import {readFinanceInvoiceScope,readFinanceRecordRequest} from '../../src/lib/business/financePeriods.ts';

const project='11111111-1111-4111-8111-111111111111';
const period='22222222-2222-4222-8222-222222222222';
const periodStart='2026-10-01';

test('issued invoices remain operational through open, settled, overcollected and closed states',()=>{
  assert.equal(financeInvoiceCollectionState({invoice_reference:'INV-42',invoiced_amount:100,collected_amount:null}),'issued');
  assert.equal(financeInvoiceCollectionState({invoice_reference:'INV-42',invoiced_amount:100,collected_amount:40}),'open');
  assert.equal(financeInvoiceCollectionState({invoice_reference:'INV-42',invoiced_amount:100,collected_amount:100,collection_status:'collected'}),'settled');
  assert.equal(financeInvoiceCollectionState({invoice_reference:'INV-42',invoiced_amount:100,collected_amount:120,collection_status:'collected'}),'reconcile');
  assert.equal(financeInvoiceCollectionState({invoice_reference:'INV-42',invoiced_amount:100,collected_amount:40,collection_status:'written_off',comment:'Client liquidé'}),'closed');
  assert.equal(financeInvoiceCollectionState({invoice_reference:'INV-42',invoiced_amount:100,collected_amount:40,collection_status:'written_off'}),'open');
  assert.equal(financeInvoiceCollectionState({invoice_reference:'INV-42',invoiced_amount:100,collected_amount:40,collection_status:'written_off',comment:'',dispute_reason:'Créance abandonnée'}),'closed');
  assert.equal(financeInvoiceCollectionState({invoice_reference:'INV-42',invoiced_amount:100,collected_amount:null,collection_status:'written_off',comment:'Motif'}),'issued');
});

test('a period without an attested invoice is never labelled as an invoice',()=>{
  assert.equal(financeInvoiceCollectionState({invoice_reference:'',invoiced_amount:100,collected_amount:20}),null);
  assert.equal(financeInvoiceCollectionState({invoice_reference:'INV-42',invoiced_amount:null,collected_amount:20}),null);
  assert.equal(financeInvoiceCollectionState({invoice_reference:'INV-42',invoiced_amount:-1,collected_amount:0}),null);
  assert.equal(financeInvoiceCollectionState({invoice_reference:'INV-42',invoiced_amount:100,collected_amount:-1}),null);
  assert.equal(financeInvoiceCollectionState({invoice_reference:'INV-42',invoiced_amount:0,collected_amount:0}),'issued');
});

test('every invoice lifecycle state keeps the exact project and period across Billing and Collections',()=>{
  for(const state of ['issued','open','settled','reconcile','closed'] as const){
    const billing=new URL(financeBillingCollectionsRecordHref('Asteria Industries',project,period,periodStart)!,'http://localhost');
    const collections=new URL(financeCollectionsBillingRecordHref('Asteria Industries',project,period,periodStart)!,'http://localhost');
    for(const url of [billing,collections]){
      assert.deepEqual(readFinanceInvoiceScope(url.searchParams),{id:period,project,year:'2026'},state);
      assert.deepEqual(readFinanceRecordRequest(url.searchParams),{id:period},state);
    }
  }
});

test('the active drawer distinguishes invoice and financial-period navigation with localized actions',()=>{
  const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
  assert.match(page,/const selectedInvoiceCollectionState=selected\?\.kind==='period'\?financeInvoiceCollectionState\(selected\.period\):null/);
  assert.match(page,/const selectedClosureError=selected\?\.kind==='period'\?financeCollectionClosureError/);
  assert.match(page,/selectedClosureError&&<P6CoverageNotice title=\{collectionsCopy\.closureNotice\.title\}/);
  assert.match(page,/selectedInvoiceCollectionState\s*&&\s*active\?\.id === organizationId && allowedModules\.includes\('finance'\)/);
  assert.match(page,/!selectedInvoiceCollectionState\s*&&\s*active\?\.id === organizationId/);
  assert.match(page,/billingCopy\.collectionActions\[selectedInvoiceCollectionState\]/);
  assert.match(page,/selectedBillingPeriodHref[\s\S]*?collectionsCopy\.periodSource\.billing/);
  assert.match(page,/const selectedInvoiceCollectionsHref[\s\S]*?&& selectedInvoiceCollectionState[\s\S]*?financeBillingCollectionsRecordHref/);
  const fr=getFinanceBillingCopy('fr'),en=getFinanceBillingCopy('en');
  assert.equal(fr.collectionActions.settled,'Consulter la facture encaissée');
  assert.equal(en.collectionActions.settled,'Review collected invoice');
  assert.equal(fr.collectionActions.reconcile,'Rapprocher le surencaissement');
  assert.equal(en.collectionActions.reconcile,'Reconcile overcollection');
  assert.equal(getFinanceCollectionsCopy('FR').closureNotice.title,'Clôture non attestée');
  assert.equal(getFinanceCollectionsCopy('EN').closureNotice.title,'Unattested closure');
});
