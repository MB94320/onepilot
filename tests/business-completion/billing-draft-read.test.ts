import test from 'node:test';
import assert from 'node:assert/strict';
import {billingContractLinePrefill, billingDraftHeaderProjectId, billingDraftStorageCapability, readBillingOrderChoices, readBillingPublishedOrder, readSavedBillingDraft} from '../../src/lib/finance/billingDraftRead.ts';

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

test('la capacité projet par ligne est vérifiée sans écriture et ne transforme pas un refus en stockage historique', () => {
  assert.equal(billingDraftStorageCapability(null, {code: 'P0002', message: 'BILLING_DRAFT_NOT_FOUND'}), 'legacy');
  assert.equal(billingDraftStorageCapability(null, {code: 'P0002', message: 'BILLING_DRAFT_NOT_FOUND_LINE_PROJECTS_V1'}), 'line-projects-v1');
  assert.throws(() => billingDraftStorageCapability(null, {code: 'P0002', message: 'UNRECOGNIZED'}), /SOURCE_UNAVAILABLE/);
  const refusal = {code: '42501', message: 'BILLING_DRAFT_READ_DENIED'};
  assert.throws(() => billingDraftStorageCapability(null, refusal), error => error === refusal);
});

test('la reprise restitue un projet autonome dans le contrat versionné et refuse une réponse incohérente', () => {
  const [line] = rpcDraft.lines;
  const manual = {...line, orderId: undefined, orderLineId: undefined, lotLabel: undefined, deliverableId: undefined, projectId};
  const versioned = {...rpcDraft, lineProjectsVersion: 1, lineProjectsStored: true, lines: [manual, {...manual, lineNumber: 2, projectId: id(90)}]};
  const result = readSavedBillingDraft(versioned, draftId, 'bdf');
  assert.equal(result.lineProjectsVersion, 1);
  assert.equal(result.lineProjectsStored, true);
  assert.equal(readSavedBillingDraft({...rpcDraft, lineProjectsVersion: 1, lineProjectsStored: false}, draftId, 'bdf').lineProjectsStored, false);
  assert.throws(() => readSavedBillingDraft({...versioned, lineProjectsStored: undefined}, draftId, 'bdf'), /SOURCE_UNAVAILABLE/);
  assert.deepEqual(result.lines.map(row => row.projectId), [projectId, id(90)]);
  assert.equal(result.lines[0].orderId, undefined);
  assert.throws(() => readSavedBillingDraft({...rpcDraft, lines: [manual]}, draftId, 'bdf'), /SOURCE_UNAVAILABLE/);
  assert.throws(() => readSavedBillingDraft({...versioned, lineProjectsVersion: 2}, draftId, 'bdf'), /SOURCE_UNAVAILABLE/);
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


test('la liste des commandes Finance lie le client, le projet, la devise et la version publiée',async ()=>{
  const organizationId='20000000-0000-4000-8000-000000000001';
  const clientId='30000000-0000-4000-8000-000000000001';
  const projectId='40000000-0000-4000-8000-000000000001';
  const versionId='50000000-0000-4000-8000-000000000001';
  const choice={id:orderId,reference:'ORDER-2026-009',title:'Recette FAE',versionId,projectId};
  const scope={organizationId,clientId,currency:'EUR'};
  const list={...scope,orders:[choice]};
  assert.deepEqual(readBillingOrderChoices(list,scope),[choice]);
  assert.throws(()=>readBillingOrderChoices({...list,clientId:projectId},scope),/SOURCE_UNAVAILABLE/);
  assert.throws(()=>readBillingOrderChoices({...list,currency:'USD'},scope),/SOURCE_UNAVAILABLE/);
  assert.throws(()=>readBillingOrderChoices({...list,orders:[choice,choice]},scope),/SOURCE_UNAVAILABLE/);
  const page={order:{id:orderId,organization_id:organizationId,third_party_id:clientId},versionsTotal:1,
    versions:[{id:versionId,order_id:orderId,status:'PUBLISHED',totals:{currency:'EUR'},lines:[]}],handover:{projectId,versionId}};
  const signal=new AbortController().signal;
  assert.deepEqual(await readBillingPublishedOrder(orderId,'EUR',async()=>page,signal,{...scope,versionId,projectId}),
    {currency:'EUR',lines:[],projectId});
  await assert.rejects(readBillingPublishedOrder(orderId,'EUR',async()=>page,signal,{...scope,versionId:projectId,projectId}),/SOURCE_UNAVAILABLE/);
  await assert.rejects(readBillingPublishedOrder(orderId,'EUR',async()=>page,signal,{...scope,versionId,projectId:null}),/SOURCE_UNAVAILABLE/);
});
