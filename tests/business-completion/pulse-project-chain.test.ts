import assert from 'node:assert/strict';
import test from 'node:test';
import { pulseBusinessScope } from '../../src/lib/business/pulseFinanceAnswer.ts';
import { pulseRiskReply } from '../../src/lib/business/pulseOperationalAnswer.ts';
import { pulseOperationalTopic } from '../../src/lib/business/pulseOperationalTopic.ts';
import { pulseProjectChainReply } from '../../src/lib/business/pulseProjectChainAnswer.ts';

const organization = 'ASTERIA';
const tenantPath = '/asteria-industries';
const project = { id: 'd6165811-4fe4-43ee-ac8c-1c5210642d9d', code: 'PRJ-2026-007', name: 'Projet de recette' };
const order = { id: 'a6e70bf3-2810-421d-91ce-3d2753c56b54', reference: 'CMD-2026-007' };
const risk = {
  id: '706453a2-d06b-4b3a-5e3b-c5a6d47a962e', project_id: project.id, code: 'RISK-2027-001',
  title: 'Retard de réception', status: 'open', probability: 2, impact: 3,
};

test('Pulse recognises the cross-module question in FR/EN and preserves a follow-up month', () => {
  const previousQuestion = 'Quelle commande et quels risques pour PRJ-2026-007 ?';
  assert.equal(pulseOperationalTopic(previousQuestion), 'project-chain');
  assert.equal(pulseOperationalTopic('Project order and risks'), 'project-chain');
  assert.equal(pulseOperationalTopic('Quels risques pour ce projet ?'), 'risks');
  assert.equal(pulseOperationalTopic('Suivi de la marge de la commande'), null);
  const scope = pulseBusinessScope({ language: 'FR', question: 'Et en avril 2027 ?', previousQuestion, context: {} });
  assert.deepEqual(scope, { refs: [project.code], period: '2027-04', client: null });
});

test('Pulse combines the exact order and canonical risk rating with links to each source', () => {
  const risks = pulseRiskReply({ language: 'FR', organization, tenantPath, period: '2027-04', rows: [risk], projectIds: [project.id] });
  const result = pulseProjectChainReply({ language: 'FR', organization, tenantPath, project, order, risks });
  assert.equal(result.status, 'answered');
  assert.match(result.answer, /ASTERIA · PRJ-2026-007/);
  assert.match(result.answer, /Commande confirmée.+CMD-2026-007/);
  assert.match(result.answer, /dates de revue en avr\. 2027/);
  assert.match(result.answer, /RISK-2027-001.+6\/16/);
  assert.equal(result.links[0].href, tenantPath + '/projects/' + project.id);
  assert.equal(result.links[1].href, tenantPath + '/commandes/' + order.id);
  assert.equal(new URL(result.links[3].href, 'https://example.test').searchParams.get('riskRecord'), risk.id);
});

test('Pulse preserves partial evidence and omits inaccessible order or risk links', () => {
  const result = pulseProjectChainReply({
    language: 'EN', organization, tenantPath, project, order: 'unconfirmed', risks: 'restricted',
  });
  assert.match(result.answer, /order could not be confirmed/);
  assert.match(result.answer, /Access to risks is restricted/);
  assert.deepEqual(result.links.map(link => link.label), ['Project record']);
});
