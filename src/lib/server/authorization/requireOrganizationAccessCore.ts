export const EXECUTIVE_ORGANIZATION_ROLES = ["executive_director", "finance_director", "hr_responsible"] as const;

export function isExecutiveOrganizationRole(value: string | null | undefined): value is (typeof EXECUTIVE_ORGANIZATION_ROLES)[number] {
  return EXECUTIVE_ORGANIZATION_ROLES.some(role => role === value);
}

export const ORGANIZATION_ROLES = [
  ...EXECUTIVE_ORGANIZATION_ROLES,
  "owner", "admin", "direction", "project_director", "project_manager",
  "rh", "manager", "member", "reader", "external_client", "external_supplier",
] as const;
export const ORGANIZATION_MODULES = ["pilotage", "commerce", "projects", "hr", "quality", "finance", "documents", "workspace"] as const;
export const ORGANIZATION_ACTIONS = ["view", "create", "edit", "validate", "reject", "cancel", "archive", "export", "admin", "share"] as const;
export const ORGANIZATION_RESOURCE_TYPES = ["presale_offer", "order", "project"] as const;

export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];
export type OrganizationModule = (typeof ORGANIZATION_MODULES)[number];
export type OrganizationAction = (typeof ORGANIZATION_ACTIONS)[number];
export type OrganizationResourceType = (typeof ORGANIZATION_RESOURCE_TYPES)[number];

export type OrganizationAccessRequest = {
  orgId: string;
  module: OrganizationModule;
  submodule: string | null;
  action: OrganizationAction;
  allowedRoles?: readonly OrganizationRole[];
  authorizeMembershipRoles?: boolean;
  allowPlatformSuperadmin?: boolean;
  requirePlatformSuperadmin?: boolean;
  /** Require an active tenant membership even when the actor is a Platform Superadmin. */
  requireMembership?: boolean;
  /** Generic external memberships may be evaluated only against actual grants. */
  allowExternalGrantOnlyMembership?: boolean;
  /** Sensitive tenant reads may require real authority even during a role preview. */
  allowRoleSimulation?: boolean;
  allowDemoExternalFounderFinanceRead?: boolean;
  resource?: { type: OrganizationResourceType; id: string };
};

export type MembershipRecord = {
  role: string;
  status?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  suspendedAt?: string | null;
  revokedAt?: string | null;
};

export type PlatformSuperadminRecord = {
  status: string;
  startsAt?: string | null;
  endsAt?: string | null;
  suspendedAt?: string | null;
  revokedAt?: string | null;
};

export type PlatformAccessGrant = {
  effect?: string | null;
  moduleKey: string;
  submoduleKeys?: readonly string[] | null;
  actionKeys?: readonly string[] | null;
  accessLevel?: string | null;
  permissionMatrix?: Record<string, unknown> | null;
  canExport?: boolean | null;
  canShare?: boolean | null;
  status?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  suspendedAt?: string | null;
  archivedAt?: string | null;
};

export type AuthorizationReason =
  | "ALLOWED" | "PLATFORM_SUPERADMIN" | "NO_SESSION" | "INVALID_REQUEST"
  | "ORGANIZATION_NOT_FOUND" | "NO_MEMBERSHIP" | "MEMBERSHIP_INACTIVE"
  | "MEMBERSHIP_EXPIRED" | "INVALID_ROLE" | "ROLE_DENIED" | "ROLE_PREVIEW_NOT_AUTHORITY"
  | "RESOURCE_TENANT_MISMATCH" | "GRANT_EXPIRED" | "GRANT_SUSPENDED"
  | "EXPLICIT_DENY" | "GRANT_DENIED" | "SUPERADMIN_INACTIVE" | "PLATFORM_SUPERADMIN_REQUIRED"
  | "AUTHORIZATION_BACKEND_ERROR" | "AUDIT_UNAVAILABLE";

export type AuthorizationAuditEvent = {
  occurredAt: string;
  userId: string | null;
  organizationId: string | null;
  organizationReference: string;
  module: OrganizationModule;
  submodule: string | null;
  action: OrganizationAction;
  resourceType: OrganizationResourceType | null;
  resourceId: string | null;
  decision: "allow" | "deny";
  reason: AuthorizationReason;
  role: OrganizationRole | null;
  platformSuperadmin: boolean;
  simulatedRole?: OrganizationRole | null;
  simulationSessionId?: string | null;
};

