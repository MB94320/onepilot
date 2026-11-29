import type { SupabaseClient } from "@supabase/supabase-js";

export type CanonicalSubscription = {
  tenantId: string;
  subscriptionId: string | null;
  planId: string | null;
  planVersionId: string | null;
  planCode: string | null;
  planName: string | null;
  planVersion: number | null;
  billingCycle: string | null;
  status: string;
  seatsUsed: number | null;
  seatsLimit: number | null;
  seatsReserved: number | null;
  seatsAvailable: number | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  trialStart: string | null;
  trialEnd: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  entitlementSet: unknown;
  benefits: string[];
  quotas: unknown;
  currency: string | null;
  priceMonthly: number | null;
  priceAnnual: number | null;
  provider: string | null;
  providerSubscriptionId: string | null;
};

export const canonicalSubscriptionQueryKey = (organizationId: string | null | undefined) =>
  ["canonical-subscription", organizationId || "none"] as const;

const stringOrNull = (value: unknown) => {
  const text = typeof value === "string" ? value.trim() : "";
  return text || null;
};

const numberOrNull = (value: unknown) => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export function normalizeCanonicalSubscription(
  organizationId: string,
  payload: unknown,
): CanonicalSubscription {
  const row = payload && typeof payload === "object" && !Array.isArray(payload)
    ? payload as Record<string, unknown>
    : {};

  const sourceTenant = stringOrNull(row.tenant_id ?? row.organization_id);
  if (sourceTenant && sourceTenant !== organizationId) throw new Error("TENANT_DENIED");

  return {
    tenantId: sourceTenant || organizationId,
    subscriptionId: stringOrNull(row.subscription_id),
    planId: stringOrNull(row.plan_id),
    planVersionId: stringOrNull(row.plan_version_id),
    planCode: stringOrNull(row.plan_code ?? row.plan_key),
    planName: stringOrNull(row.plan_name),
    planVersion: numberOrNull(row.plan_version),
    billingCycle: stringOrNull(row.billing_cycle),
    status: stringOrNull(row.status ?? row.billing_status) || "not_configured",
    seatsUsed: numberOrNull(row.seats_used),
    seatsLimit: numberOrNull(row.seats_limit),
    seatsReserved: numberOrNull(row.seats_reserved),
    seatsAvailable: numberOrNull(row.seats_available),
    currentPeriodStart: stringOrNull(row.current_period_start ?? row.subscription_starts_at),
    currentPeriodEnd: stringOrNull(row.current_period_end),
    trialStart: stringOrNull(row.trial_start ?? row.trial_starts_at),
    trialEnd: stringOrNull(row.trial_end ?? row.trial_ends_at),
    activatedAt: stringOrNull(row.activated_at ?? row.subscription_starts_at),
    expiresAt: stringOrNull(row.expires_at ?? row.subscription_ends_at),
    entitlementSet: row.entitlement_set ?? row.modules ?? [],
    benefits: Array.isArray(row.benefits) ? row.benefits.filter((value): value is string => typeof value === "string") : [],
    quotas: row.quotas ?? {},
    currency: stringOrNull(row.currency),
    priceMonthly: numberOrNull(row.price_monthly),
    priceAnnual: numberOrNull(row.price_annual),
    provider: stringOrNull(row.provider ?? row.billing_source),
    providerSubscriptionId: stringOrNull(row.provider_subscription_id),
  };
}

export async function fetchCanonicalSubscription(
  client: SupabaseClient,
  organizationId: string,
): Promise<CanonicalSubscription> {
  const rpc = client.rpc.bind(client) as unknown as (
    name: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string; code?: string } | null }>;
  const { data, error } = await rpc("get_account_subscription_summary", {
    p_organization_id: organizationId,
  });
  const summaryUnavailable = error?.code === "PGRST202"
    && /\bget_account_subscription_summary\b/.test(error.message);
  if (error && !summaryUnavailable) throw new Error(error.message);
  const summary = normalizeCanonicalSubscription(organizationId, data);
  const payload = data && typeof data === "object" && !Array.isArray(data)
    ? data as Record<string, unknown> : {};
  // A modern RPC already projects the canonical current subscription. The old
  // RPC predates that projection and starts from optional admin capacity data.
  if (Object.hasOwn(payload, "subscription_id")) return summary;

  // Older deployments may lack the RPC. Use the caller's normal client and existing RLS. Never retry a denied RPC,
  // impersonate an actor, read another tenant or infer a plan from the catalogue.
  const current = await client.from("platform_subscriptions")
    .select("id,organization_id,plan_version_id,billing_cycle,status,starts_at,renews_at,ends_at,source,is_current,version:platform_plan_versions(id,plan_id,version,currency,price_monthly,price_annual,entitlements,quotas,benefits,plan:platform_plans(id,code,name))")
    .eq("organization_id", organizationId).eq("is_current", true).limit(2);
  if (current.error) throw new Error(current.error.message);
  const rows = (current.data || []) as unknown as Record<string, unknown>[];
  if (rows.length > 1) throw new Error("SUBSCRIPTION_CURRENT_AMBIGUOUS");
  if (!rows.length) {
    if (summaryUnavailable) throw new Error("SUBSCRIPTION_SOURCE_UNAVAILABLE");
    if (summary.planCode || summary.status !== "not_configured") {
      throw new Error("SUBSCRIPTION_SOURCE_INCONSISTENT");
    }
    return summary;
  }
  const row = rows[0];
  if (row.organization_id !== organizationId || row.is_current !== true) throw new Error("TENANT_DENIED");
  const version = row.version && typeof row.version === "object" && !Array.isArray(row.version)
    ? row.version as Record<string, unknown> : null;
  const plan = version?.plan && typeof version.plan === "object" && !Array.isArray(version.plan)
    ? version.plan as Record<string, unknown> : null;
  if (!version || !plan || version.id !== row.plan_version_id || version.plan_id !== plan.id) {
    throw new Error("SUBSCRIPTION_VERSION_UNAVAILABLE");
  }
  return normalizeCanonicalSubscription(organizationId, {
    ...payload,
    organization_id: organizationId,
    subscription_id: row.id,
    plan_id: plan.id,
    plan_version_id: version.id,
    plan_code: plan.code,
    plan_name: plan.name,
    plan_version: version.version,
    status: row.status,
    billing_cycle: row.billing_cycle,
    currency: version.currency,
    price_monthly: version.price_monthly,
    price_annual: version.price_annual,
    current_period_start: row.starts_at,
    current_period_end: row.renews_at ?? row.ends_at,
    trial_start: row.status === "trialing" ? row.starts_at : null,
    trial_end: row.status === "trialing" ? row.renews_at ?? row.ends_at : null,
    activated_at: row.starts_at,
    expires_at: row.ends_at,
    entitlement_set: version.entitlements,
    benefits: version.benefits,
    quotas: version.quotas,
    provider: row.source,
  });
}
