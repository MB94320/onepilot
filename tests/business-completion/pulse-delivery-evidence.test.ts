import assert from 'node:assert/strict';
import test from 'node:test';
import { pulseDeliverableReference, pulseDeliveryEvidenceReply } from '../../src/lib/business/pulseDeliveryEvidenceAnswer.ts';
import { pulseOperationalTopic } from '../../src/lib/business/pulseOperationalTopic.ts';

const delivery = { id: '706453a2-d06b-4b3a-5e3b-c5a6d47a962e', code: 'DEL-2026-001', project_id: 'd6165811-4fe4-43ee-ac8c-1c5210642d9d' };
const scope = { organization: 'ORION', tenantSlug: 'orion-freelance', projectCode: 'PRJ-2026-003', delivery };
const document = { id: '6a06523d-d06b-4b1a-5e3b-c5a6d47a9bef', code: 'DOC-2026-003', title: 'Remise de recette', status: 'ACTIVE', fileReferenced: true };

test('Pulse recognises the Quality and GED question and retains only one exact deliverable', () => {
  const question = 'Quelle preuve GED pour DEL-2026-001 du projet PRJ-2026-003 ?';
  assert.equal(pulseOperationalTopic(question), 'delivery-evidence');
  assert.equal(pulseOperationalTopic('Which documents prove delivery?'), 'delivery-evidence');
  assert.equal(pulseOperationalTopic('Livrables et facturation du projet'), 'delivery-billing');
  assert.equal(pulseDeliverableReference('Et le justificatif ?', question), 'DEL-2026-001');
  assert.equal(pulseDeliverableReference('Et DEL-2026-001 ou DEL-2026-002 ?', question), false);
  assert.equal(pulseDeliverableReference('Quelle preuve ?'), null);
});

test('Pulse cites an exact catalogue entry once without confirming a file version or decision', () => {
  const verified = { state: 'verified' as const, document };
  const reply = pulseDeliveryEvidenceReply({ ...scope, language: 'FR', evidence: { transmission: verified, decision: verified } });
  assert.equal(reply.status, 'answered');
  assert.match(reply.answer, /Preuve de transmission.+DOC-2026-003/);
  assert.match(reply.answer, /Preuve de décision client.+DOC-2026-003/);
  assert.match(reply.answer, /version transmise.+restent à vérifier/);
  assert.equal(reply.links.length, 2);
  assert.equal(new URL(reply.links[1].href, 'https://test.example').searchParams.get('ged_document'), document.id);
});

test('Pulse distinguishes a restricted catalogue from an ambiguous match and omits unconfirmed links', () => {
  const reply = pulseDeliveryEvidenceReply({
    ...scope, language: 'EN', evidence: { transmission: { state: 'restricted' }, decision: { state: 'ambiguous' } },
  });
  assert.equal(reply.status, 'insufficient');
  assert.match(reply.answer, /Catalogue access is restricted/);
  assert.match(reply.answer, /Several readable records share this reference/);
  assert.equal(reply.links.length, 1);
  assert.equal(new URL(reply.links[0].href, 'https://test.example').searchParams.get('projectDeliverable'), delivery.id);
});
