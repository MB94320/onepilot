import { BusinessKpiDefinitions, type BusinessKpiDefinition } from '../business/kpis.ts';
import { BusinessHelpEntries } from '../business/contracts.ts';

export const CANONICAL_ROLES = [
  "platform_founder",
  "tenant_owner",
  "tenant_admin",
  "manager",
  "member",
  "external",
] as const;

export const CANONICAL_PERMISSIONS = [
  "READ",
  "WRITE",
  "VALIDATE",
  "APPROVE",
  "SHARE",
  "ADMIN",
] as const;

export const CANONICAL_SCOPES = [
  "tenant", "project", "lot", "client", "supplier", "contract",
  "opportunity", "risk", "audit", "action", "deliverable", "document",
  "planning", "budget", "cost", "reporting",
] as const;

export const CANONICAL_MODULES = [
  "admin", "profile", "commerce", "projects", "resources", "quality",
  "finance", "documents", "pilotage", "subscriptions", "security",
  "audit", "privacy",
] as const;

export type CanonicalRole = (typeof CANONICAL_ROLES)[number];
export type CanonicalPermission = (typeof CANONICAL_PERMISSIONS)[number];
export type CanonicalScope = (typeof CANONICAL_SCOPES)[number];
export type CanonicalModule = (typeof CANONICAL_MODULES)[number];

export type AuthorizationErrorCode =
  | "TENANT_DENIED"
  | "ROLE_DENIED"
  | "ENTITLEMENT_DENIED"
  | "GRANT_DENIED"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "CONFLICT"
  | "FORBIDDEN";

export const ErrorRegistry: Readonly<Record<AuthorizationErrorCode, string>> = {
  TENANT_DENIED: "Vous n’avez pas accès à cette organisation.",
  ROLE_DENIED: "Votre rôle ne permet pas cette action.",
  ENTITLEMENT_DENIED: "Cette fonction n’est pas incluse dans l’abonnement.",
  GRANT_DENIED: "Votre périmètre d’accès ne couvre pas cette ressource.",
  VALIDATION_ERROR: "Certaines informations sont invalides ou incomplètes.",
  NOT_FOUND: "La ressource demandée est introuvable.",
  CONFLICT: "Cette action entre en conflit avec une modification existante.",
  FORBIDDEN: "Cette action n’est pas autorisée.",
};

export const StatusRegistry = {
  ACTIVE: { fr: "Actif", en: "Active", color: "success" },
  PENDING: { fr: "En attente", en: "Pending", color: "warning" },
  SUSPENDED: { fr: "Suspendu", en: "Suspended", color: "danger" },
  REVOKED: { fr: "Révoqué", en: "Revoked", color: "danger" },
  ARCHIVED: { fr: "Archivé", en: "Archived", color: "neutral" },
  CONFLICT: { fr: "Conflit", en: "Conflict", color: "danger" },
  INVITED: { fr: "Invité", en: "Invited", color: "info" },
} as const;

export const PermissionRegistry = CANONICAL_PERMISSIONS;
export const ScopeRegistry = CANONICAL_SCOPES;
export const ModuleRegistry = CANONICAL_MODULES;
export const NavigationRegistry = CANONICAL_MODULES.map((module, index) => ({
  module,
  order: (index + 1) * 10,
}));

export type TenantContext = Readonly<{
  tenantId: string;
  userId: string;
  role: CanonicalRole;
  entitlementKeys: ReadonlySet<string>;
  scopeKeys: ReadonlySet<string>;
  platformFounder: boolean;
}>;

export type AccessGrant = Readonly<{
  tenantId: string;
  userId: string;
  module: CanonicalModule;
  permission: CanonicalPermission;
  scope: CanonicalScope;
  scopeId?: string | null;
  effect: "allow" | "deny";
  startsAt?: Date;
  endsAt?: Date | null;
  revokedAt?: Date | null;
}>;

export type AuthorizationRequest = Readonly<{
  tenantId: string;
  module: CanonicalModule;
  permission: CanonicalPermission;
  scope?: CanonicalScope;
  scopeId?: string | null;
  now?: Date;
}>;

export type AuthorizationDecision = Readonly<{
  allowed: boolean;
  code: "ALLOW" | AuthorizationErrorCode;
  source: "platform_founder" | "tenant_boundary" | "plan" | "role" | "scope" | "grant" | "explicit_deny";
}>;

const ALL = new Set<CanonicalPermission>(CANONICAL_PERMISSIONS);
const ROLE_PERMISSIONS: Readonly<Record<CanonicalRole, ReadonlySet<CanonicalPermission>>> = {
  platform_founder: ALL,
  tenant_owner: ALL,
  tenant_admin: new Set(["READ", "WRITE", "VALIDATE", "SHARE", "ADMIN"]),
  manager: new Set(["READ", "WRITE", "VALIDATE", "APPROVE", "SHARE"]),
  member: new Set(["READ", "WRITE"]),
  external: new Set(["READ"]),
};

