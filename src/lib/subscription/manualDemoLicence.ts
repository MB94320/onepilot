import { parsePlatformOrganizationLookup, parsePlatformOrganizationRegistryPage } from "../admin/platformOrganizationLookup.ts";
import type { AdminPlatformFeature } from "../admin/adminPlatformFeatureCatalogue.ts";
import { publicCapabilityCell } from "./capabilityComparison.ts";
import type { CommercialEntitlement } from "./commercial.ts";

export const manualDemoLicenceEnvironment = (url: string | undefined) => url === "https://rstazhtzkfftspusooqc.supabase.co";

export function missingSubscriptionCapacity(error: { code?: string; message: string } | null) {
  return error !== null && (error.code === "42P01" || error.code === "PGRST205") &&
    /\borganization_admin_capacity\b/.test(error.message);
}

export function assignableManualLicenceVersion(
  status: string,
  version: { effective_from: string; effective_to: string | null } | null,
  now = Date.now(),
) {
  return status === "active" && version !== null && Date.parse(version.effective_from) <= now &&
    (version.effective_to === null || Date.parse(version.effective_to) > now);
}

type LicenceDraft = {
  status: string; cycle: string; startsAt: string; endsAt: string; renewsAt: string; reason: string;
  kind?:string; permanentOffered?:boolean;
};

export function validManualLicence(draft: LicenceDraft, now = Date.now()) {
  const utcDate = /^\d{4}-\d{2}-\d{2}$/;
  const start = utcDate.test(draft.startsAt) ? Date.parse(draft.startsAt) : NaN;
  const end = utcDate.test(draft.endsAt) ? Date.parse(draft.endsAt) : NaN;
  const reasonLength = draft.reason.trim().length;
  const validDuration=draft.permanentOffered===true
    ? draft.kind==="plan"&&draft.status==="active"&&draft.endsAt===""
    : end>now;
  return draft.cycle === "manual" && ["active", "trialing"].includes(draft.status) && !draft.renewsAt &&
    start <= now && validDuration && reasonLength >= 12 && reasonLength <= 500;
}

export function permanentManualLicenceReceipt(value:unknown,planVersionId:string) {
  const receipt=value as {manual_offer_duration?:unknown;ends_at?:unknown;plan_version_id?:unknown}|null;
  return receipt?.manual_offer_duration==="permanent"&&receipt.ends_at===null&&receipt.plan_version_id===planVersionId;
}

export const customManualLicenceKinds = ["offered", "pilot", "partner"] as const;
export type CustomManualLicenceKind = (typeof customManualLicenceKinds)[number];
export const customQualityAdvancedEntitlement = "feature.quality_advanced";

export function customManualLicencePlanKind(code: unknown) {
  return typeof code === "string"
    ? customManualLicenceKinds.find((kind) => new RegExp(`^qa-manual-${kind}-[a-f0-9]{32}$`).test(code)) ?? null
    : null;
}

const isModuleKey = (key: unknown): key is string => typeof key === "string" && /^[a-z][a-z0-9_-]*$/.test(key);

export function customManualLicenceOptions(
  result: { data: unknown; error: unknown },
  organizationId: string,
) {
  const data = result.data as { organization_id?: unknown; current_subscription_id?: unknown; modules?: unknown } | null;
  if (result.error || data?.organization_id !== organizationId ||
      (data.current_subscription_id !== null && typeof data.current_subscription_id !== "string") ||
      !Array.isArray(data.modules) ||
      !data.modules.length || !data.modules.every(isModuleKey) ||
      new Set(data.modules).size !== data.modules.length) return null;
  return { modules: data.modules, currentSubscriptionId: data.current_subscription_id };
}

export function customManualLicenceFeatureAvailable(
  result: { data: unknown; error: unknown }, organizationId: string, currentSubscriptionId: string | null,
) {
  const data = result.data as { organization_id?: unknown; current_subscription_id?: unknown; features?: unknown } | null;
  if (result.error || data?.organization_id !== organizationId || data.current_subscription_id !== currentSubscriptionId ||
      !Array.isArray(data.features) || data.features.length !== 1) return false;
  const option = data.features[0];
  return option?.entitlement_key === customQualityAdvancedEntitlement && option?.module_key === "quality" && option?.feature_key === "quality.capa";
}

