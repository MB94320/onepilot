import { exportDeniedMessage } from "../p6-ui/exportAuthorization.ts";

export function commerceExportScope(organizationId: string) {
  return { p_scope_key: "reporting", p_scope_id: organizationId } as const;
}

type CommerceReadContext = {
  tenants: readonly { id: string; slug: string | null }[];
  allowedModules: readonly string[];
} | null;

export async function commerceExportAuthority(
  reference: string,
  dependencies: {
    context: (reference: string) => Promise<CommerceReadContext>;
    decide: (organizationId: string) => PromiseLike<{ data: unknown; error: unknown }>;
  },
) {
  const context = await dependencies.context(reference);
  if (!context) throw Error("AUTH_REQUIRED");

  const tenant = context.tenants.find(({ id, slug }) => id === reference || slug === reference);
  if (!tenant || !context.allowedModules.includes("commerce")) throw Error("COMMERCE_READ_DENIED");

  const decision = await dependencies.decide(tenant.id);
  if (decision.error || typeof decision.data !== "boolean") throw Error("COMMERCE_AUTHORITY_UNAVAILABLE");
  if (!decision.data) throw Error("COMMERCE_EXPORT_DENIED");
  return { canRead: true, canExport: true };
}

const unavailable = "Vérification des droits indisponible. Réessayez.";

export async function requestCommerceExportAuthority(reference: string, request: typeof fetch = fetch) {
  const response = await request(`/api/organizations/${encodeURIComponent(reference)}/commerce/export-authority`, {
    cache: "no-store",
    credentials: "same-origin",
  }).catch(() => { throw Error(unavailable); });
  if (!response.ok) throw Error(response.status === 401 ? "Connexion requise." : response.status === 403 ? exportDeniedMessage : unavailable);

  const value: unknown = await response.json().catch(() => null);
  if (!value || typeof value !== "object" || !("canRead" in value) || value.canRead !== true ||
      !("canExport" in value) || value.canExport !== true) throw Error(unavailable);
}
