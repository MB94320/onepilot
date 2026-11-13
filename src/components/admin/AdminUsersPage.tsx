"use client";

import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import { use, useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CreditCard,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  Mail,
  MailPlus,
  Monitor,
  Search,
  ShieldCheck,
  UserRoundCheck,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { HrInfo, HrStatusBadge } from "@/components/hr/HrReferenceUi";
import { ProjectChartPanel } from "@/components/projects/ProjectChartPanel";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import DataExportMenu, {
  type ExportColumn,
} from "@/components/ui/DataExportMenu";
import PageHelp from "@/components/ui/PageHelp";
import ActionMenu from "@/components/ui/ActionMenu";
import AccessGrantOperatorDrawer, {
  isSuspendedAccess,
  type AccessGrantOperation,
  type OperableAccessSource,
} from "@/components/admin/AccessGrantOperatorDrawer";
import { GoldenAlertsShell } from "@/components/golden/GoldenAlertsShell";
import { GoldenColumnFilter } from "@/components/golden/GoldenColumnFilter";
import {
  GoldenBlock,
  GoldenControlRow,
  GoldenDrawer,
  GoldenFilterBlock,
  GoldenFormSection,
  GoldenHeader,
  GoldenKpi,
  GoldenTabs,
  goldenInputClassName,
  goldenPrimaryButtonClassName,
  goldenSecondaryButtonClassName,
  type GoldenTabItem,
} from "@/components/golden/GoldenPage";
import {
  GoldenTable,
  type GoldenColumn,
} from "@/components/golden/GoldenTable";
import GoldenAccessSelector, {
  type GoldenAccessSelection,
} from "@/components/golden/GoldenAccessSelector";
import {
  CompactListCell,
  SecondaryLabelCell,
  PersonCell,
  StatusCell,
} from "@/components/golden/GoldenCells";
import { GoldenSummaryValues } from "@/components/golden/GoldenSummary";
import {
  buildAdminSignals,
  buildAdminUsers,
  adminEntityStatusLabel,
  classifyAdminAccess,
  countBy,
  filterAdminUsers,
  isUnlinkedAdminAccess,
  type AdminAccessRow,
  type AdminDirectoryFilters,
  type AdminInvitationRow,
  type AdminMembershipRow,
  type AdminUserRow,
} from "@/lib/admin/adminDirectory";
import { membershipProfiles } from "@/lib/admin/membershipProfiles";
import { fetchCanonicalSubscription } from "@/lib/subscription/canonicalSubscription";
import {p6ChartStatusPresentation} from '@/lib/p6-ui/chartPresentation';
import { createClient } from "@/lib/supabase/client";
import "@/components/golden/golden.css";

const supabase = createClient();
const hrInputClassName = goldenInputClassName;
const hrSelectClassName = goldenInputClassName;
const colors = [
  "#4f46e5",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#e11d48",
  "#8b5cf6",
];
const unavailable = "Non disponible";
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const identityLinkLabel = (access: AdminAccessRow) =>
  isUnlinkedAdminAccess(access)
    ? "Accès non rattaché à un compte"
    : access.external_email
      ? "Accès externe identifié"
      : access.user_id
        ? "Compte canonique rattaché"
        : "Identité à rattacher";
const accessClassificationLabel = (access: AdminAccessRow) => {
  switch (classifyAdminAccess(access)) {
    case "CANONICAL_ACCOUNT_ACCESS":
      return "Compte et accès canoniques";
    case "MEMBERSHIP_ACCESS":
      return "Accès issu de l’appartenance";
    case "EXPLICIT_GRANT_ACCESS":
      return "Compte rattaché à un accès explicite";
    case "EXTERNAL_ACCESS":
      return "Accès externe sans compte authentifié";
    case "EMPLOYEE_LINKED_UNAUTHENTICATED_ACCESS":
      return "Ressource liée mais sans compte authentifié";
    case "ORPHAN_ACCESS":
      return "Accès sans identité ni ressource rattachée";
  }
};
const tenantRoleOptions = [
  ["admin", "Administrateur entreprise"],
  ["direction", "DG / Direction générale"],
  ["project_director", "Directeur de projet"],
  ["project_manager", "Chef de projet"],
  ["rh", "Responsable RH"],
  ["manager", "Manager"],
  ["reader", "Auditeur"],
  ["member", "Utilisateur standard"],
  ["external_client", "Utilisateur externe client"],
  ["external_supplier", "Utilisateur externe fournisseur"],
] as const;
const accessTypeOptions = [
  "Abonnement",
  "Essai",
  "Accès gratuit",
  "Promotion",
  "Pilote",
  "Partenaire",
  "Interne",
  "Accès exceptionnel",
  "Client externe",
  "Fournisseur externe",
  "Sous-traitant / prestataire",
] as const;

type AdminAudit = {
  id?: string;
  user_id?: string | null;
  action?: string | null;
  performed_at?: string | null;
  performed_by?: string | null;
  entity_type?: string | null;
  entity_id?: string | null;
  metadata?: unknown;
  action_key?: string | null;
  occurred_at?: string | null;
  reason?: string | null;
  resource_type?: string | null;
  resource_id?: string | null;
  target_user_id?: string | null;
  organization_id?: string | null;
  module_key?: string | null;
  submodule_key?: string | null;
  decision?: string | null;
  decision_source?: string | null;
};

type AuthDirectoryUser = {
  id: string;
  email: string | null;
  displayName: string | null;
  firstName: string | null;
  lastName: string | null;
  createdAt: string;
  lastSignInAt?: string | null;
  emailConfirmedAt: string | null;
  invitedAt: string | null;
  bannedUntil: string | null;
  mfaFactorCount: number | null;
};
type AuthLifecycleOperation =
  | "RESEND_INVITATION"
  | "CANCEL_INVITATION"
  | "SEND_PASSWORD_RESET";
type InvitationPreview =
  | { status: "ready_to_send" }
  | {
      status: "pending_invitation";
      invitation: {
        id: string;
        status: string;
        createdAt?: string | null;
        expiresAt?: string | null;
      };
    }
  | {
      status: "existing_account";
      account: {
        id: string;
        name?: string | null;
        email: string;
        accountStatus: string;
        alreadyInOrganization: boolean;
      };
    };
type InvitationErrors = {
  email?: string;
  reason?: string;
  dates?: string;
};
type AdminSessionRow = {
  id: string;
  user: string;
  tenant: string;
  lastActivity: string;
  visibility: string;
  status: string;
  mfa: string;
  aal: string;
};
type PlatformControlPlane = {
  tenants: number;
  active_tenants: number;
  users: number;
  active_users: number;
  pending_invitations: number;
  accepted_invitations: number;
  resources_without_account: number;
  identity_conflicts: number;
  privileged_accounts: number;
  security_alerts: number;
  unlinked_accesses: number;
  seats_used: number;
  seats_limit: number;
  seats_reserved: number;
  seats_available: number;
  seats_limit_known: number;
  subscriptions_active: number;
  subscriptions_suspended: number;
  trials_active: number;
  organizations: Array<{
    organization_id: string;
    name: string;
    type: string;
    plan_key: string | null;
    plan_code?: string | null;
    plan_version?: number | null;
    billing_cycle?: string | null;
    billing_status: string;
    seats_limit: number | null;
    seats_used: number;
    seats_reserved: number;
    seats_available: number | null;
    pending_invitations: number;
  }>;
  revenue_metrics: { source: string; mrr: null; arr: null; arpa: null; churn: null };
};

type Panel =
  | "platform"
  | "users"
  | "access"
  | "security"
  | "sessions"
  | "audit"
  | "analysis"
  | "alerts";

const adminTabs: readonly GoldenTabItem<Panel>[] = [
  { key: "platform", label: "Control Plane", icon: BarChart3 },
  { key: "users", label: "Utilisateurs & accès", icon: Users },
  { key: "security", label: "Sécurité", icon: ShieldCheck },
  { key: "sessions", label: "Sessions", icon: Monitor },
  { key: "audit", label: "Audit", icon: Activity },
  { key: "analysis", label: "Analyse", icon: BarChart3 },
  { key: "alerts", label: "Alertes", icon: AlertTriangle },
];

const emptyFilters: AdminDirectoryFilters = {
  search: "",
  user: "",
  organization: "",
  role: "",
  accountStatus: "",
  mfaStatus: "",
  invitationStatus: "",
  subscriptionStatus: "",
  accessType: "",
  userType: "",
};

const formatDate = (value: unknown) =>
  value
    ? new Intl.DateTimeFormat("fr-FR", {
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date(String(value)))
    : "Non disponible";

const auditLabels: Record<string, string> = {
  user_directory_read: "Consultation de l’annuaire utilisateurs",
  prepare_invitation: "Préparation d’une invitation",
  invitation_prepared: "Préparation d’une invitation",
  invitation_sent: "Envoi d’une invitation",
  invitation_resent: "Renvoi d’une invitation",
  invitation_revoked: "Révocation d’une invitation",
  cancel_invitation: "Annulation d’une invitation",
  account_lifecycle_reconciled: "Réconciliation du cycle de compte",
  account_lifecycle_linkage_reconciled: "Rattachement de l’identité aux objets métier",
  resource_account_linked: "Ressource rattachée à un compte",
  resource_linked: "Ressource rattachée à un compte",
  qa_fixture_created: "Fixture QA créée",
  modify_access: "Modification d’un accès",
  suspend_access: "Suspension d’un accès",
  reactivate_access: "Réactivation d’un accès",
  resend_invitation: "Renvoi d’une invitation",
  send_password_reset: "Envoi d’un lien de réinitialisation",
  password_reset_initiated: "Réinitialisation de mot de passe initiée",
  own_sessions_revoked: "Sessions personnelles révoquées",
  platform_plan_version_created: "Nouvelle version tarifaire créée",
  subscription_assigned: "Abonnement affecté au tenant",
  change_plan: "Plan du tenant modifié",
  change_cycle: "Périodicité de l’abonnement modifiée",
  cancel_at_period_end: "Résiliation programmée à l’échéance",
  reactivate: "Abonnement réactivé",
  privacy_request_submitted: "Demande de confidentialité déposée",
  privacy_retention_policy_changed: "Politique de conservation modifiée",
  seat_limit_reached: "Limite de sièges atteinte",
  role_simulation_started: "Simulation de rôle démarrée",
  role_simulation_stopped: "Simulation de rôle arrêtée",
};
const auditActionCode = (audit: AdminAudit) => {
  const primary = String(audit.action || audit.action_key || "").toLowerCase();
  const reasonCode = String(audit.reason || "").toLowerCase();
  return primary === "admin" && reasonCode.startsWith("role_simulation_")
    ? reasonCode
    : primary;
};
const auditActionLabel = (audit: AdminAudit) =>
  auditLabels[auditActionCode(audit)] ||
  String(audit.action || audit.action_key || "Événement système");
const auditCategory = (audit: AdminAudit) => {
  const action = auditActionCode(audit);
  if (action.includes("invitation")) return "Invitation";
  if (action.includes("access") || action.includes("grant")) return "Accès";
  if (action.includes("role_simulation")) return "Sécurité";
  if (action.includes("role")) return "Rôle";
  if (action.includes("profile")) return "Profil";
  if (action.includes("resource") || action.includes("linkage")) return "Ressource";
  if (action.includes("subscription") || action.includes("plan") || action.includes("cycle")) return "Abonnement";
  if (action.includes("privacy") || action.includes("retention")) return "Confidentialité";
  if (action.includes("seat")) return "Sièges";
  if (action.includes("auth") || action.includes("session") || action.includes("password")) return "Authentification";
  if (action.includes("user") || action.includes("account")) return "Utilisateur";
  return "Système";
};

const dashboardAuditActions = new Set([
  "prepare_invitation",
  "invitation_sent",
  "account_lifecycle_reconciled",
  "account_lifecycle_linkage_reconciled",
  "modify_access",
  "suspend_access",
  "reactivate_access",
  "resend_invitation",
  "send_password_reset",
  "role_changed",
  "resource_linked",
  "account_activated",
  "subscription_changed",
  "mfa_enrolled",
  "sessions_revoked",
]);

function values(
  rows: readonly AdminUserRow[],
  value: (row: AdminUserRow) => string | null | undefined,
) {
  return [...new Set(rows.map(value).filter(Boolean) as string[])].sort(
    (left, right) => left.localeCompare(right, "fr"),
  );
}

function adminColumnValue(row: AdminUserRow, key: string) {
  const valuesByKey: Record<string, unknown> = {
    user: row.name || row.full_name || "Identité non accessible",
    email: row.email || unavailable,
    organization: row.organization,
    user_type: row.user_type,
    audience: row.audience,
    role: row.role || "Non renseigné",
    modules: row.modules,
    entitlements: row.entitlements,
    scopes: row.scopes,
    status: adminEntityStatusLabel(row),
    invitation: row.invitation_status,
    mfa: row.mfa_status,
    activity: formatDate(row.last_activity),
    sessions: row.active_sessions,
    access_type: row.access_type,
    plan: row.subscription_plan,
    subscription: row.subscription_status,
    created: formatDate(row.created_at),
  };
  return String(valuesByKey[key] ?? unavailable);
}

async function resolveOrganization(orgId: string) {
  const request = supabase.from("organizations").select("*");
  const result = /^[0-9a-f-]{36}$/i.test(orgId)
    ? await request.eq("id", orgId).maybeSingle()
    : await request.eq("slug", orgId).maybeSingle();
  if (result.error) throw new Error(result.error.message);
  if (!result.data?.id) throw new Error("Organisation introuvable.");
  return result.data;
}

async function readFunctionError(error: unknown) {
  const fallback =
    error instanceof Error ? error.message : "erreur Edge inconnue";
  const context = (error as { context?: Response } | null)?.context;
  if (!context || typeof context.clone !== "function") return fallback;
  try {
    const payload = (await context.clone().json()) as { error?: unknown };
    return typeof payload.error === "string" && payload.error.trim()
      ? payload.error.trim()
      : fallback;
  } catch {
    return fallback;
  }
}

async function invokeAdminLifecycle(body: Record<string, unknown>) {
  const session = await supabase.auth.getSession();
  const accessToken = session.data.session?.access_token;
  if (session.error || !accessToken) {
    throw new Error("AUTH_SESSION_REQUIRED");
  }
  return supabase.functions.invoke("admin-user-lifecycle", {
    body,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

async function invokeJsonRpc(name: string) {
  const rpc = supabase.rpc.bind(supabase) as unknown as (
    functionName: string,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
  return rpc(name);
}

async function loadAdminUsers(orgId: string) {
  const organization = await resolveOrganization(orgId);
  const warnings: string[] = [];
  const simulation = await fetch("/api/role-simulation", {
    cache: "no-store",
  })
    .then(async (response) =>
      response.ok
        ? ((await response.json()) as { active?: boolean; role?: string })
        : { active: false },
    )
    .catch(() => ({ active: false }));
  const [
    membershipsResult,
    accessesResult,
    employeesResult,
    auditsResult,
    authResult,
    factorsResult,
    aalResult,
    superadminResult,
    controlPlaneResult,
    directoryResult,
    canonicalSubscriptionResult,
  ] = await Promise.all([
    supabase
      .from("organization_members")
      .select("*")
      .eq("organization_id", organization.id)
      .limit(1500),
    supabase
      .from("platform_access_grants")
      .select("*")
      .eq("organization_id", organization.id)
      .limit(1500),
    supabase
      .from("hr_employees")
      .select(
        "id,organization_id,user_id,employee_number,first_name,last_name,preferred_name,professional_email,personal_email,is_active,employment_status",
      )
      .eq("organization_id", organization.id)
      .limit(1500),
    invokeAdminLifecycle({
      operation: "LIST_AUDIT",
      organizationId: organization.id,
    }),
    supabase.auth.getUser(),
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.rpc("is_platform_superadmin"),
    simulation.active
      ? Promise.resolve({ data: null, error: null })
      : invokeJsonRpc("get_platform_admin_control_plane"),
    invokeAdminLifecycle({
      operation: "LIST_USERS",
      organizationId: organization.id,
    }),
    fetchCanonicalSubscription(supabase, organization.id)
      .then((data) => ({ data, error: null as Error | null }))
      .catch((error: unknown) => ({ data: null, error: error instanceof Error ? error : new Error("SUBSCRIPTION_READ_MODEL_UNAVAILABLE") })),
  ]);
  if (membershipsResult.error) throw new Error(membershipsResult.error.message);
  if (accessesResult.error)
    warnings.push("Habilitations : source indisponible ; vue partielle.");
  if (employeesResult.error)
    warnings.push(
      "Ressources : le contexte RH des accès non rattachés est indisponible.",
    );
  if (auditsResult.error)
    warnings.push("Audit : source indisponible ; vue partielle.");
  if (directoryResult.error)
    warnings.push(
      `Annuaire Auth : métadonnées indisponibles (${await readFunctionError(directoryResult.error)}); vue membership conservée.`,
    );
  if (canonicalSubscriptionResult.error)
    warnings.push("Abonnement : le read-model canonique est momentanément indisponible.");
  const effectivePlatformFounder =
    superadminResult.data === true && !superadminResult.error && !simulation.active;
  if (effectivePlatformFounder && controlPlaneResult.error)
    warnings.push("Control Plane Founder : la source agrégée est momentanément indisponible ; aucune métrique n’est extrapolée.");
  const rawControlPlane = controlPlaneResult.error
    ? null
    : (controlPlaneResult.data as PlatformControlPlane | null);
  const canonicalControlPlane = rawControlPlane
    ? {
        ...rawControlPlane,
        organizations: await Promise.all(rawControlPlane.organizations.map(async (row) => {
          try {
            const subscription = await fetchCanonicalSubscription(supabase, row.organization_id);
            return {
              ...row,
              plan_key: subscription.planName,
              plan_code: subscription.planCode,
              plan_version: subscription.planVersion,
              billing_cycle: subscription.billingCycle,
              billing_status: subscription.status,
              seats_limit: subscription.seatsLimit,
              seats_used: subscription.seatsUsed ?? row.seats_used,
              seats_reserved: subscription.seatsReserved ?? row.seats_reserved,
              seats_available: subscription.seatsAvailable,
            };
          } catch {
            warnings.push(`Control Plane : abonnement canonique indisponible pour ${row.name}.`);
            return { ...row, plan_key: null };
          }
        })),
      }
    : null;

  const memberships = (membershipsResult.data || []) as AdminMembershipRow[];
  const memberIds = memberships
    .map((row) => row.user_id)
    .filter(Boolean) as string[];
  let profiles: ReturnType<typeof membershipProfiles> = [];
  if (memberIds.length) {
    const result = await supabase
      .from("profiles")
      .select("id,full_name,email,created_at,updated_at")
      .in("id", memberIds);
    if (result.error)
      warnings.push(
        "Profils : certaines identités sont masquées par les politiques d’accès.",
      );
    profiles = membershipProfiles(memberships as never, result.data || []).map(
      (profile) => ({
        ...memberships.find(
          (membership) => membership.user_id === profile.user_id,
        ),
        ...profile,
      }),
    );
  }

  const employeeRows = (employeesResult.data || []) as Array<{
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
  }>;
  const employees = new Map(
    employeeRows.map((employee) => [employee.id, employee]),
  );
  const accesses = ((accessesResult.data || []) as AdminAccessRow[]).map(
    (access) => {
      const employee = access.employee_id
        ? employees.get(access.employee_id)
        : undefined;
      return employee
        ? {
            ...access,
            employee_name:
              employee.preferred_name ||
              [employee.first_name, employee.last_name]
                .filter(Boolean)
                .join(" ") ||
              "Ressource interne",
            employee_number: employee.employee_number || null,
            employee_user_id: employee.user_id || null,
            employee_status: employee.employment_status || null,
            employee_email:
              employee.professional_email || employee.personal_email || null,
          }
        : access;
    },
  );
  const currentUser = authResult.data.user;
  const verifiedFactors =
    factorsResult.data?.all?.filter((factor) => factor.status === "verified") ||
    [];
  const directoryPayload = directoryResult.data as {
    users?: AuthDirectoryUser[];
    invitations?: AdminInvitationRow[];
    capabilities?: {
      emailDeliveryConfigured?: boolean;
      updateUserProfile?: boolean;
    };
  } | null;
  const invitations = directoryPayload?.invitations || [];
  const built = buildAdminUsers(
    profiles,
    accesses,
    organization.name || organization.slug || "Organisation",
    Date.now(),
    employeeRows,
    invitations,
  );
  const authUsers = new Map(
    (directoryPayload?.users || []).map((user) => [user.id, user]),
  );
  const users = built.map((row) => {
    const authUser = authUsers.get(String(row.user_id || row.id));
    const enriched = authUser
      ? {
          ...row,
          name:
            authUser.displayName ||
            [authUser.firstName, authUser.lastName].filter(Boolean).join(" ") ||
            row.name,
          full_name:
            authUser.displayName ||
            [authUser.firstName, authUser.lastName].filter(Boolean).join(" ") ||
            row.full_name,
          email: authUser.email || row.email,
          mfa_status:
            authUser.mfaFactorCount == null
              ? "Statut MFA indisponible"
              : authUser.mfaFactorCount > 0
                ? `MFA actif · ${authUser.mfaFactorCount} facteur${authUser.mfaFactorCount > 1 ? "s" : ""}`
                : "MFA non activé",
          invitation_status:
            authUser.invitedAt && !authUser.emailConfirmedAt
              ? "Invitation en attente"
              : authUser.emailConfirmedAt
                ? "Compte activé"
                : unavailable,
          account_status:
            authUser.bannedUntil &&
            Date.parse(authUser.bannedUntil) > Date.now()
              ? "suspended"
              : row.account_status,
          last_activity: authUser.lastSignInAt || row.last_activity,
          created_at: authUser.createdAt || row.created_at,
          auth_created_at: authUser.createdAt,
          last_sign_in_at: authUser.lastSignInAt,
          email_status: authUser.emailConfirmedAt
            ? "E-mail vérifié"
            : "E-mail non vérifié",
        }
      : row;
    const contextual = row.id === currentUser?.id
      ? {
          ...enriched,
          name: String(
            currentUser.user_metadata?.display_name ||
              currentUser.user_metadata?.full_name ||
              row.name ||
              row.full_name ||
              "Identité non renseignée",
          ),
          full_name: String(
            currentUser.user_metadata?.display_name ||
              currentUser.user_metadata?.full_name ||
              row.full_name ||
              "",
          ),
          email: currentUser.email || row.email,
          mfa_status: factorsResult.error
            ? "Statut MFA indisponible"
            : verifiedFactors.length
              ? `MFA actif · ${verifiedFactors.length} facteur${verifiedFactors.length > 1 ? "s" : ""}`
              : "MFA non activé",
          last_activity: currentUser.last_sign_in_at || row.last_activity,
          active_sessions: "Session courante visible uniquement",
          subscription_plan:
            canonicalSubscriptionResult.data?.planName || unavailable,
          subscription_status:
            canonicalSubscriptionResult.data?.status || unavailable,
        }
      : enriched;
    const linkedResource = employeeRows.find(
      (resource) => resource.user_id && resource.user_id === row.user_id,
    );
    const resourceEmail = String(
      linkedResource?.professional_email || linkedResource?.personal_email || "",
    ).trim().toLocaleLowerCase("fr");
    const accountEmail = String(contextual.email || "")
      .trim()
      .toLocaleLowerCase("fr");
    return resourceEmail && accountEmail && resourceEmail !== accountEmail
      ? { ...contextual, identity_status: "IDENTITY_CONFLICT" as const }
      : contextual;
  });

  return {
    organization,
    loadedAt: Date.now(),
    users,
    accesses,
    invitations,
    emailDeliveryConfigured:
      directoryPayload?.capabilities?.emailDeliveryConfigured === true,
    profileUpdateConfigured:
      directoryPayload?.capabilities?.updateUserProfile === true,
    audits: (((auditsResult.data as { audits?: AdminAudit[] } | null)?.audits || []) as AdminAudit[]).map(
      (row) => ({
        ...row,
        action: row.action || row.action_key,
        performed_at: row.performed_at || row.occurred_at,
        entity_type: row.entity_type || row.resource_type,
        entity_id: row.entity_id || row.resource_id,
      }),
    ),
    warnings,
    currentUserId: currentUser?.id || null,
    aal: aalResult.data?.currentLevel || null,
    foundationStatus: effectivePlatformFounder
      ? "Active"
      : superadminResult.error
        ? "Unavailable"
        : "Inactive",
    controlPlane: canonicalControlPlane,
  };
}

function SelectFilter({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="space-y-1">
      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
        {label}
      </span>
      <select
        aria-label={label}
        className={goldenInputClassName}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Tous</option>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}

function EmptyCapability({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center dark:border-slate-700 dark:bg-slate-900/70">
      <h3 className="text-sm font-black text-slate-950 dark:text-white">
        {title}
      </h3>
      <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
        {description}
      </p>
    </div>
  );
}

export default function AdminUsersPage({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = use(params);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["admin-users-golden", orgId],
    queryFn: () => loadAdminUsers(orgId),
  });
  const [panel, setPanel] = useState<Panel>("platform");
  const [filters, setFilters] = useState<AdminDirectoryFilters>(emptyFilters);
  const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>(
    {},
  );
  const [selected, setSelected] = useState<AdminUserRow | null>(null);
  const [selectedAccess, setSelectedAccess] = useState<
    (AdminAccessRow & { id: string }) | null
  >(null);
  const [selectedAudit, setSelectedAudit] = useState<AdminAudit | null>(null);
  const [selectedSession, setSelectedSession] = useState<AdminSessionRow | null>(null);
  const [profileEdit, setProfileEdit] = useState<AdminUserRow | null>(null);
  const [profileDisplayName, setProfileDisplayName] = useState("");
  const [profileEditReason, setProfileEditReason] = useState("");
  const [profileEditPending, setProfileEditPending] = useState(false);
  const [profileEditFeedback, setProfileEditFeedback] = useState("");
  const [accessOperation, setAccessOperation] = useState<{
    grant: OperableAccessSource;
    operation: AccessGrantOperation;
  } | null>(null);
  const [accessColumnFilters, setAccessColumnFilters] = useState<
    Record<string, string[]>
  >({});
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invite, setInvite] = useState({
    firstName: "",
    lastName: "",
    email: "",
    role: "member",
    accessType: "Accès exceptionnel",
    reason: "",
    startsAt: "",
    duration: "custom",
    endsAt: "",
  });
  const [invitePending, setInvitePending] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState("");
  const [inviteErrors, setInviteErrors] = useState<InvitationErrors>({});
  const [invitePreview, setInvitePreview] = useState<InvitationPreview | null>(null);
  const [provisioning, setProvisioning] = useState<AdminUserRow | null>(null);
  const [provisioningConfirmed, setProvisioningConfirmed] = useState(false);
  const [inviteAccess, setInviteAccess] = useState<GoldenAccessSelection>({
    moduleKeys: [],
    entitlementKeys: [],
    scopeKeys: [],
  });
  const [authAction, setAuthAction] = useState<{
    user: AdminUserRow;
    operation: AuthLifecycleOperation;
    invitationId?: string | null;
  } | null>(null);
  const [authReason, setAuthReason] = useState("");
  const [authActionPending, setAuthActionPending] = useState(false);
  const [authActionFeedback, setAuthActionFeedback] = useState("");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditCategoryFilter, setAuditCategoryFilter] = useState("");
  const [auditResultFilter, setAuditResultFilter] = useState("");
  const [auditSourceFilter, setAuditSourceFilter] = useState("");
  const tableRef = useRef<HTMLDivElement | null>(null);
  const accessTableRef = useRef<HTMLDivElement | null>(null);
  const sessionsTableRef = useRef<HTMLDivElement | null>(null);
  const auditTableRef = useRef<HTMLDivElement | null>(null);
  const users = useMemo(() => query.data?.users || [], [query.data?.users]);
  // One canonical people/access surface. IAM detail remains available from the
  // user drawer; a second table would reintroduce contradictory populations.
  const visibleAdminTabs = (query.data?.foundationStatus === "Active"
    ? adminTabs
    : adminTabs.filter((tab) => tab.key !== "platform"))
    .filter((tab) => tab.key !== "access");
  const currentPanel: Panel = query.data?.foundationStatus === "Active" || panel !== "platform"
    ? panel
    : "users";
  const visibleUsers = useMemo(
    () =>
      filterAdminUsers(users, filters).filter((user) =>
        Object.entries(columnFilters).every(([key, selectedValues]) => {
          if (!selectedValues.length) return true;
          return selectedValues.includes(adminColumnValue(user, key));
        }),
      ),
    [users, filters, columnFilters],
  );
  const signals = useMemo(
    () => buildAdminSignals(users, query.data?.accesses || []),
    [users, query.data?.accesses],
  );
  const activeUsers = users.filter(
    (user) => user.account_status.toLocaleLowerCase("fr") === "active",
  ).length;
  const suspendedUsers = users.filter((user) =>
    ["suspended", "suspendu", "inactive", "inactif"].includes(
      user.account_status.toLocaleLowerCase("fr"),
    ),
  ).length;
  const revokedUsers = users.filter((user) =>
    [user.account_status, user.status]
      .filter(Boolean)
      .some((value) => String(value).toLocaleLowerCase("fr").includes("revok")),
  ).length;
  const mfaEnabled = users.filter((user) =>
    user.mfa_status.startsWith("MFA actif"),
  ).length;
  const mfaDisabled = users.filter((user) =>
    user.mfa_status === "MFA non activé",
  ).length;
  const mfaUnknown = Math.max(users.length - mfaEnabled - mfaDisabled, 0);
  const mfaEligible = mfaEnabled + mfaDisabled;
  const mfaCoverage = mfaEligible > 0
    ? `${((mfaEnabled / mfaEligible) * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`
    : unavailable;
  const identityConflicts = users.filter((user) =>
    ["IDENTITY_CONFLICT", "IDENTITY_AMBIGUOUS"].includes(
      String(user.identity_status || ""),
    ),
  ).length;
  const privilegedAccounts = users.filter((user) =>
    ["owner", "admin"].includes(String(user.role)),
  ).length;
  const pendingInvitations = users.filter((user) =>
    user.invitation_status.toLocaleLowerCase("fr").includes("attente"),
  ).length;
  const invitationStatusKnown = users.some(
    (user) => user.invitation_status !== unavailable,
  );
  const filtersActive =
    Object.values(filters).some(Boolean) ||
    Object.values(columnFilters).some((selection) => selection.length > 0);

  const roleData = useMemo(
    () => countBy(users, (user) => user.role || "Non renseigné"),
    [users],
  );
  const statusData = useMemo(
    () => countBy(users, (user) => user.account_status).map(row=>{
      // Public directory classifications are not new account lifecycle states.
      // Keep their existing wording, but never give a missing/unlinked account
      // the positive color of an active account.
      const classifications:Record<string,string>={
        'Invitation en attente':'pending','Provisionnement en cours':'in_progress',
        'Identité ambiguë':'identity_ambiguous','Ressource uniquement':'resource_without_account',
        'Accès non rattaché':'unassessed','Non disponible':'unassessed',
      };
      const classification=Object.hasOwn(classifications,row.label);
      const presentation=p6ChartStatusPresentation(classification?classifications[row.label]:row.label);
      return {...row,label:classification?row.label:presentation.label,color:presentation.color};
    }),
    [users],
  );
  const audienceData = useMemo(
    () => countBy(users, (user) => user.audience),
    [users],
  );
  const moduleData = useMemo(
    () =>
      countBy(
        (query.data?.accesses || []).filter((access) => access.module_key),
        (access) => access.module_key || "Non renseigné",
      ),
    [query.data?.accesses],
  );
  const audits = useMemo(() => query.data?.audits || [], [query.data?.audits]);
  const userLabelById = useMemo(() => new Map(users.flatMap((user) => {
    const label = user.name || user.full_name || user.email || "Utilisateur";
    return [user.user_id, user.id, user.resource_id, user.access_record_id].filter(Boolean).map((id) => [String(id), label] as const);
  })), [users]);
  const auditActorLabel = useCallback((audit: AdminAudit) => userLabelById.get(String(audit.user_id || audit.performed_by || "")) || audit.user_id || audit.performed_by || "Acteur système autorisé", [userLabelById]);
  const auditTargetLabel = useCallback((audit: AdminAudit) => userLabelById.get(String(audit.target_user_id || audit.resource_id || audit.entity_id || "")) || audit.target_user_id || audit.resource_id || audit.entity_id || "Objet plateforme", [userLabelById]);
  const auditBusinessLabel = useCallback((audit: AdminAudit) => `${auditActorLabel(audit)} · ${auditActionLabel(audit)} · ${auditTargetLabel(audit)}`, [auditActorLabel, auditTargetLabel]);
  const recentBusinessAudits = useMemo(
    () => audits.filter((audit) => dashboardAuditActions.has(String(audit.action || audit.action_key || "").toLowerCase())),
    [audits],
  );
  const visibleAudits = useMemo(() => {
    const needle = auditSearch.trim().toLocaleLowerCase("fr");
    return audits.filter((audit) => {
      const searchable = [auditBusinessLabel(audit), audit.action, audit.action_key, audit.user_id, audit.target_user_id, audit.resource_type, audit.resource_id, audit.reason, audit.decision_source]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("fr");
      return (!needle || searchable.includes(needle)) &&
        (!auditCategoryFilter || auditCategory(audit) === auditCategoryFilter) &&
        (!auditResultFilter || String(audit.decision || "Non renseigné") === auditResultFilter) &&
        (!auditSourceFilter || String(audit.decision_source || "Non renseignée") === auditSourceFilter);
    });
  }, [audits, auditSearch, auditCategoryFilter, auditResultFilter, auditSourceFilter, auditBusinessLabel]);

  const exportColumns: ExportColumn<AdminUserRow>[] = [
    {
      key: "user",
      label: "Utilisateur",
      value: (row) => row.name || row.full_name || "Identité non accessible",
    },
    {
      key: "email",
      label: "Email / identifiant",
      value: (row) => row.email || "Non disponible",
    },
    {
      key: "organization",
      label: "Organisation",
      value: (row) => row.organization,
    },
    {
      key: "user_type",
      label: "Type utilisateur",
      value: (row) => row.user_type,
    },
    {
      key: "audience",
      label: "Interne / Externe",
      value: (row) => row.audience,
    },
    {
      key: "role",
      label: "Rôle principal",
      value: (row) => row.role || "Non renseigné",
    },
    { key: "modules", label: "Modules", value: (row) => row.modules },
    {
      key: "entitlements",
      label: "Entitlements",
      value: (row) => row.entitlements,
    },
    { key: "scopes", label: "Scopes", value: (row) => row.scopes },
    {
      key: "status",
      label: "Statut compte",
      value: (row) => adminEntityStatusLabel(row),
    },
    {
      key: "invitation",
      label: "Invitation",
      value: (row) => row.invitation_status,
    },
    { key: "mfa", label: "MFA", value: (row) => row.mfa_status },
    {
      key: "activity",
      label: "Dernière activité",
      value: (row) => formatDate(row.last_activity),
    },
    {
      key: "sessions",
      label: "Sessions actives",
      value: (row) => row.active_sessions,
    },
    {
      key: "access_type",
      label: "Type d’accès",
      value: (row) => row.access_type,
    },
    {
      key: "plan",
      label: "Plan / Offre",
      value: (row) => row.subscription_plan,
    },
    {
      key: "subscription",
      label: "Statut abonnement",
      value: (row) => row.subscription_status,
    },
    {
      key: "created",
      label: "Date création compte",
      value: (row) => formatDate(row.created_at),
    },
  ];
  const columnValues = Object.fromEntries(
    exportColumns.map((column) => [
      column.key,
      [...new Set(users.map((row) => adminColumnValue(row, column.key)))].sort(
        (left, right) => left.localeCompare(right, "fr"),
      ),
    ]),
  );
  const goldenColumns: GoldenColumn<AdminUserRow>[] = exportColumns.map(
    (column, index) => ({
      key: column.key,
      label: column.label,
      value: (row) => {
        const value = column.value(row);
        return typeof value === "boolean" ? (value ? "Oui" : "Non") : value;
      },
      render: (row) => {
        const rendered = String(column.value(row) ?? "Non disponible");
        if (column.key === "user") return <PersonCell value={rendered} />;
        if (column.key === "organization" || column.key === "role")
          return <PersonCell value={rendered} />;
        if (
          [
            "status",
            "invitation",
            "mfa",
            "access_type",
            "subscription",
          ].includes(column.key)
        )
          return <StatusCell value={rendered} label={rendered} />;
        if (["modules", "entitlements", "scopes"].includes(column.key))
          return <CompactListCell values={rendered} emptyLabel="Aucun droit explicite" />;
        return <SecondaryLabelCell value={rendered} />;
      },
      sticky: index === 0,
      headerAddon: (
        <GoldenColumnFilter
          label={column.label}
          values={columnValues[column.key]}
          selected={columnFilters[column.key] || []}
          onChange={(selection) =>
            setColumnFilters((current) => ({
              ...current,
              [column.key]: selection,
            }))
          }
        />
      ),
    }),
  );
  const grantRows = (query.data?.accesses || []).map((access, index) => ({
    ...access,
    id: String(access.id || `access-${index}`),
    source_type: "grant" as const,
  }));
  const membershipRows: Array<AdminAccessRow & { id: string }> = users
    .filter((user) => Boolean(user.user_id && user.organization_id))
    .map((user) => ({
      id: `membership-${user.organization_id}-${user.user_id}`,
      user_id: user.user_id,
      organization_id: user.organization_id,
      employee_id: user.resource_id || null,
      employee_name: user.name || user.full_name || user.email || "Compte canonique",
      employee_email: user.email || null,
      module_key: null,
      module_keys: user.module_keys || [],
      submodule_keys: user.scope_keys || [],
      action_keys: user.entitlement_keys || [],
      access_level: user.role || "member",
      role: user.role || "member",
      status: user.account_status,
      access_type: user.access_type,
      starts_at: user.starts_at,
      ends_at: user.ends_at,
      suspended_at: user.suspended_at,
      source_type: "membership",
    }));
  const accessRows: Array<AdminAccessRow & { id: string }> = [...membershipRows, ...grantRows];
  const rawGrantForUser = (user: AdminUserRow) =>
    grantRows.find(
      (access) =>
        Boolean(access.id && !access.id.startsWith("access-")) &&
        (Boolean(user.user_id && access.user_id === user.user_id) ||
          Boolean(
            user.email &&
            access.external_email?.toLocaleLowerCase("fr") ===
              user.email.toLocaleLowerCase("fr"),
          )),
    );
  const targetUserForGrant = (grant: AdminAccessRow & { id: string }) =>
    users.find(
      (user) =>
        Boolean(user.user_id && grant.user_id === user.user_id) ||
        Boolean(
          user.user_id &&
          user.email &&
          grant.external_email?.toLocaleLowerCase("fr") ===
            user.email.toLocaleLowerCase("fr"),
        ),
    );
  const directoryRowForAccess = (grant: AdminAccessRow & { id: string }) =>
    users.find((user) => user.access_record_id === grant.id);
  const grantAccess = (
    grant: AdminAccessRow & { id: string },
    targetUserId?: string | null,
  ): OperableAccessSource => grant.source_type === "membership" ? ({
    id: grant.id,
    organizationId: String(grant.organization_id),
    targetUserId: String(grant.user_id || targetUserId || ""),
    sourceType: "membership",
    label: grant.employee_name || "Membership",
    role: grant.role || grant.access_level,
    accessType: grant.access_type,
    moduleKeys: grant.module_keys || [],
    entitlementKeys: grant.action_keys || [],
    scopeKeys: grant.submodule_keys || [],
    status: grant.status,
    startsAt: grant.starts_at,
    endsAt: grant.ends_at,
    suspendedAt: grant.suspended_at,
  }) : ({
    id: grant.id,
    grantId: grant.id,
    organizationId: String(grant.organization_id),
    targetUserId: String(grant.user_id || targetUserId || ""),
    sourceType: "grant",
    label: grant.module_key || "Accès explicite",
    accessType: grant.access_type,
    moduleKey: grant.module_key,
    entitlementKeys: grant.action_keys,
    scopeKeys: grant.submodule_keys,
    accessLevel: grant.access_level,
    status: grant.status,
    startsAt: grant.starts_at,
    endsAt: grant.ends_at,
    suspendedAt: grant.suspended_at,
    canExport: grant.can_export,
    canShare: grant.can_share,
  });
  const membershipAccess = (user: AdminUserRow): OperableAccessSource | null =>
    user.user_id && user.organization_id
      ? {
          id: String(user.id),
          organizationId: String(user.organization_id),
          targetUserId: String(user.user_id),
          sourceType: "membership",
          label: user.name || user.full_name || "Membership",
          role: user.role,
          accessType: user.access_type,
          moduleKeys: user.module_keys,
          entitlementKeys: user.entitlement_keys,
          scopeKeys: user.scope_keys,
          status: user.account_status,
          startsAt: user.starts_at,
          endsAt: user.ends_at,
          suspendedAt: user.suspended_at,
        }
      : null;
  const primaryAccessForUser = (user: AdminUserRow) =>
    membershipAccess(user) ||
    (rawGrantForUser(user) ? grantAccess(rawGrantForUser(user)!, user.user_id) : null);
  const grantForUser = primaryAccessForUser;
  const openProvisioning = (user?: AdminUserRow) => {
    const names = String(user?.full_name || user?.name || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    setProvisioning(user || null);
    setInvite({
      firstName: names.slice(0, -1).join(" "),
      lastName: names.at(-1) || "",
      email: user?.email || "",
      role: "member",
      accessType: "Accès exceptionnel",
      reason: "",
      startsAt: "",
      duration: "custom",
      endsAt: "",
    });
    setInviteAccess({ moduleKeys: [], entitlementKeys: [], scopeKeys: [] });
    setProvisioningConfirmed(false);
    setInvitePreview(null);
    setInviteErrors({});
    setInviteFeedback("");
    setInviteOpen(true);
  };
  const openAccessOperation = (
    source: OperableAccessSource | (AdminAccessRow & { id: string }),
    operation: AccessGrantOperation,
  ) => {
    const access =
      "sourceType" in source
        ? source
        : grantAccess(source, targetUserForGrant(source)?.user_id);
    setSelected(null);
    setSelectedAccess(null);
    setAccessOperation({ grant: access, operation });
  };
  const accessExportColumns: ExportColumn<AdminAccessRow & { id: string }>[] = [
    {
      key: "identity",
      label: "Identité",
      value: (row) =>
        row.employee_name ||
        row.external_email ||
        row.user_id ||
        "Identité à rattacher",
    },
    {
      key: "source",
      label: "Source IAM",
      value: (row) =>
        row.source_type === "membership" ? "Membership tenant" : "Grant explicite",
    },
    {
      key: "resource",
      label: "Ressource",
      value: (row) => row.employee_name || row.employee_number || (row.employee_id ? "Ressource RH liée" : "Aucune ressource"),
    },
    {
      key: "auth",
      label: "Auth",
      value: (row) => uuidPattern.test(String(row.user_id || row.employee_user_id || "")) ? "Compte Auth lié" : "Compte Auth absent",
    },
    {
      key: "profile",
      label: "Profil",
      value: (row) => targetUserForGrant(row) ? "Profil canonique disponible" : "Profil à vérifier",
    },
    {
      key: "membership",
      label: "Membership",
      value: (row) => targetUserForGrant(row)?.account_status || "Membership absent",
    },
    {
      key: "tenant",
      label: "Tenant",
      value: () => query.data?.organization.name || query.data?.organization.slug || unavailable,
    },
    {
      key: "email",
      label: "E-mail de rapprochement",
      value: (row) => row.employee_email || row.external_email || targetUserForGrant(row)?.email || unavailable,
    },
    {
      key: "link",
      label: "Rattachement",
      value: (row) =>
        targetUserForGrant(row)?.identity_status === "IDENTITY_CONFLICT"
          ? "Conflit d’identité à résoudre"
          : identityLinkLabel(row),
    },
    {
      key: "module",
      label: "Module",
      value: (row) =>
        row.source_type === "membership"
          ? row.module_keys?.join(", ") || "Aucun module explicite"
          : row.module_key || "Non renseigné",
    },
    {
      key: "level",
      label: "Niveau",
      value: (row) => row.access_level || "Non renseigné",
    },
    {
      key: "scopes",
      label: "Scopes",
      value: (row) => row.submodule_keys?.join(", ") || "Aucun scope explicite",
    },
    {
      key: "allowed_actions",
      label: "Actions autorisées",
      value: (row) => row.action_keys?.join(", ") || "Aucune action explicite",
    },
    { key: "status", label: "Statut", value: (row) => row.status || "Actif" },
    {
      key: "expiry",
      label: "Échéance",
      value: (row) => formatDate(row.ends_at),
    },
    {
      key: "remediation",
      label: "Remédiation",
      value: (row) => isUnlinkedAdminAccess(row) ? "Rattacher à un compte vérifié" : "Aucune remédiation requise",
    },
  ];
  const accessValue = (row: AdminAccessRow & { id: string }, key: string) =>
    String(
      accessExportColumns.find((column) => column.key === key)?.value(row) ??
        unavailable,
    );
  const visibleAccessRows = accessRows.filter((row) =>
    Object.entries(accessColumnFilters).every(
      ([key, selection]) =>
        !selection.length || selection.includes(accessValue(row, key)),
    ),
  );
  const accessColumns: GoldenColumn<AdminAccessRow & { id: string }>[] =
    accessExportColumns.map((column, index) => ({
      key: column.key,
      label: column.label,
      value: (row) => accessValue(row, column.key),
      render: (row) =>
        column.key === "identity" ? (
          <PersonCell value={accessValue(row, column.key)} />
        ) : ["status", "link", "auth", "profile", "membership", "remediation"].includes(column.key) ? (
          <StatusCell
            value={accessValue(row, column.key)}
            label={accessValue(row, column.key)}
          />
        ) : ["scopes", "allowed_actions"].includes(column.key) ? (
          <CompactListCell values={accessValue(row, column.key)} emptyLabel="Aucun droit explicite" />
        ) : (
          <SecondaryLabelCell value={accessValue(row, column.key)} />
        ),
      sticky: index === 0,
      headerAddon: (
        <GoldenColumnFilter
          label={column.label}
          values={[
            ...new Set(accessRows.map((row) => accessValue(row, column.key))),
          ]}
          selected={accessColumnFilters[column.key] || []}
          onChange={(selection) =>
            setAccessColumnFilters((current) => ({
              ...current,
              [column.key]: selection,
            }))
          }
        />
      ),
    }));
  const sessionRows: AdminSessionRow[] = users.map((user) => ({
    id: String(user.user_id || user.id),
    user: user.name || user.full_name || "Identité non accessible",
    tenant: user.organization || unavailable,
    lastActivity: formatDate(user.last_activity),
    visibility: user.active_sessions || "Inventaire détaillé non collecté",
    status: adminEntityStatusLabel(user),
    mfa: user.mfa_status || "Statut MFA indisponible",
    aal:
      String(user.user_id || user.id) === query.data?.currentUserId
        ? query.data?.aal?.toUpperCase() || unavailable
        : unavailable,
  }));
  const sessionColumns: GoldenColumn<AdminSessionRow>[] = [
    { key: "user", label: "Utilisateur", value: (row) => row.user, render: (row) => <PersonCell value={row.user} />, sticky: true },
    { key: "tenant", label: "Tenant", value: (row) => row.tenant },
    { key: "lastActivity", label: "Dernière connexion Auth", value: (row) => row.lastActivity },
    { key: "visibility", label: "Visibilité session", value: (row) => row.visibility },
    { key: "status", label: "Statut compte", value: (row) => row.status, render: (row) => <StatusCell value={row.status} label={row.status} /> },
    { key: "mfa", label: "MFA", value: (row) => row.mfa, render: (row) => <StatusCell value={row.mfa} label={row.mfa} /> },
    { key: "aal", label: "AAL", value: (row) => row.aal, render: (row) => <StatusCell value={row.aal} label={row.aal} /> },
  ];
  const auditColumns: GoldenColumn<AdminAudit>[] = [
    { key: "date", label: "Date", value: (row) => formatDate(row.performed_at || row.occurred_at) },
    { key: "category", label: "Catégorie", value: auditCategory, render: (row) => <StatusCell value={auditCategory(row)} label={auditCategory(row)} /> },
    { key: "action", label: "Action métier", value: auditBusinessLabel, render: (row) => <PersonCell value={auditBusinessLabel(row)} /> },
    { key: "actor", label: "Acteur", value: auditActorLabel },
    { key: "target", label: "Cible", value: auditTargetLabel },
    { key: "tenant", label: "Tenant", value: (row) => row.organization_id || query.data?.organization.name || unavailable },
    { key: "result", label: "Résultat", value: (row) => row.decision || "Non renseigné", render: (row) => <StatusCell value={row.decision || "unknown"} label={row.decision || "Non renseigné"} /> },
    { key: "source", label: "Source", value: (row) => row.decision_source || "Non renseignée" },
    { key: "details", label: "Détails", value: (row) => row.reason || [row.resource_type, row.resource_id].filter(Boolean).join(" · ") || "Aucun détail disponible", render: (row) => <SecondaryLabelCell value={row.reason || [row.resource_type, row.resource_id].filter(Boolean).join(" · ") || "Aucun détail disponible"} /> },
  ];
  const sendInvite = async () => {
    const errors: InvitationErrors = {};
    const normalizedEmail = invite.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail))
      errors.email = "Saisissez une adresse e-mail valide.";
    if (invite.reason.trim().length < 12)
      errors.reason = "Le motif doit contenir au moins 12 caractères.";
    if (
      invite.startsAt &&
      invite.endsAt &&
      new Date(`${invite.endsAt}T00:00:00Z`) <=
        new Date(`${invite.startsAt}T00:00:00Z`)
    )
      errors.dates = "La date de fin doit être postérieure à la date de début.";
    setInviteErrors(errors);
    if (!query.data?.organization.id) {
      setInviteFeedback("Organisation introuvable : rechargez la page avant de réessayer.");
      return;
    }
    if (Object.keys(errors).length > 0) {
      setInviteFeedback("Corrigez les champs signalés avant de continuer.");
      return;
    }
    if (invitePreview?.status === "pending_invitation") {
      setInviteFeedback("Invitation déjà en attente : aucun doublon n’a été créé.");
      return;
    }
    if (invitePreview && !provisioningConfirmed) {
      setInviteFeedback(
        invitePreview.status === "existing_account"
          ? "Confirmez explicitement le rattachement de ce compte."
          : "Confirmez explicitement l’envoi de l’invitation.",
      );
      return;
    }
    setInvitePending(true);
    setInviteFeedback("");
    const accessType =
      (
        {
          Abonnement: "subscription",
          Essai: "trial",
          "Accès gratuit": "free",
          Promotion: "promotion",
          Pilote: "pilot",
          Partenaire: "partner",
          Interne: "internal",
          "Accès exceptionnel": "exceptional",
          "Client externe": "external_client",
          "Fournisseur externe": "external_supplier",
          "Sous-traitant / prestataire": "subcontractor",
        } as Record<string, string>
      )[invite.accessType] || "exceptional";
    const payload = {
      organizationId: query.data.organization.id,
      email: normalizedEmail,
      firstName: invite.firstName,
      lastName: invite.lastName,
      role: invite.role,
      accessType,
      moduleKeys: inviteAccess.moduleKeys,
      entitlementKeys: inviteAccess.entitlementKeys,
      scopeKeys: inviteAccess.scopeKeys,
      startsAt: invite.startsAt
        ? new Date(`${invite.startsAt}T00:00:00Z`).toISOString()
        : null,
      endsAt: invite.endsAt
        ? new Date(`${invite.endsAt}T00:00:00Z`).toISOString()
        : null,
      reason: invite.reason,
      redirectTo: `${window.location.origin}/auth/callback?intent=invite&next=/${encodeURIComponent(orgId)}/dashboard`,
      resourceId: provisioning?.resource_id || null,
      accessRecordId: provisioning?.access_record_id || null,
    };
    try {
      if (!invitePreview) {
        const previewResult = await invokeAdminLifecycle({
          ...payload,
          operation: "PREVIEW_INVITATION",
        });
        if (previewResult.error) {
          const error = await readFunctionError(previewResult.error);
          setInviteFeedback(
            error === "AMBIGUOUS_AUTH_IDENTITY"
              ? "Correspondance ambiguë : aucun rattachement automatique n’est autorisé."
              : error === "AUTH_EMAIL_NOT_VERIFIED"
                ? "Un compte Auth existe mais son e-mail n’est pas vérifié."
                : `Préparation refusée : ${error}`,
          );
          return;
        }
        const preview = previewResult.data as InvitationPreview;
        setInvitePreview(preview);
        setProvisioningConfirmed(false);
        setInviteFeedback(
          preview.status === "pending_invitation"
            ? "Invitation déjà en attente : utilisez les actions de suivi existantes."
            : preview.status === "existing_account"
              ? "Compte vérifié trouvé. Contrôlez le résumé puis confirmez le rattachement."
              : "READY_TO_SEND : contrôlez le récapitulatif puis confirmez l’envoi.",
        );
        return;
      }
      const result = await invokeAdminLifecycle({
        ...payload,
        operation: provisioning ? "PROVISION_RESOURCE_ACCOUNT" : "INVITE_USER",
      });
      if (result.error) {
        setInviteFeedback(`Action refusée : ${await readFunctionError(result.error)}`);
        return;
      }
      const status = (result.data as { status?: string } | null)?.status;
      setInviteFeedback(
        status === "linked"
          ? "Compte existant rattaché et audité."
          : provisioning
            ? "Invitation de compte préparée et auditée."
            : "Invitation envoyée et auditée.",
      );
      await Promise.all([
        query.refetch(),
        queryClient.invalidateQueries({ queryKey: ["admin-subscriptions-golden", orgId] }),
        queryClient.invalidateQueries({ queryKey: ["account-access-golden", orgId] }),
        queryClient.invalidateQueries({ queryKey: ["platform-access", orgId] }),
        queryClient.invalidateQueries({ queryKey: ["administration-reference"] }),
      ]);
      setInvitePreview(null);
      setProvisioningConfirmed(false);
    } catch (error) {
      setInviteFeedback(
        `Service Auth Admin indisponible : ${error instanceof Error ? error.message : "erreur inconnue"}`,
      );
    } finally {
      setInvitePending(false);
    }
  };

  const saveReadyInvitation = async () => {
    if (
      invitePreview?.status !== "ready_to_send" ||
      provisioning ||
      !query.data?.organization.id
    )
      return;
    setInvitePending(true);
    setInviteFeedback("");
    const accessType =
      (
        {
          Abonnement: "subscription",
          Essai: "trial",
          "Accès gratuit": "free",
          Promotion: "promotion",
          Pilote: "pilot",
          Partenaire: "partner",
          Interne: "internal",
          "Accès exceptionnel": "exceptional",
          "Client externe": "external_client",
          "Fournisseur externe": "external_supplier",
          "Sous-traitant / prestataire": "subcontractor",
        } as Record<string, string>
      )[invite.accessType] || "exceptional";
    const rpc = supabase.rpc.bind(supabase) as unknown as (
      name: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { message?: string } | null }>;
    try {
      const result = await rpc("prepare_admin_user_invitation", {
        p_organization_id: query.data.organization.id,
        p_email: invite.email.trim().toLowerCase(),
        p_first_name: invite.firstName || null,
        p_last_name: invite.lastName || null,
        p_role: invite.role,
        p_access_type: accessType,
        p_module_keys: inviteAccess.moduleKeys,
        p_entitlement_keys: inviteAccess.entitlementKeys,
        p_scope_keys: inviteAccess.scopeKeys,
        p_starts_at: invite.startsAt
          ? new Date(`${invite.startsAt}T00:00:00Z`).toISOString()
          : null,
        p_ends_at: invite.endsAt
          ? new Date(`${invite.endsAt}T00:00:00Z`).toISOString()
          : null,
        p_reason: invite.reason,
      });
      if (result.error) {
        setInviteFeedback(
          `Enregistrement refusé : ${result.error.message || "erreur serveur"}`,
        );
        return;
      }
      const invitationId = String(result.data || "");
      setInvitePreview({
        status: "pending_invitation",
        invitation: { id: invitationId, status: "pending" },
      });
      setInviteFeedback(
        "READY_TO_SEND enregistré et audité. Aucun compte Auth ni e-mail n’a été créé ou envoyé.",
      );
      await Promise.all([
        query.refetch(),
        queryClient.invalidateQueries({
          queryKey: ["admin-subscriptions-golden", orgId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["account-access-golden", orgId],
        }),
        queryClient.invalidateQueries({ queryKey: ["platform-access", orgId] }),
        queryClient.invalidateQueries({ queryKey: ["administration-reference"] }),
      ]);
    } catch (error) {
      setInviteFeedback(
        `Enregistrement indisponible : ${error instanceof Error ? error.message : "erreur inconnue"}`,
      );
    } finally {
      setInvitePending(false);
    }
  };

  const runAuthAction = async () => {
    if (
      !authAction ||
      !query.data?.organization.id ||
      authReason.trim().length < 12
    )
      return;
    setAuthActionPending(true);
    setAuthActionFeedback("");
    try {
      const result = await invokeAdminLifecycle({
        operation: authAction.operation,
        organizationId: query.data.organization.id,
        targetUserId: authAction.user.user_id || authAction.user.id,
        invitationId: authAction.invitationId || undefined,
        reason: authReason.trim(),
        redirectTo:
          authAction.operation === "SEND_PASSWORD_RESET"
            ? `${window.location.origin}/auth/callback?intent=recovery`
            : `${window.location.origin}/auth/callback?intent=invite&next=/${encodeURIComponent(orgId)}/dashboard`,
      });
      if (result.error) {
        setAuthActionFeedback(
          `Action refusée : ${await readFunctionError(result.error)}`,
        );
        return;
      }
      setAuthActionFeedback(
        authAction.operation === "RESEND_INVITATION"
          ? "Invitation renvoyée et auditée."
          : authAction.operation === "CANCEL_INVITATION"
            ? "Invitation annulée et auditée."
            : "Lien de réinitialisation envoyé et audité.",
      );
      await Promise.all([
        query.refetch(),
        queryClient.invalidateQueries({ queryKey: ["administration-reference"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-subscriptions-golden", orgId] }),
      ]);
    } catch (error) {
      setAuthActionFeedback(
        `Action impossible : ${error instanceof Error ? error.message : "erreur inconnue"}`,
      );
    } finally {
      setAuthActionPending(false);
    }
  };

  const openProfileEdit = (user: AdminUserRow) => {
    setProfileEdit(user);
    setProfileDisplayName(String(user.full_name || user.name || ""));
    setProfileEditReason("");
    setProfileEditFeedback("");
  };

  const saveProfileEdit = async () => {
    if (
      !profileEdit?.user_id ||
      !query.data?.organization.id ||
      profileDisplayName.trim().length < 2 ||
      profileEditReason.trim().length < 12 ||
      profileDisplayName.trim() ===
        String(profileEdit.full_name || profileEdit.name || "").trim()
    )
      return;
    setProfileEditPending(true);
    setProfileEditFeedback("");
    try {
      const expectedName = profileDisplayName.trim();
      const result = await invokeAdminLifecycle({
        operation: "UPDATE_USER_PROFILE",
        organizationId: query.data.organization.id,
        targetUserId: profileEdit.user_id,
        displayName: expectedName,
        reason: profileEditReason.trim(),
      });
      if (result.error) {
        setProfileEditFeedback(
          `Modification refusée : ${await readFunctionError(result.error)}`,
        );
        return;
      }
      const refreshed = await query.refetch();
      const persisted = refreshed.data?.users.find(
        (candidate) => candidate.user_id === profileEdit.user_id,
      );
      if (
        String(persisted?.full_name || persisted?.name || "").trim() !==
        expectedName
      ) {
        setProfileEditFeedback(
          "La seconde lecture n’a pas confirmé la valeur demandée. Rechargez avant une nouvelle tentative.",
        );
        return;
      }
      setProfileEdit(persisted || profileEdit);
      setProfileEditFeedback(
        "Profil enregistré, relu dans la source canonique et audité.",
      );
    } catch (error) {
      setProfileEditFeedback(
        `Modification impossible : ${error instanceof Error ? error.message : "erreur inconnue"}`,
      );
    } finally {
      setProfileEditPending(false);
    }
  };

  if (query.isLoading)
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm font-bold text-slate-500 dark:border-slate-700 dark:bg-slate-900">
        Chargement de l’annuaire sécurisé…
      </div>
    );
  if (query.error || !query.data)
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-bold text-rose-700">
        Impossible de charger l’annuaire :{" "}
        {query.error instanceof Error ? query.error.message : "erreur inconnue"}
      </div>
    );

  const help = {
    objective:
      "Piloter les comptes, rôles, habilitations et signaux de sécurité à partir des seules données réellement autorisées.",
    audience: [
      "Founder et Superadmin",
      "Administrateurs d’organisation autorisés",
    ],
    whenToUse: [
      "Inviter ou contrôler un utilisateur",
      "Réviser des accès",
      "Analyser une anomalie de sécurité",
    ],
    requiredInputs: [
      "Organisation active",
      "Memberships autorisés",
      "Habilitations et traces disponibles",
    ],
    whyItMatters:
      "Les identités Auth, les rôles organisationnels et les droits plateforme restent des autorités distinctes.",
    howToRead: [
      "Vue d’ensemble : signaux et activité métier significative",
      "Utilisateurs & accès : annuaire humain canonique, identité, membership, rôle et droits",
      "Membership : rôle tenant et périmètre multi-domaines durable ; Grant explicite : droit ponctuel ciblé sur un module, un scope ou une échéance",
      "Identités & ressources : rattachement explicite, invitations et conflits sans fusion automatique",
      "Tenants : capacité, plan, sièges, statut et sécurité par organisation",
      "Sécurité : posture, MFA, identités et permissions ; elle répond à la question « comment sommes-nous protégés ? »",
      "Sessions : activité Auth réellement disponible, sans inventer IP, navigateur ou appareil",
      "Alertes : anomalies exigeant une action ; Audit : historique immuable de ce qui s’est passé",
      "Audit : journal immuable, action métier principale et détail technique secondaire",
      "Analyse : KPI et graphiques calculés sur les sources autorisées",
      "Control Plane Founder : vision plateforme transverse, jamais accessible à un rôle tenant",
      "Non disponible signifie que la source fiable n’est pas raccordée",
      "Les exports suivent exactement les filtres actifs",
    ],
    recommendedActions: [
      "Traiter les accès sans échéance",
      "Compléter les identités masquées",
      "Configurer le service Auth Admin avant tout envoi",
    ],
    commonMistakes: [
      "Inventer un abonnement",
      "Utiliser profiles.role comme autorité",
      "Afficher ou transmettre un mot de passe",
    ],
    practicalExample:
      "Un accès partenaire est un grant explicite, audité et borné, jamais un faux abonnement payant.",
    glossary: {
      "Platform Founder": "Autorité plateforme globale : tenants, catalogue, abonnements, sécurité et audit transverse.",
      "Tenant Owner": "Responsable de son organisation ; utilisateurs, sièges, abonnement et audit de son tenant uniquement.",
      "Tenant Admin": "Administration du tenant selon permissions explicites, sans Control Plane ni pricing global.",
      "Billing Admin": "Délégation explicite du tenant pour les opérations d’abonnement, sans privilège plateforme.",
      Membership: "Accès principal du compte : rôle tenant et périmètre multi-domaines durable.",
      "Grant explicite": "Accès exceptionnel ciblé sur un module, des permissions, des scopes et éventuellement une expiration.",
      Invitation: "Préparation tenant-scopée ; l’envoi reste indisponible tant que le SMTP Auth n’est pas configuré.",
      Manager: "Accès métier étendu à son périmètre, sans administration plateforme.",
      User: "Accès strictement limité aux modules et scopes accordés.",
      "External User": "Accès explicite, borné et expirant si nécessaire ; aucune visibilité tenant globale par défaut.",
    },
  } as const;

  return (
    <div className="admin-users-golden onepilot-business-page space-y-6">
      {query.data.warnings.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
        >
          {query.data.warnings.join(" ")}
        </div>
      )}
      <GoldenHeader
        title="Administration"
        subtitle="Utilisateurs, accès et sécurité dans le référentiel Golden partagé."
         helpAction={<> {<PageHelp title="Utilisateurs & sécurité" content={help} />} </>} actions={
          <>
            {query.data.foundationStatus === "Active" && (
              <HrStatusBadge status="active" label="Platform Superadmin" />
            )}
            
            <button
              type="button"
              onClick={() => openProvisioning()}
              className={goldenPrimaryButtonClassName}
            >
              <MailPlus className="h-4 w-4" />
              Inviter un utilisateur
            </button>
          </>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <GoldenKpi
          icon={Users}
          label="Utilisateurs actifs"
          value={activeUsers}
          description={`${users.length} compte(s) autorisé(s).`}
          tone="indigo"
        />
        <GoldenKpi
          icon={MailPlus}
          label="Invitations en attente"
          value={invitationStatusKnown ? pendingInvitations : unavailable}
          description="État Auth allowlisté du tenant."
          tone="amber"
        />
        <GoldenKpi
          icon={KeyRound}
          label="Accès actifs"
          value={query.data.accesses.length}
          description="Grants du tenant."
          tone="emerald"
        />
        <GoldenKpi
          icon={AlertTriangle}
          label="Comptes à traiter"
          value={signals.incompleteProfiles + signals.suspendedUsers}
          description="Identités ou suspensions."
          tone="rose"
        />
      </section>

      <GoldenFilterBlock
        resultCount={visibleUsers.length}
        totalCount={users.length}
        active={filtersActive}
        onReset={() => {
          setFilters(emptyFilters);
          setColumnFilters({});
        }}
        subtitle="Recherche et filtres pilotent le tableau, les analyses et l’export exact."
      >
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" />
          <input
            aria-label="Rechercher des utilisateurs"
            value={filters.search}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                search: event.target.value,
              }))
            }
            className={`${hrInputClassName} w-full pl-10`}
            placeholder="Nom, email, organisation, rôle, module ou scope…"
          />
        </label>
        <SelectFilter
          label="Utilisateur"
          value={filters.user || ""}
          options={values(users, (row) => String(row.name || row.full_name || row.email || ""))}
          onChange={(value) =>
            setFilters((current) => ({ ...current, user: value }))
          }
        />
        <SelectFilter
          label="Organisation"
          value={filters.organization}
          options={values(users, (row) => row.organization)}
          onChange={(value) =>
            setFilters((current) => ({ ...current, organization: value }))
          }
        />
        <SelectFilter
          label="Rôle"
          value={filters.role}
          options={values(users, (row) => row.role)}
          onChange={(value) =>
            setFilters((current) => ({ ...current, role: value }))
          }
        />
        <SelectFilter
          label="Interne / Externe"
          value={filters.userType}
          options={values(users, (row) => row.audience)}
          onChange={(value) =>
            setFilters((current) => ({ ...current, userType: value }))
          }
        />
        <SelectFilter
          label="Statut compte"
          value={filters.accountStatus}
          options={values(users, (row) => adminEntityStatusLabel(row))}
          onChange={(value) =>
            setFilters((current) => ({ ...current, accountStatus: value }))
          }
        />
        <SelectFilter
          label="MFA"
          value={filters.mfaStatus}
          options={values(users, (row) => row.mfa_status)}
          onChange={(value) =>
            setFilters((current) => ({ ...current, mfaStatus: value }))
          }
        />
        <SelectFilter
          label="Invitation"
          value={filters.invitationStatus}
          options={values(users, (row) => row.invitation_status)}
          onChange={(value) =>
            setFilters((current) => ({ ...current, invitationStatus: value }))
          }
        />
        <SelectFilter
          label="Type d’accès"
          value={filters.accessType}
          options={values(users, (row) => row.access_type)}
          onChange={(value) =>
            setFilters((current) => ({ ...current, accessType: value }))
          }
        />
      </GoldenFilterBlock>

      <GoldenControlRow
        left={
          <GoldenTabs
            items={visibleAdminTabs}
            value={currentPanel}
            onChange={setPanel}
            ariaLabel="Administration utilisateurs"
            panelPrefix="admin-panel"
          />
        }
      />

      {currentPanel === "platform" && (
        <div className="space-y-5" data-platform-control-plane>
          {query.data.controlPlane ? (
            <>
              <GoldenBlock icon={BarChart3} title="Platform Control Plane" subtitle="Vue Founder agrégée de la plateforme, distincte de l’administration d’un tenant." semantic="decision-summary">
                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <GoldenKpi icon={Users} label="Tenants" value={query.data.controlPlane.tenants} description="Organisations réelles de la plateforme." tone="indigo" />
                  <GoldenKpi icon={UserRoundCheck} label="Utilisateurs actifs" value={query.data.controlPlane.active_users} description="Memberships actifs tous tenants autorisés." tone="emerald" />
                  <GoldenKpi icon={MailPlus} label="Invitations en attente" value={query.data.controlPlane.pending_invitations} description="Invitations pending/sent non expirées." tone="amber" />
                  <GoldenKpi icon={AlertTriangle} label="Identités non rattachées" value={query.data.controlPlane.unlinked_accesses} description="Grants sans identité Auth canonique." tone="rose" />
                </section>
              </GoldenBlock>
              <GoldenBlock icon={CreditCard} title="Capacité, plans & subscriptions" subtitle="Les données Billing absentes restent explicitement non connectées." semantic="finance">
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <HrInfo label="Tenants actifs" value={`${query.data.controlPlane.active_tenants} / ${query.data.controlPlane.tenants}`} accent="indigo" />
                  <HrInfo label="Seats utilisés / réservés" value={`${query.data.controlPlane.seats_used} / ${query.data.controlPlane.seats_reserved}`} accent="indigo" />
                  <HrInfo label="Seats disponibles" value={query.data.controlPlane.seats_limit_known ? `${query.data.controlPlane.seats_available} / ${query.data.controlPlane.seats_limit}` : "Limites non configurées"} accent="amber" />
                  <HrInfo label="Subscriptions actives" value={query.data.controlPlane.subscriptions_active} accent="emerald" />
                  <HrInfo label="Alertes identité / sécurité" value={query.data.controlPlane.security_alerts} accent="rose" />
                  <HrInfo label="Comptes privilégiés" value={query.data.controlPlane.privileged_accounts} accent="amber" />
                  <HrInfo label="Invitations acceptées" value={query.data.controlPlane.accepted_invitations} accent="emerald" />
                  <HrInfo label="MRR / ARR / churn" value={query.data.controlPlane.revenue_metrics.source} accent="rose" />
                </div>
              </GoldenBlock>
              <GoldenBlock icon={Users} title="Tenants & consommation des seats" subtitle="Aucune donnée de paiement ou revenu n’est extrapolée." counter={query.data.controlPlane.organizations.length}>
                <div className="grid gap-3 lg:grid-cols-2">
                  {query.data.controlPlane.organizations.map((organization) => (
                    <article key={organization.organization_id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                      <div className="flex items-start justify-between gap-3"><div><h3 className="font-black text-slate-950 dark:text-white">{organization.name}</h3><p className="text-xs text-slate-500">Offre : {organization.plan_key || "Non configurée"}{organization.billing_cycle ? ` · ${organization.billing_cycle}` : ""}</p></div><StatusCell value={organization.billing_status} label={organization.billing_status === "not_configured" ? "Billing non configuré" : organization.billing_status} /></div>
                      <p className="mt-3 text-sm text-slate-700 dark:text-slate-200">Seats : <strong>{organization.seats_used}</strong> utilisés + <strong>{organization.seats_reserved}</strong> réservés / <strong>{organization.seats_limit ?? "Non configuré"}</strong> · disponibles : {organization.seats_available ?? "—"}</p>
                    </article>
                  ))}
                </div>
              </GoldenBlock>
            </>
          ) : (
            <EmptyCapability title="Control Plane Founder indisponible" description="La source agrégée ne répond pas pour cette session. Aucun revenu, plan ou quota n’est inventé ; réessayez après vérification de l’autorisation plateforme." />
          )}
        </div>
      )}

      {currentPanel === "users" && (
        <div className="space-y-5">
          <div ref={tableRef}>
            <GoldenBlock
              icon={Users}
              title="Annuaire opérationnel"
              subtitle="Comptes canoniques et accès non rattachés sont distingués sans inventer d’identité."
              semantic="operational"
              counter={visibleUsers.length}
              right={
                <div className="flex gap-2">
                  
                  <ProjectVisualActions
                    targetRef={tableRef}
                    fileName="onepilot_admin_utilisateurs"
                    label="l’annuaire utilisateurs"
                   betweenActions={<DataExportMenu
                    data={visibleUsers}
                    columns={exportColumns}
                    fileName="onepilot_admin_utilisateurs"
                    sheetName="Utilisateurs"
                  />}/>
                </div>
              }
            >
              <GoldenTable
                rows={visibleUsers}
                columns={goldenColumns}
                label="Annuaire utilisateurs"
                selectedId={selected?.id}
                onSelect={setSelected}
                actions={(user) => {
                  const grant = grantForUser(user);
                  const suspended = grant ? isSuspendedAccess(grant) : false;
                  const canonical =
                    user.entity_kind === "CANONICAL_ACCOUNT" ||
                    user.entity_kind === "EXPLICIT_ACCESS_GRANT";
                  const resourceOnly = user.entity_kind === "RESOURCE_ONLY";
                  const orphan = user.entity_kind === "ORPHAN_ACCESS";
                  const invitationPending =
                    user.identity_status === "INVITATION_PENDING" &&
                    Boolean(user.invitation_id);
                  const activeOwnerCount = users.filter(
                    (candidate) =>
                      candidate.organization_id === user.organization_id &&
                      candidate.role?.toLocaleLowerCase("fr") === "owner" &&
                      !["archived", "inactive", "revoked", "suspended"].includes(
                        candidate.account_status.toLocaleLowerCase("fr"),
                      ),
                  ).length;
                  const isProtectedLastOwner =
                    user.role?.toLocaleLowerCase("fr") === "owner" &&
                    activeOwnerCount <= 1;
                  return (
                    <ActionMenu
                      label={user.name || user.full_name || "Utilisateur"}
                      archived={suspended}
                      archiveLabel="Suspendre"
                      onView={() => setSelected(user)}
                      onEdit={
                        canonical && user.user_id && query.data.profileUpdateConfigured
                          ? () => openProfileEdit(user)
                          : undefined
                      }
                      onArchive={
                        canonical && grant && !suspended && !isProtectedLastOwner
                          ? () => openAccessOperation(grant, "SUSPEND_ACCESS")
                          : undefined
                      }
                      onReactivate={
                        canonical && grant && suspended
                          ? () =>
                              openAccessOperation(grant, "REACTIVATE_ACCESS")
                          : undefined
                      }
                      showUnavailableStandardActions={false}
                      extraItems={
                        invitationPending
                          ? [
                              ...(user.invitation_status
                                ?.toLocaleLowerCase("fr") === "sent"
                                ? [
                                    {
                                      label: "Renvoyer l’invitation",
                                      icon: Mail,
                                      onSelect: () => {
                                        setAuthReason("");
                                        setAuthActionFeedback("");
                                        setAuthAction({
                                          user,
                                          operation: "RESEND_INVITATION",
                                          invitationId: user.invitation_id,
                                        });
                                      },
                                      tone: "sky" as const,
                                    },
                                  ]
                                : []),
                              {
                                label: "Annuler l’invitation",
                                icon: XCircle,
                                onSelect: () => {
                                  setAuthReason("");
                                  setAuthActionFeedback("");
                                  setAuthAction({
                                    user,
                                    operation: "CANCEL_INVITATION",
                                    invitationId: user.invitation_id,
                                  });
                                },
                                tone: "amber",
                              },
                            ]
                          : resourceOnly
                          ? [
                              {
                                label: "Créer / rattacher un compte",
                                icon: UserPlus,
                                onSelect: () => openProvisioning(user),
                                tone: "emerald",
                              },
                            ]
                          : orphan && (user.email || user.resource_id)
                            ? [
                                {
                                  label: "Rattacher à un compte",
                                  icon: Link2,
                                  onSelect: () => openProvisioning(user),
                                  tone: "amber",
                                },
                              ]
                            : canonical && grant
                              ? [
                                  {
                                    label: "Gérer les accès",
                                    icon: KeyRound,
                                    onSelect: () =>
                                      openAccessOperation(
                                        grant,
                                        "MODIFY_ACCESS",
                                      ),
                                    tone: "sky",
                                  },
                                ]
                              : []
                      }
                    />
                  );
                }}
                minWidthClassName="min-w-[2500px]"
                emptyMessage="Aucun compte ni accès autorisé ne correspond aux filtres."
              />
            </GoldenBlock>
          </div>
          <P6ChartGrid>
            <GoldenBlock
              semantic="operational"
              icon={ShieldCheck}
              title="Synthèse opérationnelle"
              subtitle="État réel du périmètre filtré."
            >
              <GoldenSummaryValues
                items={[
                  ["Résultats", visibleUsers.length],
                  [
                    "Utilisateurs actifs",
                    activeUsers,
                    "text-emerald-700 dark:text-emerald-300",
                  ],
                  [
                    "Accès actifs",
                    query.data.accesses.length,
                    "text-sky-700 dark:text-sky-300",
                  ],
                  [
                    "Identités à rattacher",
                    signals.unlinkedAccesses,
                    "text-rose-700 dark:text-rose-300",
                  ],
                ]}
              />
            </GoldenBlock>
            <GoldenBlock
              semantic="priority-shortcuts"
              icon={KeyRound}
              title="Priorités & raccourcis"
              subtitle="Actions d’administration sans contourner les gardes."
            >
              <p className="text-sm text-slate-700 dark:text-slate-200">
                {signals.externalWithoutExpiry +
                signals.expiringAccesses +
                signals.unlinkedAccesses
                  ? `${signals.externalWithoutExpiry + signals.expiringAccesses + signals.unlinkedAccesses} accès à réviser.`
                  : "Aucun accès prioritaire détecté."}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPanel("users")}
                  className={goldenSecondaryButtonClassName}
                >
                  Utilisateurs & accès
                </button>
                <button
                  type="button"
                  onClick={() => setPanel("audit")}
                  className={goldenSecondaryButtonClassName}
                >
                  Activité récente
                </button>
              </div>
            </GoldenBlock>
          </P6ChartGrid>
          <GoldenBlock
            semantic="recent-activity"
            icon={Activity}
            title="Activité récente"
            subtitle="Dernières traces réellement disponibles."
            counter={recentBusinessAudits.length}
          >
            {recentBusinessAudits.length ? (
              <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {recentBusinessAudits.slice(0, 6).map((audit) => (
                  <li
                    key={audit.id}
                    className="flex flex-wrap justify-between gap-2 py-2"
                  >
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {auditBusinessLabel(audit)}
                    </span>
                    <time className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(audit.performed_at)}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Aucun événement métier significatif disponible. Les lectures techniques restent consultables dans l’Audit détaillé.
              </p>
            )}
          </GoldenBlock>
        </div>
      )}

      {currentPanel === "access" && (
        <div ref={accessTableRef}>
          <GoldenBlock
            icon={KeyRound}
            title="Accès & rôles"
            subtitle="Habilitations explicites et qualité de leur rattachement d’identité."
            semantic="operational"
            counter={visibleAccessRows.length}
            right={
              <div className="flex gap-2">
                
                <ProjectVisualActions
                  targetRef={accessTableRef}
                  fileName="onepilot_admin_acces"
                  label="les accès et rôles"
                 betweenActions={<DataExportMenu
                  data={visibleAccessRows}
                  columns={accessExportColumns}
                  fileName="onepilot_admin_acces"
                  sheetName="Accès"
                  disabled={!visibleAccessRows.length}
                />}/>
              </div>
            }
          >
            <GoldenTable
              rows={visibleAccessRows}
              columns={accessColumns}
              label="Habilitations explicites"
              minWidthClassName="min-w-[1400px]"
              emptyMessage="Aucune habilitation explicite ; les memberships restent visibles dans l’annuaire."
              selectedId={selectedAccess?.id}
              onSelect={setSelectedAccess}
              actions={(access) => {
                const suspended = isSuspendedAccess(access);
                const source = grantAccess(
                  access,
                  targetUserForGrant(access)?.user_id ||
                    access.employee_user_id,
                );
                const operable = uuidPattern.test(source.targetUserId);
                return (
                  <ActionMenu
                    label={access.module_key || "Accès"}
                    archived={suspended}
                    archiveLabel="Suspendre"
                    onView={() => setSelectedAccess(access)}
                    onEdit={
                      operable
                        ? () => openAccessOperation(source, "MODIFY_ACCESS")
                        : undefined
                    }
                    onArchive={
                      operable && !suspended
                        ? () => openAccessOperation(source, "SUSPEND_ACCESS")
                        : undefined
                    }
                    onReactivate={
                      operable && suspended
                        ? () => openAccessOperation(source, "REACTIVATE_ACCESS")
                        : undefined
                    }
                    showUnavailableStandardActions={false}
                    extraItems={
                      operable
                        ? [
                            {
                              label: "Gérer les accès",
                              icon: KeyRound,
                              onSelect: () =>
                                openAccessOperation(source, "MODIFY_ACCESS"),
                              tone: "sky",
                            },
                          ]
                        : directoryRowForAccess(access)
                          ? [
                            {
                              label: "Rattacher à un compte",
                              icon: Link2,
                              onSelect: () => openProvisioning(directoryRowForAccess(access)!),
                              tone: "amber",
                            },
                          ]
                          : []
                    }
                  />
                );
              }}
            />
          </GoldenBlock>
        </div>
      )}

      {currentPanel === "security" && (
        <div className="space-y-5" data-admin-security-posture>
          <GoldenBlock icon={ShieldCheck} title="Posture de sécurité" subtitle="Identités, authentification et accès du périmètre autorisé ; les alertes et l’audit restent des vues distinctes." semantic="decision-summary">
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <GoldenKpi icon={UserRoundCheck} label="Utilisateurs actifs" value={activeUsers} description={`${users.length} identité(s) dans la population visible.`} tone="emerald" />
              <GoldenKpi icon={AlertTriangle} label="Suspendus / révoqués" value={`${suspendedUsers} / ${revokedUsers}`} description="États de compte réellement observés." tone="rose" />
              <GoldenKpi icon={ShieldCheck} label="Couverture MFA" value={mfaCoverage} description={`${mfaEligible} connu(s) : ${mfaEnabled} activé(s), ${mfaDisabled} désactivé(s), ${mfaUnknown} inconnu(s).`} tone="indigo" />
              <GoldenKpi icon={KeyRound} label="Accès privilégiés" value={privilegedAccounts} description="Owners et administrateurs tenant visibles." tone="amber" />
              <GoldenKpi icon={Link2} label="Conflits d’identité" value={identityConflicts} description="Conflits ou ambiguïtés à résoudre explicitement." tone="rose" />
              <GoldenKpi icon={MailPlus} label="Invitations en attente" value={pendingInvitations} description="Invitations pending/sent non finalisées." tone="amber" />
              <GoldenKpi icon={Monitor} label="Activité Auth connue" value={sessionRows.filter((row) => row.lastActivity !== unavailable).length} description="Dernière activité exposée par la source Auth." tone="indigo" />
              <GoldenKpi icon={KeyRound} label="Accès expirant" value={signals.expiringAccesses} description="Échéance dans les 30 prochains jours." tone="emerald" />
            </section>
          </GoldenBlock>
          <P6ChartGrid>
            <GoldenBlock icon={ShieldCheck} title="Identités & authentification" subtitle="Population MFA et assurance d’authentification, sans extrapolation.">
              <GoldenSummaryValues items={[["Population visible", users.length], ["MFA activé", mfaEnabled, "text-emerald-700 dark:text-emerald-300"], ["MFA désactivé", mfaDisabled, "text-amber-700 dark:text-amber-300"], ["MFA inconnu", mfaUnknown, "text-slate-600 dark:text-slate-300"], ["AAL session courante", query.data.aal?.toUpperCase() || unavailable], ["Conflits / ambiguïtés", identityConflicts, "text-rose-700 dark:text-rose-300"]]} />
            </GoldenBlock>
            <GoldenBlock icon={KeyRound} title="Accès & permissions" subtitle="Rôles élevés, grants explicites, scopes et expirations.">
              <GoldenSummaryValues items={[["Rôles privilégiés", privilegedAccounts], ["Habilitations explicites", query.data.accesses.length], ["Accès non rattachés", signals.unlinkedAccesses, "text-rose-700 dark:text-rose-300"], ["Accès externes sans échéance", signals.externalWithoutExpiry, "text-amber-700 dark:text-amber-300"], ["Accès expirant sous 30 jours", signals.expiringAccesses]]} />
            </GoldenBlock>
            <GoldenBlock icon={Monitor} title="Sessions" subtitle="Résumé Auth disponible ; l’inventaire complet reste dans la page Sessions.">
              <p className="text-sm text-slate-600 dark:text-slate-300">{sessionRows.filter((row) => row.lastActivity !== unavailable).length} compte(s) avec une dernière activité Auth connue. Aucune IP, aucun navigateur et aucun appareil ne sont inventés.</p>
              <button type="button" onClick={() => setPanel("sessions")} className={`${goldenSecondaryButtonClassName} mt-4`}>Ouvrir Sessions</button>
            </GoldenBlock>
            <GoldenBlock icon={AlertTriangle} title="Alertes à traiter" subtitle="Signaux opérationnels actuels ; la page Alertes porte le traitement détaillé." semantic="alert">
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300"><li>{identityConflicts} conflit(s) ou ambiguïté(s) d’identité.</li><li>{signals.unlinkedAccesses} accès sans identité canonique.</li><li>{pendingInvitations} invitation(s) en attente.</li><li>{suspendedUsers} compte(s) suspendu(s).</li></ul>
              <button type="button" onClick={() => setPanel("alerts")} className={`${goldenSecondaryButtonClassName} mt-4`}>Ouvrir Alertes</button>
            </GoldenBlock>
            <GoldenBlock icon={Activity} title="Traçabilité sécurité" subtitle="Derniers événements du journal immuable ; le détail reste dans Audit." semantic="recent-activity">
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">{audits.filter((audit) => ["Sécurité", "Accès", "Identité"].includes(auditCategory(audit))).slice(0, 4).map((audit) => <li key={String(audit.id || audit.performed_at)}>{auditBusinessLabel(audit)}</li>)}{!audits.some((audit) => ["Sécurité", "Accès", "Identité"].includes(auditCategory(audit))) && <li>Aucun événement de sécurité récent dans le périmètre.</li>}</ul>
              <button type="button" onClick={() => setPanel("audit")} className={`${goldenSecondaryButtonClassName} mt-4`}>Ouvrir Audit</button>
            </GoldenBlock>
            <GoldenBlock icon={BarChart3} title="Recommandations calculées" subtitle="Priorités déterministes issues des données réelles, sans score arbitraire." semantic="recommendation">
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">{mfaDisabled > 0 && <li>Activer le MFA pour {mfaDisabled} compte(s) éligible(s).</li>}{mfaUnknown > 0 && <li>Qualifier la source MFA de {mfaUnknown} compte(s).</li>}{identityConflicts > 0 && <li>Résoudre explicitement {identityConflicts} conflit(s) d’identité.</li>}{signals.unlinkedAccesses > 0 && <li>Rattacher {signals.unlinkedAccesses} accès à une identité canonique.</li>}{pendingInvitations > 0 && <li>Revoir {pendingInvitations} invitation(s) en attente.</li>}{mfaDisabled + mfaUnknown + identityConflicts + signals.unlinkedAccesses + pendingInvitations === 0 && <li>Aucune recommandation déterministe prioritaire.</li>}</ul>
            </GoldenBlock>
          </P6ChartGrid>
        </div>
      )}
      {currentPanel === "sessions" && (
        <div className="space-y-4">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <GoldenKpi icon={Users} label="Comptes visibles" value={sessionRows.length} description="Périmètre tenant autorisé." tone="indigo" />
            <GoldenKpi icon={Activity} label="Activité Auth connue" value={sessionRows.filter((row) => row.lastActivity !== unavailable).length} description="Dernière connexion fournie par Auth." tone="emerald" />
            <GoldenKpi icon={Monitor} label="Session courante" value={sessionRows.filter((row) => row.visibility.includes("courante")).length} description="Aucun device inventé." tone="amber" />
            <GoldenKpi icon={AlertTriangle} label="Suspendus" value={signals.suspendedUsers} description="Accès applicatif refusé." tone="rose" />
          </section>
          <div ref={sessionsTableRef}><GoldenBlock icon={Monitor} title="Sessions & activité Auth" subtitle="Vue honnête : dernière activité et session courante uniquement lorsque la source les expose." counter={sessionRows.length} right={<div className="flex gap-2"><ProjectVisualActions targetRef={sessionsTableRef} fileName="onepilot_admin_sessions" label="les sessions"  betweenActions={<DataExportMenu data={sessionRows} columns={sessionColumns} fileName="onepilot_admin_sessions" sheetName="Sessions" disabled={!sessionRows.length} />}/></div>}>
            <GoldenTable rows={sessionRows} columns={sessionColumns} label="Sessions et activité Auth" minWidthClassName="min-w-[1050px]" emptyMessage="Aucune session ou activité Auth disponible." actions={(row) => <ActionMenu label={row.user} onView={() => setSelectedSession(row)} showUnavailableStandardActions={false} />} />
          </GoldenBlock></div>
          <EmptyCapability title="Inventaire des appareils non collecté" description="Navigateur, appareil, adresse IP et refresh détaillé ne sont pas affichés car aucune source canonique ne les collecte. Aucune action de révocation tierce n’est affichée tant que l’opérateur Auth Admin correspondant n’est pas exposé et audité." />
        </div>
      )}
      {currentPanel === "audit" && (
        <div className="space-y-4">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <GoldenKpi icon={Activity} label="Événements 24 h" value={audits.filter((audit) => Date.parse(String(audit.performed_at || audit.occurred_at || 0)) >= query.data.loadedAt - 86_400_000).length} description="Journal tenant réel." tone="indigo" />
            <GoldenKpi icon={KeyRound} label="Modifications d’accès" value={audits.filter((audit) => auditCategory(audit) === "Accès").length} description="Modification, suspension, réactivation." tone="emerald" />
            <GoldenKpi icon={MailPlus} label="Invitations" value={audits.filter((audit) => auditCategory(audit) === "Invitation").length} description="Préparation, envoi et renvoi." tone="amber" />
            <GoldenKpi icon={AlertTriangle} label="Décisions refusées" value={audits.filter((audit) => String(audit.decision).toLowerCase() === "deny").length} description="Décisions explicitement journalisées." tone="rose" />
          </section>
          <GoldenFilterBlock resultCount={visibleAudits.length} totalCount={audits.length} active={Boolean(auditSearch || auditCategoryFilter || auditResultFilter || auditSourceFilter)} onReset={() => { setAuditSearch(""); setAuditCategoryFilter(""); setAuditResultFilter(""); setAuditSourceFilter(""); }} subtitle="Recherche et filtres appliqués au journal tenant réel.">
            <label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" /><input aria-label="Rechercher dans l’audit" className={`${goldenInputClassName} pl-10`} value={auditSearch} onChange={(event) => setAuditSearch(event.target.value)} placeholder="Action, acteur, cible, motif…" /></label>
            <SelectFilter label="Catégorie" value={auditCategoryFilter} options={[...new Set(audits.map(auditCategory))].sort()} onChange={setAuditCategoryFilter} />
            <SelectFilter label="Résultat" value={auditResultFilter} options={[...new Set(audits.map((audit) => String(audit.decision || "Non renseigné")))].sort()} onChange={setAuditResultFilter} />
            <SelectFilter label="Source" value={auditSourceFilter} options={[...new Set(audits.map((audit) => String(audit.decision_source || "Non renseignée")))].sort()} onChange={setAuditSourceFilter} />
          </GoldenFilterBlock>
          <div ref={auditTableRef}><GoldenBlock icon={Activity} title="Journal d’audit" subtitle="Libellés métier français ; codes techniques et motifs restent disponibles dans les détails." semantic="recent-activity" counter={visibleAudits.length} right={<div className="flex gap-2"><ProjectVisualActions targetRef={auditTableRef} fileName="onepilot_admin_audit" label="le journal d’audit"  betweenActions={<DataExportMenu data={visibleAudits} columns={auditColumns} fileName="onepilot_admin_audit" sheetName="Audit" disabled={!visibleAudits.length} />}/></div>}>
            <GoldenTable rows={visibleAudits} columns={auditColumns} label="Journal d’audit tenant" minWidthClassName="min-w-[1700px]" emptyMessage="Aucun événement ne correspond aux filtres actifs." actions={(row) => { const target = users.find((user) => [user.user_id, user.id, user.resource_id, user.access_record_id].filter(Boolean).includes(String(row.target_user_id || row.resource_id || row.entity_id || ""))); const technicalId = String(row.id || row.resource_id || row.entity_id || ""); return <ActionMenu label={auditActionLabel(row)} onView={() => setSelectedAudit(row)} showUnavailableStandardActions={false} extraItems={[...(target ? [{ label: "Ouvrir la cible", icon: ExternalLink, onSelect: () => { setSelected(target); setPanel("users"); }, tone: "sky" as const }] : []), ...(technicalId ? [{ label: "Copier l’identifiant", icon: Copy, onSelect: () => void navigator.clipboard.writeText(technicalId), tone: "slate" as const }] : [])]} />; }} />
          </GoldenBlock></div>
        </div>
      )}

      {currentPanel === "analysis" && (
        <div className="space-y-5">
          <GoldenBlock
            semantic="decision-summary"
            icon={BarChart3}
            title="Analyse décisionnelle"
            subtitle="Quatre indicateurs d’arbitrage issus du périmètre réel autorisé."
          >
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <GoldenKpi
                icon={UserRoundCheck}
                label="Utilisateurs actifs"
                value={activeUsers}
                description="Memberships actifs dans le tenant."
                tone="indigo"
              />
              <GoldenKpi
                icon={CreditCard}
                label="Abonnements actifs"
                value={
                  signals.subscriptionDataAvailable
                    ? users.filter(
                        (user) => user.subscription_status !== unavailable,
                      ).length
                    : unavailable
                }
                description="Source Billing uniquement."
                tone="emerald"
              />
              <GoldenKpi
                icon={ShieldCheck}
                label="Couverture MFA"
                value={
                  signals.mfaCoverageAvailable
                    ? `${Math.round((signals.mfaActive / Math.max(signals.mfaKnown, 1)) * 100)} %`
                    : unavailable
                }
                description="Aucun score n’est extrapolé."
                tone="rose"
              />
              <GoldenKpi
                icon={KeyRound}
                label="Accès expirant bientôt"
                value={signals.expiringAccesses}
                description="Échéance dans les 30 prochains jours."
                tone="amber"
              />
            </section>
          </GoldenBlock>
          <P6ChartGrid>
            <ProjectChartPanel
              title="Utilisateurs par rôle"
              description="Répartition issue des memberships actifs."
              exportConfig={{
                type: "donut",
                data: roleData,
                nameKey: "label",
                series: [
                  { key: "count", label: "Utilisateurs", color: "#4f46e5" },
                ],
              }}
            >
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={roleData}
                    dataKey="count"
                    nameKey="label"
                    innerRadius={56}
                    outerRadius={95}
                  >
                    {roleData.map((entry, index) => (
                      <Cell
                        key={entry.label}
                        fill={colors[index % colors.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </ProjectChartPanel>
            <ProjectChartPanel
              title="Statuts de compte"
              description="États réellement portés par les memberships."
              exportConfig={{
                type: "donut",
                data: statusData,
                nameKey: "label",
                series: [
                  { key: "count", label: "Utilisateurs", color: "#0ea5e9" },
                ],
              }}
            >
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="count"
                    nameKey="label"
                    innerRadius={56}
                    outerRadius={95}
                  >
                    {statusData.map((entry, index) => (
                      <Cell
                        key={entry.label}
                        fill={colors[index % colors.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </ProjectChartPanel>
            <ProjectChartPanel
              title="Interne / externe"
              description="Classification fondée sur les habilitations disponibles."
              exportConfig={{
                type: "donut",
                data: audienceData,
                nameKey: "label",
                series: [
                  { key: "count", label: "Utilisateurs", color: "#10b981" },
                ],
              }}
            >
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={audienceData}
                    dataKey="count"
                    nameKey="label"
                    innerRadius={56}
                    outerRadius={95}
                  >
                    {audienceData.map((entry, index) => (
                      <Cell
                        key={entry.label}
                        fill={colors[index % colors.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </ProjectChartPanel>
            <ProjectChartPanel
              title="Distribution des modules"
              description="Habilitations explicites par module."
              exportConfig={{
                type: "bar",
                data: moduleData,
                nameKey: "label",
                series: [
                  { key: "count", label: "Habilitations", color: "#f59e0b" },
                ],
              }}
            >
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={moduleData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ProjectChartPanel>
          </P6ChartGrid>
          <EmptyCapability
            title="Évolution historique non disponible"
            description="Aucune série temporelle de création, invitation, conversion d’essai ou renouvellement n’est affichée tant qu’un journal canonique n’existe pas."
          />
        </div>
      )}

      {currentPanel === "alerts" && (
        <GoldenAlertsShell
          columns={[
            {
              key: "summary",
              icon: ShieldCheck,
              title: "Synthèse",
              subtitle: "État opérationnel issu des sources disponibles.",
              counter: users.length,
              semantic: "alert-summary",
              content: (
                <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
                  <li>{users.length} compte(s) dans le périmètre autorisé.</li>
                  <li>
                    {query.data.accesses.length} habilitation(s) explicite(s).
                  </li>
                  <li>
                    {query.data.audits.length} événement(s) d’audit
                    disponible(s).
                  </li>
                </ul>
              ),
            },
            {
              key: "alerts",
              icon: AlertTriangle,
              title: "Alertes",
              subtitle: "Signaux mesurables, sans score fictif.",
              counter:
                signals.incompleteProfiles +
                signals.externalWithoutExpiry +
                signals.expiringAccesses +
                signals.suspendedUsers +
                signals.unlinkedAccesses,
              semantic: "alert",
              content: (
                <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
                  <li>
                    {signals.incompleteProfiles} identité(s) incomplète(s) ou
                    masquée(s).
                  </li>
                  <li className="font-semibold text-rose-700 dark:text-rose-300">
                    {signals.unlinkedAccesses} accès sans identité canonique.
                  </li>
                  <li>
                    {signals.externalWithoutExpiry} accès externe(s) sans
                    échéance.
                  </li>
                  <li>
                    {signals.expiringAccesses} accès expirant sous 30 jours.
                  </li>
                  <li>{signals.suspendedUsers} compte(s) suspendu(s).</li>
                </ul>
              ),
            },
            {
              key: "recommendations",
              icon: BarChart3,
              title: "Recommandations",
              subtitle: "Actions déterministes dérivées des alertes.",
              semantic: "recommendation",
              content: (
                <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
                  {signals.unlinkedAccesses > 0 && (
                    <li>
                      Qualifier et rattacher l’identité hors flux V1, sans créer
                      de compte synthétique.
                    </li>
                  )}
                  {signals.externalWithoutExpiry > 0 && (
                    <li>
                      Définir une échéance et une justification pour chaque
                      accès externe.
                    </li>
                  )}
                  {signals.incompleteProfiles > 0 && (
                    <li>
                      Résoudre les identités inaccessibles sans élargir la RLS.
                    </li>
                  )}
                  {signals.expiringAccesses > 0 && (
                    <li>Réviser les accès proches de leur expiration.</li>
                  )}
                  {!signals.subscriptionDataAvailable && (
                    <li>
                      Raccorder le fournisseur Billing canonique avant toute
                      automatisation commerciale.
                    </li>
                  )}
                </ul>
              ),
            },
          ]}
        />
      )}

      {selected && (
        <GoldenDrawer
          title={
            selected.name || selected.full_name || "Identité non accessible"
          }
          subtitle={selected.email || unavailable}
          status={<HrStatusBadge status="planned" label="Utilisateur" />}
          onClose={() => setSelected(null)}
          maxWidthClassName="max-w-3xl"
        >
          {[
            [
              "Identité",
              [
                ["Organisation", selected.organization],
                ["Type", selected.user_type],
                ["Compte", selected.account_status],
              ],
            ],
            [
              "Rôles & permissions",
              [
                ["Rôle principal", selected.role || "Non renseigné"],
                ["Modules", selected.modules],
                ["Scopes", selected.scopes],
                ["Entitlements", selected.entitlements],
              ],
            ],
            [
              "Abonnement & accès",
              [
                ["Type d’accès", selected.access_type],
                ["Plan / Offre", selected.subscription_plan],
                ["Statut", selected.subscription_status],
              ],
            ],
            [
              "Sécurité & sessions",
              [
                ["MFA", selected.mfa_status],
                ["Sessions", selected.active_sessions],
                ["Dernière activité", formatDate(selected.last_activity)],
              ],
            ],
          ].map(([title, items]) => (
            <section
              key={String(title)}
              className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700"
            >
              <h3 className="text-sm font-black text-slate-950 dark:text-white">
                {title as ReactNode}
              </h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {(items as string[][]).map(([label, value]) => (
                  <HrInfo key={label} label={label} value={value} />
                ))}
              </div>
            </section>
          ))}
          {(selected.entity_kind === "RESOURCE_ONLY" ||
            selected.entity_kind === "ORPHAN_ACCESS") && (
            <section className="rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900 dark:bg-rose-950/30">
              <h3 className="text-sm font-black text-rose-900 dark:text-rose-100">
                Accès non rattaché à un compte
              </h3>
              <p className="mt-2 text-xs leading-5 text-rose-800 dark:text-rose-200">
                {selected.entity_kind === "RESOURCE_ONLY"
                  ? "Cette ressource métier n’a pas encore de compte ONEPILOT. Le parcours sécurisé prépare une invitation ou rattache une identité Auth vérifiée et unique."
                  : "L’accès historique est visible, mais aucune identité canonique ne permet encore une action de cycle utilisateur. Le rattachement exige une adresse vérifiable et une correspondance Auth unique."}
              </p>
              <button
                type="button"
                disabled={
                  selected.entity_kind === "ORPHAN_ACCESS" &&
                  !selected.email &&
                  !selected.resource_id
                }
                title={
                  selected.email
                    ? undefined
                    : "Aucune adresse vérifiable n’est disponible pour un rattachement sûr."
                }
                onClick={() =>
                  (selected.entity_kind === "RESOURCE_ONLY" ||
                    selected.email ||
                    selected.resource_id) &&
                  openProvisioning(selected)
                }
                className={`${goldenSecondaryButtonClassName} mt-3 ${selected.entity_kind === "ORPHAN_ACCESS" && !selected.email && !selected.resource_id ? "cursor-not-allowed opacity-60" : ""}`}
              >
                {selected.entity_kind === "RESOURCE_ONLY"
                  ? "Créer / rattacher un compte"
                  : "Rattacher à un compte"}
              </button>
            </section>
          )}
          <section className="rounded-2xl border border-sky-200 bg-sky-50 p-4 dark:border-sky-900 dark:bg-sky-950/30">
            <h3 className="text-sm font-black text-sky-950 dark:text-sky-100">
              Actions sécurisées
            </h3>
            <p className="mt-2 text-xs leading-5 text-sky-800 dark:text-sky-200">
              Les accès et communications Auth utilisent les opérateurs serveur
              tenant-scoped et audités.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(() => {
                const access = grantForUser(selected);
                const suspended = access ? isSuspendedAccess(access) : false;
                return (
                  <>
                    <button
                      type="button"
                      disabled={!access}
                      title={
                        !access
                          ? "Aucun compte Auth canonique administrable n’est rattaché."
                          : undefined
                      }
                      onClick={() =>
                        access && openAccessOperation(access, "MODIFY_ACCESS")
                      }
                      className={goldenPrimaryButtonClassName}
                    >
                      Modifier / Gérer les accès
                    </button>
                    <button
                      type="button"
                      disabled={!access}
                      title={
                        !access
                          ? "Le cycle utilisateur est indisponible pour un accès orphelin."
                          : undefined
                      }
                      onClick={() =>
                        access &&
                        openAccessOperation(
                          access,
                          suspended ? "REACTIVATE_ACCESS" : "SUSPEND_ACCESS",
                        )
                      }
                      className={goldenSecondaryButtonClassName}
                    >
                      {suspended ? "Réactiver" : "Suspendre"}
                    </button>
                    {selected.invitation_status === "Invitation en attente" && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(null);
                          setAuthReason("");
                          setAuthActionFeedback("");
                          setAuthAction({
                            user: selected,
                            operation: "RESEND_INVITATION",
                            invitationId: selected.invitation_id,
                          });
                        }}
                        className={goldenSecondaryButtonClassName}
                      >
                        Renvoyer l’invitation
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(null);
                        setAuthReason("");
                        setAuthActionFeedback("");
                        setAuthAction({
                          user: selected,
                          operation: "SEND_PASSWORD_RESET",
                        });
                      }}
                      className={goldenSecondaryButtonClassName}
                    >
                      Envoyer un lien de réinitialisation
                    </button>
                  </>
                );
              })()}
            </div>
            <p className="mt-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              La révocation des sessions d’un tiers reste indisponible sans
              inventaire Auth Admin fiable. La révocation de ses propres autres
              sessions reste disponible dans Sécurité du compte.
            </p>
          </section>
        </GoldenDrawer>
      )}

      {inviteOpen && (
        <GoldenDrawer
          title={provisioning ? "Créer / rattacher un compte" : "Inviter un utilisateur"}
          subtitle={
            provisioning
              ? `${provisioning.entity_kind === "RESOURCE_ONLY" ? "Ressource métier" : "Accès non rattaché"} · aucune identité n’est créée ou liée sans vérification serveur.`
              : "Le destinataire définira lui-même son mot de passe via un lien Auth sécurisé."
          }
          onClose={() => {
            setInviteOpen(false);
            setProvisioning(null);
            setInvitePreview(null);
            setInviteErrors({});
            setInviteFeedback("");
          }}
          status={
            <HrStatusBadge
              status="active"
              label="Service Auth Admin sécurisé"
            />
          }
          footer={
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setInviteOpen(false);
                  setProvisioning(null);
                  setInvitePreview(null);
                  setInviteErrors({});
                  setInviteFeedback("");
                }}
                className={goldenSecondaryButtonClassName}
              >
                Annuler
              </button>
              {invitePreview?.status === "ready_to_send" && !provisioning ? (
                <button
                  type="button"
                  onClick={() => void saveReadyInvitation()}
                  disabled={invitePending}
                  className={goldenSecondaryButtonClassName}
                >
                  Enregistrer READY_TO_SEND
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void sendInvite()}
                disabled={
                  invitePending ||
                  invitePreview?.status === "pending_invitation" ||
                  (invitePreview?.status === "ready_to_send" &&
                    !query.data?.emailDeliveryConfigured)
                }
                className={goldenPrimaryButtonClassName}
              >
                {invitePending
                  ? invitePreview
                    ? "Envoi en cours…"
                    : "Vérification…"
                  : !invitePreview
                    ? provisioning
                      ? "Créer / inviter un compte"
                      : "Préparer l’invitation"
                    : invitePreview.status === "existing_account"
                      ? "Rattacher ce compte"
                      : invitePreview.status === "pending_invitation"
                        ? "Invitation déjà en attente"
                        : !query.data?.emailDeliveryConfigured
                          ? "Service email non configuré"
                        : "Envoyer l’invitation"}
              </button>
            </div>
          }
        >
          <GoldenFormSection
            title="Identité"
            description="Le compte Auth reste distinct d’une éventuelle fiche RH."
          >
            <label>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Prénom
              </span>
              <input
                className={`${hrInputClassName} mt-1 w-full`}
                value={invite.firstName}
                onChange={(event) =>
                  setInvite((current) => ({
                    ...current,
                    firstName: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Nom
              </span>
              <input
                className={`${hrInputClassName} mt-1 w-full`}
                value={invite.lastName}
                onChange={(event) =>
                  setInvite((current) => ({
                    ...current,
                    lastName: event.target.value,
                  }))
                }
              />
            </label>
            <label className="md:col-span-2">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Email professionnel
              </span>
              <input
                type="email"
                autoComplete="off"
                aria-invalid={Boolean(inviteErrors.email)}
                className={`${hrInputClassName} mt-1 w-full`}
                value={invite.email}
                onChange={(event) =>
                  {
                    setInvite((current) => ({
                      ...current,
                      email: event.target.value,
                    }));
                    setProvisioningConfirmed(false);
                    setInvitePreview(null);
                    setInviteErrors((current) => ({ ...current, email: undefined }));
                  }
                }
              />
              {inviteErrors.email && (
                <span className="mt-1 block text-xs font-semibold text-rose-600 dark:text-rose-300">
                  {inviteErrors.email}
                </span>
              )}
            </label>
          </GoldenFormSection>
          <GoldenFormSection
            title="Résolution du compte"
            description="Le serveur vérifie le compte et les invitations en attente avant toute mutation ou émission d’e-mail."
          >
            <div className="md:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
              {!invitePreview ? (
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Complétez le formulaire puis lancez la préparation sécurisée. Aucun e-mail ne sera envoyé à cette étape.
                </p>
              ) : invitePreview.status === "existing_account" ? (
                <div className="space-y-1 text-sm text-slate-700 dark:text-slate-200">
                  <p className="font-bold text-emerald-700 dark:text-emerald-300">Compte vérifié existant détecté</p>
                  <p className="font-semibold">{invitePreview.account.name || "Nom non renseigné"}</p>
                  <p>{invitePreview.account.email}</p>
                  <p>Organisation : {query.data.organization.name || query.data.organization.slug}</p>
                  <p>Statut : {invitePreview.account.accountStatus}</p>
                  <p>{invitePreview.account.alreadyInOrganization ? "Déjà membre de l’organisation" : "Membership à établir"}</p>
                </div>
              ) : invitePreview.status === "pending_invitation" ? (
                <div className="space-y-1 text-sm text-amber-800 dark:text-amber-200">
                  <p className="font-bold">Invitation déjà en attente</p>
                  <p>Aucun doublon ne sera créé. Utilisez les actions de suivi de l’invitation existante.</p>
                </div>
              ) : (
                <div className="space-y-1 text-sm text-slate-700 dark:text-slate-200">
                  <p className="font-bold text-sky-700 dark:text-sky-300">READY_TO_SEND</p>
                  <p>Destinataire : {invite.email.trim().toLowerCase()}</p>
                  <p>Organisation : {query.data.organization.name || query.data.organization.slug}</p>
                  <p>Rôle : {tenantRoleOptions.find(([value]) => value === invite.role)?.[1] || invite.role}</p>
                  <p>Type d’accès : {invite.accessType}</p>
                  <p>Modules : {inviteAccess.moduleKeys.length ? inviteAccess.moduleKeys.join(", ") : "Aucun module sélectionné"}</p>
                  <p>Sous-modules / scopes : {inviteAccess.scopeKeys.length ? inviteAccess.scopeKeys.join(", ") : "Aucun scope sélectionné"}</p>
                  <p>Entitlements : {inviteAccess.entitlementKeys.length ? inviteAccess.entitlementKeys.join(", ") : "Aucun entitlement sélectionné"}</p>
                  <p>Date de début : {invite.startsAt || "Immédiate"}</p>
                  <p>Expiration : {invite.endsAt || "Sans expiration"}</p>
                </div>
              )}
              {invitePreview && invitePreview.status !== "pending_invitation" && (
                <label className="mt-3 flex items-start gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={provisioningConfirmed}
                    onChange={(event) => setProvisioningConfirmed(event.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  <span>
                    {invitePreview.status === "existing_account"
                      ? "Je confirme le rattachement à ce compte vérifié."
                      : "Je confirme l’envoi de l’invitation sécurisée à ce destinataire."}
                  </span>
                </label>
              )}
            </div>
          </GoldenFormSection>
          <GoldenFormSection
            title="Rôle & accès"
            description="Le privilège Platform Superadmin n’est jamais attribuable ici."
          >
            <label>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Rôle canonique
              </span>
              <select
                className={`${hrSelectClassName} mt-1 w-full`}
                value={invite.role}
                onChange={(event) =>
                  {
                    setInvite((current) => ({
                      ...current,
                      role: event.target.value,
                    }));
                    setInvitePreview(null);
                    setProvisioningConfirmed(false);
                  }
                }
              >
                {tenantRoleOptions.map(([value, label]) => (
                  <option key={label} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Type d’accès
              </span>
              <select
                className={`${hrSelectClassName} mt-1 w-full`}
                value={invite.accessType}
                onChange={(event) =>
                  {
                    setInvite((current) => ({
                      ...current,
                      accessType: event.target.value,
                    }));
                    setInvitePreview(null);
                    setProvisioningConfirmed(false);
                  }
                }
              >
                {accessTypeOptions.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label className="md:col-span-2">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Motif obligatoire
              </span>
              <textarea
                aria-invalid={Boolean(inviteErrors.reason)}
                className={`${hrInputClassName} mt-1 min-h-24 w-full`}
                value={invite.reason}
                onChange={(event) =>
                  {
                    setInvite((current) => ({
                      ...current,
                      reason: event.target.value,
                    }));
                    setInviteErrors((current) => ({ ...current, reason: undefined }));
                  }
                }
              />
              {inviteErrors.reason && (
                <span className="mt-1 block text-xs font-semibold text-rose-600 dark:text-rose-300">
                  {inviteErrors.reason}
                </span>
              )}
            </label>
          </GoldenFormSection>
          <GoldenFormSection
            title="Modules, droits et périmètres"
            description="Sélection structurée des seules valeurs canoniques ; aucun identifiant technique libre."
          >
            <div className="md:col-span-2">
              <GoldenAccessSelector
                value={inviteAccess}
                onChange={(value) => {
                  setInviteAccess(value);
                  setInvitePreview(null);
                  setProvisioningConfirmed(false);
                }}
              />
            </div>
          </GoldenFormSection>
          <GoldenFormSection
            title="Période d’accès"
            description="La durée prépare le contrat d’accès ; elle ne crée aucun abonnement ni paiement."
          >
            <label>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Début
              </span>
              <input
                type="date"
                aria-invalid={Boolean(inviteErrors.dates)}
                className={`${hrInputClassName} mt-1 w-full`}
                value={invite.startsAt}
                onChange={(event) =>
                  setInvite((current) => ({
                    ...current,
                    startsAt: event.target.value,
                  }))
                }
              />
              {inviteErrors.dates && (
                <span className="mt-1 block text-xs font-semibold text-rose-600 dark:text-rose-300">
                  {inviteErrors.dates}
                </span>
              )}
            </label>
            <label>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Durée
              </span>
              <select
                className={`${hrSelectClassName} mt-1 w-full`}
                value={invite.duration}
                onChange={(event) =>
                  setInvite((current) => ({
                    ...current,
                    duration: event.target.value,
                  }))
                }
              >
                <option value="week">1 semaine</option>
                <option value="month">1 mois</option>
                <option value="year">1 an</option>
                <option value="two-years">2 ans</option>
                <option value="custom">Dates personnalisées</option>
              </select>
            </label>
            <label>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Fin / expiration
              </span>
              <input
                type="date"
                className={`${hrInputClassName} mt-1 w-full`}
                value={invite.endsAt}
                onChange={(event) =>
                  setInvite((current) => ({
                    ...current,
                    endsAt: event.target.value,
                  }))
                }
              />
            </label>
          </GoldenFormSection>
          <div className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
            Aucun mot de passe n’est créé, lu ou envoyé. Une adresse correspondant exactement à un compte Auth vérifié doit être rattachée par l’opérateur serveur ; sinon le parcours normal envoie une invitation Supabase Auth auditée.
          </div>
          {!query.data?.emailDeliveryConfigured && (
            <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-900 dark:border-amber-900 dark:bg-amber-950/35 dark:text-amber-100">
              Service d’envoi email non configuré. La préparation READY_TO_SEND reste disponible, mais aucun statut SENT ni compte Auth ne sera créé.
            </p>
          )}
          {inviteFeedback && (
            <p
              role="status"
              className="text-xs font-bold text-indigo-700 dark:text-indigo-300"
            >
              {inviteFeedback}
            </p>
          )}
        </GoldenDrawer>
      )}
      {authAction && (
        <GoldenDrawer
          title={
            authAction.operation === "RESEND_INVITATION"
              ? "Renvoyer l’invitation"
              : authAction.operation === "CANCEL_INVITATION"
                ? "Annuler l’invitation"
                : "Réinitialisation du mot de passe"
          }
          subtitle={authAction.user.email || "Identifiant masqué"}
          onClose={() => setAuthAction(null)}
          status={
            <HrStatusBadge
              status="active"
              label="Service Auth Admin sécurisé"
            />
          }
          footer={
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAuthAction(null)}
                className={goldenSecondaryButtonClassName}
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={
                  authActionPending ||
                  authReason.trim().length < 12 ||
                  (authAction.operation !== "CANCEL_INVITATION" &&
                    !query.data?.emailDeliveryConfigured)
                }
                onClick={() => void runAuthAction()}
                className={goldenPrimaryButtonClassName}
              >
                {authActionPending
                  ? "Traitement…"
                  : authAction.operation === "CANCEL_INVITATION"
                    ? "Confirmer l’annulation"
                    : "Confirmer l’envoi"}
              </button>
            </div>
          }
        >
          <GoldenFormSection
            title="Confirmation auditée"
            description="Aucun mot de passe n’est généré ni transmis par ONEPILOT."
          >
            <label className="md:col-span-2">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Motif obligatoire
              </span>
              <textarea
                className={`${hrInputClassName} mt-1 min-h-24 w-full`}
                value={authReason}
                onChange={(event) => setAuthReason(event.target.value)}
              />
            </label>
          </GoldenFormSection>
          <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">
            {authAction.operation === "CANCEL_INVITATION"
              ? "L’annulation est logique, auditée et libère la réservation de siège sans supprimer l’historique."
              : query.data?.emailDeliveryConfigured
                ? "Le destinataire reçoit un lien Supabase Auth sécurisé et définit lui-même son mot de passe."
                : "Service d’envoi email non configuré : cette action reste désactivée et aucun faux statut SENT n’est produit."}
          </p>
          {authActionFeedback && (
            <p
              role="status"
              className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs font-semibold text-sky-900 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100"
            >
              {authActionFeedback}
            </p>
          )}
        </GoldenDrawer>
      )}
      {selectedAccess && (
        <GoldenDrawer
          title={selectedAccess.module_key || "Accès"}
          subtitle="Habilitation explicite du tenant"
          status={
            <HrStatusBadge
              status="planned"
              label={selectedAccess.status || "Actif"}
            />
          }
          onClose={() => setSelectedAccess(null)}
        >
          <section className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
            <h3 className="text-sm font-black text-slate-950 dark:text-white">
              Périmètre autorisé
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <HrInfo
                label="Identité"
                value={
                  selectedAccess.employee_name ||
                  selectedAccess.external_email ||
                  selectedAccess.user_id ||
                  "Identité à rattacher"
                }
              />
              <HrInfo
                label="Rattachement"
                value={identityLinkLabel(selectedAccess)}
              />
              <HrInfo
                label="Classification"
                value={accessClassificationLabel(selectedAccess)}
              />
              <HrInfo
                label="Organisation"
                value={query.data?.organization.name || "Non renseignée"}
              />
              <HrInfo
                label="Module"
                value={selectedAccess.module_key || "Non renseigné"}
              />
              <HrInfo
                label="Niveau"
                value={selectedAccess.access_level || "Non renseigné"}
              />
              <HrInfo
                label="Scopes"
                value={
                  selectedAccess.submodule_keys?.join(", ") ||
                  "Aucun scope explicite"
                }
              />
              <HrInfo
                label="Actions"
                value={
                  selectedAccess.action_keys?.join(", ") ||
                  "Aucune action explicite"
                }
              />
              <HrInfo label="Statut" value={selectedAccess.status || "Actif"} />
              <HrInfo
                label="Échéance"
                value={formatDate(selectedAccess.ends_at)}
              />
            </div>
          </section>
          {(() => {
            const source = grantAccess(
              selectedAccess,
              targetUserForGrant(selectedAccess)?.user_id ||
                selectedAccess.employee_user_id,
            );
            const operable = uuidPattern.test(source.targetUserId);
            return operable ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openAccessOperation(source, "MODIFY_ACCESS")}
                  className={goldenPrimaryButtonClassName}
                >
                  Modifier
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openAccessOperation(
                      source,
                      isSuspendedAccess(selectedAccess)
                        ? "REACTIVATE_ACCESS"
                        : "SUSPEND_ACCESS",
                    )
                  }
                  className={goldenSecondaryButtonClassName}
                >
                  {isSuspendedAccess(selectedAccess)
                    ? "Réactiver"
                    : "Suspendre"}
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-100">
                <strong>Accès non rattaché à un compte.</strong> Les mutations
                utilisateur sont volontairement désactivées. Le rattachement
                nécessite une procédure de remédiation d’identité distincte et
                auditée.
              </div>
            );
          })()}
        </GoldenDrawer>
      )}
      {profileEdit && (
        <GoldenDrawer
          title="Modifier l’utilisateur"
          subtitle="Identité de compte · tenant inchangé · opération auditée"
          onClose={() => setProfileEdit(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProfileEdit(null)}
                className={goldenSecondaryButtonClassName}
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={() => void saveProfileEdit()}
                disabled={
                  profileEditPending ||
                  profileDisplayName.trim().length < 2 ||
                  profileEditReason.trim().length < 12 ||
                  profileDisplayName.trim() ===
                    String(profileEdit.full_name || profileEdit.name || "").trim()
                }
                className={goldenPrimaryButtonClassName}
              >
                {profileEditPending ? "Enregistrement…" : "Enregistrer"}
              </button>
            </div>
          }
        >
          <GoldenFormSection
            title="Identité du compte"
            description="Cette action modifie le nom d’affichage Auth/Profile. Le rôle, les domaines et les permissions se gèrent séparément dans Gérer les accès ; la fiche RH n’est jamais fusionnée automatiquement."
          >
            <label>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Nom d’affichage
              </span>
              <input
                aria-label="Nom d’affichage"
                className={`${goldenInputClassName} mt-1`}
                value={profileDisplayName}
                maxLength={120}
                onChange={(event) => setProfileDisplayName(event.target.value)}
              />
            </label>
            <label>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Email Auth
              </span>
              <input
                aria-label="Email Auth"
                className={`${goldenInputClassName} mt-1`}
                value={profileEdit.email || "Non disponible"}
                readOnly
              />
            </label>
          </GoldenFormSection>
          <GoldenFormSection
            title="Traçabilité"
            description="Le motif est obligatoire ; la modification est confirmée par une seconde lecture avant le succès."
          >
            <label className="md:col-span-2">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Motif (12 caractères minimum)
              </span>
              <textarea
                aria-label="Motif de modification du profil"
                className={`${goldenInputClassName} mt-1 min-h-24 py-3`}
                value={profileEditReason}
                onChange={(event) => setProfileEditReason(event.target.value)}
              />
            </label>
            {profileDisplayName.trim() ===
              String(profileEdit.full_name || profileEdit.name || "").trim() && (
              <p className="md:col-span-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Modifiez le nom d’affichage pour activer l’enregistrement.
              </p>
            )}
            {profileEditReason.trim().length > 0 &&
              profileEditReason.trim().length < 12 && (
                <p className="md:col-span-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  Le motif doit contenir au moins 12 caractères.
                </p>
              )}
          </GoldenFormSection>
          {profileEditFeedback && (
            <p
              role="status"
              className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs font-bold text-sky-900 dark:border-sky-900 dark:bg-sky-950/35 dark:text-sky-100"
            >
              {profileEditFeedback}
            </p>
          )}
        </GoldenDrawer>
      )}
      {selectedSession && (
        <GoldenDrawer title={selectedSession.user} subtitle="Session et activité Auth réellement disponibles" onClose={() => setSelectedSession(null)}>
          <dl className="grid gap-3 sm:grid-cols-2">
            {[["Tenant", selectedSession.tenant], ["Dernière connexion Auth", selectedSession.lastActivity], ["Visibilité session", selectedSession.visibility], ["Statut compte", selectedSession.status], ["MFA", selectedSession.mfa], ["AAL", selectedSession.aal]].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><dt className="text-xs font-bold text-slate-500">{label}</dt><dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{value}</dd></div>)}
          </dl>
          <p className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs text-sky-900 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100">Aucun appareil, token ou emplacement n’est inventé. Les détails non collectés restent explicitement indisponibles.</p>
        </GoldenDrawer>
      )}
      {selectedAudit && (
        <GoldenDrawer title={auditActionLabel(selectedAudit)} subtitle={`${auditCategory(selectedAudit)} · code technique ${selectedAudit.action || selectedAudit.action_key || "non renseigné"}`} onClose={() => setSelectedAudit(null)}>
          <dl className="grid gap-3 sm:grid-cols-2">
            {[["Date", formatDate(selectedAudit.performed_at || selectedAudit.occurred_at)], ["Acteur", auditActorLabel(selectedAudit)], ["Cible", auditTargetLabel(selectedAudit)], ["Tenant", selectedAudit.organization_id || query.data.organization.name || unavailable], ["Résultat", selectedAudit.decision || unavailable], ["Source", selectedAudit.decision_source || unavailable], ["Objet", selectedAudit.resource_type || selectedAudit.entity_type || unavailable], ["Motif", selectedAudit.reason || unavailable], ["Identifiant / corrélation", selectedAudit.id || selectedAudit.resource_id || selectedAudit.entity_id || unavailable]].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><dt className="text-xs font-bold text-slate-500">{label}</dt><dd className="mt-1 break-all text-sm font-semibold text-slate-900 dark:text-white">{value}</dd></div>)}
          </dl>
        </GoldenDrawer>
      )}
      {accessOperation && (
        <AccessGrantOperatorDrawer
          grant={accessOperation.grant}
          operation={accessOperation.operation}
          onClose={() => setAccessOperation(null)}
          onSuccess={async () => {
            await query.refetch();
          }}
        />
      )}
    </div>
  );
}