export function validCustomManualLicence(
  kind: string,
  modules: readonly string[],
  seats: string,
  eligibleModules: readonly string[],
) {
  return customManualLicenceKinds.some((value) => value === kind) &&
    modules.length > 0 && new Set(modules).size === modules.length &&
    modules.every((module) => eligibleModules.includes(module)) &&
    /^[1-9]\d*$/.test(seats) && Number(seats) <= 2_147_483_647;
}

export function customManualLicenceReceipt(value: unknown, draft: { kind: string; modules: readonly string[]; seats: string; endsAt: string; includeQualityAdvanced?: boolean }) {
  const receipt = value as { kind?: unknown; modules?: unknown; features?: unknown; seats_limit?: unknown; plan_version_id?: unknown; ends_at?: unknown } | null;
  const features = receipt?.features;
  const featuresMatch = draft.includeQualityAdvanced
    ? Array.isArray(features) && features.length === 1 && features[0] === customQualityAdvancedEntitlement
    : features === undefined || (Array.isArray(features) && features.length === 0);
  return Boolean(receipt?.kind === draft.kind && receipt.seats_limit === Number(draft.seats) &&
    featuresMatch &&
    typeof receipt.plan_version_id === "string" && receipt.plan_version_id &&
    typeof receipt.ends_at === "string" && Date.parse(receipt.ends_at) === Date.parse(draft.endsAt) &&
    Array.isArray(receipt.modules) && receipt.modules.length === draft.modules.length &&
    new Set(receipt.modules).size === draft.modules.length &&
    receipt.modules.every((module: unknown) => isModuleKey(module) && draft.modules.includes(module)));
}

type ManualLicenceTargetResult = {
  state: "available" | "restricted" | "not_deployed" | "unavailable";
  ids: string[];
};

export function manualLicenceTargets(result: { data: unknown; error: { code?: string; message: string } | null }): ManualLicenceTargetResult {
  if (result.error) {
    return result.error.code === "PGRST202" && /\bp6_admin_manual_subscription_targets\b/.test(result.error.message)
      ? { state: "not_deployed", ids: [] }
      : { state: "unavailable", ids: [] };
  }
  if (!Array.isArray(result.data) || !result.data.every((id: unknown): id is string => typeof id === "string")) {
    return { state: "unavailable", ids: [] };
  }
  return { state: result.data.length ? "available" : "restricted", ids: result.data };
}
export function manualLicenceOrganizations(
  organizations: readonly { id: string; name: string }[],
  verifiedIds: readonly string[],
  referenceLabel: string,
) {
  const available = new Set(verifiedIds);
  const known = organizations.filter(({ id }) => available.delete(id));
  return [...known, ...Array.from(available, (id) => ({ id, name: referenceLabel + " " + id }))];
}

export async function readManualLicenceOrganization(
  id: string,
  readRegistry: (field: "registry_reference" | "reference", id: string) => PromiseLike<{
    data: unknown; error: { code?: string; message: string } | null;
  }>,
) {
  const lookup = parsePlatformOrganizationLookup(id, "reference");
  if (lookup.state !== "search" || lookup.value !== id) return null;
  let result = await readRegistry("registry_reference", id);
  if (result.error?.code === "22023" && result.error.message === "VALIDATION_ERROR") {
    result = await readRegistry("reference", id);
  }
  if (result.error) return null;
  const row = parsePlatformOrganizationRegistryPage(result.data, 0, lookup)?.rows[0];
  return row ? { id: row.id, name: row.name } : null;
}

export type ManualLicenceAction = "extend" | "suspend" | "reactivate" | "revoke";

export function manualLicenceLifecycleIds(result: { data: unknown; error: unknown }): string[] {
  return !result.error && Array.isArray(result.data) &&
    result.data.every((id: unknown): id is string => typeof id === "string")
    ? result.data : [];
}

