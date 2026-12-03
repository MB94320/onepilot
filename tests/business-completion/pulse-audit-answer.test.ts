import assert from 'node:assert/strict';
import test from 'node:test';
import { auditRegistryReadAuthority } from '../../src/lib/server/auditRegistryReadAuthority.ts';
import { pulseAuditReference, pulseAuditReply } from '../../src/lib/business/pulseAuditAnswer.ts';
import { pulseBusinessScope } from '../../src/lib/business/pulseFinanceAnswer.ts';
import { pulseOperationalTopic } from '../../src/lib/business/pulseOperationalTopic.ts';

const question = 'Quels audits du projet PRJ-2026-001 ?';
const project = { id: '43126650-b300-4841-9516-8104c511ad53', code: 'PRJ-2026-001' };
const selection = { organization: 'NEXA', tenantSlug: 'nexa-conseil', project, period: '2028-02', reference: null };

test('Audit questions and follow-ups keep the exact business scope and reject multiple audit references', () => {
  assert.equal(pulseOperationalTopic(question), 'quality-audit');
  assert.equal(pulseOperationalTopic('What is the status of AUD-2026-001?'), 'quality-audit');
  assert.equal(pulseOperationalTopic('Quels risques prioritaires ?'), 'risks');
  assert.equal(pulseOperationalTopic('Audit livraison facturation'), 'delivery-billing');
  assert.equal(pulseAuditReference('Et en février ?', question + ' AUD-2026-011'), 'AUD-2026-011');
  assert.equal(pulseAuditReference('AUD-2026-011 et AUD-2026-012 ?'), false);
  assert.deepEqual(pulseBusinessScope({ question: 'Et en février ?', previousQuestion: question, language: 'FR', context: {} }, '2028-03-01'), {
    refs: [project.code], client: null, period: '2026-02',
  });
});

test('Audit answers cite only the three displayed records and send the scoped month to the register', () => {
  const rows = [1, 2, 3, 4].map(number => ({
    id: '43126650-b300-4841-9516-8104c511ad5' + number,
    audit_number: 'AUD-2028-00' + number, audit_title: 'Audit synthétique', audit_date: '2028-02-20', status: 'in_progress',
  }));
  const reply = pulseAuditReply({ ...selection, language: 'FR', rows });
  assert.equal(reply.status, 'answered');
  assert.equal(reply.links.length, 4);
  assert.match(reply.answer, /trois derniers audits lisibles/);
  assert.match(reply.answer, /AUD-2028-001.+En cours/);
  assert.doesNotMatch(reply.answer, /AUD-2028-004/);
  const scope = new URL(reply.links[0].href,'https://p6one.example').searchParams;
  assert.equal(scope.get('projectId'), project.id);
  assert.equal(scope.get('scopeTo'), '2028-02-29');
  const audit = new URL(reply.links[1].href,'https://p6one.example').searchParams;
  assert.equal(audit.get('auditId'), rows[0].id);
});

test('No readable Audit stays distinct from a positive result', () => {
  const reply = pulseAuditReply({ ...selection, language: 'EN', reference: 'AUD-2028-001', rows: [] });
  assert.equal(reply.status, 'insufficient');
  assert.match(reply.answer, /No readable audit/);
  assert.equal(reply.links.length, 1);
  assert.equal(new URL(reply.links[0].href,'https://p6one.example').searchParams.get('scopeSearch'), 'AUD-2028-001');
});

test('Audit READ shares the existing Quality and CAPA gates and distinguishes source failure', async () => {
  const cases = [
    { quality: { data: true }, capa: { data: true }, expected: 'allowed' },
    { quality: { data: true }, capa: { data: false }, expected: 'denied' },
    { quality: { data: false }, capa: { data: true }, expected: 'denied' },
    { quality: { data: null, error: 'unavailable' }, capa: { data: true }, expected: 'unavailable' },
  ] as const;
  for (const { quality, capa, expected } of cases) {
    const calls: [string, unknown][] = [];
    const db = { rpc(name: string, args: unknown) {
      calls.push([name, args]);
      return Promise.resolve(name === 'p6one_authorize' ? quality : capa);
    } } as unknown as Parameters<typeof auditRegistryReadAuthority>[0];
    assert.equal(await auditRegistryReadAuthority(db, 'exact-tenant'), expected);
    assert.deepEqual(calls, [
      ['p6one_authorize', { p_organization_id: 'exact-tenant', p_module_key: 'quality', p_permission_key: 'READ' }],
      ['p6_feature_authorized', { p_tenant: 'exact-tenant', p_feature: 'quality.capa', p_permission: 'READ' }],
    ]);
  }
});
