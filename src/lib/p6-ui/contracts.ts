import {getP6SurfaceCopy} from './surfaceCopy.ts';

export type TenantOption = Readonly<{ id: string; name: string; slug: string | null; type?: string; owner_user_id?: string | null }>;
export type MembershipBoundary = Readonly<{ organization_id: string; status?: string | null; starts_at?: string | null; ends_at?: string | null; suspended_at?: string | null; revoked_at?: string | null }>;

export function visibleTenants(tenants: readonly TenantOption[], memberships: readonly MembershipBoundary[], founder: boolean, now = Date.now()) {
  const ids = new Set(memberships.filter(m => (m.status ?? "active") === "active" && !m.suspended_at && !m.revoked_at && (!m.starts_at || Date.parse(m.starts_at) <= now) && (!m.ends_at || Date.parse(m.ends_at) > now)).map(m => m.organization_id));
  return tenants.filter(t => founder || ids.has(t.id));
}
export function contextDestination(options: readonly TenantOption[], founder: boolean, value: string): string | null {
  if (value === "platform") return founder ? "/platform" : null;
  const tenant = options.find(t => t.id === value);
  return tenant ? `/${encodeURIComponent(tenant.slug || tenant.id)}/dashboard` : null;
}
export async function clearContextCache(cache: { cancelQueries: () => Promise<unknown>; clear: () => void }) {
  await cache.cancelQueries();
  cache.clear();
}
export function formState(dirty: boolean, valid: boolean, submitting: boolean, language = 'FR') {
  const copy = getP6SurfaceCopy(language);
  return { canSave: dirty && valid && !submitting, reason: submitting ? copy.saving : !dirty ? copy.unchanged : !valid ? copy.invalid : undefined };
}
export function brandAsset(theme: "light" | "dark", variant: "logo-saas" | "icon" | "wallpaper") {
  return `/brand/p6one-saas/${variant}-${theme}.png`;
}