export function manualLicenceActions(
  row: { id: string; status: string; ends_at: string | null },
  verifiedIds: readonly string[],
  now = Date.now(),
): ManualLicenceAction[] {
  if (!verifiedIds.includes(row.id) || !["active", "trialing", "suspended"].includes(row.status)) return [];
  if(row.ends_at===null){
    if(row.status==="trialing")return [];
    return row.status==="suspended"?["reactivate","revoke"]:["suspend","revoke"];
  }
  const end = Date.parse(row.ends_at);
  if(!Number.isFinite(end))return [];
  if (end <= now) return ["revoke"];
  return row.status === "suspended" ? ["reactivate", "revoke"] : ["extend", "suspend", "revoke"];
}

export function manualLicenceExtension(date: string, previousEnd: string | null) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const end = Date.parse(date);
  if (!Number.isFinite(end) || !(end > Date.parse(previousEnd ?? ""))) return null;
  const iso = new Date(end).toISOString();
  return iso.slice(0, 10) === date ? iso : null;
}

type LicencePlan = { id: string; status: string };
type LicencePlanVersion = { plan_id: string; effective_from: string; effective_to: string | null };

export function assignableManualLicencePlans<Plan extends LicencePlan, Version extends LicencePlanVersion>(
  plans: readonly Plan[],
  versions: readonly Version[],
  now = Date.now(),
) {
  const versionsByPlan = new Map<string, Version[]>();
  for (const version of versions) {
    const group = versionsByPlan.get(version.plan_id) ?? [];
    group.push(version);
    versionsByPlan.set(version.plan_id, group);
  }
  return plans.flatMap((plan) => (versionsByPlan.get(plan.id) ?? [])
    .filter((version) => assignableManualLicenceVersion(plan.status, version, now))
    .map((version) => ({ ...plan, version })));
}

type LicenceEntitlementResponse = { data: unknown; error: unknown; count: number | null };
type LicenceModule = { plan_version_id?: unknown; entitlement_key?: unknown; enabled?: unknown };

export function manualLicenceModulePreview(
  response: LicenceEntitlementResponse,
  targetVersionId: string,
  currentVersionId: string | null,
) {
  if (response.error || !Array.isArray(response.data) || response.count !== response.data.length) return null;
  const modules = new Map<string, Map<string, boolean>>([[targetVersionId, new Map()]]);
  if (currentVersionId && !modules.has(currentVersionId)) modules.set(currentVersionId, new Map());
  for (const row of response.data as (LicenceModule | null)[]) {
    if (!row || typeof row.plan_version_id !== "string" || typeof row.entitlement_key !== "string" ||
        typeof row.enabled !== "boolean" || !/^module\.[a-z][a-z0-9_-]*$/.test(row.entitlement_key)) return null;
    const plan = modules.get(row.plan_version_id);
    const key = row.entitlement_key.slice("module.".length);
    if (!plan || plan.has(key)) return null;
    plan.set(key, row.enabled);
  }
  // A scoped read can return an empty array when RLS hides the plan rows.
  if ([...modules.values()].some((rows) => rows.size === 0)) return null;
  const enabled = (id: string) => [...(modules.get(id)?.entries() ?? [])]
    .filter(([, allowed]) => allowed).map(([key]) => key).sort();
  const target = enabled(targetVersionId);
  const current = currentVersionId ? enabled(currentVersionId) : null;
  return {
    target,
    current,
    added: current ? target.filter((key) => !current.includes(key)) : [],
    removed: current?.filter((key) => !target.includes(key)) ?? [],
  };
}

export function manualLicencePlanAllocations(response: LicenceEntitlementResponse, versionId: string) {
  if (response.error || !Array.isArray(response.data) || !response.data.length || response.count !== response.data.length) return null;
  const allocations = new Map<string, CommercialEntitlement>();
  for (const raw of response.data) {
    const row = raw as (LicenceModule & { quota?: unknown }) | null;
    if (!row || row.plan_version_id !== versionId || typeof row.entitlement_key !== "string" ||
        !row.entitlement_key.trim() || allocations.has(row.entitlement_key) || typeof row.enabled !== "boolean" ||
        !row.quota || typeof row.quota !== "object" || Array.isArray(row.quota)) return null;
    const { commercial_included, execution_enabled, availability } = row.quota as Record<string, unknown>;
    if ((commercial_included !== undefined && typeof commercial_included !== "boolean") ||
        (execution_enabled !== undefined && typeof execution_enabled !== "boolean") ||
        (availability !== undefined && typeof availability !== "string")) return null;
    allocations.set(row.entitlement_key, { key: row.entitlement_key, enabled: row.enabled,
      quota: { commercial_included, execution_enabled, availability } });
  }
  return allocations;
}

