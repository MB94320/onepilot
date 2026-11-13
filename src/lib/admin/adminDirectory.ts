export type AdminMembershipRow = {
  id?: string;
  user_id?: string;
  organization_id?: string;
  organization_name?: string | null;
  name?: string | null;
  full_name?: string | null;
  email?: string | null;
  role?: string | null;
  status?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  profile_available?: boolean;
  access_type?: string | null;
  module_keys?: string[] | null;
  entitlement_keys?: string[] | null;
  scope_keys?: string[] | null;
  starts_at?: string | null;
  ends_at?: string | null;
  suspended_at?: string | null;
  revoked_at?: string | null;
};

export type AdminAccessRow = {
  id?: string;
  user_id?: string | null;
  external_email?: string | null;
  employee_id?: string | null;
  module_key?: string | null;
  submodule_keys?: string[] | null;
  action_keys?: string[] | null;
  access_level?: string | null;
  status?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  suspended_at?: string | null;
  organization_id?: string | null;
  can_export?: boolean | null;
  can_share?: boolean | null;
  access_type?: string | null;
  updated_at?: string | null;
  employee_name?: string | null;
  employee_number?: string | null;
  employee_user_id?: string | null;
  employee_status?: string | null;
  employee_email?: string | null;

  archived_at?: unknown;
  source_type?: "membership" | "grant";
  role?: string | null;
  module_keys?: string[] | null;
};

export type AdminResourceRow = {
  id: string;
  organization_id: string;
  user_id?: string | null;
  employee_number?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  preferred_name?: string | null;
  professional_email?: string | null;
  personal_email?: string | null;
  employment_status?: string | null;
  is_active?: boolean | null;
};

export type AdminInvitationRow = {
  id: string;
  organization_id: string;
  email: string;
  status: string;
  resource_id?: string | null;
  access_record_id?: string | null;
  invited_user_id?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  expires_at?: string | null;
  revoked_at?: string | null;
};

export type AdminEntityKind =
  | "RESOURCE_ONLY"
  | "INVITATION_ONLY"
  | "CANONICAL_ACCOUNT"
  | "EXPLICIT_ACCESS_GRANT"
  | "ORPHAN_ACCESS";

export type AdminIdentityStatus =
  | "ACCOUNT_LINKED"
  | "RESOURCE_WITHOUT_ACCOUNT"
  | "ACCOUNT_WITHOUT_RESOURCE"
  | "INVITATION_PENDING"
  | "IDENTITY_AMBIGUOUS"
  | "IDENTITY_CONFLICT";

export const ADMIN_IDENTITY_STATUS_LABELS: Record<AdminIdentityStatus, string> = {
  ACCOUNT_LINKED: "Compte et ressource rattachés",
  RESOURCE_WITHOUT_ACCOUNT: "Ressource sans compte",
  ACCOUNT_WITHOUT_RESOURCE: "Compte sans ressource rattachée",
  INVITATION_PENDING: "Invitation en attente",
  IDENTITY_AMBIGUOUS: "Correspondance d’identité ambiguë",
  IDENTITY_CONFLICT: "Conflit d’identité à résoudre",
};

export function adminEntityStatusLabel(
  row: Pick<
    AdminUserRow,
    "entity_kind" | "account_status" | "invitation_status" | "identity_status"
  >,
) {
  if (row.invitation_status === "Invitation en attente")
    return "Invitation en attente";
  if (
    ["suspended", "suspendu", "inactive", "inactif"].includes(
      row.account_status.toLocaleLowerCase("fr"),
    )
  )
    return "Compte suspendu";
  if (row.identity_status)
    return ADMIN_IDENTITY_STATUS_LABELS[row.identity_status];
  return row.entity_kind === "EXPLICIT_ACCESS_GRANT"
    ? "Accès explicite actif"
    : "Compte actif";
}

export type AdminAccessClassification =
  | "CANONICAL_ACCOUNT_ACCESS"
  | "MEMBERSHIP_ACCESS"
  | "EXPLICIT_GRANT_ACCESS"
  | "EXTERNAL_ACCESS"
  | "EMPLOYEE_LINKED_UNAUTHENTICATED_ACCESS"
  | "ORPHAN_ACCESS";

export function classifyAdminAccess(
  row: AdminAccessRow,
): AdminAccessClassification {
  if (row.user_id) return "EXPLICIT_GRANT_ACCESS";
  if (row.external_email) return "EXTERNAL_ACCESS";
  if (row.employee_id && !row.employee_user_id)
    return "EMPLOYEE_LINKED_UNAUTHENTICATED_ACCESS";
  if (row.employee_id && row.employee_user_id) return "EXPLICIT_GRANT_ACCESS";
  return "ORPHAN_ACCESS";
}

export function isUnlinkedAdminAccess(row: AdminAccessRow) {
  const classification = classifyAdminAccess(row);
  return (
    classification === "EMPLOYEE_LINKED_UNAUTHENTICATED_ACCESS" ||
    classification === "ORPHAN_ACCESS"
  );
}

export type AdminUserRow = AdminMembershipRow & {
  id: string;
  organization: string;
  account_status: string;
  user_type: string;
  audience: string;
  modules: string;
  scopes: string;
  entitlements: string;
  access_type: string;
  invitation_status: string;
  mfa_status: string;
  subscription_plan: string;
  subscription_status: string;
  last_activity: string | null;
  active_sessions: string;
  access_source: "membership" | "access_record";
  access_classification: AdminAccessClassification;
  entity_kind: AdminEntityKind;
  identity_status: AdminIdentityStatus;
  identity_link_status: "LINKED" | "UNLINKED";
  access_record_id?: string | null;
  resource_id?: string | null;
  invitation_id?: string | null;
  auth_created_at?: string | null;
  last_sign_in_at?: string | null;
  email_status?: string;
  aal_status?: string;
};

export type AdminDirectoryFilters = {
  search: string;
  user?: string;
  organization: string;
  role: string;
  accountStatus: string;
  mfaStatus: string;
  invitationStatus: string;
  subscriptionStatus: string;
  accessType: string;
  userType: string;
};

const unavailable = "Non disponible";
export const ROLE_SIMULATION_CHANGE_EVENT = "onepilot:role-simulation-change";

export function isActiveAccess(row: AdminAccessRow, now = Date.now()) {
  return (
    !row.archived_at &&
    !row.suspended_at &&
    (!row.status || row.status === "active") &&
    (!row.starts_at || Date.parse(row.starts_at) <= now) &&
    (!row.ends_at || Date.parse(row.ends_at) > now)
  );
}

export function buildAdminUsers(
  memberships: readonly AdminMembershipRow[],
  accesses: readonly AdminAccessRow[],
  organizationName: string,
  now = Date.now(),
  resources: readonly AdminResourceRow[] = [],
  invitations: readonly AdminInvitationRow[] = [],
): AdminUserRow[] {
  const pendingInvitations = invitations.filter(
    (invitation) =>
      ["pending", "sent"].includes(invitation.status) &&
      !invitation.revoked_at &&
      (!invitation.expires_at || Date.parse(invitation.expires_at) > now),
  );
  const invitationFor = (
    resourceId?: string | null,
    accessId?: string | null,
    email?: string | null,
  ) =>
    pendingInvitations.find(
      (invitation) =>
        Boolean(resourceId && invitation.resource_id === resourceId) ||
        Boolean(accessId && invitation.access_record_id === accessId) ||
        Boolean(
          email &&
            invitation.email.toLocaleLowerCase("fr") ===
              email.toLocaleLowerCase("fr"),
        ),
    );
  const matchedAccessIds = new Set<string>();
  const membershipUsers: AdminUserRow[] = memberships.map((membership) => {
    const id = String(membership.id || membership.user_id || "");
    const membershipUserId = membership.user_id || membership.id;
    const email = membership.email?.trim().toLocaleLowerCase("fr") || "";
    const grants = accesses.filter(
      (access) =>
        isActiveAccess(access, now) &&
        (access.user_id === membershipUserId ||
          Boolean(
            email && access.external_email?.toLocaleLowerCase("fr") === email,
          )),
    );
    grants.forEach((grant) => {
      if (grant.id) matchedAccessIds.add(grant.id);
    });
    const modules = [
      ...new Set([
        ...(membership.module_keys || []),
        ...(grants
          .map((grant) => grant.module_key)
          .filter(Boolean) as string[]),
      ]),
    ];
    const scopes = [
      ...new Set([
        ...(membership.scope_keys || []),
        ...grants.flatMap((grant) => grant.submodule_keys || []),
      ]),
    ];
    const actions = [
      ...new Set([
        ...(membership.entitlement_keys || []),
        ...grants.flatMap((grant) => grant.action_keys || []),
      ]),
    ];
    const external = grants.some(
      (grant) => Boolean(grant.external_email) && !grant.employee_id,
    );
    const internal = grants.some((grant) =>
      Boolean(grant.employee_id || grant.user_id),
    );

    return {
      ...membership,
      id,
      organization: membership.organization_name || organizationName,
      account_status: membership.status || "Non renseigné",
      user_type: external
        ? "Utilisateur externe"
        : internal
          ? "Utilisateur interne"
          : "Non renseigné",
      audience: external ? "Externe" : internal ? "Interne" : "Non renseigné",
      modules: modules.join(", ") || "Aucun accès explicite",
      scopes: scopes.join(", ") || "Aucun scope explicite",
      entitlements: actions.join(", ") || "Aucun entitlement explicite",
      access_type:
        membership.access_type ||
        (grants.length ? "Accès explicite" : "Rôle organisation"),
      invitation_status: unavailable,
      mfa_status: unavailable,
      subscription_plan: unavailable,
      subscription_status: unavailable,
      last_activity: membership.updated_at || membership.created_at || null,
      active_sessions: unavailable,
      access_source: "membership",
      access_classification: grants.length
        ? "CANONICAL_ACCOUNT_ACCESS"
        : "MEMBERSHIP_ACCESS",
      entity_kind: "CANONICAL_ACCOUNT",
      identity_status: resources.some((resource) => resource.user_id === membershipUserId)
        ? "ACCOUNT_LINKED"
        : "ACCOUNT_WITHOUT_RESOURCE",
      identity_link_status: "LINKED",
      resource_id:
        resources.find((resource) => resource.user_id === membershipUserId)
          ?.id || null,
    };
  });

  const unlinkedAccessGroups = new Map<string, AdminAccessRow[]>();
  for (const access of accesses.filter(
    (candidate) => Boolean(candidate.id) && !matchedAccessIds.has(String(candidate.id)),
  )) {
    const key = access.employee_id
      ? `resource:${access.employee_id}`
      : access.external_email
        ? `email:${access.external_email.trim().toLocaleLowerCase("fr")}`
        : access.user_id
          ? `user:${access.user_id}`
          : `access:${access.id}`;
    unlinkedAccessGroups.set(key, [...(unlinkedAccessGroups.get(key) || []), access]);
  }

  const unlinkedAccesses: AdminUserRow[] = [...unlinkedAccessGroups.values()]
    .map((group) => {
      const access = group[0];
      const classifications = group.map(classifyAdminAccess);
      const classification = classifications.includes("EMPLOYEE_LINKED_UNAUTHENTICATED_ACCESS")
        ? "EMPLOYEE_LINKED_UNAUTHENTICATED_ACCESS"
        : classifications.includes("EXTERNAL_ACCESS")
          ? "EXTERNAL_ACCESS"
          : classifications[0];
      const linked = classification === "EXPLICIT_GRANT_ACCESS";
      const identity =
        access.employee_name ||
        access.external_email ||
        "Accès non rattaché à un compte";
      const invitation = invitationFor(
        access.employee_id,
        access.id,
        access.external_email,
      );
      const modules = [...new Set(group.map((candidate) => candidate.module_key).filter(Boolean) as string[])];
      const scopes = [...new Set(group.flatMap((candidate) => candidate.submodule_keys || []))];
      const entitlements = [...new Set(group.flatMap((candidate) => candidate.action_keys || []))];
      const lastActivity = group
        .map((candidate) => candidate.updated_at)
        .filter((value): value is string => Boolean(value))
        .sort((left, right) => Date.parse(right) - Date.parse(left))[0] || null;
      return {
        id: access.employee_id ? `resource-access-${access.employee_id}` : `access-${access.id}`,
        user_id: access.user_id || undefined,
        organization_id: access.organization_id || undefined,
        organization: organizationName,
        name: identity,
        full_name: identity,
        email: access.external_email || null,
        role: null,
        status: access.status || "Non renseigné",
        account_status: linked
          ? access.status || "Actif"
          : "Accès non rattaché",
        user_type: classification === "EXTERNAL_ACCESS"
          ? "Accès externe sans compte"
          : classification === "EMPLOYEE_LINKED_UNAUTHENTICATED_ACCESS"
            ? "Ressource liée mais sans compte authentifié"
            : "Identité à rattacher",
        audience: classification === "EXTERNAL_ACCESS" ? "Externe" : "Interne",
        modules: modules.join(", ") || "Aucun module renseigné",
        scopes: scopes.join(", ") || "Aucun scope explicite",
        entitlements: entitlements.join(", ") || "Aucun entitlement explicite",
        access_type: access.access_type || "Accès explicite",
        invitation_status: invitation
          ? "Invitation en attente"
          : "Aucune invitation active",
        mfa_status: unavailable,
        subscription_plan: unavailable,
        subscription_status: unavailable,
        last_activity: lastActivity,
        active_sessions: unavailable,
        access_source: "access_record",
        access_classification: classification,
        entity_kind: linked ? "EXPLICIT_ACCESS_GRANT" : "ORPHAN_ACCESS",
        identity_status: invitation
          ? "INVITATION_PENDING"
          : linked
            ? "ACCOUNT_WITHOUT_RESOURCE"
            : access.employee_id
              ? "RESOURCE_WITHOUT_ACCOUNT"
              : "IDENTITY_CONFLICT",
        identity_link_status: linked ? "LINKED" : "UNLINKED",
        access_record_id: access.id || null,
        resource_id: access.employee_id || null,
        invitation_id: invitation?.id || null,
        profile_available: false,
      };
    });

  const accessResourceIds = new Set(
    accesses.map((access) => access.employee_id).filter(Boolean),
  );
  const resourceOnlyUsers: AdminUserRow[] = resources
    .filter(
      (resource) => !resource.user_id && !accessResourceIds.has(resource.id),
    )
    .map((resource) => {
      const identity =
        resource.preferred_name ||
        [resource.first_name, resource.last_name].filter(Boolean).join(" ") ||
        resource.employee_number ||
        "Ressource métier";
      const resourceEmail =
        resource.professional_email || resource.personal_email || null;
      const invitation = invitationFor(resource.id, null, resourceEmail);
      return {
        id: `resource-${resource.id}`,
        organization_id: resource.organization_id,
        organization: organizationName,
        name: identity,
        full_name: identity,
        email: resourceEmail,
        role: null,
        status:
          resource.employment_status ||
          (resource.is_active === false ? "inactive" : "active"),
        account_status: invitation
          ? "Provisionnement en cours"
          : "Ressource uniquement",
        user_type: "Ressource métier sans compte",
        audience: "Interne",
        modules: "Aucun accès de compte",
        scopes: "Aucun scope de compte",
        entitlements: "Aucun entitlement de compte",
        access_type: "Ressource uniquement",
        invitation_status: invitation
          ? "Invitation en attente"
          : "Aucune invitation active",
        mfa_status: unavailable,
        subscription_plan: unavailable,
        subscription_status: unavailable,
        last_activity: null,
        active_sessions: unavailable,
        access_source: "access_record",
        access_classification: "ORPHAN_ACCESS",
        entity_kind: "RESOURCE_ONLY",
        identity_status: invitation
          ? "INVITATION_PENDING"
          : "RESOURCE_WITHOUT_ACCOUNT",
        identity_link_status: "UNLINKED",
        access_record_id: null,
        resource_id: resource.id,
        invitation_id: invitation?.id || null,
        profile_available: false,
      };
    });

  const representedInvitationIds = new Set(
    [...unlinkedAccesses, ...resourceOnlyUsers]
      .map((row) => row.invitation_id)
      .filter(Boolean) as string[],
  );
  const representedEmails = new Set(
    [
      ...memberships.map((row) => row.email),
      ...accesses.map((row) => row.external_email || row.employee_email),
      ...resources.map(
        (row) => row.professional_email || row.personal_email,
      ),
    ]
      .filter(Boolean)
      .map((email) => String(email).trim().toLocaleLowerCase("fr")),
  );
  const invitationOnlyUsers: AdminUserRow[] = pendingInvitations
    .filter(
      (invitation) =>
        !representedInvitationIds.has(invitation.id) &&
        !representedEmails.has(
          invitation.email.trim().toLocaleLowerCase("fr"),
        ),
    )
    .map((invitation) => ({
      id: `invitation-${invitation.id}`,
      organization_id: invitation.organization_id,
      organization: organizationName,
      name: invitation.email,
      full_name: invitation.email,
      email: invitation.email,
      role: null,
      status: invitation.status,
      created_at: invitation.created_at || null,
      updated_at: invitation.updated_at || null,
      account_status: "Invitation en attente",
      user_type: "Invitation sans compte activé",
      audience: "Interne",
      modules: "Droits préparés dans l’invitation",
      scopes: "Droits préparés dans l’invitation",
      entitlements: "Droits préparés dans l’invitation",
      access_type: "Invitation",
      invitation_status: "Invitation en attente",
      mfa_status: unavailable,
      subscription_plan: unavailable,
      subscription_status: unavailable,
      last_activity: invitation.updated_at || invitation.created_at || null,
      active_sessions: unavailable,
      access_source: "access_record",
      access_classification: "ORPHAN_ACCESS",
      entity_kind: "INVITATION_ONLY",
      identity_status: "INVITATION_PENDING",
      identity_link_status: "UNLINKED",
      access_record_id: invitation.access_record_id || null,
      resource_id: invitation.resource_id || null,
      invitation_id: invitation.id,
      profile_available: false,
    }));

  const directory = [
    ...membershipUsers,
    ...unlinkedAccesses,
    ...resourceOnlyUsers,
    ...invitationOnlyUsers,
  ];

  const ambiguousNames = new Set(
    directory
      .filter(
        (row) =>
          row.identity_link_status === "UNLINKED" &&
          !row.email &&
          Boolean(row.name || row.full_name),
      )
      .map((row) =>
        String(row.name || row.full_name)
          .trim()
          .toLocaleLowerCase("fr"),
      )
      .filter(
        (name, index, names) =>
          Boolean(name) && names.indexOf(name) !== index,
      ),
  );

  return directory.map((row) => {
    const normalizedName = String(row.name || row.full_name || "")
      .trim()
      .toLocaleLowerCase("fr");
    if (
      row.identity_link_status !== "UNLINKED" ||
      row.email ||
      !ambiguousNames.has(normalizedName)
    ) {
      return row;
    }
    return {
      ...row,
      account_status: "Identité ambiguë",
      user_type: "Plusieurs ressources homonymes à distinguer",
      identity_status: "IDENTITY_AMBIGUOUS" as const,
    };
  });
}

