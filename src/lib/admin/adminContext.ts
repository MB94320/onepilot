import type { AdminTenantInvitationAction } from "./adminInvitationCommandReceipt";
import type { AdminAccessDelegationOption } from "./adminAccessDelegation";
import type { CanonicalPermission } from "../v18-core/index";
import { EXECUTIVE_ORGANIZATION_ROLES, isExecutiveOrganizationRole } from "../server/authorization/requireOrganizationAccessCore.ts";

export type AdminScope = "platform" | "tenant";
export type AdminMembershipLifecycleAction = "suspend_membership" | "reactivate_membership" | "set_membership_role" | "set_membership_expiry" | "revoke_membership";
export type AdminMembership = Readonly<{ organization_id: string; role: string; status: string; starts_at?: string | null; ends_at?: string | null; suspended_at?: string | null; revoked_at?: string | null }>;
export type AdminContext = Readonly<{
  scope: AdminScope;
  activeTenantId: string | null;
  tenantReference: string | null;
  tenantName: string | null;
  actorId: string;
  actorPlatformRole: "platform_superadmin" | null;
  actorTenantMembership: AdminMembership | null;
  authoritySource: "platform_superadmin" | "tenant_owner" | "tenant_admin";
  permissions: readonly CanonicalPermission[];
  entitlements: readonly string[];
  entitlementPlanVersionId: string | null;
  canTransitionExternalMembership?: boolean;
  canTransitionExecutiveMembership?: boolean;
  membershipLifecycleActions?: readonly AdminMembershipLifecycleAction[];
  canManageAuditDelegations?: boolean;
  canManageResourceLinks?: boolean;
  accessDelegationOptions?: readonly AdminAccessDelegationOption[]|null;
  invitationActions?: readonly AdminTenantInvitationAction[];
  supportsInvitationMembershipExpiry?: boolean;
}>;
export function adminMembershipLifecycleActions(value: unknown, authority: AdminContext["authoritySource"]): AdminMembershipLifecycleAction[] {
  if (!value || typeof value !== "object" || !("authority" in value) || value.authority !== authority ||
      authority === "platform_superadmin" || !("actions" in value) || !Array.isArray(value.actions)) return [];
  const allowed: readonly AdminMembershipLifecycleAction[] = ["suspend_membership", "reactivate_membership", "set_membership_role", "set_membership_expiry", "revoke_membership"];
  if (value.actions.some(action => !allowed.includes(action))) return [];
  const actions = value.actions;
  return allowed.filter(action => actions.includes(action));
}
export class AdminDenied extends Error {
  readonly code: "TENANT_DENIED" | "ROLE_DENIED" | "ENTITLEMENT_DENIED" | "FORBIDDEN";
  readonly status: number;
  constructor(code: AdminDenied["code"], status = 403) { super(code); this.code=code; this.status=status; }
}
/** Error contract survives server-render/cache bundle boundaries; recognition only DENIES. */
export function adminDenial(error:unknown) {
  const codes=["TENANT_DENIED","ROLE_DENIED","ENTITLEMENT_DENIED","FORBIDDEN"] as const;
  if(error instanceof AdminDenied)return {code:error.code,status:error.status};
  if(error instanceof Error && codes.includes(error.message as (typeof codes)[number]))return {code:error.message as (typeof codes)[number],status:403};
  return null;
}
export function activeAdminMembership(m: AdminMembership | null, now = Date.now()) {
  return Boolean(m && m.status === "active" && !m.suspended_at && !m.revoked_at
    && (!m.starts_at || Date.parse(m.starts_at) <= now) && (!m.ends_at || Date.parse(m.ends_at) > now));
}

/** Display state only; an expired or revoked membership cannot be used for authorization. */
export function adminMembershipDisplayStatus(membership: AdminMembership, now = Date.now()): string {
  if (membership.revoked_at || membership.status === "revoked") return "revoked";
  if (membership.ends_at && Date.parse(membership.ends_at) <= now) return "expired";
  return membership.status;
}