export function manualLicenceCapabilityCoverage(
  catalogue: readonly AdminPlatformFeature[],
  source: { modules: readonly string[]; includeQualityAdvanced?: boolean } | ReadonlyMap<string, CommercialEntitlement>,
) {
  const readAllocation: (key: string) => CommercialEntitlement | undefined = "modules" in source
    ? (key: string) => (key.startsWith("module.") && source.modules.includes(key.slice("module.".length))) ||
        (key === customQualityAdvancedEntitlement && source.includeQualityAdvanced && source.modules.includes("quality"))
      ? { key, enabled: true, quota: {} } : undefined
    : (key: string) => source.get(key);
  return catalogue.flatMap((feature) => {
    if (!feature.module_key || feature.module_active !== true) return [];
    const parentKey = `module.${feature.module_key}`;
    const moduleAllocation = readAllocation(parentKey);
    if (moduleAllocation?.enabled !== true && moduleAllocation?.quota.commercial_included !== true) return [];
    const allocation = readAllocation(feature.entitlement_key);
    const cell = publicCapabilityCell({ ...feature, allocation_recorded: allocation !== undefined,
      enabled: allocation?.enabled === true, commercial_included: allocation?.quota.commercial_included === true,
      allocation_availability: allocation?.quota.availability ?? null,
      execution_enabled: allocation?.quota.execution_enabled ?? null });
    return [{ feature, basis: feature.entitlement_key === parentKey ? "module" as const : "feature" as const, state: cell.state }];
  });
}

const currentLicencePageSize = 500;

type CurrentLicenceRow = { id: string; organization_id: string; is_current: boolean };

export async function readCurrentManualLicencePages<Row extends CurrentLicenceRow>(
  readPage: (offset: number, limit: number) => PromiseLike<{
    data: Row[] | null; count: number | null; error: { message: string } | null;
  }>,
): Promise<Row[]> {
  const rows: Row[] = [];
  const organizations = new Set<string>();
  const ids = new Set<string>();
  let total: number | undefined;
  do {
    const { data, count, error } = await readPage(rows.length, currentLicencePageSize);
    if (error) throw new Error(error.message);
    if (count === null || !Number.isSafeInteger(count) || count < 0 ||
        (total !== undefined && count !== total) || !Array.isArray(data) ||
        data.length !== Math.min(currentLicencePageSize, count - rows.length)) {
      throw new Error("CURRENT_LICENCE_COVERAGE_UNAVAILABLE");
    }
    total = count;
    for (const row of data) {
      if (!row?.is_current || typeof row.id !== "string" || !row.id ||
          typeof row.organization_id !== "string" || !row.organization_id ||
          ids.has(row.id) || organizations.has(row.organization_id)) {
        throw new Error("CURRENT_LICENCE_COVERAGE_UNAVAILABLE");
      }
      ids.add(row.id);
      organizations.add(row.organization_id);
      rows.push(row);
    }
  } while (rows.length < total);
  return rows;
}

export const manualLicenceHistoryPageSize = 10;

const manualLicenceStates = [
  "trialing", "active", "past_due", "suspended", "cancel_at_period_end", "cancelled", "expired",
] as const;
type ManualLicenceHistoryStatus = (typeof manualLicenceStates)[number];

type ManualLicenceHistoryRow = {
  id: string;
  organization_id: string;
  plan_version_id: string;
  status: ManualLicenceHistoryStatus;
  created_at: string;
  starts_at: string;
  ends_at: string | null;
  is_current: boolean;
  reason: string;
  source: "manual_admin";
  billing_cycle: "manual";
};

