import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';
import {financeReceivable} from '../../src/lib/business/financePeriods.ts';
import {financeCollectionClosureError,financeCollectionClosureReason} from '../../src/lib/finance/collectionClosure.ts';
import {financePeriodChangedPatch,financePeriodCommandBusinessError} from '../../src/lib/finance/periodCommand.ts';

const draft={status:'collected',invoiceReference:'INV-2026-42',invoiced:100,collected:100,reason:''};

test('non-terminal collection workflows never claim or require closure evidence',()=>{
  for(const status of ['not_due','due','reminded','promise_received','disputed','']){
    assert.equal(financeCollectionClosureError({...draft,status,invoiceReference:'',invoiced:null,collected:null}),null);
  }
});

test('Collected requires an attested invoice and measured coverage of its amount',()=>{
  assert.equal(financeCollectionClosureError(draft),null);
  assert.equal(financeCollectionClosureError({...draft,collected:120}),null,'overcollection remains visible to the separate reconciliation control');
  assert.equal(financeCollectionClosureError({...draft,invoiceReference:''}),'invoice_reference');
  assert.equal(financeCollectionClosureError({...draft,invoiced:null}),'invoice_amount');
  assert.equal(financeCollectionClosureError({...draft,invoiced:0}),'invoice_amount');
  assert.equal(financeCollectionClosureError({...draft,collected:null}),'collected_amount');
  assert.equal(financeCollectionClosureError({...draft,collected:-1}),'collected_amount');
  assert.equal(financeCollectionClosureError({...draft,collected:99.99}),'collected_shortfall');
});

test('Written off requires a remaining measured balance and an explicit reason',()=>{
  const writtenOff={...draft,status:'written_off',collected:40,reason:'Client liquidé'};
  assert.equal(financeCollectionClosureError(writtenOff),null);
  assert.equal(financeCollectionClosureError({...writtenOff,collected:100}),'writeoff_balance');
  assert.equal(financeCollectionClosureError({...writtenOff,collected:120}),'writeoff_balance');
  assert.equal(financeCollectionClosureError({...writtenOff,reason:'  '}),'writeoff_reason');
});

test('legacy closure reasons remain attested without hiding an unknown or unsupported balance',()=>{
  assert.equal(financeCollectionClosureReason('',null,'  Motif historique  '),'Motif historique');
  assert.equal(financeCollectionClosureReason('',null),null);
  const legacy={collection_status:'written_off',invoice_reference:'INV-42',invoiced_amount:100,collected_amount:40,comment:'',dispute_reason:'Client liquidé'};
  assert.equal(financePeriodCommandBusinessError(legacy,{collection_status:'written_off'}),null);
  assert.deepEqual(financeReceivable(legacy),{outstanding:0,dueDate:null,terminalAttested:true});
  assert.deepEqual(financePeriodChangedPatch({comment:'Client liquidé',dispute_reason:'Client liquidé'},legacy),{});

  const unsupported={...legacy,comment:'',dispute_reason:''};
  assert.equal(financePeriodCommandBusinessError(unsupported,{collection_status:'written_off'}),'FINANCE_PERIOD_CLOSURE_WRITEOFF_REASON');
  assert.deepEqual(financeReceivable(unsupported),{outstanding:60,dueDate:null,terminalAttested:false});
  assert.deepEqual(financeReceivable({...legacy,invoiced_amount:null}),{outstanding:null,dueDate:null,terminalAttested:false});
});

test('the active editor blocks unsupported closure before authorization or persistence in FR and EN',()=>{
  const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
  const validationIndex=page.indexOf('const closureError=closureRelevant?financeCollectionClosureError');
  assert.ok(validationIndex>0);
  assert.match(page,/const closureRelevant=\['collection_status','invoice_reference','invoiced_amount','collected_amount','comment','dispute_reason'\]\.some\(field=>Object\.hasOwn\(values,field\)\)/);
  assert.ok(validationIndex<page.indexOf('setSaving(true)',validationIndex));
  assert.ok(validationIndex<page.indexOf('requestFinancePeriodCommand(orgId',validationIndex));
  assert.match(page,/collectionsCopy\.errors\.closure\[closureError\]/);
  assert.match(page,/financeCollectionClosureReason\(selected\.period\.comment,selected\.period\.dispute_reason\)/);
  const fr=getFinanceCollectionsCopy('FR').errors.closure,en=getFinanceCollectionsCopy('EN').errors.closure;
  assert.match(fr.collected_shortfall,/Encaissée/);
  assert.match(en.collected_shortfall,/Collected status/);
  assert.match(fr.writeoff_reason,/Justifiez/);
  assert.match(en.writeoff_reason,/Explain the write-off/);
});
