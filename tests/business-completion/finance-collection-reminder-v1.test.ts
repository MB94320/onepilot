import assert from 'node:assert/strict';
import {test} from 'node:test';
import {financeReceivable} from '../../src/lib/business/financePeriods.ts';
import {financeReceivableNeedsReconciliation} from '../../src/lib/finance/receivableReconciliation.ts';
import {financeCollectionReminderDrafts, type FinanceCollectionReminderSource} from '../../src/lib/finance/collectionReminder.ts';

const receivable: FinanceCollectionReminderSource = {
  invoiceReference: 'QA-FIN-20261205-001', dueDate: '2026-12-01', outstanding: 84.50,
  currency: 'EUR', collectionStatus: 'promise_received', forecastCollectionDate: '2026-12-09', needsReconciliation: false,
};

const localized = (text: string) => text.replace(/\s+/gu, ' ');

test('two deterministic French and English drafts use the exact invoice, due date, balance and recorded promise', () => {
  const french = financeCollectionReminderDrafts(receivable, 'FR');
  const english = financeCollectionReminderDrafts(receivable, 'EN');
  assert.deepEqual(french.map(item => item.kind), ['payment-reminder', 'payment-follow-up']);
  assert.deepEqual(english.map(item => item.kind), french.map(item => item.kind));
  assert.equal(new Set(french.map(item => item.message)).size, 2);
  assert.equal(new Set(english.map(item => item.message)).size, 2);
  for (const draft of french) {
    assert.match(draft.subject, /QA-FIN-20261205-001/);
    assert.match(localized(draft.message), /01\/12\/2026.*84,50 €.*09\/12\/2026/);
  }
  for (const draft of english) {
    assert.match(draft.subject, /QA-FIN-20261205-001/);
    assert.match(localized(draft.message), /2026\/12\/01.*€84\.50.*2026\/12\/09/);
  }
  assert.deepEqual(financeCollectionReminderDrafts(receivable, 'FR'), french);
});

test('an internal forecast is not emitted as a promise and private collection fields are ignored', () => {
  const withPrivateFields = {...receivable, collectionStatus: 'reminded', collectionOwner: 'Hidden owner',
    email: 'private@example.test', disputeReason: 'Hidden legal note'};
  for (const draft of financeCollectionReminderDrafts(withPrivateFields, 'EN')) {
    assert.doesNotMatch(draft.message, /2026\/12\/09|Hidden|private@|recorded payment commitment/);
  }
  assert.doesNotMatch(financeCollectionReminderDrafts({...receivable, forecastCollectionDate: '2026-02-31'}, 'FR')[0].message, /convenue/);
});

test('standard payment drafts require a usable positive, undisputed balance and exact invoice context', () => {
  for (const change of [
    {invoiceReference: null}, {invoiceReference: 'QA-001\nSecond record'}, {dueDate: null}, {dueDate: '2026-02-31'},
    {currency: null}, {outstanding: 0}, {outstanding: null}, {outstanding: -15}, {outstanding: Infinity}, {outstanding: Number.MAX_VALUE},
    {needsReconciliation: true}, {collectionStatus: 'disputed'}, {collectionStatus: 'collected'}, {collectionStatus: 'written_off'},
  ]) {
    assert.deepEqual(financeCollectionReminderDrafts({...receivable, ...change}, 'EN'), []);
  }
});

test('reminders accept the balance calculated by Finance and suppress a conflicting recorded balance', () => {
  const amounts = {invoice_due_date: receivable.dueDate, invoiced_amount: '100.00', collected_amount: '15.50'};
  const derived = financeReceivable(amounts);
  assert.match(localized(financeCollectionReminderDrafts({...receivable, ...derived}, 'EN')[0].message), /€84\.50/);
  const inconsistent = financeReceivable({...amounts, outstanding_amount: 93});
  const needsReconciliation = financeReceivableNeedsReconciliation({outstandingAmount: 93, invoiced: 100, collected: 15.50});
  assert.deepEqual(financeCollectionReminderDrafts({...receivable, ...inconsistent, needsReconciliation}, 'EN'), []);
});
