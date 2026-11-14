import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';
import {financeInvoicePaymentIntegrityError} from '../../src/lib/finance/invoicePaymentIntegrity.ts';
import {executeFinancePeriodCommand,FinancePeriodCommandError,type FinancePeriodCommandPort} from '../../src/lib/finance/periodCommandServer.ts';

const organization='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const project='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const record='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const updatedAt='2026-11-14T08:00:00.000Z';
const base={id:record,project_id:project,period_start:'2026-11-01',updated_at:updatedAt,collection_status:'due',
  invoice_reference:'INV-42',invoice_date:'2026-11-01',invoice_due_date:'2026-12-01',invoiced_amount:100,collected_amount:20};

function memory(existing:Record<string,unknown>=base){
  const calls:string[]=[];
  const port:FinancePeriodCommandPort={
    resolveTenant:async()=>organization,
    authorizeCanonicalWrite:async()=>true,
    authorizeScopes:async(_tenant,scopes)=>{calls.push('authorize:'+scopes.join('+'));return true;},
    projectExists:async()=>true,
    readPeriod:async()=>existing,
    createPeriod:async()=>{calls.push('create');return {id:record,updatedAt};},
    updatePeriod:async()=>{calls.push('update');return {id:record,updatedAt};},
  };
  return {calls,port};
}

test('a collection input rejects a negative amount while preserving zero and reconciliation overpayments',()=>{
  const draft={invoiceReference:'INV-42',invoiceDate:'2026-11-01',invoiceDueDate:'2026-12-01',invoiced:100,collected:20};
  assert.equal(financeInvoicePaymentIntegrityError({...draft,collected:-0.01}),'payment_amount_negative');
  assert.equal(financeInvoicePaymentIntegrityError({...draft,collected:0}),null);
  assert.equal(financeInvoicePaymentIntegrityError({...draft,collected:120}),null);
});

test('the server command independently refuses a newly entered negative collection before persistence',async()=>{
  const fixture=memory();
  await assert.rejects(executeFinancePeriodCommand('asteria',{
    operation:'update',recordId:record,projectId:project,period:'2026-11',periodStart:'2026-11-01',expectedUpdatedAt:updatedAt,
    values:{collected_amount:-5},
  },fixture.port),(error:unknown)=>error instanceof FinancePeriodCommandError
    &&error.code==='FINANCE_PERIOD_INTEGRITY_PAYMENT_AMOUNT_NEGATIVE'&&error.status===400);
  assert.deepEqual(fixture.calls,['authorize:cash+collections']);

  const legacy=memory({...base,collected_amount:-5});
  await executeFinancePeriodCommand('asteria',{
    operation:'update',recordId:record,projectId:project,period:'2026-11',periodStart:'2026-11-01',expectedUpdatedAt:updatedAt,
    values:{collection_owner_name:'Equipe Recouvrement'},
  },legacy.port);
  assert.equal(legacy.calls.includes('update'),true,'an unrelated repair does not rewrite the historical amount');
});

test('the active form keeps the rejected draft and explains the control in both languages',()=>{
  const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
  const save=page.slice(page.indexOf('async function saveFinance'),page.indexOf('async function verifyFinanceConfirmation'));
  const validation=save.indexOf('const paymentIntegrityError=paymentRelevant?financeInvoicePaymentIntegrityError');
  const refusal=save.indexOf('if(paymentIntegrityError)return setSaveError(collectionsCopy.errors.paymentIntegrity[paymentIntegrityError])');
  assert.ok(validation>=0&&refusal>validation);
  assert.ok(refusal<save.indexOf('setSaving(true)'));
  assert.ok(refusal<save.indexOf('requestFinancePeriodCommand(orgId'));
  assert.doesNotMatch(save.slice(0,refusal),/setFinanceForm\(null\)/);
  const fr=getFinanceCollectionsCopy('FR').errors.paymentIntegrity.payment_amount_negative;
  const en=getFinanceCollectionsCopy('EN').errors.paymentIntegrity.payment_amount_negative;
  assert.match(fr,/ne peut pas être négatif/);
  assert.match(en,/cannot be negative/);
});
