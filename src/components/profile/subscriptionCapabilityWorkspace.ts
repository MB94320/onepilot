import type {CapabilityCell,CapabilityOffer,CapabilityRow} from '@/lib/subscription/capabilityComparison';

export const subscriptionCapabilityFilterDefaults = {
  'account.catalogue.versions': '',
  'account.catalogue.allocation': '',
};

export const subscriptionCapabilityWorkspaceDefaults = {
  'account.catalogue.category': '',
  'account.catalogue.feature': '',
  ...subscriptionCapabilityFilterDefaults,
};

export const subscriptionCapabilityAllocationStates = ['included','excluded','planned','contract','unknown'] as const satisfies readonly CapabilityCell['state'][];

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

export function subscriptionCapabilityFilters<Offer extends Pick<CapabilityOffer,'plan_version_id'>>(
  offers: readonly Offer[], search: Pick<URLSearchParams, 'getAll'>,
) {
  const versionParam=singleValue(search,'account.catalogue.versions');
  const versionIds=versionParam.value?.split(',')??[];
  const selectedVersions=new Set(versionIds);
  const visible=offers.filter(offer=>selectedVersions.has(offer.plan_version_id));
  const invalidVersions=versionParam.requested && (
    !versionIds.length || versionIds.length>offers.length || selectedVersions.size!==versionIds.length ||
    versionIds.some(id=>!id || visible.filter(offer=>offer.plan_version_id===id).length!==1)
  );
  const allocationParam=singleValue(search,'account.catalogue.allocation');
  const allocation=subscriptionCapabilityAllocationStates.find(state=>state===allocationParam.value)??null;
  const unavailable=invalidVersions || (allocationParam.requested && !allocation);
  return {
    versionIds:invalidVersions?[]:versionIds,
    offers:unavailable?[]:versionParam.requested?visible:offers,
    allocation,
    unavailable,
  };
}
