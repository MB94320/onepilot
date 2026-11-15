import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

import {financeCollectionPaymentCapacity,financeCollectionPaymentProposal,financePreparedCollectionPaymentError,financePreparedCollectionPaymentReadback} from '../../src/lib/finance/collectionPaymentEntry.ts';
import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';
import {financePeriodCommandReadback,type FinancePeriodCommand} from '../../src/lib/finance/periodCommand.ts';
import {executeFinancePeriodCommand,FinancePeriodCommandError,type FinancePeriodCommandPort} from '../../src/lib/finance/periodCommandServer.ts';
import {demo360Scenarios} from '../fixtures/demo360Scenario.ts';

const open={
 invoice_reference:'INV-42',invoiced_amount:100,collected_amount:40,outstanding_amount:60,
 invoice_due_date:'2026-11-01',collection_status:'due',comment:null,dispute_reason:null,
};

test('a positive payment prepares the next canonical cumulative collection without inventing a receipt event',()=>{
 assert.deepEqual(financeCollectionPaymentCapacity(open),{state:'available',invoiced:100,collected:40,outstanding:60});
 assert.deepEqual(financeCollectionPaymentProposal(open,20),{
  state:'ready',received:20,nextCollected:60,remaining:40,nextStatus:null,
 });
 assert.deepEqual(financeCollectionPaymentProposal(open,'60.00'),{
  state:'ready',received:60,nextCollected:100,remaining:0,nextStatus:'collected',
 });
 assert.deepEqual(financeCollectionPaymentProposal({...open,invoiced_amount:0.3,collected_amount:0.1,outstanding_amount:0.2},0.2),{
  state:'ready',received:0.2,nextCollected:0.3,remaining:0,nextStatus:'collected',
 });
});

test('invalid, excess, attested closure and unreconciled payments fail closed',()=>{
 assert.deepEqual(financeCollectionPaymentProposal(open,0),{state:'invalid_payment'});
 assert.deepEqual(financeCollectionPaymentProposal(open,-1),{state:'invalid_payment'});
 assert.deepEqual(financeCollectionPaymentProposal(open,0.001),{state:'invalid_payment'});
 assert.deepEqual(financeCollectionPaymentProposal(open,60.01),{state:'overpayment'});
 assert.deepEqual(financeCollectionPaymentProposal({...open,collection_status:'collected'},1),{
  state:'ready',received:1,nextCollected:41,remaining:59,nextStatus:null,
 });
 assert.deepEqual(financeCollectionPaymentCapacity({...open,outstanding_amount:0,collection_status:'collected'}),{
  state:'available',invoiced:100,collected:40,outstanding:60,
 });
 assert.deepEqual(financeCollectionPaymentProposal({...open,collected_amount:100,outstanding_amount:60,collection_status:'collected'},1),{state:'closed'});
 assert.deepEqual(financeCollectionPaymentProposal({...open,collection_status:'written_off',comment:'Client liquidé'},1),{state:'closed'});
 assert.deepEqual(financeCollectionPaymentProposal({...open,collection_status:'written_off',comment:'',dispute_reason:''},1),{
  state:'ready',received:1,nextCollected:41,remaining:59,nextStatus:null,
 });
 assert.deepEqual(financeCollectionPaymentProposal({...open,collected_amount:null},1),{state:'unavailable'});
 assert.deepEqual(financeCollectionPaymentProposal({...open,invoiced_amount:null,collection_status:'collected'},1),{state:'unavailable'});
 assert.deepEqual(financeCollectionPaymentProposal({...open,invoice_reference:''},1),{state:'unavailable'});
 assert.deepEqual(financeCollectionPaymentProposal({...open,outstanding_amount:55},1),{state:'reconcile'});
});

test('a missing stored balance may use the measured invoice less collection, but unknown measures never become zero',()=>{
 assert.deepEqual(financeCollectionPaymentCapacity({...open,outstanding_amount:null}),{
  state:'available',invoiced:100,collected:40,outstanding:60,
 });
 assert.equal(financeCollectionPaymentCapacity({...open,invoiced_amount:null,outstanding_amount:null}).state,'unavailable');
 assert.equal(financeCollectionPaymentCapacity({...open,collected_amount:'',outstanding_amount:60}).state,'unavailable');
});

test('a prepared payment stays an exact focused patch until the Finance command',()=>{
 const partial={nextCollected:60,nextStatus:null} as const;
 assert.equal(financePreparedCollectionPaymentError(partial,{collected:'60.00',collectionStatus:'due'},['collected_amount']),null);
 assert.equal(financePreparedCollectionPaymentError(partial,{collected:'59.99',collectionStatus:'due'},['collected_amount']),'amount_changed');
 assert.equal(financePreparedCollectionPaymentError(partial,{collected:'60',collectionStatus:'reminded'},['collected_amount','collection_status']),'scope_changed');
 assert.equal(financePreparedCollectionPaymentError(partial,{collected:'60',collectionStatus:'due'},['collected_amount','invoice_reference']),'scope_changed');

 const settled={nextCollected:100,nextStatus:'collected'} as const;
 assert.equal(financePreparedCollectionPaymentError(settled,{collected:100,collectionStatus:'collected'},['collected_amount','collection_status']),null);
 assert.equal(financePreparedCollectionPaymentError(settled,{collected:100,collectionStatus:'due'},['collected_amount']),'status_changed');
 assert.equal(financePreparedCollectionPaymentError(settled,{collected:100,collectionStatus:'collected'},['collection_status']),'amount_changed');
});

