import test from 'node:test';
import assert from 'node:assert/strict';
import {billingContractLinePrefill, billingDraftHeaderProjectId, readBillingPublishedOrder, readSavedBillingDraft} from '../../src/lib/finance/billingDraftRead.ts';

const id = (value: number) => `00000000-0000-0000-0000-${String(value).padStart(12, '0')}`;
const draftId = id(1), orderId = id(2), clientId = id(3), projectId = id(4), lineId = id(5), deliverableId = id(6);
const rpcDraft = {
  id: draftId, version: 3, kind: 'bdf', clientId, currency: 'EUR', projectId,
  periodStart: '2026-11-01', periodEnd: '2026-11-30', customerReference: 'PO-10', observations: 'Service réalisé',
  lines: [{lineNumber: 1, description: 'Conseil', quantity: '2.000000', unit: 'hour', unitPriceExcludingTax: '80.000000',
    orderId, orderLineId: lineId, lotLabel: 'Transition', deliverableId, totalCents: 16000}],
};

test('reprise BL/BdF préserve version, en-tête, justificatif et lignes sans renvoyer les champs calculés au serveur', () => {
  const draft = readSavedBillingDraft(rpcDraft, draftId, 'bdf');
  assert.equal(draft.version, 3);
  assert.equal(draft.projectId, projectId);
  assert.equal(draft.customerReference, 'PO-10');
  assert.equal(draft.periodEnd, '2026-11-30');
  assert.deepEqual(draft.lines[0], {
    description: 'Conseil', quantity: '2.000000', unit: 'hour', unitPriceExcludingTax: '80.000000',
    orderId, orderLineId: lineId, lotLabel: 'Transition', deliverableId,
  });
  assert.throws(() => readSavedBillingDraft(rpcDraft, draftId, 'bl'), /SOURCE_UNAVAILABLE/);
  assert.throws(() => readSavedBillingDraft(rpcDraft, id(100), 'bdf'), /SOURCE_UNAVAILABLE/);
  const [line] = rpcDraft.lines;
  assert.throws(() => readSavedBillingDraft({...rpcDraft, lines: [{...line, lineNumber: 2}]}, draftId, 'bdf'), /SOURCE_UNAVAILABLE/);
  assert.throws(() => readSavedBillingDraft({...rpcDraft, lines: [{...line, orderId: 'ref'}]}, draftId, 'bdf'), /SOURCE_UNAVAILABLE/);
});

function version(sequence: number, status: 'DRAFT' | 'PUBLISHED', currency = 'EUR') {
  return {id: id(100 + sequence), order_id: orderId, status, totals: {currency}, lines: [
    {id: lineId, lot: 'Transition', designation: 'Conseil', unitPrice: '80.00'},
    {id: id(7), lot: 'Option', designation: 'Option', unitPrice: '26.50', status: 'CANCELLED'},
  ]};
}

test('la source contractuelle traverse les pages et écarte les versions brouillon et les devises hors périmètre', async () => {
  const offsets: number[] = [];
  const first = [version(1, 'PUBLISHED', 'USD'), ...Array.from({length: 9}, (_, index) => version(index + 2, 'DRAFT'))];
  const result = await readBillingPublishedOrder(orderId, 'EUR', async offset => {
    offsets.push(offset);
    return {order: {id: orderId}, versionsTotal: 11, versions: offset ? [version(11, 'PUBLISHED')] : first};
  }, new AbortController().signal);
  assert.deepEqual(offsets, [0, 10]);
  assert.deepEqual(result, {currency: 'EUR', lines: [{id: lineId, lot: 'Transition', designation: 'Conseil', unitPrice: '80.00'}]});
});

test('la source contractuelle refuse une autre commande ou une page incomplète', async () => {
  const signal = new AbortController().signal;
  await assert.rejects(readBillingPublishedOrder(orderId, 'EUR', async () => ({
    order: {id: id(90)}, versionsTotal: 1, versions: [version(1, 'PUBLISHED')],
  }), signal), /SOURCE_UNAVAILABLE/);
  await assert.rejects(readBillingPublishedOrder(orderId, 'EUR', async () => ({
    order: {id: orderId}, versionsTotal: 2, versions: [version(1, 'PUBLISHED')],
  }), signal), /SOURCE_UNAVAILABLE/);
  assert.equal(await readBillingPublishedOrder(orderId, 'EUR', async () => ({
    order: {id: orderId}, versionsTotal: 1, versions: [version(1, 'PUBLISHED', 'USD')],
  }), signal), null);
});

test('un projet de commande est lu depuis le transfert canonique et reste stable sur chaque page', async () => {
  const signal = new AbortController().signal;
  const handover = {projectId, versionId: id(111)};
  const read = await readBillingPublishedOrder(orderId, 'EUR', async () => ({
    order: {id: orderId}, handover, versionsTotal: 1, versions: [{
      ...version(11, 'PUBLISHED'),
      lines: [{id: lineId, lot: 'Transition', designation: 'Conseil', unitPrice: '80.00', unit: 'hour'}],
    }],
  }), signal);
  assert.equal(read?.projectId, projectId);
  assert.deepEqual(read && billingContractLinePrefill(read.lines[0]), {
    orderLineId: lineId, lotLabel: 'Transition', description: 'Conseil', unitPriceExcludingTax: '80.00', unit: 'hour',
  });
  assert.equal(Object.hasOwn(billingContractLinePrefill({id: lineId, lot: '', designation: 'Conseil', unitPrice: '80'}), 'unit'), false);
  await assert.rejects(readBillingPublishedOrder(orderId, 'EUR', async offset => ({
    order: {id: orderId}, handover: offset ? {...handover, projectId: id(200)} : handover, versionsTotal: 11,
    versions: offset ? [version(11, 'PUBLISHED')] : Array.from({length: 10}, (_, index) => version(index + 1, 'DRAFT')),
  }), signal), /SOURCE_UNAVAILABLE/);
});

test('seules des lignes toutes rattachées au même projet renseignent l’en-tête du brouillon', () => {
  assert.equal(billingDraftHeaderProjectId([projectId, projectId]), projectId);
  assert.equal(billingDraftHeaderProjectId([projectId, id(100)]), undefined);
  assert.equal(billingDraftHeaderProjectId([projectId, undefined]), undefined);
  assert.equal(billingDraftHeaderProjectId([]), undefined);
});