export type AuthorizationDecision = {
  userId: string;
  organizationId: string;
  organizationReference: string;
  role: OrganizationRole | null;
  platformSuperadmin: boolean;
  module: OrganizationModule;
  submodule: string | null;
  action: OrganizationAction;
  simulatedRole?: OrganizationRole | null;
  simulationSessionId?: string | null;
  decisionSource: "grant" | "membership_role" | "platform_superadmin" | "role_simulation" | "canonical_tenant";
};

export type TrustedAccessContext = {
  simulation?: {
    organizationId: string;
    role: string;
    sessionId: string;
  } | null;
};

export type AuthorizationPort = {
  getVerifiedUser: () => Promise<{ id: string } | null>;
  resolveOrganizationId: (reference: string) => Promise<string | null>;
  getMembership: (organizationId: string, userId: string) => Promise<MembershipRecord | null>;
  getPlatformSuperadmin: (userId: string) => Promise<PlatformSuperadminRecord | null>;
  getInvitationModuleVeto: (organizationId: string, request: Pick<OrganizationAccessRequest,"module"|"submodule">) => Promise<boolean>;
  getGrants: (organizationId: string, userId: string) => Promise<readonly PlatformAccessGrant[]>;
  getCanonicalTenantDecision?: (organizationId: string, request: OrganizationAccessRequest) => Promise<boolean | null>;
  getFinanceOverviewDelegation?: (organizationId: string) => Promise<"allow" | "deny" | "none">;
  getCanonicalProjectRead?: (organizationId: string, projectId: string) => Promise<boolean>;
  resourceBelongsToOrganization: (input: { organizationId: string; type: OrganizationResourceType; id: string }) => Promise<boolean>;
  audit: (event: AuthorizationAuditEvent) => Promise<void>;
  now?: () => Date;
};

export class OrganizationAuthorizationError extends Error {
  readonly code: AuthorizationReason;
  readonly status: 401 | 403 | 404 | 503;
  constructor(code: AuthorizationReason, status: 401 | 403 | 404 | 503) {
    super(code);
    this.name = "OrganizationAuthorizationError";
    this.code = code;
    this.status = status;
  }
}

function normalize(value: string | null | undefined) {
  return value?.trim().toLocaleLowerCase("fr") ?? "";
}

function normalizeRole(role: string | null | undefined): OrganizationRole | null {
  const value = normalize(role);
  if (ORGANIZATION_ROLES.includes(value as OrganizationRole)) return value as OrganizationRole;
  if (value === "hr") return "rh";
  if (["user", "collaborator", "collaborateur"].includes(value)) return "member";
  if (["directeur_projet", "project_director"].includes(value)) return "project_director";
  if (["chef_projet", "project_manager"].includes(value)) return "project_manager";
  if (["lecteur", "read_only"].includes(value)) return "reader";
  if (["client_externe", "client_external"].includes(value)) return "external_client";
  if (["fournisseur_externe", "supplier_external"].includes(value)) return "external_supplier";
  return null;
}

function isBeforeOrEqual(value: string | null | undefined, now: Date) {
  return !value || new Date(value).getTime() <= now.getTime();
}

function isAfter(value: string | null | undefined, now: Date) {
  return !value || new Date(value).getTime() > now.getTime();
}

function isActiveRecord(record: { status?: string | null; startsAt?: string | null; endsAt?: string | null; suspendedAt?: string | null; revokedAt?: string | null }, now: Date) {
  const status = normalize(record.status || "active");
  return ["active", "actif", "enabled"].includes(status)
    && !record.suspendedAt && !record.revokedAt
    && isBeforeOrEqual(record.startsAt, now) && isAfter(record.endsAt, now);
}

function matchesSubmodule(grant: PlatformAccessGrant, submodule: string | null) {
  const keys = grant.submoduleKeys ?? [];
  // A scoped allow cannot authorize a whole-module view. An explicit deny still applies to that broader request.
  if (!submodule) return keys.length === 0 || normalize(grant.effect) === "deny";
  return keys.length === 0 || keys.some((key) => normalize(key) === submodule);
}

