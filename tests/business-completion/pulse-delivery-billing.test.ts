import assert from 'node:assert/strict';
import test from 'node:test';
import { pulseDeliveryBillingReply } from '../../src/lib/business/pulseDeliveryBillingAnswer.ts';
import { pulseBusinessScope, pulseFinanceScope } from '../../src/lib/business/pulseFinanceAnswer.ts';
import { pulseOperationalTopic } from '../../src/lib/business/pulseOperationalTopic.ts';

const project = { id: 'd6165811-4fe4-43ee-ac8c-1c5210642d9d', code: 'PRJ-2026-003', name: 'Projet de recette' };
const tenant = { organization: 'ORION', tenantSlug: 'orion-freelance' };
const delivered = {
  id: '706453a2-d06b-4b3a-5e3b-c5a6d47a962e', code: 'LIV-001', project_id: project.id,
  actual_delivery_date: '2026-11-25', accepted_date: '2026-11-27', acceptance_decision: 'accepted_with_reserve',
};
const invoice = { status: 'answered' as const, answer: 'Facturé : 4 800 EUR', links: [{ href: '/orion-freelance/finance/facturation', label: 'Finance' }] };

test('delivery-and-billing questions route explicitly and preserve a follow-up period without taking over standalone finance queries', () => {
  const previousQuestion = 'Livraisons et facturation du projet PRJ-2026-003';
  assert.equal(pulseOperationalTopic(previousQuestion), 'delivery-billing');
  assert.equal(pulseOperationalTopic('Delivery and invoices on this project'), 'delivery-billing');
  assert.equal(pulseOperationalTopic('Combien a-t-on facturé ?'), null);
  const input = { question: 'Et en novembre 2026 ?', previousQuestion, language: 'FR' as const, context: {} };
  assert.deepEqual(pulseBusinessScope(input), { refs: [project.code], period: '2026-11', client: null });
  assert.equal(pulseFinanceScope({ ...input, previousQuestion: undefined }), null);
});

test('delivery acceptance and financial amounts remain separate and have their own source links', () => {
  const reply = pulseDeliveryBillingReply({ ...tenant, language: 'FR', project, period: '2026-11',
    deliveries: [delivered, { ...delivered, actual_delivery_date: null }], billing: invoice });
  assert.equal(reply.status, 'answered');
  assert.match(reply.answer, /1 livraison\(s\) enregistrée\(s\), dont 0 acceptée\(s\) et 1 acceptée\(s\) avec réserves/);
  assert.match(reply.answer, /4 800 EUR/);
  assert.match(reply.answer, /ne prouvent pas quel livrable/);
  assert.equal(new URL(reply.links[1].href, 'https://test.example').searchParams.get('projectDeliverable'), delivered.id);
  assert.equal(reply.links.at(-1)?.href, invoice.links[0].href);
});

test('unknown or restricted sources never produce inferred zero or restricted record links', () => {
  const reply = pulseDeliveryBillingReply({ ...tenant, language: 'EN', project, period: null,
    deliveries: 'unavailable', billing: 'restricted' });
  assert.equal(reply.status, 'insufficient');
  assert.match(reply.answer, /delivery source is unavailable/);
  assert.match(reply.answer, /Access to billing is restricted/);
  assert.doesNotMatch(reply.answer, /\b0\b/);
  assert.deepEqual(reply.links, []);
});