export function canManageExecutiveMembership(context:AdminContext) {
 return context.scope==="tenant" && context.authoritySource==="tenant_owner" && context.canTransitionExecutiveMembership===true;
}

function membershipCanUseLifecycle(context:AdminContext, role:string) {
 return ["manager","member","user"].includes(role) || (isExecutiveOrganizationRole(role)&&canManageExecutiveMembership(context));
}

export function adminMembershipRoleChoices(context:AdminContext, membership?:AdminMembership) {
 const role=membership?.role;
 if(role==="external"&&context.canTransitionExternalMembership) return ["external","member"];
 return [
  ...(context.authoritySource==="tenant_admin"?["manager","member"]:["admin","manager","member"]),
  ...(context.canTransitionExternalMembership&&["member","user"].includes(role??"")?["external"]:[]),
  ...(canManageExecutiveMembership(context)&&Boolean(role&&membershipCanUseLifecycle(context,role))?EXECUTIVE_ORGANIZATION_ROLES:[]),
 ];
}

export function adminCanOfferMembershipRevocation(context:AdminContext, membership?:AdminMembership, now=Date.now()) {
 return context.scope==="tenant" && context.membershipLifecycleActions?.includes("revoke_membership")===true &&
   membership?.organization_id===context.activeTenantId &&
   ["active","suspended"].includes(membership.status) && !membership.revoked_at &&
   (!membership.starts_at || Date.parse(membership.starts_at)<=now) &&
   membershipCanUseLifecycle(context,membership.role);
}

export function adminCanOfferMembershipExpiry(context:AdminContext, membership?:AdminMembership) {
 return context.scope==="tenant" && context.membershipLifecycleActions?.includes("set_membership_expiry")===true &&
   membership?.organization_id===context.activeTenantId && activeAdminMembership(membership) &&
   membershipCanUseLifecycle(context,membership.role);
}

/** Presentation of the scoped lifecycle command. SQL rechecks every target, self and platform exclusion. */
export function adminCanOfferMembershipRoleChange(context: AdminContext, membership?: AdminMembership) {
  return context.scope === "tenant" && context.membershipLifecycleActions?.includes("set_membership_role") === true &&
    membership?.organization_id === context.activeTenantId && activeAdminMembership(membership) &&
    (membershipCanUseLifecycle(context,membership.role) ||
      (context.canTransitionExternalMembership===true && membership.role === "external") ||
      (context.authoritySource === "tenant_owner" && membership.role === "admin"));
}

export type TenantAdminRole = 'tenant_owner' | 'tenant_admin';

export function adminRole(role: string | null | undefined): TenantAdminRole | null {
  return role === "owner" || role === "tenant_owner" ? "tenant_owner" : role === "admin" || role === "tenant_admin" ? "tenant_admin" : null;
}
/** Chooses a navigation destination only. Each destination keeps its own guard. */
export function adminNavigationTarget(input: {
  reference?: string | null;
  canAdmin: boolean;
  founder: boolean;
  membership: AdminMembership | null;
  inSimulation?: boolean;
}): "platform" | "tenant" | null {
  if (input.inSimulation) return null;
  if (input.reference && input.canAdmin && activeAdminMembership(input.membership) && adminRole(input.membership?.role)) return "tenant";
  return input.founder ? "platform" : null;
}

