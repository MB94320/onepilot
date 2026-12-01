import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {PDFArray, PDFDocument, PDFRawStream} from 'pdf-lib';
import {billingDraftPdfConfig, formatBillingDraftCents} from '../../src/lib/finance/billingDraftPdf.ts';
import {evaluateBillingDocumentDraft} from '../../src/lib/finance/billingDocumentDraft.ts';
import {buildOnepilotPdf} from '../../src/lib/projects/onepilotPdf.ts';

const value = evaluateBillingDocumentDraft({
  organizationId: 'demo', clientId: 'client', currency: 'EUR', lines: [
    {description: 'Atelier de cadrage', orderId: 'order-1', lotLabel: 'Transition', quantity: '2', unit: 'hour', unitPriceExcludingTax: '80'},
    {description: 'Prestation manuelle', quantity: '12,5', unit: 'percent', unitPriceExcludingTax: '800'},
  ],
}, {orders: [{id: 'order-1', organizationId: 'demo', clientId: 'client', currency: 'EUR'}]});

test('aperçu de BL et de BdF avec brouillon explicite, mêmes montants HT et neuf colonnes dans un PDF lisible', async () => {
  assert.ok(value.ok);
  for (const [kind, language] of [['bl', 'FR'], ['bdf', 'EN']] as const) {
    const config = billingDraftPdfConfig({
      kind, language, value, client: 'Client synthétique', customerReference: 'Référence client',
      periodStart: '2026-11-25', periodEnd: '2026-11-25', orderReferences: new Map([['order-1', 'CMD-2026-001']]),
      byLot: new Map([['lot-1', {orderId: 'order-1', lot: 'Transition', cents: 16000}]]),
    });
    assert.match(config.title, language === 'FR' ? /Bon de livraison - BROUILLON/ : /Billing request - DRAFT/);
    assert.match(config.context, language === 'FR' ? /Sans émission/ : /No issuance/);
    assert.deepEqual(config.tables[0].rows[0].slice(0, 8), [
      1, language === 'FR' ? 'Non confirmé' : 'Unconfirmed',
      'CMD-2026-001', 'Transition', 'Atelier de cadrage', '2', language === 'FR' ? 'Heure' : 'Hour', '80',
    ]);
    assert.equal(config.tables[0].columns.length, 9);
    assert.match(String(config.tables[0].rows[1][8]), /100[.,]00/);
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

test('le projet de la commande est visible dans la ligne contractuelle', () => {
  assert.ok(value.ok);
  const config = billingDraftPdfConfig({
    kind: 'bdf', language: 'FR', value, client: 'Client synthétique', customerReference: '',
    periodStart: '', periodEnd: '', orderReferences: new Map([['order-1', 'CMD-2026-001']]), byLot: new Map(),
    projectReferences: new Map([['order-1', 'PRJ-2026-001']]),
  });
  assert.deepEqual(config.tables[0].columns.slice(0, 4), ['Ligne', 'Projet', 'Commande', 'Lot']);
  assert.deepEqual(config.tables[0].rows[0].slice(0, 4), [1, 'PRJ-2026-001', 'CMD-2026-001', 'Transition']);
});

test('une ligne autonome affiche sa référence de projet sans commande ni lot', () => {
  assert.ok(value.ok);
  const config = billingDraftPdfConfig({
    kind: 'bl', language: 'FR', value, client: 'Client synthétique', customerReference: '',
    periodStart: '', periodEnd: '', orderReferences: new Map([['order-1', 'CMD-2026-001']]), byLot: new Map(),
    lineProjectReferences: new Map([[1, 'PRJ-2026-001'], [2, 'PRJ-2026-002']]),
  });
  assert.deepEqual(config.tables[0].rows[1].slice(0, 4), [2, 'PRJ-2026-002', 'Sans commande', 'Sans lot']);
});

test('la pagination conserve les neuf colonnes et la dernière ligne', async () => {
  const longValue = evaluateBillingDocumentDraft({
    organizationId: 'demo', clientId: 'client', currency: 'EUR',
    lines: Array.from({length: 36}, (_, index) => ({
      description: `LIGNE-${index + 1}`, quantity: '2', unit: 'hour', unitPriceExcludingTax: '80',
    })),
  });
  assert.ok(longValue.ok);
  const config = billingDraftPdfConfig({
    kind: 'bl', language: 'FR', value: longValue, client: 'Client synthétique', customerReference: '',
    periodStart: '', periodEnd: '', orderReferences: new Map(), byLot: new Map(),
  });
  const pdf = await PDFDocument.load(await buildOnepilotPdf(config));
  const pages = pdf.getPages();
  assert.ok(pages.length > 1);
  const pageStreams = pages.map(page => {
    const streams = page.node.Contents();
    assert.ok(streams instanceof PDFArray);
    return streams.asArray().map(entry => {
      const stream = pdf.context.lookup(entry);
      assert.ok(stream instanceof PDFRawStream);
      return inflateSync(stream.getContents()).toString('utf8');
    }).join('');
  });
  const pdfHex = (value: string) => new RegExp(Buffer.from(value).toString('hex'), 'i');
  for (const stream of pageStreams) {
    assert.match(stream, pdfHex('Projet'));
    assert.match(stream, pdfHex('Total ligne HT'));
  }
  assert.match(pageStreams.at(-1) ?? '', pdfHex('LIGNE-36'));
});