function matrixLevel(grant: PlatformAccessGrant, submodule: string | null) {
  if (!submodule || !grant.permissionMatrix) return normalize(grant.accessLevel);
  const entry = Object.entries(grant.permissionMatrix).find(([key]) => normalize(key) === submodule)?.[1];
  if (typeof entry === "string") return normalize(entry);
  if (entry && typeof entry === "object" && "level" in entry) {
    const level = (entry as { level?: unknown }).level;
    if (typeof level === "string") return normalize(level);
  }
  return normalize(grant.accessLevel);
}

function grantsAction(grant: PlatformAccessGrant, action: OrganizationAction, submodule: string | null) {
  const actions = grant.actionKeys?.map((key) => normalize(key)) ?? [];
  if (actions.length > 0 && !actions.includes(action)) return false;
  if (actions.length > 0 && normalize(grant.effect || "allow") === "deny") return true;
  if (actions.length > 0 && !["view", "create", "edit", "admin"].includes(action)) return true;
  const level = matrixLevel(grant, submodule);
  if (action === "view") return ["view", "edit", "admin"].includes(level);
  if (action === "create" || action === "edit") return ["edit", "admin"].includes(level);
  if (action === "admin") return level === "admin";
  if (action === "export") return grant.canExport === true;
  if (action === "share") return grant.canShare === true;
  return actions.length > 0;
}

function grantMatchesScope(grant: PlatformAccessGrant, request: OrganizationAccessRequest, submodule: string | null) {
  return normalize(grant.moduleKey) === request.module
    && matchesSubmodule(grant, submodule)
    && grantsAction(grant, request.action, submodule)
    && !grant.archivedAt;
}