/** Input is exclusively a verified server port; never trust browser claims. */
export function resolveAdminContext(input: { scope: AdminScope; actorId: string | null; founder: boolean; tenant: {id: string; name: string; reference: string} | null; membership: AdminMembership | null; entitled: boolean; entitlements: readonly string[]; entitlementPlanVersionId?:string|null; now?: number; verifiedFounderTenantRole?: TenantAdminRole | null }): AdminContext {
  if (!input.actorId) throw new AdminDenied("FORBIDDEN", 401);
  if (input.scope === "platform" && !input.founder) throw new AdminDenied("ROLE_DENIED");
  if (input.scope === "platform" && input.tenant) throw new AdminDenied("TENANT_DENIED");
  if (input.scope === "tenant" && !input.tenant) throw new AdminDenied("TENANT_DENIED");
  const mustUseTenantRole = input.scope === "tenant" && (
    !input.founder || input.verifiedFounderTenantRole !== undefined || adminRole(input.membership?.role) !== null
  );
  let authoritySource: AdminContext['authoritySource'] = "platform_superadmin";
  if (mustUseTenantRole) {
    if (!activeAdminMembership(input.membership, input.now) || input.membership?.organization_id !== input.tenant?.id) throw new AdminDenied("TENANT_DENIED");
    const role = adminRole(input.membership?.role);
    if (input.founder && input.verifiedFounderTenantRole === undefined) throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
    if (!role || (input.founder && input.verifiedFounderTenantRole !== role)) throw new AdminDenied("ROLE_DENIED");
    if (!input.entitled) throw new AdminDenied("ENTITLEMENT_DENIED");
    authoritySource = role;
  }
  return { scope: input.scope, activeTenantId: input.tenant?.id ?? null, tenantName: input.tenant?.name ?? null, tenantReference: input.tenant?.reference ?? null,
    actorId: input.actorId, actorPlatformRole: input.founder ? "platform_superadmin" : null,
    actorTenantMembership: input.membership, authoritySource,
    permissions: ["READ", "ADMIN"], entitlements: input.entitlements, entitlementPlanVersionId:input.entitlementPlanVersionId ?? null };
}
export const ADMIN_SECTIONS = [
  {key:"overview", label:"Administration", group:"Vue d’ensemble"},
  {key:"analytics", label:"Analyses", group:"Vue d’ensemble"},
  {key:"organizations", label:"Entreprises", group:"Organisations", platformOnly:true},
  {key:"users", label:"Utilisateurs & accès", group:"Utilisateurs"},
  {key:"identities", label:"Identités & ressources", group:"Utilisateurs"},
  {key:"invitations", label:"Invitations", group:"Utilisateurs"},
  {key:"subscriptions", label:"Abonnements", group:"Abonnement"},
  {key:"plans", label:"Plans & tarifs", group:"Abonnement", platformOnly:true},
  {key:"seats", label:"Licences utilisateurs", group:"Abonnement"},
  {key:"security", label:"Sécurité", group:"Sécurité & conformité"},
  {key:"sessions", label:"Sessions", group:"Sécurité & conformité"},
  {key:"alerts", label:"Alertes", group:"Sécurité & conformité"},
  {key:"audit", label:"Audit", group:"Sécurité & conformité"},
  {key:"privacy", label:"Confidentialité", group:"Sécurité & conformité"},
  {key:"settings", label:"Paramètres", group:"Configuration"},
  {key:"integrations", label:"Intégrations", group:"Configuration", platformOnly:true},
  {key:"help", label:"Aide", group:"Configuration"},
] as const;
export type AdminSection = (typeof ADMIN_SECTIONS)[number]["key"];
export function adminSections(scope: AdminScope) { return ADMIN_SECTIONS.filter(section => scope === "platform" || !("platformOnly" in section && section.platformOnly)); }
export function requireAdminSection(context: AdminContext, section: string): AdminSection {
  if (!adminSections(context.scope).some(s => s.key === section)) throw new AdminDenied("ROLE_DENIED");
  return section as AdminSection;
}
export function adminAuditContext(context: AdminContext, targetTenant: string | null) {
  if (context.scope === "tenant" && targetTenant !== context.activeTenantId) throw new AdminDenied("TENANT_DENIED");
  return { actor:context.actorId, authority_source:context.authoritySource, active_context:context.scope === "platform" ? "platform" : context.activeTenantId, target_tenant:targetTenant };
}
