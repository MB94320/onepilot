import assert from 'node:assert/strict';
import test from 'node:test';
import {
  billingDeliveryProjectHref, matchesBillingDeliveryPeriod,
  projectBillingDeliveryHref, readBillingDeliverySelection,
} from '../../src/lib/projects/projectBillingDeliveryNavigation.ts';
import { billingDeliveryPeriodRows } from '../../src/lib/projects/billingDeliveryPeriodRows.ts';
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

test('billing period review retains only recorded rows from the exact business scope', () => {
  const localPeriod = {
    id: 'b6f291a5-b014-4bfc-a0e3-1c650b2b2332',
    organization_id: 'tenant-1', project_id: project, archived_at: null,
    period_start: '2026-11-01', delivery_note_amount: 0, billing_authorization_amount: 0,
    invoice_reference: 'FAC-1', invoice_date: '2026-12-01', invoiced_amount: 4800,
  };
  const scope = {orgId: 'orion-freelance', organizationId: 'tenant-1', projectId: project, month: '2026-11'};
  const periods = billingDeliveryPeriodRows([
    localPeriod,
    {...localPeriod, organization_id: 'other-tenant'},
    {...localPeriod, project_id: delivery},
    {...localPeriod, archived_at: '2026-11-30'},
    {...localPeriod, period_start: '2026-12-01'},
    {...localPeriod, invoice_reference: '  ', invoiced_amount: 0},
  ], scope);

  assert.equal(periods.length, 1);
  assert.equal(periods[0].noteAmount, null);
  assert.equal(periods[0].authorizationAmount, null);
  assert.equal(periods[0].invoiceAmount, 4800);
  assert.equal(periods[0].invoiceDate, '2026-12-01');
  const drawer = new URL(periods[0].href, 'https://example.test');
  assert.equal(drawer.pathname, '/orion-freelance/finance/facturation');
  assert.equal(drawer.searchParams.get('finance_project'), project);
  assert.equal(drawer.searchParams.get('finance_period'), localPeriod.id);
  assert.equal(drawer.searchParams.get('finance_record'), localPeriod.id);
  assert.equal(drawer.searchParams.has('finance_delivery'), false);
  assert.equal(billingDeliveryPeriodRows([{ ...localPeriod, delivery_note_amount: 250 }], scope)[0].noteAmount, 250);
});