export function createOrganizationAccessGuard(port: AuthorizationPort) {
  return async function requireOrganizationAccess(request: OrganizationAccessRequest, context: TrustedAccessContext = {}): Promise<AuthorizationDecision> {
    const organizationReference = request.orgId.trim();
    const submodule = normalize(request.submodule) || null;
    const now = port.now?.() ?? new Date();
    let userId: string | null = null;
    let organizationId: string | null = null;
    let role: OrganizationRole | null = null;
    let platformSuperadmin = false;
    let simulatedRole: OrganizationRole | null = null;
    let simulationSessionId: string | null = null;

    const audit = (decision: "allow" | "deny", reason: AuthorizationReason) => port.audit({
      occurredAt: now.toISOString(), userId, organizationId, organizationReference,
      module: request.module, submodule, action: request.action,
      resourceType: request.resource?.type ?? null, resourceId: request.resource?.id ?? null,
      decision, reason, role, platformSuperadmin, simulatedRole, simulationSessionId,
    });
    const deny = async (reason: Exclude<AuthorizationReason, "ALLOWED" | "PLATFORM_SUPERADMIN">, status: 401 | 403 | 404 | 503): Promise<never> => {
      try { await audit("deny", reason); } catch { throw new OrganizationAuthorizationError("AUDIT_UNAVAILABLE", 503); }
      throw new OrganizationAuthorizationError(reason, status);
    };

    try {
      const user = await port.getVerifiedUser();
      if (!user) return deny("NO_SESSION", 401);
      userId = user.id;
      if (!organizationReference || !ORGANIZATION_MODULES.includes(request.module) || !ORGANIZATION_ACTIONS.includes(request.action)
        || (request.resource && (!request.resource.id.trim() || !ORGANIZATION_RESOURCE_TYPES.includes(request.resource.type)))) {
        return deny("INVALID_REQUEST", 403);
      }

      organizationId = await port.resolveOrganizationId(organizationReference);
      if (!organizationId) return deny("ORGANIZATION_NOT_FOUND", 404);
      const [membership, superadminRecord] = await Promise.all([
        port.getMembership(organizationId, userId), port.getPlatformSuperadmin(userId),
      ]);
      platformSuperadmin = Boolean(request.allowPlatformSuperadmin !== false && superadminRecord && isActiveRecord(superadminRecord, now));
      if (request.requirePlatformSuperadmin && !platformSuperadmin) {
        return deny(superadminRecord ? "SUPERADMIN_INACTIVE" : "PLATFORM_SUPERADMIN_REQUIRED", 403);
      }
      if (request.requireMembership && !membership) return deny("NO_MEMBERSHIP", 403);
      if (!membership && !platformSuperadmin) {
        if (superadminRecord) return deny("SUPERADMIN_INACTIVE", 403);
        return deny("NO_MEMBERSHIP", 403);
      }
      const externalGrantOnly = request.allowExternalGrantOnlyMembership === true && !platformSuperadmin
        && normalize(membership?.role) === "external";
      if (membership) {
        if (!isActiveRecord(membership, now)) return deny(!isAfter(membership.endsAt, now) ? "MEMBERSHIP_EXPIRED" : "MEMBERSHIP_INACTIVE", 403);
        role = normalizeRole(membership.role);
        // DEMO Founder memberships can use the generic tenant role `external`.
        // The verified platform authority can read projects; the tenant role grants nothing.
        const platformProjectRead = platformSuperadmin && !context.simulation && !request.requireMembership
          && request.module === "projects" && submodule === normalize("portefeuille projets")
          && request.action === "view" && normalize(membership.role) === "external";
        const platformFinanceDemoRead = request.allowDemoExternalFounderFinanceRead === true
          && platformSuperadmin && !context.simulation && !request.requireMembership && !request.resource
          && request.module === "finance" && request.action === "view" && normalize(membership.role) === "external"
          && submodule !== null && ["finance.overview", "finance.billing", "finance.cash"].includes(submodule);
        if (!role && !platformProjectRead && !platformFinanceDemoRead && !externalGrantOnly) return deny("INVALID_ROLE", 403);
        if (role && !platformSuperadmin && request.allowedRoles && !request.allowedRoles.includes(role) && !request.authorizeMembershipRoles) return deny("ROLE_DENIED", 403);
      }
      if (context.simulation) {
        if (request.allowRoleSimulation === false) return deny("ROLE_PREVIEW_NOT_AUTHORITY", 403);
        if (!platformSuperadmin) return deny(superadminRecord ? "SUPERADMIN_INACTIVE" : "PLATFORM_SUPERADMIN_REQUIRED", 403);
        if (context.simulation.organizationId !== organizationId) return deny("RESOURCE_TENANT_MISMATCH", 404);
        simulatedRole = normalizeRole(context.simulation.role);
        simulationSessionId = context.simulation.sessionId;
        if (!simulatedRole || isExecutiveOrganizationRole(simulatedRole)) return deny("INVALID_ROLE", 403);
        role = simulatedRole;
        platformSuperadmin = false;
      }
      if (request.resource && !await port.resourceBelongsToOrganization({ organizationId, ...request.resource })) {
        return deny("RESOURCE_TENANT_MISMATCH", 404);
      }
      // Canonical allow decisions already evaluate the invitation ceiling.
      // A legacy allow must apply the same veto before authorizing any action.
      const requireLegacyModule = async (tenantId: string) => {
        if (!membership) return;
        const veto = await port.getInvitationModuleVeto(tenantId, { module: request.module, submodule });
        if (typeof veto !== "boolean") return deny("AUTHORIZATION_BACKEND_ERROR", 503);
        if (veto) return deny("GRANT_DENIED", 403);
      };

      if (superadminRecord && isActiveRecord(superadminRecord, now) && !request.requirePlatformSuperadmin
        && port.getCanonicalTenantDecision) {
        platformSuperadmin = false;
        if (context.simulation) return deny("ROLE_PREVIEW_NOT_AUTHORITY", 403);
        if (!membership || !role) return deny("NO_MEMBERSHIP", 403);
        const canonical = await port.getCanonicalTenantDecision(organizationId, {...request, submodule});
        if (canonical !== true) return deny("GRANT_DENIED", 403);
        if (request.allowedRoles && !request.allowedRoles.includes(role)) return deny("ROLE_DENIED", 403);
        const grants = await port.getGrants(organizationId, userId);
        if (grants.some(grant => grantMatchesScope(grant, request, submodule) && isActiveRecord(grant, now)
          && normalize(grant.effect || "allow") === "deny")) return deny("EXPLICIT_DENY", 403);
        try { await audit("allow", "ALLOWED"); } catch { throw new OrganizationAuthorizationError("AUDIT_UNAVAILABLE", 503); }
        return { userId, organizationId, organizationReference, role, platformSuperadmin, module: request.module, submodule,
          action: request.action, decisionSource: "canonical_tenant" };
      }
      if (platformSuperadmin) {
        await requireLegacyModule(organizationId);
        try { await audit("allow", "PLATFORM_SUPERADMIN"); } catch { throw new OrganizationAuthorizationError("AUDIT_UNAVAILABLE", 503); }
        return { userId, organizationId, organizationReference, role, platformSuperadmin: true, module: request.module, submodule, action: request.action, decisionSource: "platform_superadmin" };
      }

      if (simulatedRole) {
        if (!request.authorizeMembershipRoles || !request.allowedRoles?.includes(simulatedRole)) return deny("ROLE_DENIED", 403);
        await requireLegacyModule(organizationId);
        try { await audit("allow", "ALLOWED"); } catch { throw new OrganizationAuthorizationError("AUDIT_UNAVAILABLE", 503); }
        return { userId, organizationId, organizationReference, role: simulatedRole, platformSuperadmin: false, simulatedRole, simulationSessionId, module: request.module, submodule, action: request.action, decisionSource: "role_simulation" };
      }

      // Executive membership must be active in the canonical AAL2 context
      // before a legacy submodule grant can be considered.
      const executive = isExecutiveOrganizationRole(role);
      const dafOverview = role === "finance_director" && request.module === "finance" && submodule === "finance.overview"
        && request.action === "view" && !request.resource;
      if (executive) {
        // The exact DAF grant is checked below with the tenant UUID as its
        // scope ID. Here the canonical decision checks the base module.
        const canonical = await port.getCanonicalTenantDecision?.(organizationId, {...request, submodule: dafOverview ? null : submodule});
        if (canonical !== true) return deny("GRANT_DENIED", 403);
      }
      const scoped = (await port.getGrants(organizationId, userId)).filter((grant) => grantMatchesScope(grant, request, submodule));
      const active = scoped.filter((grant) => isActiveRecord(grant, now));
      if (active.some((grant) => normalize(grant.effect || "allow") === "deny")) return deny("EXPLICIT_DENY", 403);
      if (dafOverview && port.getFinanceOverviewDelegation) {
        const delegated = await port.getFinanceOverviewDelegation(organizationId);
        if (delegated === "deny") return deny("EXPLICIT_DENY", 403);
        if (delegated === "allow") {
          try { await audit("allow", "ALLOWED"); } catch { throw new OrganizationAuthorizationError("AUDIT_UNAVAILABLE", 503); }
          return { userId, organizationId, organizationReference, role, platformSuperadmin: false, module: request.module,
            submodule, action: request.action, decisionSource: "canonical_tenant" };
        }
      }
      if (request.authorizeMembershipRoles && role && request.allowedRoles?.includes(role)) {
        if (!executive) await requireLegacyModule(organizationId);
        try { await audit("allow", "ALLOWED"); } catch { throw new OrganizationAuthorizationError("AUDIT_UNAVAILABLE", 503); }
        return { userId, organizationId, organizationReference, role, platformSuperadmin: false, module: request.module, submodule, action: request.action, decisionSource: "membership_role" };
      }
      if (!active.some((grant) => normalize(grant.effect || "allow") === "allow")) {
        if (scoped.some((grant) => normalize(grant.status) === "suspended" || Boolean(grant.suspendedAt))) return deny("GRANT_SUSPENDED", 403);
        if (scoped.some((grant) => !isAfter(grant.endsAt, now))) return deny("GRANT_EXPIRED", 403);
        if ((role || externalGrantOnly) && request.module === "projects" && submodule === normalize("portefeuille projets")
          && request.action === "view" && request.resource?.type === "project"
          && await port.getCanonicalProjectRead?.(organizationId, request.resource.id)) {
          try { await audit("allow", "ALLOWED"); } catch { throw new OrganizationAuthorizationError("AUDIT_UNAVAILABLE", 503); }
          return { userId, organizationId, organizationReference, role, platformSuperadmin: false, module: request.module,
            submodule, action: request.action, decisionSource: "canonical_tenant" };
        }
        return deny("GRANT_DENIED", 403);
      }
      if (!executive) await requireLegacyModule(organizationId);
      try { await audit("allow", "ALLOWED"); } catch { throw new OrganizationAuthorizationError("AUDIT_UNAVAILABLE", 503); }
      return { userId, organizationId, organizationReference, role, platformSuperadmin: false, module: request.module, submodule, action: request.action, decisionSource: "grant" };
    } catch (error) {
      if (error instanceof OrganizationAuthorizationError) throw error;
      return deny("AUTHORIZATION_BACKEND_ERROR", 503);
    }
  };
}
