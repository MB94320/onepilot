import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {billingDraftPdfConfig, formatBillingDraftCents} from '../../src/lib/finance/billingDraftPdf.ts';
import {evaluateBillingDocumentDraft} from '../../src/lib/finance/billingDocumentDraft.ts';
import {buildOnepilotPdf} from '../../src/lib/projects/onepilotPdf.ts';

const value = evaluateBillingDocumentDraft({
  organizationId: 'demo', clientId: 'client', currency: 'EUR', lines: [
    {description: 'Atelier de cadrage', orderId: 'order-1', lotLabel: 'Transition', quantity: '2', unit: 'hour', unitPriceExcludingTax: '80'},
    {description: 'Prestation manuelle', quantity: '12,5', unit: 'percent', unitPriceExcludingTax: '800'},
  ],
}, {orders: [{id: 'order-1', organizationId: 'demo', clientId: 'client', currency: 'EUR'}]});

test('aperçu de BL et de BdF avec brouillon explicite, mêmes montants HT et huit colonnes dans un PDF lisible', async () => {
  assert.ok(value.ok);
  for (const [kind, language] of [['bl', 'FR'], ['bdf', 'EN']] as const) {
    const config = billingDraftPdfConfig({
      kind, language, value, client: 'Client synthétique', customerReference: 'Référence client',
      periodStart: '2026-11-25', periodEnd: '2026-11-25', orderReferences: new Map([['order-1', 'CMD-2026-001']]),
      byLot: new Map([['lot-1', {orderId: 'order-1', lot: 'Transition', cents: 16000}]]),
    });
    assert.match(config.title, language === 'FR' ? /Bon de livraison - BROUILLON/ : /Billing request - DRAFT/);
    assert.match(config.context, language === 'FR' ? /Sans émission/ : /No issuance/);
    assert.deepEqual(config.tables[0].rows[0].slice(0, 7), [
      1, 'CMD-2026-001', 'Transition', 'Atelier de cadrage', '2', language === 'FR' ? 'Heure' : 'Hour', '80',
    ]);
    assert.equal(config.tables[0].columns.length, 8);
    assert.match(String(config.tables[0].rows[1][7]), /100[.,]00/);
    assert.match(String(config.kpis[0].value), /260[.,]00/);
    const pdf = await PDFDocument.load(await buildOnepilotPdf({...config, generatedAt: '2026-11-30T12:00:00Z'}));
    assert.equal(pdf.getPageCount(), 1);
    assert.ok(pdf.getPage(0).getWidth() > pdf.getPage(0).getHeight());
    assert.equal(pdf.getTitle(), config.title);
  }
});

test('un lien de commande sans référence lisible ne devient pas un PDF sans commande', () => {
  assert.ok(value.ok);
  assert.throws(() => billingDraftPdfConfig({
    kind: 'bl', language: 'FR', value, client: 'Client synthétique', customerReference: '',
    periodStart: '', periodEnd: '', orderReferences: new Map(), byLot: new Map(),
  }), /BILLING_DRAFT_PDF_ORDER_REFERENCE_UNAVAILABLE/);
});


test('la représentation des centimes reste exacte pour les grands montants', () => {
  assert.match(formatBillingDraftCents(Number.MAX_SAFE_INTEGER-1, 'EUR', 'EN'), /90,071,992,547,409[.]90/);
});