test('a payment draft closes only after the fresh row confirms its collection, balance and terminal state',()=>{
 const partial={nextCollected:60,remaining:40,nextStatus:null} as const;
 assert.equal(financePreparedCollectionPaymentReadback(partial,{...open,collected_amount:60,outstanding_amount:40}),true);
 assert.equal(financePreparedCollectionPaymentReadback(partial,{...open,collected_amount:40,outstanding_amount:60}),false);
 assert.equal(financePreparedCollectionPaymentReadback(partial,{...open,collected_amount:60,outstanding_amount:60}),false);
 assert.equal(financePreparedCollectionPaymentReadback(partial,{...open,collected_amount:60,outstanding_amount:40,collection_status:'collected'}),false);

 const settled={nextCollected:100,remaining:0,nextStatus:'collected'} as const;
 assert.equal(financePreparedCollectionPaymentReadback(settled,{...open,collected_amount:100,outstanding_amount:0,collection_status:'collected'}),true);
 assert.equal(financePreparedCollectionPaymentReadback(settled,{...open,collected_amount:100,outstanding_amount:0,collection_status:'due'}),false);
 assert.equal(financePreparedCollectionPaymentReadback(settled,{...open,collected_amount:100,outstanding_amount:0,collection_status:'written_off',comment:'Abandon attesté'}),false);
 assert.equal(financePreparedCollectionPaymentReadback(partial,{...open,collected_amount:60,outstanding_amount:null}),false);
 assert.equal(financePreparedCollectionPaymentReadback(settled,{...open,collected_amount:100,outstanding_amount:60,collection_status:'collected'}),false);
 assert.equal(financePreparedCollectionPaymentReadback(settled,{...open,collected_amount:100,outstanding_amount:null,collection_status:'collected'}),false);
 assert.equal(financePreparedCollectionPaymentReadback(settled,{...open,invoiced_amount:90,collected_amount:100,outstanding_amount:0,collection_status:'collected'}),false);
 assert.equal(financePreparedCollectionPaymentReadback(settled,null),false);
});

test('the Finance drawer prepares the existing guarded period form and preserves the original CAS baseline',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 const copy=readFileSync('src/components/finance/financeCollectionsCopy.ts','utf8');
 const helper=readFileSync('src/lib/finance/collectionPaymentEntry.ts','utf8');
 assert.match(page,/financeCollectionPaymentCapacity\(selected\.period\)/);
 assert.match(page,/financeCollectionPaymentProposal\(selected\.period,selectedPaymentDraft\.amount\)/);
 assert.match(page,/canPrepareCollectionPayment&&selected\?\.kind==='period'&&selected\.currency&&selectedPaymentCapacity\?\.state==='available'/);
 assert.match(page,/requestFinanceCollectionPaymentAuthority\(orgId\)/);
 assert.match(page,/const authorized=await requestFinanceCollectionPaymentAuthority\(orgId\)\.catch\(\(\)=>false\)/);
 assert.match(page,/finance-collection-payment-authority/);
 assert.match(page,/amounts:baselineDraft, forecastToComplete:baselineDraft\.forecast_to_complete/);
 assert.match(page,/collected_amount:String\(preparedPayment\.nextCollected\)/);
 assert.match(page,/preparedPayment\.nextStatus\?\{collection_status:preparedPayment\.nextStatus\}/);
 assert.match(page,/financePreparedCollectionPaymentError\(preparedCollectionPayment,[\s\S]*?Object\.keys\(values\)\)/);
 assert.ok(page.indexOf('const preparedPaymentError=')<page.indexOf('requestFinancePeriodCommand(orgId,command)'));
 assert.match(page,/requestFinancePeriodCommand\(orgId,command\)/);
 assert.match(page,/financePeriodCommandReadback\(pending\.command,pending\.receipt,organizationId/);
 assert.match(page,/financePreparedCollectionPaymentReadback\(preparedCollectionPayment,confirmed\)/);
 assert.equal(page.match(/financePreparedCollectionPaymentReadback\(preparedCollectionPayment,confirmed\)/g)?.length,2);
 assert.match(page,/preparedCollectionPayment&&confirmed\?collectionsCopy\.paymentEntry\.preparedErrors\.readback/);
 assert.match(page,/setPendingFinanceConfirmation\(\{kind:'ambiguous',command\}\);[\s\S]*?return;/);
 assert.match(page,/onClose=\{\(\)=>\{if\(pendingFinanceConfirmation\)void closePendingFinanceDraft\(\);else \{setFinanceForm\(null\);setPreparedCollectionPayment\(null\);\}\}\}/);
 assert.match(page,/closeSelectedFinanceRecord[\s\S]*?setCollectionPayment\(null\);setSelected\(null\)/);
 assert.doesNotMatch(helper,/fetch\(|payment_date|receipt_date/);
 assert.match(copy,/Le formulaire préparera le nouveau cumul encaissé/);
 assert.match(copy,/The form will prepare the new cumulative collected amount/);
 assert.match(copy,/il ne crée ni reçu individuel ni date de paiement/);
 assert.match(copy,/does not create an individual receipt or payment date/);
 assert.match(getFinanceCollectionsCopy('FR').paymentEntry.preparedErrors.scope_changed,/ne peut modifier que le cumul encaissé/);
 assert.match(getFinanceCollectionsCopy('EN').paymentEntry.preparedErrors.scope_changed,/can only change the cumulative collected amount/);
 assert.match(getFinanceCollectionsCopy('FR').paymentEntry.preparedErrors.readback,/brouillon et le reçu sont conservés/);
 assert.match(getFinanceCollectionsCopy('EN').paymentEntry.preparedErrors.readback,/draft and receipt have been kept/);
});

test('a DEMO 360 receivable reaches the canonical scoped command, exact readback and stale version refusal', async()=>{
 const [scenario,other]=demo360Scenarios;
 const period=scenario.financialPeriod;
 const initial={
  ...period,invoice_reference:scenario.invoice.code,invoice_date:period.period_start,invoice_due_date:scenario.invoice.due_date,
  collection_status:'due',updated_at:'2026-11-28T09:00:00.000Z',
 };
 const proposal=financeCollectionPaymentProposal(initial,scenario.invoice.amount-scenario.payment.amount);
 assert.equal(proposal.state,'ready');
 if(proposal.state!=='ready')assert.fail('Expected a measured outstanding receivable');
 let stored:Omit<typeof initial,'collected_amount'>&{collected_amount:number}={...initial};
 let writes=0;
 const command:FinancePeriodCommand={
  operation:'update',recordId:initial.id,projectId:initial.project_id,period:initial.period_start.slice(0,7),
  periodStart:initial.period_start,expectedUpdatedAt:initial.updated_at,
  values:{collected_amount:proposal.nextCollected,...(proposal.nextStatus?{collection_status:proposal.nextStatus}:{})},
 };
 const port:FinancePeriodCommandPort={
  resolveTenant:async reference=>reference===scenario.slug?scenario.organization_id:other.organization_id,
  authorizeCanonicalWrite:async()=>true,
  authorizeScopes:async (tenant,scopes)=>tenant===scenario.organization_id&&scopes.join('+')==='cash+collections',
  projectExists:async (tenant,project)=>tenant===initial.organization_id&&project===initial.project_id,
  readPeriod:async scope=>scope.recordId===stored.id&&scope.periodStart===stored.period_start?stored:null,
  createPeriod:async()=>assert.fail('Unexpected creation'),
  updatePeriod:async (scope,patch)=>{
   assert.equal(scope.organizationId,stored.organization_id);
   assert.equal(scope.projectId,stored.project_id);
   assert.equal(scope.recordId,stored.id);
   assert.equal(scope.periodStart,stored.period_start);
   assert.equal(scope.expectedUpdatedAt,stored.updated_at);
   assert.deepEqual(patch,{collected_amount:scenario.invoice.amount,collection_status:'collected'});
   stored={...stored,collected_amount:proposal.nextCollected,outstanding_amount:Math.max(0,stored.invoiced_amount-proposal.nextCollected),collection_status:'collected',updated_at:'2026-11-28T09:01:00.000Z'};
   writes++;
   return {id:stored.id,updatedAt:stored.updated_at};
  },
 };
 const denied=(error:unknown)=>error instanceof FinancePeriodCommandError&&error.status===403;
 await assert.rejects(executeFinancePeriodCommand(scenario.slug,command,{...port,authorizeScopes:async()=>false}),denied);
 await assert.rejects(executeFinancePeriodCommand(other.slug,command,port),(error:unknown)=>error instanceof FinancePeriodCommandError&&error.status===404);
 assert.equal(writes,0);
 const saved=await executeFinancePeriodCommand(scenario.slug,command,port);
 const receipt={ok:true,recordId:saved.id,updatedAt:saved.updatedAt} as const;
 assert.equal(financePeriodCommandReadback(command,receipt,scenario.organization_id,[stored]),stored);
 assert.equal(financePreparedCollectionPaymentReadback(proposal,stored),true);
 assert.equal(financePeriodCommandReadback(command,receipt,other.organization_id,[stored]),null);
 assert.equal(financeCollectionPaymentCapacity(stored).state,'closed');
 await assert.rejects(executeFinancePeriodCommand(scenario.slug,command,port),(error:unknown)=>error instanceof FinancePeriodCommandError&&error.status===409);
 assert.equal(writes,1);
});