function activeGrant(grant: AccessGrant, now: Date): boolean {
  return !grant.revokedAt
    && (!grant.startsAt || grant.startsAt <= now)
    && (!grant.endsAt || grant.endsAt > now);
}

export class AuthorizationService {
  evaluate(
    context: TenantContext | null,
    request: AuthorizationRequest,
    grants: readonly AccessGrant[] = [],
  ): AuthorizationDecision {
    if (!context) return { allowed: false, code: "FORBIDDEN", source: "tenant_boundary" };
    if (context.platformFounder) return { allowed: true, code: "ALLOW", source: "platform_founder" };
    if (context.tenantId !== request.tenantId) {
      return { allowed: false, code: "TENANT_DENIED", source: "tenant_boundary" };
    }
    if (!context.entitlementKeys.has(`module.${request.module}`)) {
      return { allowed: false, code: "ENTITLEMENT_DENIED", source: "plan" };
    }
    if (!ROLE_PERMISSIONS[context.role].has(request.permission)) {
      return { allowed: false, code: "ROLE_DENIED", source: "role" };
    }

    const scope = request.scope ?? "tenant";
    const now = request.now ?? new Date();
    const matching = grants.filter((grant) =>
      grant.tenantId === request.tenantId
      && grant.userId === context.userId
      && grant.module === request.module
      && grant.permission === request.permission
      && grant.scope === scope
      && (!grant.scopeId || grant.scopeId === request.scopeId)
      && activeGrant(grant, now));
    if (matching.some((grant) => grant.effect === "deny")) {
      return { allowed: false, code: "GRANT_DENIED", source: "explicit_deny" };
    }
    if (scope !== "tenant" && request.scopeId) {
      const scoped = context.scopeKeys.has(`${scope}:*`)
        || context.scopeKeys.has(`${scope}:${request.scopeId}`)
        || matching.some((grant) => grant.effect === "allow");
      if (!scoped) return { allowed: false, code: "GRANT_DENIED", source: "scope" };
      return { allowed: true, code: "ALLOW", source: "grant" };
    }
    return { allowed: true, code: "ALLOW", source: "role" };
  }
}

export type Tenant = Readonly<{ id: string; name: string; slug: string }>;
export type Membership = Readonly<{ tenantId: string; userId: string; role: CanonicalRole; active: boolean }>;
export type Subscription = Readonly<{ tenantId: string; planCode: string; status: "trialing" | "active" | "suspended" }>;
export type SeatSummary = Readonly<{ limit: number; used: number; reserved: number; available: number }>;

export interface TenantService { getById(tenantId: string): Promise<Tenant | null> }
export interface MembershipService { listForUser(userId: string): Promise<readonly Membership[]> }
export interface IdentityService { getDisplayName(userId: string): Promise<string | null> }
export interface ResourceService<T> { get(tenantId: string, resourceId: string): Promise<T | null> }
export interface SubscriptionService { getCurrent(tenantId: string): Promise<Subscription | null> }
export interface PlanService { listEntitlements(planCode: string): Promise<ReadonlySet<string>> }
export interface SeatService { getSummary(tenantId: string): Promise<SeatSummary> }
export interface AuditService { record(event: Readonly<{ tenantId: string | null; action: string; target: string; result: string }>): Promise<void> }
export interface PrivacyService { canProcess(tenantId: string, purpose: string): Promise<boolean> }

export class EntitlementService {
  enabled(context: TenantContext, entitlementKey: string): boolean {
    return context.platformFounder || context.entitlementKeys.has(entitlementKey);
  }
}

export type HelpEntry = Readonly<{
  page: string;
  why: string;
  contains: string;
  audience: string;
  actions: string;
  relations: string;
}>;
export const HelpRegistry = new Map<string, HelpEntry>(BusinessHelpEntries.map(([page,why,contains,audience,actions,relations]) => [page,{page,why,contains,audience,actions,relations}]));

export type KpiDefinition = BusinessKpiDefinition;
export const KpiRegistry = new Map<string, KpiDefinition>(BusinessKpiDefinitions.map(entry => [entry.id, entry]));

export type ActionContract = Readonly<{
  id: string;
  label: string;
  handler?: () => void | Promise<void>;
  href?: string;
  submit?: boolean;
}>;
export function assertActionContract(action: ActionContract): ActionContract {
  if (!action.handler && !action.href && !action.submit) {
    throw new TypeError(`Action visible sans effet réel: ${action.id}`);
  }
  return action;
}
export const ActionRegistry = new Map<string, ActionContract>();

export const MoneyFormatter = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
export const DateFormatter = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });
