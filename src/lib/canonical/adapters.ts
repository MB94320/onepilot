import {
  normalizeExternalOrganizationRoles,
  type ExternalOrganizationRole,
} from "./models.ts";

export const LEGACY_EXTERNAL_ORGANIZATION_SOURCES = [
  "clients",
  "project_clients",
  "fournisseurs",
  "prospects",
  "companies",
] as const;

export type LegacyExternalOrganizationSource =
  (typeof LEGACY_EXTERNAL_ORGANIZATION_SOURCES)[number];

export type LegacyExternalOrganization = Readonly<{
  source: LegacyExternalOrganizationSource;
  legacyId: string;
  organizationId: string;
  name: string;
  legalName?: string | null;
  registrationIdentifier?: string | null;
  vatNumber?: string | null;
  address?: string | null;
  postalCode?: string | null;
  city?: string | null;
  countryCode?: string | null;
  email?: string | null;
  phone?: string | null;
  contactName?: string | null;
  contactRole?: string | null;
  linkedClientId?: string | null;
  qualifiedRoles?: readonly ExternalOrganizationRole[];
}>;

export type CanonicalExternalOrganizationDraft = Readonly<{
  adapterKey: string;
  organizationId: string;
  legalName: string;
  tradeName: string | null;
  roles: readonly ExternalOrganizationRole[];
  sourceLinks: readonly Readonly<{
    legacyTable: LegacyExternalOrganizationSource;
    legacyId: string;
  }>[];
  reviewRequired: boolean;
  reviewReason: string | null;
}>;

export type CanonicalContactDraft = Readonly<{
  adapterKey: string;
  organizationId: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  externalOrganizationAdapterKey: string;
  source: Readonly<{
    legacyTable: LegacyExternalOrganizationSource;
    legacyId: string;
  }>;
}>;

export type ExternalOrganizationBackfillPlan = Readonly<{
  organizations: readonly CanonicalExternalOrganizationDraft[];
  contacts: readonly CanonicalContactDraft[];
  excluded: readonly Readonly<{
    source: LegacyExternalOrganizationSource;
    legacyId: string;
    reason: string;
  }>[];
}>;

function clean(value?: string | null): string {
  return value?.trim().replace(/\s+/g, " ") ?? "";
}

function normalized(value?: string | null): string {
  return clean(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr-FR");
}

function rolesForSource(
  source: LegacyExternalOrganizationSource,
  qualifiedRoles: readonly ExternalOrganizationRole[] | undefined,
): ExternalOrganizationRole[] {
  if (qualifiedRoles?.length) {
    return normalizeExternalOrganizationRoles(qualifiedRoles);
  }
  if (source === "clients" || source === "project_clients") return ["client"];
  if (source === "fournisseurs") return ["supplier"];
  if (source === "prospects") return ["prospect"];
  return [];
}

function reliableIdentityKey(row: LegacyExternalOrganization): string | null {
  const registration = normalized(row.registrationIdentifier);
  if (registration) return `registration:${row.organizationId}:${registration}`;
  const vat = normalized(row.vatNumber);
  if (vat) return `vat:${row.organizationId}:${vat}`;
  const name = normalized(row.legalName || row.name);
  const postalCode = normalized(row.postalCode);
  const city = normalized(row.city);
  const address = normalized(row.address);
  if (name && (postalCode || city) && address) {
    return `address:${row.organizationId}:${name}:${address}:${postalCode}:${city}`;
  }
  return null;
}

function sourceIdentityKey(row: LegacyExternalOrganization): string {
  return `source:${row.organizationId}:${row.source}:${row.legacyId}`;
}

export function buildExternalOrganizationBackfillPlan(
  rows: readonly LegacyExternalOrganization[],
): ExternalOrganizationBackfillPlan {
  const organizations = new Map<string, CanonicalExternalOrganizationDraft>();
  const legacyClientKeys = new Map<string, string>();
  const contacts: CanonicalContactDraft[] = [];
  const excluded: Array<{
    source: LegacyExternalOrganizationSource;
    legacyId: string;
    reason: string;
  }> = [];

  for (const row of rows) {
    const legalName = clean(row.legalName || row.name);
    if (!row.organizationId || !row.legacyId || !legalName) {
      excluded.push({
        source: row.source,
        legacyId: row.legacyId,
        reason: "Identité tenant, source ou raison sociale manquante.",
      });
      continue;
    }

    const roles = rolesForSource(row.source, row.qualifiedRoles);
    if (row.source === "companies" && roles.length === 0) {
      excluded.push({
        source: row.source,
        legacyId: row.legacyId,
        reason: "Le rôle externe de companies doit être qualifié manuellement.",
      });
      continue;
    }

    let adapterKey = reliableIdentityKey(row) ?? sourceIdentityKey(row);
    if (row.source === "prospects" && row.linkedClientId) {
      adapterKey = legacyClientKeys.get(
        `${row.organizationId}:${row.linkedClientId}`,
      ) ?? adapterKey;
    }

    const reliableKey = reliableIdentityKey(row);
    const previous = organizations.get(adapterKey);
    const sourceLink = { legacyTable: row.source, legacyId: row.legacyId } as const;
    const reviewRequired = !reliableKey && !(row.source === "prospects" && row.linkedClientId);
    const reviewReason = reviewRequired
      ? "Aucune clé légale ou adresse suffisamment discriminante : pas de fusion automatique sur le nom."
      : null;

    organizations.set(adapterKey, {
      adapterKey,
      organizationId: row.organizationId,
      legalName: previous?.legalName ?? legalName,
      tradeName: previous?.tradeName ?? (clean(row.name) || null),
      roles: normalizeExternalOrganizationRoles([
        ...(previous?.roles ?? []),
        ...roles,
      ]),
      sourceLinks: [...(previous?.sourceLinks ?? []), sourceLink],
      reviewRequired: previous?.reviewRequired === true || reviewRequired,
      reviewReason: previous?.reviewReason ?? reviewReason,
    });

    if (row.source === "clients") {
      legacyClientKeys.set(`${row.organizationId}:${row.legacyId}`, adapterKey);
    }

    const displayName = clean(row.contactName);
    const email = clean(row.email).toLocaleLowerCase("en-US") || null;
    if (displayName || email) {
      contacts.push({
        adapterKey: `contact:${row.organizationId}:${row.source}:${row.legacyId}`,
        organizationId: row.organizationId,
        displayName: displayName || email || "Contact à qualifier",
        email,
        phone: clean(row.phone) || null,
        jobTitle: clean(row.contactRole) || null,
        externalOrganizationAdapterKey: adapterKey,
        source: sourceLink,
      });
    }
  }

  return {
    organizations: [...organizations.values()],
    contacts,
    excluded,
  };
}

export type LegacyProject = Readonly<{
  id: string;
  organizationId: string;
  canonicalProjectId?: string | null;
  name: string;
}>;

export type CanonicalProjectCandidate = Readonly<{
  id: string;
  organizationId: string;
  legacyProjectId?: string | null;
  sourceId?: string | null;
  name: string;
}>;

export type ProjectResolution = Readonly<{
  status: "verified" | "candidate" | "unmapped";
  canonicalProjectId: string | null;
  reason: string;
}>;

export function resolveCanonicalProject(
  legacy: LegacyProject,
  candidates: readonly CanonicalProjectCandidate[],
): ProjectResolution {
  const sameTenant = candidates.filter(
    (candidate) => candidate.organizationId === legacy.organizationId,
  );
  if (legacy.canonicalProjectId) {
    const direct = sameTenant.find(
      (candidate) => candidate.id === legacy.canonicalProjectId,
    );
    return direct
      ? {
          status: "verified",
          canonicalProjectId: direct.id,
          reason: "Bridge projects.canonical_project_id vérifié dans le même tenant.",
        }
      : {
          status: "unmapped",
          canonicalProjectId: null,
          reason: "Le bridge explicite ne résout aucun project_projects du même tenant.",
        };
  }

  const exact = sameTenant.filter(
    (candidate) =>
      candidate.legacyProjectId === legacy.id || candidate.sourceId === legacy.id,
  );
  if (exact.length === 1) {
    return {
      status: "candidate",
      canonicalProjectId: exact[0].id,
      reason: "Lien source exact à vérifier avant marquage verified.",
    };
  }
  return {
    status: "unmapped",
    canonicalProjectId: null,
    reason: exact.length > 1
      ? "Plusieurs candidats exacts : revue manuelle obligatoire."
      : "Aucun lien source exact ; le nom seul n'est jamais une preuve.",
  };
}

export const ACTION_ORIGINS = [
  "project",
  "risk",
  "audit",
  "audit_response",
  "nonconformity",
  "capa",
  "quality",
  "commerce",
  "presale",
  "meeting",
  "copil",
  "continuous_improvement",
  "competency_gap",
] as const;

export type ActionOrigin = (typeof ACTION_ORIGINS)[number];
export type ActionPriority = "low" | "medium" | "high" | "critical";
export type ActionStatus = "open" | "in_progress" | "blocked" | "completed" | "cancelled";

export type CanonicalAction = Readonly<{
  id: string;
  organizationId: string;
  title: string;
  origin: ActionOrigin;
  sourceEntityId: string;
  sourceHref?: string | null;
  projectId?: string | null;
  ownerEmployeeId?: string | null;
  priority: ActionPriority;
  status: ActionStatus;
  progressPercent: number;
  dueDate?: string | null;
  evidenceUrl?: string | null;
  effectivenessStatus?: "not_required" | "pending" | "effective" | "ineffective";
}>;

export function normalizeActionOrigin(value: string): ActionOrigin {
  const normalizedOrigin = value.trim().toLocaleLowerCase("en-US");
  if (!ACTION_ORIGINS.includes(normalizedOrigin as ActionOrigin)) {
    throw new TypeError(`Unsupported action origin: ${normalizedOrigin}`);
  }
  return normalizedOrigin as ActionOrigin;
}

export function validateCanonicalAction(action: CanonicalAction): CanonicalAction {
  if (!action.organizationId || !action.id || !action.sourceEntityId) {
    throw new TypeError("Action, tenant and source identifiers are required.");
  }
  if (!action.title.trim()) throw new TypeError("Action title is required.");
  if (!Number.isInteger(action.progressPercent)
      || action.progressPercent < 0
      || action.progressPercent > 100) {
    throw new RangeError("Action progress must be an integer between 0 and 100.");
  }
  normalizeActionOrigin(action.origin);
  const evidenceRequired = [
    "risk",
    "audit",
    "audit_response",
    "nonconformity",
    "capa",
  ].includes(action.origin);
  if (action.status === "completed" && evidenceRequired && !action.evidenceUrl) {
    throw new TypeError("A quality or risk action cannot close without evidence.");
  }
  if (action.status === "completed" && action.progressPercent !== 100) {
    throw new TypeError("A completed action must have 100 percent progress.");
  }
  return action;
}

export type CanonicalTimeEntry = Readonly<{
  id: string;
  organizationId: string;
  employeeId: string;
  activityDate: string;
  durationHours: number;
  status: "draft" | "submitted" | "approved" | "rejected";
  canonicalProjectId?: string | null;
  canonicalTaskId?: string | null;
  staffingAssignmentId?: string | null;
  description?: string | null;
}>;

export type ProjectTimeProjection = Readonly<{
  sourceHrTimeEntryId: string;
  organizationId: string;
  employeeId: string;
  projectId: string;
  taskId: string | null;
  assignmentId: string | null;
  entryDate: string;
  hours: number;
  status: "draft" | "submitted" | "approved" | "rejected";
  description: string | null;
}>;

export function projectTimeProjection(
  entry: CanonicalTimeEntry,
): ProjectTimeProjection | null {
  if (!entry.canonicalProjectId) return null;
  if (!Number.isFinite(entry.durationHours) || entry.durationHours <= 0 || entry.durationHours > 24) {
    throw new RangeError("Time duration must be greater than 0 and at most 24 hours.");
  }
  return {
    sourceHrTimeEntryId: entry.id,
    organizationId: entry.organizationId,
    employeeId: entry.employeeId,
    projectId: entry.canonicalProjectId,
    taskId: entry.canonicalTaskId ?? null,
    assignmentId: entry.staffingAssignmentId ?? null,
    entryDate: entry.activityDate,
    hours: entry.durationHours,
    status: entry.status,
    description: entry.description ?? null,
  };
}

export const COMPETENCY_ACTION_TYPES = [
  "tutoring",
  "coaching",
  "support",
  "work_situation",
  "documentation",
  "awareness",
  "external_training",
  "other",
] as const;

export type CompetencyActionType = (typeof COMPETENCY_ACTION_TYPES)[number];

export function assertCompetencyActionType(value: string): CompetencyActionType {
  if (!COMPETENCY_ACTION_TYPES.includes(value as CompetencyActionType)) {
    throw new TypeError(`Unsupported competency action type: ${value}`);
  }
  return value as CompetencyActionType;
}

export type CanonicalProfileFoundation = Readonly<{
  avatarUrl: string | null;
  identity: Readonly<{
    displayName: string;
    jobTitle: string | null;
    profession: string | null;
    team: string | null;
    managerName: string | null;
  }>;
  contact: Readonly<{
    phone: string | null;
    location: string | null;
  }>;
  preferences: Readonly<{
    locale: string;
    timezone: string;
    theme: "light" | "dark" | "system";
    notificationsEnabled: boolean;
  }>;
  organizationRoles: readonly Readonly<{
    organizationId: string;
    organizationName: string;
    role: string;
  }>[];
}>;

export type CanonicalDocumentMetadata = Readonly<{
  id: string;
  organizationId: string;
  title: string;
  ownerId: string;
  version: number;
  source: "uploaded" | "generated" | "external" | "scan";
  status: "draft" | "review" | "approved" | "archived";
  resourceLinks: readonly Readonly<{
    module: "commerce" | "projects" | "quality" | "finance" | "pilotage";
    resourceType: string;
    resourceId: string;
  }>[];
}>;

export const PILOTAGE_CANONICAL_SOURCES = {
  projects: "project_projects",
  resources: "hr_employees",
  commerce: "external_organizations",
  quality: "project_risks",
  finance: "finance_billing_items",
  actions: "project_actions",
} as const;

export type FinanceBillableSource = Readonly<{
  organizationId: string;
  projectId: string;
  sourceType: "time" | "deliverable" | "milestone" | "expense" | "manual";
  sourceId: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
}>;
