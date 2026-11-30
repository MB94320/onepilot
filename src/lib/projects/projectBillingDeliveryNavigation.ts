import { projectPlanningTaskId } from './projectDetailNavigation.ts';

type Delivery = { id?: unknown; project_id?: unknown; archived_at?: unknown };

export function projectBillingDeliveryHref(orgId: string, row: Delivery) {
  const projectId = projectPlanningTaskId(row.project_id);
  const deliveryId = projectPlanningTaskId(row.id);
  if (!orgId || !projectId || !deliveryId || row.archived_at) return null;
  const query = new URLSearchParams({
    finance_project: projectId,
    finance_section: 'delivery',
    finance_delivery: deliveryId,
  });
  return '/' + encodeURIComponent(orgId) + '/finance/facturation?' + query;
}

export function billingDeliveryProjectHref(orgId: string, row: Delivery) {
  const projectId = projectPlanningTaskId(row.project_id);
  const deliveryId = projectPlanningTaskId(row.id);
  if (!orgId || !projectId || !deliveryId || row.archived_at) return null;
  const query = new URLSearchParams({ view: 'quality', projectDeliverable: deliveryId });
  return '/' + encodeURIComponent(orgId) + '/projects/' + projectId + '?' + query;
}

export function readBillingDeliverySelection(search: Pick<URLSearchParams, 'getAll'>) {
  const values = search.getAll('finance_delivery');
  return { requested: values.length > 0, id: values.length === 1 ? projectPlanningTaskId(values[0]) : null };
}

export function matchesBillingDeliveryPeriod(actualDelivery: string | null, month?: string, year?: string) {
  if (month) return Boolean(actualDelivery && actualDelivery.slice(0, 7) === month);
  if (year) return Boolean(actualDelivery && actualDelivery.slice(0, 4) === year);
  return true;
}