export function filterAdminUsers(
  rows: readonly AdminUserRow[],
  filters: AdminDirectoryFilters,
) {
  const needle = filters.search.trim().toLocaleLowerCase("fr");
  return rows.filter((row) => {
    const haystack = [
      row.name,
      row.full_name,
      row.email,
      row.organization,
      row.role,
      row.modules,
      row.scopes,
      row.entitlements,
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase("fr");
    return (
      (!needle || haystack.includes(needle)) &&
      (!filters.user ||
        String(row.name || row.full_name || row.email || "") === filters.user) &&
      (!filters.organization || row.organization === filters.organization) &&
      (!filters.role || row.role === filters.role) &&
      (!filters.accountStatus ||
        adminEntityStatusLabel(row) === filters.accountStatus) &&
      (!filters.mfaStatus || row.mfa_status === filters.mfaStatus) &&
      (!filters.invitationStatus ||
        row.invitation_status === filters.invitationStatus) &&
      (!filters.subscriptionStatus ||
        row.subscription_status === filters.subscriptionStatus) &&
      (!filters.accessType || row.access_type === filters.accessType) &&
      (!filters.userType || row.audience === filters.userType)
    );
  });
}

export function countBy<T>(rows: readonly T[], value: (row: T) => string) {
  const counts = new Map<string, number>();
  rows.forEach((row) => {
    const key = value(row) || "Non renseigné";
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

export function buildAdminSignals(
  users: readonly AdminUserRow[],
  accesses: readonly AdminAccessRow[],
  now = Date.now(),
) {
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  const expiring = accesses.filter(
    (access) =>
      isActiveAccess(access, now) &&
      access.ends_at &&
      Date.parse(access.ends_at) <= now + thirtyDays,
  ).length;
  return {
    incompleteProfiles: users.filter(
      (user) => !user.profile_available || !user.email,
    ).length,
    suspendedUsers: users.filter((user) =>
      ["suspended", "suspendu"].includes(
        user.account_status.toLocaleLowerCase("fr"),
      ),
    ).length,
    externalWithoutExpiry: accesses.filter(
      (access) =>
        isActiveAccess(access, now) &&
        Boolean(access.external_email) &&
        !access.ends_at,
    ).length,
    expiringAccesses: expiring,
    mfaKnown: users.filter((user) => !user.mfa_status.toLowerCase().includes("indisponible")).length,
    mfaUnknown: users.filter((user) => user.mfa_status.toLowerCase().includes("indisponible")).length,
    mfaActive: users.filter((user) => user.mfa_status.startsWith("MFA actif")).length,
    mfaCoverageAvailable: users.some(
      (user) => !user.mfa_status.toLowerCase().includes("indisponible"),
    ),
    subscriptionDataAvailable: users.some(
      (user) => user.subscription_status !== unavailable,
    ),
    invitationDataAvailable: users.some(
      (user) => user.invitation_status !== unavailable,
    ),
    unlinkedAccesses: accesses.filter(isUnlinkedAdminAccess).length,
  };
}

export const ROLE_SIMULATION_PERSONAS = [
  {
    id: "founder_superadmin",
    label: "Founder / Superadmin (vue réelle)",
    family: "Administration",
    domain: "Plateforme",
    canonicalRole: "owner",
    realView: true,
  },
  {
    id: "company_admin",
    label: "Administrateur entreprise",
    family: "Administration",
    domain: "Plateforme",
    canonicalRole: "admin",
  },
  {
    id: "ceo",
    label: "DG / Direction générale",
    family: "Direction",
    domain: "Pilotage",
    canonicalRole: "direction",
  },
  {
    id: "sales_director",
    label: "Directeur commercial",
    family: "Direction",
    domain: "Commerce",
    canonicalRole: "direction",
  },
  {
    id: "sales",
    label: "Commercial",
    family: "Opérations",
    domain: "Commerce",
    canonicalRole: "member",
  },
  {
    id: "quality_director",
    label: "Directeur Qualité",
    family: "Direction",
    domain: "Qualité",
    canonicalRole: "direction",
  },
  {
    id: "quality_specialist",
    label: "Qualiticien",
    family: "Opérations",
    domain: "Qualité",
    canonicalRole: "member",
  },
  {
    id: "cfo",
    label: "DAF",
    family: "Direction",
    domain: "Finance",
    canonicalRole: "direction",
  },
  {
    id: "controller",
    label: "Contrôleur de gestion",
    family: "Opérations",
    domain: "Finance",
    canonicalRole: "manager",
  },
  {
    id: "operations_director",
    label: "Directeur des opérations",
    family: "Direction",
    domain: "Opérations",
    canonicalRole: "direction",
  },
  {
    id: "project_director",
    label: "Directeur de projet",
    family: "Projets",
    domain: "Projets",
    canonicalRole: "project_director",
  },
  {
    id: "program_manager",
    label: "Responsable programme",
    family: "Projets",
    domain: "Projets",
    canonicalRole: "project_director",
  },
  {
    id: "project_manager",
    label: "Chef de projet",
    family: "Projets",
    domain: "Projets",
    canonicalRole: "project_manager",
  },
  {
    id: "pmo",
    label: "PMO",
    family: "Projets",
    domain: "Projets",
    canonicalRole: "manager",
  },
  {
    id: "hr_manager",
    label: "Responsable RH",
    family: "Fonctions support",
    domain: "RH",
    canonicalRole: "rh",
  },
  {
    id: "manager",
    label: "Manager",
    family: "Management",
    domain: "Transverse",
    canonicalRole: "manager",
  },
  {
    id: "finance_manager",
    label: "Responsable Finance",
    family: "Fonctions support",
    domain: "Finance",
    canonicalRole: "manager",
  },
  {
    id: "buyer",
    label: "Acheteur / Responsable fournisseurs",
    family: "Opérations",
    domain: "Commerce",
    canonicalRole: "manager",
  },
  {
    id: "document_manager",
    label: "Responsable documentaire",
    family: "Fonctions support",
    domain: "Documents",
    canonicalRole: "manager",
  },
  {
    id: "auditor",
    label: "Auditeur",
    family: "Contrôle",
    domain: "Qualité",
    canonicalRole: "reader",
  },
  {
    id: "standard_user",
    label: "Utilisateur standard",
    family: "Utilisateurs",
    domain: "Transverse",
    canonicalRole: "member",
  },
  {
    id: "observer",
    label: "Lecteur / Observateur",
    family: "Utilisateurs",
    domain: "Transverse",
    canonicalRole: "reader",
  },
  {
    id: "external_client",
    label: "Utilisateur externe client",
    family: "Externes",
    domain: "Commerce",
    canonicalRole: "external_client",
  },
  {
    id: "external_supplier",
    label: "Sous-traitant / prestataire externe",
    family: "Externes",
    domain: "Commerce",
    canonicalRole: "external_supplier",
  },
] as const;

const PERSONA_NAVIGATION: Record<string, readonly string[]> = {
  company_admin: [
    "pilotage",
    "commerce",
    "projects",
    "hr",
    "quality",
    "finance",
    "documents",
  ],
  ceo: [
    "pilotage",
    "commerce",
    "projects",
    "hr",
    "quality",
    "finance",
    "documents",
  ],
  sales_director: ["pilotage", "commerce", "projects", "finance", "documents"],
  sales: ["pilotage", "commerce", "projects"],
  quality_director: ["pilotage", "projects", "quality", "documents"],
  quality_specialist: ["pilotage", "projects", "quality", "documents"],
  cfo: ["pilotage", "commerce", "projects", "finance", "documents"],
  controller: ["pilotage", "projects", "finance", "documents"],
  operations_director: [
    "pilotage",
    "commerce",
    "projects",
    "hr",
    "quality",
    "finance",
    "documents",
  ],
  project_director: ["pilotage", "projects", "quality", "finance", "documents"],
  program_manager: ["pilotage", "projects", "quality", "documents"],
  project_manager: ["pilotage", "projects", "quality", "documents"],
  pmo: ["pilotage", "projects", "quality", "documents"],
  hr_manager: ["pilotage", "hr", "documents"],
  manager: ["pilotage", "projects", "hr", "quality", "documents"],
  finance_manager: ["pilotage", "projects", "finance", "documents"],
  buyer: ["pilotage", "commerce", "finance", "documents"],
  document_manager: ["pilotage", "documents", "quality"],
  auditor: ["pilotage", "projects", "quality", "documents"],
  standard_user: ["pilotage", "projects", "documents"],
  observer: ["pilotage", "projects"],
  external_client: ["projects", "quality", "documents"],
  external_supplier: ["commerce", "projects", "documents"],
};

export function navigationSectionsForPersona(
  personaId: string | null | undefined,
) {
  return personaId ? (PERSONA_NAVIGATION[personaId] ?? []) : [];
}

export function filterRoleSimulationPersonas(search: string) {
  const needle = search.trim().toLocaleLowerCase("fr");
  if (!needle) return ROLE_SIMULATION_PERSONAS;
  return ROLE_SIMULATION_PERSONAS.filter((persona) =>
    [persona.label, persona.family, persona.domain]
      .join(" ")
      .toLocaleLowerCase("fr")
      .includes(needle),
  );
}
