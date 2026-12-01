import assert from 'node:assert/strict';
import test from 'node:test';
import { pulseClosureReply } from '../../src/lib/business/pulseClosureAnswer.ts';
import { pulseBusinessScope } from '../../src/lib/business/pulseFinanceAnswer.ts';
import { pulseOperationalTopic } from '../../src/lib/business/pulseOperationalTopic.ts';
import type { FinanceClosureSourceRow } from '../../src/lib/finance/closureReview.ts';

const project = { id: 'd6165811-4fe4-43ee-ac8c-1c5210642d9d', code: 'PRJ-2026-003' };
const scope = { organization: 'ORION', tenantPath: '/orion-freelance', project, period: '2026-11' };
const november: FinanceClosureSourceRow = {
  id: '706453a2-d06b-4b3a-5e3b-c5a6d47a962e', projectId: project.id, projectCode: project.code,
  projectLabel: 'Recette ORION', currency: 'EUR',
  period: { period_start: '2026-11-01', production_amount: 1800, invoiced_amount: 0, unbilled_revenue_amount: 1800, pca_amount: 0 },
};
const december: FinanceClosureSourceRow = {
  ...november, id: 'e0647140-c542-4b38-956f-7cfa6182c332', invoiceDate: '2026-12-05',
  period: { period_start: '2026-12-01', invoice_reference: 'INV-123', invoiced_amount: 1800 },
};

test('Pulse recognises the closing review in FR/EN while preserving generic PCA questions', () => {
  const previousQuestion = 'Quels écarts de clôture pour PRJ-2026-003 ?';
  assert.equal(pulseOperationalTopic(previousQuestion), 'closure-review');
  assert.equal(pulseOperationalTopic('Closing checks on project PRJ-2026-003'), 'closure-review');
  assert.equal(pulseOperationalTopic('Quelles factures rapproche-t-on de la FAE ?'), 'closure-review');
  assert.equal(pulseOperationalTopic('Quels PCA ce mois ?'), null);
  const scope = pulseBusinessScope({ language: 'FR', question: 'Et en novembre 2026 ?', previousQuestion, context: {} });
  assert.equal(scope.period, '2026-11');
  assert.deepEqual(scope.refs, [project.code]);
});

test('same-project invoices from other months are leads, with no deduction from the FAE', () => {
  const reply = pulseClosureReply({ ...scope, language: 'FR', rows: [november],
    invoiceContext: [december, { ...december, projectId: 'other', period: { ...december.period, invoice_reference: 'INV-OTHER' } }] });
  assert.equal(reply.status, 'answered');
  assert.match(reply.answer, /Montants de cut-off à justifier/);
  assert.match(reply.answer, /FAE .+1\s800,00/);
  assert.match(reply.answer, /INV-123/);
  assert.doesNotMatch(reply.answer, /INV-OTHER/);
  assert.match(reply.answer, /Les montants et les pistes restent indicatifs/);
  const link = new URL(reply.links[0].href, 'https://test.example');
  assert.equal(link.searchParams.get('finance_section'), 'cutoff');
  assert.equal(link.searchParams.get('finance_record'), november.id);
});

test('restricted billing, duplicate periods and absent inputs remain distinct', () => {
  const restricted = pulseClosureReply({ ...scope, language: 'EN', rows: [november], invoiceContext: 'restricted' });
  assert.match(restricted.answer, /Access to invoice reconciliation leads is restricted/);
  assert.doesNotMatch(restricted.answer, /INV-123|No invoice lead/);
  const duplicate = pulseClosureReply({ ...scope, language: 'EN', rows: [november, { ...november, id: december.id }], invoiceContext: 'not-needed' });
  assert.equal(duplicate.status, 'insufficient');
  assert.match(duplicate.answer, /More than one readable row/);
  const incomplete = pulseClosureReply({ ...scope, language: 'EN', rows: [{ ...november, currency: null }], invoiceContext: 'unavailable' });
  assert.equal(incomplete.status, 'insufficient');
  assert.match(incomplete.answer, /Sources are incomplete/);
  assert.doesNotMatch(incomplete.answer, /1,800/);
});
