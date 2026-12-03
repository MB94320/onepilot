import type {Database} from "../supabase/database.types";

export const accessRegistryFields = [
  "id", "employee_id", "external_name", "external_email", "module_key", "submodule_keys",
  "permission_matrix", "access_level", "can_export", "can_share", "status", "starts_at",
  "ends_at", "archived_at", "effect", "justification",
] as const;

export type AccessRegistryGrant = Pick<Database["public"]["Tables"]["platform_access_grants"]["Row"], typeof accessRegistryFields[number]>;
export type AccessRegistryPage = {
  organizationId: string;
  rows: AccessRegistryGrant[];
  complete: boolean;
  identities: Record<string,{name:string|null;email:string|null}>;
  delegated: boolean;
  scope?: "tenant_pilotage";
};

export class AccessRegistryReadError extends Error {
  readonly reason: "session" | "permission" | "source";

  constructor(reason: AccessRegistryReadError["reason"]) {
    super("ACCESS_REGISTRY_READ_FAILED");
    this.reason = reason;
  }
}

export function readAccessRegistryPage<T>({
  data, count, error, status,
}: {data: T[] | null; count: number | null; error: {code: string} | null; status: number}) {
  if (status === 401) throw new AccessRegistryReadError("session");
  if (status === 403 || error?.code === "42501") throw new AccessRegistryReadError("permission");
  if (error || data === null) throw new AccessRegistryReadError("source");
  return {rows: data, complete: count === data.length};
}

export const pilotageAccessRegistryLimit = 1000;

const projectionNullableText = [
  "employee_id", "external_name", "external_email", "ends_at", "archived_at", "justification",
] as const;
const projectionText = ["id", "access_level", "status", "starts_at", "effect"] as const;

function isPilotageAccessGrant(value: unknown): value is AccessRegistryGrant {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return Object.keys(row).length === accessRegistryFields.length
    && accessRegistryFields.every(key => Object.hasOwn(row, key))
    && row.module_key === "pilotage"
    && projectionText.every(key => typeof row[key] === "string")
    && projectionNullableText.every(key => row[key] === null || typeof row[key] === "string")
    && Array.isArray(row.submodule_keys) && row.submodule_keys.every(key => typeof key === "string")
    && typeof row.can_export === "boolean" && typeof row.can_share === "boolean";
}

export function readPilotageAccessProjection({data, error, status}: {
  data: unknown;
  error: {code: string; message?: string} | null;
  status: number;
}, organizationId: string): {rows: AccessRegistryGrant[]; complete: boolean; scope: "tenant_pilotage"} | null {
  if (status === 401 || error?.code === "PGRST301" || error?.message === "SESSION_REQUIRED") {
    throw new AccessRegistryReadError("session");
  }
  if (status === 403 || error?.code === "42501") throw new AccessRegistryReadError("permission");
  // Only an absent PostgREST contract falls back to the bounded legacy read.
  if (status === 404 && error?.code === "PGRST202") return null;
  if (error || !data || typeof data !== "object" || Array.isArray(data)) {
    throw new AccessRegistryReadError("source");
  }
  const value = data as Record<string, unknown>;
  if (value.organization_id !== organizationId || value.scope !== "tenant_pilotage"
    || !Array.isArray(value.rules) || value.rules.length > pilotageAccessRegistryLimit || !value.rules.every(isPilotageAccessGrant)
    || new Set(value.rules.map(row => row.id)).size !== value.rules.length || typeof value.complete !== "boolean"
    || (!value.complete && value.rules.length !== pilotageAccessRegistryLimit)) {
    throw new AccessRegistryReadError("source");
  }
  return {rows: value.rules, complete: value.complete, scope: "tenant_pilotage"};
}

// Direct RLS can hide every row and count only those it allows. Until the
// exact DEMO projection is active, treat this source as bounded visibility.
export function accessRegistryCoverage<T>(page: {rows: T[]; complete: boolean}, restrictedSource: boolean) {
  if (!restrictedSource) return page;
  if (page.rows.length === 0) throw new AccessRegistryReadError("source");
  return {rows: page.rows, complete: false};
}

export function accessRegistryResultState(rowCount: number, visibleCount: number, complete: boolean) {
  if (visibleCount > 0) return "populated";
  if (!complete) return "incomplete";
  return rowCount === 0 ? "empty" : "filtered";
}

export async function requestAccessRegistry(reference: string, organizationId: string, signal?: AbortSignal, request: typeof fetch = fetch) {
  const response = await request("/api/organizations/" + encodeURIComponent(reference) + "/pilotage/access-registry", {
    signal, cache: "no-store", credentials: "same-origin",
  });
  if (response.status === 401) throw new AccessRegistryReadError("session");
  if (response.status === 403) throw new AccessRegistryReadError("permission");
  if (!response.ok) throw new AccessRegistryReadError("source");
  const result = await response.json() as Partial<AccessRegistryPage> | null;
  if (!result || result.organizationId !== organizationId || !Array.isArray(result.rows)
    || typeof result.complete !== "boolean" || typeof result.delegated !== "boolean"
    || (result.scope !== undefined && (result.scope !== "tenant_pilotage" || result.delegated))
    || !result.identities || typeof result.identities !== "object" || Array.isArray(result.identities)) {
    throw new AccessRegistryReadError("source");
  }
  return result as AccessRegistryPage;
}
