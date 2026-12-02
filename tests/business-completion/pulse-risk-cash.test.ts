import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pulseRiskCashReply } from '../../src/lib/business/pulseRiskCashAnswer.ts';
import { pulseOperationalTopic } from '../../src/lib/business/pulseOperationalTopic.ts';

const fixtures = {
  organization: 'DEMO', tenantSlug: 'demo', project: { id: '158bda4e-4cfb-4377-bfb5-6dca5ef70221', code: 'PRJ-2026-003', currency: 'EUR' },
  period: '2026-11', language: 'FR',
  risks: [{ id: '706453a2-d06b-4b3a-5e3b-c5a6d47a962e', code: 'RISK-001', title: 'Risque démonstration', project_id: '158bda4e-4cfb-4377-bfb5-6dca5ef70221',
    status: 'open', probability: 3, impact: 4 }],
  cash: [{ period_start: '2026-11-01', period_end: '2026-11-30', collected_amount: 850, cash_outflow_amount: 650 }],
} as const;

test('Pulse compares current risk reviews and the actual financial month without attributing cash flow', () => {
  const result = pulseRiskCashReply(fixtures);
  assert.equal(result.status, 'answered');
  assert.match(result.answer, /RISK-001 · Risque démonstration · 12\/16/);
  assert.match(result.answer, /Encaissements enregistrés : 850,00\s*€/);
  assert.match(result.answer, /Décaissements enregistrés : 650,00\s*€/);
  assert.match(result.answer, /Flux net enregistré : 200,00\s*€/);
  assert.match(result.answer, /dates de revue des risques/);
  assert.match(result.answer, /ne permettent pas d’attribuer un flux de trésorerie à un risque/);
  assert.ok(result.links.some(link => link.href.startsWith('/demo/qualite/risques?')));
  assert.ok(result.links.some(link => link.href === '/demo/finance/tresorerie?finance_project=158bda4e-4cfb-4377-bfb5-6dca5ef70221&finance_month=2026-11'));
});

test('Restricted risk and cash projections do not hide the other readable source', () => {
  const onlyCash = pulseRiskCashReply({ ...fixtures, language: 'EN', risks: 'restricted' });
  assert.equal(onlyCash.status, 'answered');
  assert.match(onlyCash.answer, /Risk register: access denied/);
  assert.doesNotMatch(onlyCash.answer, /RISK-001/);
  assert.ok(onlyCash.links.every(link => !link.href.includes('/qualite/')));
  const onlyRisks = pulseRiskCashReply({ ...fixtures, cash: 'unavailable' });
  assert.equal(onlyRisks.status, 'answered');
  assert.match(onlyRisks.answer, /Trésorerie : source indisponible/);
  assert.doesNotMatch(onlyRisks.answer, /200,00/);
  assert.ok(onlyRisks.links.every(link => !link.href.includes('/finance/')));
});

test('Missing cash, recorded zero, duplicate periods and absent currency remain distinct', () => {
  const result = (cash: typeof fixtures.cash[number][], currency: string | null = 'EUR') =>
    pulseRiskCashReply({ ...fixtures, risks: [], cash, project: { ...fixtures.project, currency } });
  assert.match(result([]).answer, /Aucune période financière lisible/);
  assert.match(result([...fixtures.cash, ...fixtures.cash]).answer, /Trésorerie non comparable/);
  assert.match(result([...fixtures.cash], null).answer, /Trésorerie non comparable/);
  const zero = pulseRiskCashReply({ ...fixtures, risks: [], cash: [{...fixtures.cash[0], cash_outflow_amount: 850}] });
  assert.equal(zero.status, 'answered');
  assert.match(zero.answer, /Flux net enregistré : 0,00\s*€/);
  const missing = pulseRiskCashReply({ ...fixtures, risks: [], cash: [{...fixtures.cash[0], cash_outflow_amount: null}] });
  assert.equal(missing.status, 'insufficient');
  assert.match(missing.answer, /Flux net enregistré : non renseigné/);
});

test('Cross-domain intent FR/EN keeps standalone risk and finance operations independent', () => {
  assert.equal(pulseOperationalTopic('Risques et trésorerie de PRJ-2026-003 en novembre 2026'), 'risk-cash');
  assert.equal(pulseOperationalTopic('How do the risks and cash flow compare?'), 'risk-cash');
  assert.equal(pulseOperationalTopic('Risques projet prioritaires'), 'risks');
  assert.equal(pulseOperationalTopic('Trésorerie du projet'), null);
});

test('The route integrates existing guards and restricts both data reads to the authorized project', () => {
  const router = readFileSync(new URL('../../src/app/api/organizations/[orgId]/ai/analyze/route.ts',import.meta.url), 'utf8');
  const source = readFileSync(new URL('../../src/lib/server/pulseRiskCashSource.ts',import.meta.url), 'utf8');
  assert.match(router, /currentLevel !== 'aal2'/);
  assert.match(router, /operational === 'risk-cash'[\s\S]+readPulseRiskCash\(source/);
  assert.match(source, /readPulseScopedProject\(context/);
  assert.match(source, /p_scope_key: 'project', p_scope_id: project.id/);
  assert.match(source, /projectRead\('quality'\)[\s\S]+readPulseRiskRows\(db, tenant.id, \[project.id\], period\)/);
  assert.match(source, /financeAuthoritySubmodules.cash[\s\S]+projectRead\('finance'\)[\s\S]+eq\('organization_id', tenant.id\).eq\('project_id', project.id\)/);
});
