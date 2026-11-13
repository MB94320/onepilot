"use client";

import { use, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BadgePercent,
  Clock3,
  CreditCard,
  Tags,
} from "lucide-react";
import AdminSaasControlPlane from "@/components/admin/AdminSaasControlPlane";
import { GoldenAlertsShell } from "@/components/golden/GoldenAlertsShell";
import {
  GoldenBlock,
  GoldenControlRow,
  GoldenDrawer,
  GoldenHeader,
  GoldenKpi,
  GoldenTabs,
  type GoldenTabItem,
} from "@/components/golden/GoldenPage";
import {
  GoldenTable,
  type GoldenColumn,
} from "@/components/golden/GoldenTable";
import {
  CompactListCell,
  PersonCell,
  SecondaryLabelCell,
  StatusCell,
} from "@/components/golden/GoldenCells";
import ActionMenu from "@/components/ui/ActionMenu";
import AccessGrantOperatorDrawer, {
  isSuspendedAccess,
  type AccessGrantOperation,
  type OperableAccessSource,
} from "@/components/admin/AccessGrantOperatorDrawer";
import PageHelp from "@/components/ui/PageHelp";
import {
  classifyAdminAccess,
  isActiveAccess,
  isUnlinkedAdminAccess,
  type AdminAccessRow,
} from "@/lib/admin/adminDirectory";
import { createClient } from "@/lib/supabase/client";
import "@/components/golden/golden.css";

const supabase = createClient();
const unavailable = "Non disponible";
type Tab = "subscriptions" | "manual" | "plans" | "alerts";
const tabs: readonly GoldenTabItem<Tab>[] = [
  { key: "subscriptions", label: "Abonnements", icon: CreditCard },
  { key: "manual", label: "Accès manuels", icon: BadgePercent },
  { key: "plans", label: "Plans & tarifs", icon: Tags },
  { key: "alerts", label: "Alertes", icon: AlertTriangle },
];

type OrganizationRow = {
  id: string;
  name?: string | null;
  slug?: string | null;
};
type AccessViewRow = AdminAccessRow & { id: string };
const formatDate = (value: unknown) =>
  value
    ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" }).format(
        new Date(String(value)),
      )
    : unavailable;

async function resolveOrganization(orgId: string) {
  const request = supabase.from("organizations").select("*");
  const result = /^[0-9a-f-]{36}$/i.test(orgId)
    ? await request.eq("id", orgId).maybeSingle()
    : await request.eq("slug", orgId).maybeSingle();
  if (result.error) throw new Error(result.error.message);
  if (!result.data?.id) throw new Error("Organisation introuvable.");
  return result.data as OrganizationRow;
}

