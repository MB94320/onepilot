import { p6MeasuredNumber } from '../p6-ui/formatters.ts';
import { financePeriodSourceHref } from '../business/financePeriods.ts';
import { matchesBillingDeliveryPeriod } from './projectBillingDeliveryNavigation.ts';

export type BillingDeliveryPeriod = {
  id: string;
  organization_id: string;
  project_id: string;
  period_start: string;
  archived_at: string | null;
  delivery_note_amount: number | null;
  billing_authorization_amount: number | null;
  invoice_reference: string | null;
  invoice_date: string | null;
  invoiced_amount: number | null;
};

export function billingDeliveryPeriodRows(
  rows: readonly BillingDeliveryPeriod[],
  scope: { orgId: string; organizationId: string; projectId: string; month?: string; year?: string },
) {
  return rows.flatMap(row => {
    if (row.organization_id !== scope.organizationId || row.project_id !== scope.projectId || row.archived_at
      || !matchesBillingDeliveryPeriod(row.period_start, scope.month, scope.year)) return [];

    const href = financePeriodSourceHref(scope.orgId, 'facturation', row.project_id, row.id, row.period_start);
    if (!href) return [];

    const noteAmount = p6MeasuredNumber(row.delivery_note_amount);
    const authorizationAmount = p6MeasuredNumber(row.billing_authorization_amount);
    const invoiceAmount = p6MeasuredNumber(row.invoiced_amount);
    const invoiceReference = row.invoice_reference?.trim() || null;
    // The historical amount columns default to zero. A zero without document
    // metadata cannot establish that a BL or BdF exists.
    if (!noteAmount && !authorizationAmount && !invoiceAmount && !invoiceReference) return [];

    return [{
      id: row.id,
      periodStart: row.period_start,
      noteAmount: noteAmount || null,
      authorizationAmount: authorizationAmount || null,
      invoiceAmount,
      invoiceReference,
      invoiceDate: row.invoice_date,
      href,
    }];
  }).sort((a, b) => b.periodStart.localeCompare(a.periodStart) || a.id.localeCompare(b.id));
}
