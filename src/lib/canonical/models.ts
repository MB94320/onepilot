export const CANONICAL_CLASSIFICATIONS = [
  "CANONICAL",
  "DERIVED",
  "LEGACY",
  "BRIDGE",
  "DELETE_CANDIDATE",
] as const;

export type CanonicalClassification =
  (typeof CANONICAL_CLASSIFICATIONS)[number];

export const EXTERNAL_ORGANIZATION_ROLES = [
  "prospect",
  "client",
  "supplier",
  "partner",
  "subcontractor",
  "provider",
] as const;

export type ExternalOrganizationRole =
  (typeof EXTERNAL_ORGANIZATION_ROLES)[number];

export const RESOURCE_PERMISSIONS = [
  "READ",
  "WRITE",
  "VALIDATE",
  "APPROVE",
  "SHARE",
] as const;

export type ResourcePermission = (typeof RESOURCE_PERMISSIONS)[number];
export type AccessEffect = "allow" | "deny";

export type CanonicalObjectDecision = Readonly<{
  concept:
    | "PROJECT"
    | "ACTION"
    | "TIME"
    | "COMPETENCY"
    | "THIRD_PARTY"
    | "CONTACT"
    | "FINANCIAL_OBJECTS";
  canonicalObject: string;
  classification: CanonicalClassification;
  legacyObjects: readonly string[];
}>;

export const CANONICAL_OBJECT_DECISIONS = [
  {
    concept: "PROJECT",
    canonicalObject: "project_projects",
    classification: "CANONICAL",
    legacyObjects: ["projects"],
  },
  {
    concept: "ACTION",
    canonicalObject: "project_actions",
    classification: "CANONICAL",
    legacyObjects: ["tasks", "project_tasks"],
  },
  {
    concept: "TIME",
    canonicalObject: "hr_time_activity_entries",
    classification: "CANONICAL",
    legacyObjects: ["project_time_entries"],
  },
  {
    concept: "COMPETENCY",
    canonicalObject: "hr_skill_catalog",
    classification: "CANONICAL",
    legacyObjects: ["hr_skills", "project_staffing_need_skills.skill_id"],
  },
  {
    concept: "THIRD_PARTY",
    canonicalObject: "external_organizations",
    classification: "CANONICAL",
    legacyObjects: ["clients", "project_clients", "fournisseurs", "companies"],
  },
  {
    concept: "CONTACT",
    canonicalObject: "contacts",
    classification: "CANONICAL",
    legacyObjects: ["clients.contact", "fournisseurs.contact", "offres.contact_client"],
  },
  {
    concept: "FINANCIAL_OBJECTS",
    canonicalObject: "project_financial_periods + invoices",
    classification: "CANONICAL",
    legacyObjects: ["project_financial_periods.invoice_*"],
  },
] as const satisfies readonly CanonicalObjectDecision[];

export type CompetencyGap = Readonly<{
  currentLevel: number;
  requiredLevel: number;
  targetLevel: number;
  gap: number;
  staffingReady: boolean;
}>;

function assertLevel(value: number, field: string): void {
  if (!Number.isInteger(value) || value < 0 || value > 4) {
    throw new RangeError(`${field} must be an integer between 0 and 4`);
  }
}

export function computeCompetencyGap(
  currentLevel: number,
  requiredLevel: number,
  targetLevel = requiredLevel,
): CompetencyGap {
  assertLevel(currentLevel, "currentLevel");
  assertLevel(requiredLevel, "requiredLevel");
  assertLevel(targetLevel, "targetLevel");

  return {
    currentLevel,
    requiredLevel,
    targetLevel,
    gap: Math.max(0, requiredLevel - currentLevel),
    staffingReady: currentLevel >= requiredLevel,
  };
}

export function normalizeExternalOrganizationRoles(
  roles: readonly string[],
): ExternalOrganizationRole[] {
  const normalized = roles.map((role) => role.trim().toLocaleLowerCase("en"));
  const invalid = normalized.find(
    (role) => !EXTERNAL_ORGANIZATION_ROLES.includes(
      role as ExternalOrganizationRole,
    ),
  );
  if (invalid) throw new TypeError(`Unsupported external organization role: ${invalid}`);
  return [...new Set(normalized)] as ExternalOrganizationRole[];
}

export type ResourceGrant = Readonly<{
  tenantId: string;
  resourceType: string;
  resourceId: string;
  permission: ResourcePermission;
  effect: AccessEffect;
  startsAt?: string | null;
  expiresAt?: string | null;
  suspendedAt?: string | null;
  revokedAt?: string | null;
}>;

export type ResourcePermissionRequest = Readonly<{
  tenantId: string;
  resourceType: string;
  resourceId: string;
  permission: ResourcePermission;
  now?: Date;
}>;

function isGrantActive(grant: ResourceGrant, now: Date): boolean {
  if (grant.suspendedAt || grant.revokedAt) return false;
  if (grant.startsAt && new Date(grant.startsAt).getTime() > now.getTime()) return false;
  return !grant.expiresAt || new Date(grant.expiresAt).getTime() > now.getTime();
}

export function evaluateResourcePermission(
  grants: readonly ResourceGrant[],
  request: ResourcePermissionRequest,
): boolean {
  const now = request.now ?? new Date();
  const matching = grants.filter((grant) =>
    grant.tenantId === request.tenantId
    && grant.resourceType === request.resourceType
    && grant.resourceId === request.resourceId
    && grant.permission === request.permission
    && isGrantActive(grant, now));

  if (matching.some((grant) => grant.effect === "deny")) return false;
  return matching.some((grant) => grant.effect === "allow");
}

export type ExternalInvitation = Readonly<{
  status: "pending" | "accepted" | "expired" | "revoked";
  expiresAt: string;
  acceptedByUserId?: string | null;
  revokedAt?: string | null;
}>;

export function isExternalInvitationActive(
  invitation: ExternalInvitation,
  userId: string,
  now = new Date(),
): boolean {
  return invitation.status === "accepted"
    && invitation.acceptedByUserId === userId
    && !invitation.revokedAt
    && new Date(invitation.expiresAt).getTime() > now.getTime();
}
