import test from 'node:test';
import assert from 'node:assert/strict';
import { pulseDelayCostReply } from '../../src/lib/business/pulseDelayCostAnswer.ts';
import { pulseOperationalTopic } from '../../src/lib/business/pulseOperationalTopic.ts';

const fixtures = {
  organization: 'DEMO', tenantSlug: 'demo', project: { id: 'one-project', code: 'PRJ-2026-003', currency: 'EUR' },
  period: '2026-11', today: '2026-12-03', language: 'FR',
  milestones: [
    { status: 'pending', planned_date: '2026-10-10', forecast_date: '2026-11-18' },
    { status: 'completed', planned_date: '2026-11-20', actual_date: '2026-11-23' },
    { status: 'pending', planned_date: '2026-11-20', forecast_date: '2026-12-05' },
    { status: 'cancelled', planned_date: '2026-11-22' },
  ],
  deliveries: [
    { status: 'approved', planned_date: '2026-11-01', replanned_date: '2026-11-12', actual_delivery_date: '2026-11-15' },
    { status: 'pending', planned_date: '2026-11-15', accepted_date: '2026-11-18' },
  ],
  costs: [{ period_start: '2026-11-01', period_end: '2026-11-30', actual_cost: 650 }],
} as const;

test('Pulse compares scheduled monthly items and recorded cost with distinct sources',()=>{
  const result = pulseDelayCostReply(fixtures);
  assert.equal(result.status,'answered');
  assert.match(result.answer,/Jalons : 2 prévus, 1 toujours en retard, 1 réalisés en retard/);
  assert.match(result.answer,/Livrables : 2 prévus, 0 toujours en retard, 1 réalisés en retard/);
  assert.match(result.answer,/650\s*€/);
  assert.match(result.answer,/ne mesure pas un coût imputable aux retards/);
  assert.deepEqual(result.links.map(link=>link.href),[
    '/demo/projects/one-project?view=planning',
    '/demo/finance/marges?finance_project=one-project&finance_month=2026-11',
  ]);
});

test('Restricted or absent data stays distinct from a recorded zero',()=>{
  const restricted = pulseDelayCostReply({...fixtures,language:'EN',milestones:'restricted',deliveries:'unavailable',costs:'restricted'});
  assert.equal(restricted.status,'insufficient');
  assert.equal(restricted.links.length,0);
  assert.match(restricted.answer,/Milestones: access denied/);
  assert.match(restricted.answer,/Deliverables: source unavailable/);
  assert.doesNotMatch(restricted.answer,/650\s*€/);
  const none = pulseDelayCostReply({...fixtures,costs:[]});
  assert.match(none.answer,/Aucune période financière trouvée/);
  const zero = pulseDelayCostReply({...fixtures,costs:[{...fixtures.costs[0],actual_cost:0}]});
  assert.match(zero.answer,/Coût réel enregistré pour la période financière : 0\s*€/);
});

test('Overlapping or incomplete financial periods are not promoted to confirmed monthly totals',()=>{
  const duplicate = pulseDelayCostReply({...fixtures,costs:[...fixtures.costs,...fixtures.costs]});
  assert.match(duplicate.answer,/Coût réel non confirmé/);
  assert.doesNotMatch(duplicate.answer,/650\s*€/);
  const partial = pulseDelayCostReply({...fixtures,costs:[{...fixtures.costs[0],period_end:'2026-11-15'}]});
  assert.match(partial.answer,/Coût réel non confirmé/);
});

test('Topic routing works for FR and EN without replacing payment analysis',()=>{
  assert.equal(pulseOperationalTopic('Retards et coûts de PRJ-2026-003 en novembre 2026'),'delay-cost');
  assert.equal(pulseOperationalTopic('Overdue deliverables and actual costs'),'delay-cost');
  assert.notEqual(pulseOperationalTopic('Retards de paiement et coûts'),'delay-cost');
  assert.notEqual(pulseOperationalTopic('Late payments and costs'),'delay-cost');
});
