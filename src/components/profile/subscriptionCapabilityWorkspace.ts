import type {CapabilityRow} from '@/lib/subscription/capabilityComparison';

export const subscriptionCapabilityWorkspaceDefaults = {
  'account.catalogue.category': '',
  'account.catalogue.feature': '',
};

function singleValue(search: Pick<URLSearchParams, 'getAll'>, key: keyof typeof subscriptionCapabilityWorkspaceDefaults) {
  const values = search.getAll(key);
  return {requested: values.length > 0, value: values.length === 1 ? values[0] : null};
}

export function subscriptionCapabilityScope<Row extends Pick<CapabilityRow, 'id' | 'category'>>(
  rows: readonly Row[], search: Pick<URLSearchParams, 'getAll'>,
) {
  const categoryParam = singleValue(search, 'account.catalogue.category');
  const category = rows.some(row => row.category === categoryParam.value) ? categoryParam.value : null;
  const unavailableCategory = categoryParam.requested && category === null;
  const featureParam = singleValue(search, 'account.catalogue.feature');
  const matches = featureParam.value && !unavailableCategory
    ? rows.filter(row => row.id === featureParam.value && (!category || row.category === category))
    : [];
  return {
    category, unavailableCategory, requested: featureParam.requested,
    feature: matches.length === 1 ? matches[0] : null,
  };
}
