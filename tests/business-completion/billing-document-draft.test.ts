import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateBillingDocumentDraft, type BillingDocumentDraft} from '../../src/lib/finance/billingDocumentDraft.ts';

const header = {organizationId: 'tenant', clientId: 'client', currency: 'EUR'};
const order = (id: string) => ({...header, id});
const service = {description: 'Prestation sans livrable', quantity: '2,5', unit: 'hour', unitPriceExcludingTax: '0,335'} as const;

test('a document can value a manual service without requiring an order or deliverable', () => {
  const result = evaluateBillingDocumentDraft({...header, lines: [service]});
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.totalCents, 84);
  assert.deepEqual(result.byOrder, [{id: null, totalCents: 84}]);
});

test('one draft can value two same-client orders with distinct canonical lots', () => {
  const draft: BillingDocumentDraft = {...header, lines: [
    {description: 'Lot A', orderId: 'a', lotId: 'a1', quantity: '30', unit: 'percent', unitPriceExcludingTax: '100000'},
    {description: 'Lot B', orderId: 'b', lotId: 'b1', quantity: '4', unit: 'day', unitPriceExcludingTax: '250.50'},
  ]};
  const lots = [{id: 'a1', organizationId: 'tenant', orderId: 'a'}, {id: 'b1', organizationId: 'tenant', orderId: 'b'}];
  const result = evaluateBillingDocumentDraft(draft, {orders: [order('a'), order('b')], lots});
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.totalCents, 3_100_200);
  assert.deepEqual(result.byOrder, [{id: 'a', totalCents: 3_000_000}, {id: 'b', totalCents: 100_200}]);
  assert.deepEqual(result.byLot, [{orderId: 'a', id: 'a1', totalCents: 3_000_000}, {orderId: 'b', id: 'b1', totalCents: 100_200}]);
});

test('incompatible tenant, client, currency, issuer and lot sources fail closed', () => {
  const draft = {...header, issuerEntityId: 'issuer', lines: [{...service, orderId: 'a', lotId: 'b1'}]};
  const lots = [{id: 'b1', organizationId: 'tenant', orderId: 'b'}];
  for (const update of [{organizationId: 'foreign'}, {clientId: 'another'}, {currency: 'USD'}, {issuerEntityId: 'another'}]) {
    const result = evaluateBillingDocumentDraft(draft, {orders: [{...order('a'), issuerEntityId: 'issuer', ...update}], lots});
    assert.deepEqual(result, {ok: false, issues: [{lineNumber: 1, code: 'ORDER_SCOPE_MISMATCH'}, {lineNumber: 1, code: 'LOT_MISMATCH'}]});
  }
});

test('rejects invalid quantities, missing authoritative orders, and non-cent currencies', () => {
  assert.deepEqual(evaluateBillingDocumentDraft({...header, currency: 'JPY', lines: [service]}), {
    ok: false, issues: [{code: 'UNSUPPORTED_CURRENCY'}],
  });
  assert.deepEqual(evaluateBillingDocumentDraft({...header, lines: [{...service, quantity: '100.000001', unit: 'percent', orderId: 'missing'}]}), {
    ok: false, issues: [{lineNumber: 1, code: 'INVALID_QUANTITY'}, {lineNumber: 1, code: 'ORDER_UNAVAILABLE'}],
  });
});