async function loadSubscriptions(orgId: string) {
  const current = await resolveOrganization(orgId);
  const [
    superadmin,
    accessesResult,
    employeesResult,
    canonicalSubscriptionsResult,
  ] =
    await Promise.all([
      supabase.rpc("is_platform_superadmin"),
      supabase
        .from("platform_access_grants")
        .select("*")
        .eq("organization_id", current.id)
        .limit(1500),
      supabase
        .from("hr_employees")
        .select(
          "id,user_id,employee_number,first_name,last_name,preferred_name,professional_email,personal_email,employment_status",
        )
        .eq("organization_id", current.id)
        .limit(1500),
      supabase
        .from("platform_subscriptions")
        .select("status")
        .eq("is_current", true),
    ]);
  const employees = new Map(
    (
      (employeesResult.data || []) as Array<{
        id: string;
        user_id?: string | null;
        employee_number?: string | null;
        first_name?: string | null;
        last_name?: string | null;
        preferred_name?: string | null;
        professional_email?: string | null;
        personal_email?: string | null;
        employment_status?: string | null;
      }>
    ).map((employee) => [employee.id, employee]),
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
  if (canonicalSubscriptionsResult.error)
    throw new Error(canonicalSubscriptionsResult.error.message);
  return {
    founder: superadmin.data === true && !superadmin.error,
    accesses,
    canonicalSubscriptionStatuses: (canonicalSubscriptionsResult.data || []).map(
      (subscription) => String(subscription.status || ""),
    ),
    loadedAt: Date.now(),
  };
}

export default function AdminSubscriptionsPage({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = use(params);
  const query = useQuery({
    queryKey: ["admin-subscriptions-golden", orgId],
    queryFn: () => loadSubscriptions(orgId),
  });
  const [tab, setTab] = useState<Tab>("subscriptions");
  const [selectedAccess, setSelectedAccess] = useState<AccessViewRow | null>(
    null,
  );
  const [accessOperation, setAccessOperation] = useState<{
    grant: OperableAccessSource;
    operation: AccessGrantOperation;
  } | null>(null);
  const loadedAt = query.data?.loadedAt || 0;
  const manualAccesses = (query.data?.accesses || []).map((access, index) => ({
      ...access,
      id: String(access.id || `access-${index}`),
    }));
  const activeManual = manualAccesses.filter((access) => isActiveAccess(access, loadedAt));
  const expiringSoon = activeManual.filter(
    (access) =>
      access.ends_at &&
      Date.parse(access.ends_at) <= loadedAt + 30 * 24 * 60 * 60 * 1000,
  ).length;
  const canonicalSubscriptionStatuses =
    query.data?.canonicalSubscriptionStatuses || [];
  const subscriptionsAvailable = canonicalSubscriptionStatuses.length > 0;
  const visibleTabs = query.data?.founder
    ? tabs
    : tabs.filter((item) => item.key !== "plans");
  const accessColumns: GoldenColumn<AccessViewRow>[] = [
    {
      key: "identity",
      label: "Identité",
      value: (row) =>
        row.employee_name ||
        row.external_email ||
        row.user_id ||
        "Identité à rattacher",
      render: (row) => (
        <PersonCell
          value={
            row.employee_name ||
            row.external_email ||
            row.user_id ||
            "Identité à rattacher"
          }
        />
      ),
    },
    {
      key: "link",
      label: "Rattachement",
      value: (row) =>
        isUnlinkedAdminAccess(row)
          ? "Accès non rattaché à un compte"
          : "Identité canonique",
      render: (row) => (
        <StatusCell
          value={
            isUnlinkedAdminAccess(row)
              ? "Accès non rattaché à un compte"
              : "Identité canonique"
          }
        />
      ),
    },
    {
      key: "type",
      label: "Type",
      value: (row) =>
        row.external_email
          ? "Externe"
          : row.employee_id
            ? "Employé"
            : "Interne / utilisateur",
      render: (row) => (
        <SecondaryLabelCell
          value={
            row.external_email
              ? "Externe"
              : row.employee_id
                ? "Employé"
                : "Interne / utilisateur"
          }
        />
      ),
    },
    {
      key: "module",
      label: "Module",
      value: (row) => row.module_key || "Non renseigné",
    },
    {
      key: "scopes",
      label: "Scopes",
      value: (row) => row.submodule_keys?.join(", ") || "Aucun scope explicite",
      render: (row) => <CompactListCell values={row.submodule_keys} emptyLabel="Aucun scope explicite" />,
    },
    {
      key: "permissions",
      label: "Permissions",
      value: (row) => row.action_keys?.join(", ") || "Aucune permission explicite",
      render: (row) => <CompactListCell values={row.action_keys} emptyLabel="Aucune permission explicite" />,
    },
    {
      key: "level",
      label: "Niveau",
      value: (row) => row.access_level || "Non renseigné",
    },
    { key: "start", label: "Début", value: (row) => formatDate(row.starts_at) },
    {
      key: "end",
      label: "Expiration",
      value: (row) => formatDate(row.ends_at),
    },
  ];
  const accessSource = (row: AccessViewRow): OperableAccessSource => ({
    id: row.id,
    grantId: row.id,
    organizationId: String(row.organization_id || ""),
    targetUserId: String(row.user_id || row.employee_user_id || ""),
    sourceType: "grant",
    label: row.module_key || "Accès explicite",
    accessType: row.access_type,
    moduleKey: row.module_key,
    entitlementKeys: row.action_keys,
    scopeKeys: row.submodule_keys,
    accessLevel: row.access_level,
    status: row.status,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    suspendedAt: row.suspended_at,
    canExport: row.can_export,
    canShare: row.can_share,
  });
  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const openAccessOperation = (
    row: AccessViewRow,
    operation: AccessGrantOperation,
  ) => {
    const source = accessSource(row);
    if (!uuidPattern.test(source.targetUserId) || isUnlinkedAdminAccess(row))
      return;
    setSelectedAccess(null);
    setAccessOperation({ grant: source, operation });
  };

  if (query.isLoading)
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm font-bold text-slate-500 dark:border-slate-700 dark:bg-slate-900">
        Chargement des abonnements…
      </div>
    );
  if (query.error || !query.data)
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-bold text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
        Impossible de charger les abonnements :{" "}
        {query.error instanceof Error ? query.error.message : "erreur inconnue"}
      </div>
    );
  const help = {
    objective:
      "Piloter plans versionnés, abonnements, sièges et accès manuels sans confondre droits produit et facturation.",
    audience: [
      "Platform Founder pour le catalogue et la vision globale",
      "Tenant Owner ou autorité Billing explicite pour son organisation",
      "Tenant Admin en lecture tenant, sans pricing global",
    ],
    whenToUse: [
      "Comparer le plan courant et la capacité en sièges",
      "Programmer un changement de plan, de cycle ou une résiliation",
      "Réviser un accès manuel ou une invitation réservant un siège",
      "Configurer une nouvelle version tarifaire côté Founder",
    ],
    requiredInputs: [
      "Organisation autorisée",
      "Version de plan canonique",
      "Capacité de sièges disponible",
      "Permission Billing ou Founder pour toute mutation",
    ],
    whyItMatters:
      "Les entitlements du plan, les permissions de rôle et les grants individuels sont trois autorités distinctes. Un accès offert ne constitue jamais un paiement.",
    howToRead: [
      "Abonnements : plan courant, cycle, échéances et sièges du tenant autorisé",
      "Accès manuels : exceptions individuelles, statut et expiration",
      "Plans & tarifs : catalogue global visible et administrable uniquement par le Founder",
      "Alertes : capacité, expirations et anomalies d’identité mesurables",
      "Non disponible indique une source fiable non raccordée ; Stripe reste séparé du lifecycle interne",
    ],
    recommendedActions: [
      "Vérifier l’impact sièges et entitlements avant confirmation",
      "Créer une nouvelle version plutôt que réécrire un prix historique",
      "Borner et auditer les accès exceptionnels",
    ],
    commonMistakes: [
      "Présenter une fixture QA comme offre commerciale",
      "Simuler un paiement, une facture ou un revenu",
      "Confondre changement de plan et élévation de droits utilisateur",
      "Exposer le catalogue de gestion globale à un administrateur tenant",
    ],
    practicalExample:
      "Le Founder affecte Business 360 à OnePilot Demo : la nouvelle souscription conserve sa version, recalcule la capacité et écrit un audit, sans événement Stripe fictif.",
  } as const;
  return (
    <div className="admin-subscriptions-golden onepilot-business-page space-y-6">
      <GoldenHeader
        title="Abonnements & accès"
        subtitle="Offres, essais et exceptions avec séparation stricte entre Billing et habilitations."
        helpAction={<> {<PageHelp title="Abonnements & accès" content={help} />} </>} 
      />
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <GoldenKpi
          icon={CreditCard}
          label="Abonnements actifs"
          value={
            subscriptionsAvailable
              ? canonicalSubscriptionStatuses.filter(
                  (status) => status.toLowerCase() === "active",
                ).length
              : unavailable
          }
          description="Source Billing uniquement."
          tone="indigo"
        />
        <GoldenKpi
          icon={Clock3}
          label="Essais en cours"
          value={
            subscriptionsAvailable
              ? canonicalSubscriptionStatuses.filter((status) =>
                  status.toLowerCase().includes("trial"),
                ).length
              : unavailable
          }
          description="Aucun essai inféré."
          tone="rose"
        />
        <GoldenKpi
          icon={BadgePercent}
          label="Accès manuels actifs"
          value={activeManual.length}
          description="Grants réels du tenant."
          tone="emerald"
        />
        <GoldenKpi
          icon={AlertTriangle}
          label="Accès expirant bientôt"
          value={expiringSoon}
          description="Échéance sous 30 jours."
          tone="amber"
        />
      </section>
      <GoldenControlRow
        left={
          <GoldenTabs
            items={visibleTabs}
            value={tab}
            onChange={setTab}
            ariaLabel="Cycle abonnement"
          />
        }
      />
      {tab === "subscriptions" && (
        <AdminSaasControlPlane view="subscriptions" />
      )}
      {tab === "manual" && (
        <GoldenBlock
          icon={BadgePercent}
          title="Accès manuels et exceptionnels"
          subtitle="Grants réels et qualité de rattachement d’identité ; aucune identité n’est inventée."
          semantic="operational"
          counter={manualAccesses.length}
        >
          <GoldenTable
            rows={manualAccesses}
            columns={accessColumns}
            label="Accès manuels"
            selectedId={selectedAccess?.id}
            onSelect={setSelectedAccess}
            actions={(row) => {
              const source = accessSource(row);
              const operable =
                uuidPattern.test(source.targetUserId) &&
                !isUnlinkedAdminAccess(row);
              const suspended = isSuspendedAccess(row);
              return (
                <ActionMenu
                  label={row.module_key || "Accès"}
                  archived={suspended}
                  onView={() => setSelectedAccess(row)}
                  onEdit={
                    operable
                      ? () => openAccessOperation(row, "MODIFY_ACCESS")
                      : undefined
                  }
                  onArchive={
                    operable && !suspended
                      ? () => openAccessOperation(row, "SUSPEND_ACCESS")
                      : undefined
                  }
                  onReactivate={
                    operable && suspended
                      ? () => openAccessOperation(row, "REACTIVATE_ACCESS")
                      : undefined
                  }
                  showUnavailableStandardActions={false}
                />
              );
            }}
            emptyMessage="Aucun accès manuel ou historique."
          />
        </GoldenBlock>
      )}
      {tab === "plans" && query.data?.founder && (
        <AdminSaasControlPlane view="plans" />
      )}
      {tab === "alerts" && (
        <GoldenAlertsShell
          columns={[
            {
              key: "summary",
              icon: BadgePercent,
              title: "Synthèse",
              subtitle: "Accès explicites actifs.",
              counter: activeManual.length,
              semantic: "alert-summary",
              content: (
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {activeManual.length} accès manuel actif.
                </p>
              ),
            },
            {
              key: "alerts",
              icon: AlertTriangle,
              title: "Alertes",
              subtitle: "Échéances et qualité d’identité mesurables.",
              counter:
                expiringSoon +
                activeManual.filter(isUnlinkedAdminAccess).length,
              semantic: "alert",
              content: (
                <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                  <p>{expiringSoon} expiration sous 30 jours.</p>
                  <p className="font-semibold text-rose-700 dark:text-rose-300">
                    {activeManual.filter(isUnlinkedAdminAccess).length} accès
                    sans identité canonique.
                  </p>
                </div>
              ),
            },
            {
              key: "recommendations",
              icon: CreditCard,
              title: "Recommandations",
              subtitle: "Prochaine action fiable.",
              semantic: "recommendation",
              content: (
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {activeManual.some(isUnlinkedAdminAccess)
                    ? "Traiter les accès non rattachés via une remédiation d’identité auditée, sans compte synthétique."
                    : subscriptionsAvailable
                      ? "Réviser les échéances."
                      : "Raccorder le fournisseur Billing canonique."}
                </p>
              ),
            },
          ]}
        />
      )}
      {selectedAccess && (
        <GoldenDrawer
          title={selectedAccess.module_key || "Accès"}
          subtitle={
            isUnlinkedAdminAccess(selectedAccess)
              ? "Accès non rattaché à un compte"
              : "Accès canonique"
          }
          onClose={() => setSelectedAccess(null)}
        >
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-bold text-slate-500">Identité</dt>
              <dd className="mt-1 text-sm font-semibold">
                {selectedAccess.employee_name ||
                  selectedAccess.external_email ||
                  selectedAccess.user_id ||
                  "Identité à rattacher"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-500">
                Classification
              </dt>
              <dd className="mt-1 text-sm font-semibold">
                {classifyAdminAccess(selectedAccess)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-500">Organisation</dt>
              <dd className="mt-1 text-sm font-semibold">
                {selectedAccess.organization_id || unavailable}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-500">Module</dt>
              <dd className="mt-1 text-sm font-semibold">
                {selectedAccess.module_key || unavailable}
              </dd>
            </div>
          </dl>
          {isUnlinkedAdminAccess(selectedAccess) && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-100">
              Les actions de cycle utilisateur restent désactivées tant qu’une
              identité Auth vérifiée et unique n’est pas rattachée. Le parcours
              de remédiation conserve l’accès historique et refuse toute
              correspondance ambiguë.
            </p>
          )}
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
