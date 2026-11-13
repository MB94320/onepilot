import assert from 'node:assert/strict';
import test from 'node:test';
import { resourceDecisionPopulation, resourceDecisionStaffingHref, validResourceDecisionPeriod } from '../../src/lib/hr/resourceDecisionScope.ts';
import { resourcePortfolioMetrics } from '../../src/lib/hr/resourcePortfolioMetrics.ts';

test('capacity and workload alert drill-downs keep exact calendar dates in the same organization', () => {
  const period = { from: '2028-02-29', to: '2028-03-31' };
  for (const view of ['employees', 'alerts'] as const) {
    const href = resourceDecisionStaffingHref('tenant-a', view, period);
    const url = new URL(href!, 'https://app.example');
    assert.equal(url.pathname, '/tenant-a/rh/charge');
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      charge_view: view, charge_period: 'custom', charge_from: period.from, charge_to: period.to,
    });
  }
  for (const invalid of [
    { from: '2026-02-30', to: '2026-04-01' },
    { from: '2026-03-10', to: '2026-03-09' },
    { from: '2025-01-01', to: '2026-01-03' },
    { from: '', to: '2026-01-01' },
  ]) {
    assert.equal(validResourceDecisionPeriod(invalid), false);
    assert.equal(resourceDecisionStaffingHref('tenant-a', 'employees', invalid), null);
  }
  assert.equal(validResourceDecisionPeriod({ from: '2025-01-01', to: '2026-01-02' }), true);
});

test('coverage includes resources missing from the projection and excludes other rows', () => {
  const measured = { employee_id: 'in-scope', capacity: 8, assigned: 0, actual: 0, mobilisable: 8, overload: 0, eligible: true };
  const population = resourceDecisionPopulation(['in-scope', 'missing', 'in-scope'], [
    measured, { ...measured, employee_id: 'other' },
  ]);
  assert.deepEqual(population.map(row => [row.id, row.overview?.employee_id ?? null]), [
    ['in-scope', 'in-scope'], ['missing', null],
  ]);
  const totals = resourcePortfolioMetrics(population.map(({ overview }) => overview ?? {
    capacity: null, assigned: null, actual: null, mobilisable: null, overload: null, eligible: false,
  }));
  assert.equal(totals.resources, 2);
  assert.equal(totals.capacityCoverage, 1);
  assert.equal(totals.capacity, null);
  assert.equal(totals.capacityRecorded, 8);
  assert.equal(totals.actualRecorded, 0);
  assert.equal(totals.occupation, null);
});