export function manualLicenceHistoryPage(
  response: { data: unknown; error: unknown; count: number | null },
  organizationId: string,
  page: number,
) {
  const count = response.count;
  if (response.error || count === null || !Number.isSafeInteger(count) || count < 0 ||
      !Number.isSafeInteger(page) || page < 0 || !Array.isArray(response.data)) return null;
  const offset = page * manualLicenceHistoryPageSize;
  if (!Number.isSafeInteger(offset) ||
      response.data.length !== Math.min(manualLicenceHistoryPageSize, Math.max(0, count - offset))) return null;
  const rows = response.data as Partial<ManualLicenceHistoryRow>[];
  const validDate = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));
  const ids = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row.id !== "string" || !row.id || ids.has(row.id) ||
        row.organization_id !== organizationId || row.source !== "manual_admin" || row.billing_cycle !== "manual" ||
        typeof row.plan_version_id !== "string" || !row.plan_version_id ||
        !row.status || !manualLicenceStates.includes(row.status) ||
        typeof row.is_current !== "boolean" || typeof row.reason !== "string" ||
        !validDate(row.created_at) || !validDate(row.starts_at) ||
        (row.ends_at !== null && !validDate(row.ends_at))) return null;
    ids.add(row.id);
  }
  return { rows: rows as ManualLicenceHistoryRow[], count, hasNext: offset + rows.length < count };
}

const manualLicenceMessages = {
  CUSTOM_LICENCE_MODULES_INVALID: {
    fr: "Les modules sélectionnés ne sont plus tous disponibles. Vérifiez le catalogue.",
    en: "Some selected modules are no longer available. Check the catalogue.",
  },
  CUSTOM_LICENCE_FEATURES_INVALID: {
    fr: "La fonctionnalité n’est plus attribuable à cette offre. Revérifiez le module requis.",
    en: "This feature can no longer be assigned to this offer. Check the required module again.",
  },
  CUSTOM_LICENCE_INVALID: {
    fr: "Vérifiez le type de licence et la capacité en sièges.",
    en: "Check the licence type and seat limit.",
  },
  CUSTOM_LICENCE_PLAN_CONFLICT: {
    fr: "Cette configuration existe sous une version incompatible. L’offre n’a pas été modifiée.",
    en: "This configuration has an incompatible version. The offer was not changed.",
  },
  SEAT_LIMIT_EXCEEDED: {
    fr: "Le plan ne couvre pas les sièges occupés et réservés. Choisissez une capacité suffisante.",
    en: "This plan cannot cover occupied and reserved seats. Select a plan with sufficient capacity.",
  },
  SEAT_CAPACITY_UNAVAILABLE: {
    fr: "La capacité des sièges n’a pas pu être vérifiée.",
    en: "Seat capacity could not be verified.",
  },
  MANUAL_LICENCE_STALE: {
    fr: "La licence courante a changé. Relisez le registre avant de continuer.",
    en: "The current licence changed. Refresh the registry before continuing.",
  },
  MANUAL_LICENCE_WINDOW_INVALID: {
    fr: "Les dates de la licence ne sont plus valides. Vérifiez la période UTC.",
    en: "The licence dates are no longer valid. Check the UTC validity period.",
  },
  MANUAL_LICENCE_STATE_INVALID: {
    fr: "L’état de la licence ne permet plus cette action.",
    en: "The licence status no longer allows this action.",
  },
  FOUNDER_DEMO_AAL2_REQUIRED: {
    fr: "Cette action requiert une session Founder AAL2 et une organisation DEMO éligible.",
    en: "This action requires an AAL2 Founder session and an eligible DEMO organization.",
  },
  PROVIDER_SUBSCRIPTION_PROTECTED: {
    fr: "Le contrat est géré par un fournisseur. Utilisez son parcours de gestion.",
    en: "This contract is provider-managed. Use the provider’s management workflow.",
  },
  MANUAL_LICENCE_HISTORY_PROTECTED: {
    fr: "L’offre permanente ne peut pas remplacer ce contrat historique sans échéance.",
    en: "The permanent offer cannot replace this historical contract with no expiry.",
  },
} as const;

export function manualLicenceFailure(error: unknown, language: "fr" | "en") {
  const code = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (Object.hasOwn(manualLicenceMessages, code)) return manualLicenceMessages[code as keyof typeof manualLicenceMessages][language];
  return language === "en" ? "The licence could not be saved." : "La licence n’a pas pu être enregistrée.";
}
