import assert from 'node:assert/strict';
import test from 'node:test';
import {
  billingDeliveryProjectHref, matchesBillingDeliveryPeriod,
  projectBillingDeliveryHref, readBillingDeliverySelection,
} from '../../src/lib/projects/projectBillingDeliveryNavigation.ts';
import { resolveProjectDeliverable } from '../../src/lib/projects/projectDetailNavigation.ts';

const project = '6c0d7129-bee1-4b74-94c9-49ec541546da';
const delivery = '78beef62-312d-42df-89a4-cfea5eb190e7';
const row = { id: delivery, project_id: project, organization_id: 'tenant-1', archived_at: null };

test('BL / BdF links point to the same exact source project and delivery', () => {
  const billing = new URL(projectBillingDeliveryHref('orion-freelance', row)!, 'https://example.test');
  assert.equal(billing.pathname, '/orion-freelance/finance/facturation');
  assert.equal(billing.searchParams.get('finance_section'), 'delivery');
  assert.equal(billing.searchParams.get('finance_project'), project);
  assert.deepEqual(readBillingDeliverySelection(billing.searchParams), { requested: true, id: delivery });
  assert.equal(
    billingDeliveryProjectHref('orion-freelance', row),
    '/orion-freelance/projects/' + project + '?view=quality&projectDeliverable=' + delivery,
  );
});

test('billing review rejects ambiguous, archived, cross-organization or unrelated delivery sources', () => {
  const duplicate = new URLSearchParams([['finance_delivery', delivery], ['finance_delivery', delivery]]);
  assert.deepEqual(readBillingDeliverySelection(duplicate), { requested: true, id: null });
  assert.equal(resolveProjectDeliverable('tenant-2', project, delivery, [row]), null);
  assert.equal(resolveProjectDeliverable('tenant-1', delivery, delivery, [row]), null);
  assert.equal(projectBillingDeliveryHref('orion-freelance', { ...row, archived_at: '2026-11-30' }), null);
  assert.equal(billingDeliveryProjectHref('orion-freelance', { ...row, project_id: 'invalid' }), null);
});

test('period filters use recorded delivery, and exclude undated rows only when a period is selected', () => {
  assert.equal(matchesBillingDeliveryPeriod('2026-11-30', '2026-11'), true);
  assert.equal(matchesBillingDeliveryPeriod('2026-11-30', '2026-12'), false);
  assert.equal(matchesBillingDeliveryPeriod('2027-01-01', '', '2026'), false);
  assert.equal(matchesBillingDeliveryPeriod(null, '', '2026'), false);
  assert.equal(matchesBillingDeliveryPeriod(null), true);
});
