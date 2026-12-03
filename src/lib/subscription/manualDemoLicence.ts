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
};

export function validManualLicence(draft: LicenceDraft, now = Date.now()) {
  const utcDate = /^\d{4}-\d{2}-\d{2}$/;
  const start = utcDate.test(draft.startsAt) ? Date.parse(draft.startsAt) : NaN;
  const end = utcDate.test(draft.endsAt) ? Date.parse(draft.endsAt) : NaN;
  const reasonLength = draft.reason.trim().length;
  return draft.cycle === "manual" && ["active", "trialing"].includes(draft.status) && !draft.renewsAt &&
    start <= now && end > now && reasonLength >= 12 && reasonLength <= 500;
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
  const end = Date.parse(row.ends_at ?? "");
  if (!verifiedIds.includes(row.id) || !Number.isFinite(end) ||
      !["active", "trialing", "suspended"].includes(row.status)) return [];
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
