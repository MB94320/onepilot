"use client";

import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Building2, CalendarClock, CreditCard, Pause, Play, Plus, Search, ShieldCheck, Tags, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import GoldenAccessSelector, {
  decodeGoldenAccessSelection,
  encodeGoldenAccessSelection,
  GOLDEN_ACCESS_GROUPS,
  type GoldenAccessSelection,
} from "@/components/golden/GoldenAccessSelector";
import { CompactListCell, PersonCell, SecondaryLabelCell, StatusCell } from "@/components/golden/GoldenCells";
import { GoldenColumnFilter } from "@/components/golden/GoldenColumnFilter";
import {
  GoldenBlock,
  GoldenDrawer,
  GoldenFilterBlock,
  GoldenFormSection,
  GoldenKpi,
  goldenInputClassName,
  goldenPrimaryButtonClassName,
  goldenSecondaryButtonClassName,
} from "@/components/golden/GoldenPage";
import { GoldenTable, type GoldenColumn } from "@/components/golden/GoldenTable";
import ActionMenu from "@/components/ui/ActionMenu";
import { AdminManualLicenceHistory } from "./AdminManualLicenceHistory";
import { ProjectChartPanel } from "@/components/projects/ProjectChartPanel";
import { createClient } from "@/lib/supabase/client";
import { parseAdminPlatformFeatureCatalogue } from "@/lib/admin/adminPlatformFeatureCatalogue";
import {organizationLicenceTargets,type OrganizationLicenceContext} from "@/lib/admin/adminOrganizationContract";
import {p6ChartMetric} from '@/lib/p6-ui/chartPresentation';
import { domainLabel } from '@/lib/p6-ui/domainLabels';
import {subscriptionStatePresentation,subscriptionCycleLabel} from '@/lib/subscription/presentation';
import {P6SemanticBadge} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {
  assignableManualLicencePlans, customManualLicenceKinds, customManualLicenceOptions, customManualLicencePlanKind, customManualLicenceReceipt,
  customManualLicenceFeatureAvailable, customQualityAdvancedEntitlement,
  manualDemoLicenceEnvironment, manualLicenceActions, manualLicenceCapabilityCoverage, manualLicenceExtension, validCustomManualLicence,
  manualLicenceFailure, manualLicenceLifecycleIds, manualLicenceModulePreview, manualLicenceOrganizations, manualLicencePlanAllocations, manualLicenceTargets, missingSubscriptionCapacity, permanentManualLicenceReceipt, readCurrentManualLicencePages, readManualLicenceOrganization, validManualLicence,
  type CustomManualLicenceKind, type ManualLicenceAction,
} from "@/lib/subscription/manualDemoLicence";

const supabase = createClient();
const demoLicence = manualDemoLicenceEnvironment(process.env.NEXT_PUBLIC_SUPABASE_URL);
const unavailable = "Non configuré";
const formatDate = (value?: string | null) => value ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" }).format(new Date(value)) : unavailable;
const formatCurrency = (value: number, currency = "EUR") => new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency,
  currencyDisplay: "narrowSymbol",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}).format(value);
const moduleLabel = (key: string) => GOLDEN_ACCESS_GROUPS.find((group) => group.key === key)?.label || key;
type Plan = {
  id: string; code: string; name: string; description: string | null; status: string; featured: boolean; display_order: number;
  is_public: boolean | null; is_qa_only: boolean | null; self_service_enabled: boolean | null; quote_only: boolean | null;
};
type PlanVersion = {
  id: string; plan_id: string; version: number; currency: string; price_monthly: number | null; price_annual: number | null;
  included_seats: number; trial_days: number; entitlements: unknown; quotas: unknown; benefits: unknown; effective_from: string; effective_to: string | null;
};
type Organization = { id: string; name: string; slug: string | null };
type Subscription = {
  id: string; organization_id: string; plan_version_id: string; billing_cycle: string; status: string; starts_at: string;
  renews_at: string | null; ends_at: string | null; is_current: boolean; source: string;
};
type Capacity = { organization_id: string; seats_limit: number | null };
type RetentionPolicy = { id: string; organization_id: string | null; data_category: string; legal_basis: string; retention_months: number; action_after_expiry: string; status: string };
type ControlMetrics = { tenants?: number; active_tenants?: number; active_users?: number; pending_invitations?: number; accepted_invitations?: number; seats_limit?: number; seats_used?: number; seats_reserved?: number; seats_available?: number; trials_active?: number; subscriptions_active?: number; subscriptions_suspended?: number };
type PlanView = Plan & { version: PlanVersion | null };
type SubscriptionView = Subscription & { organization: string; plan: string; seats: number | null; price: string };

type PlanDraft = {
  id: string | null; code: string; name: string; description: string; status: string; currency: string; priceMonthly: string;
  priceAnnual: string; seats: string; trialDays: string; featured: boolean; displayOrder: string; selection: GoldenAccessSelection; reason: string;
  benefits: string; isPublic: boolean; isQaOnly: boolean; selfServiceEnabled: boolean; quoteOnly: boolean;
};
const emptyPlan = (): PlanDraft => ({
  id: null, code: "", name: "", description: "", status: "draft", currency: "EUR", priceMonthly: "", priceAnnual: "",
  seats: "1", trialDays: "15", featured: false, displayOrder: "100", selection: { moduleKeys: [], scopeKeys: [], entitlementKeys: [] }, reason: "",
  benefits: "", isPublic: true, isQaOnly: false, selfServiceEnabled: true, quoteOnly: false,
});

const customLicenceCopy = {
  offered: ["Offerte", "Complimentary"],
  pilot: ["Pilote", "Pilot"],
  partner: ["Partenaire", "Partner"],
} as const;

type AssignmentDraft = {
  kind: "plan" | CustomManualLicenceKind; modules: string[]; seats: string; expectedSubscriptionId: string | null;
  includeQualityAdvanced: boolean;
  permanentOffered: boolean;
  organizationId: string; planVersionId: string; cycle: string; status: string; startsAt: string; renewsAt: string; endsAt: string; reason: string;
};
type LicenceTransitionDraft = { subscription: SubscriptionView; action: ManualLicenceAction; endsAt: string; reason: string };
const licenceTransitionCopy = {
  extend: { fr: "Prolonger", en: "Extend", icon: CalendarClock },
  suspend: { fr: "Suspendre", en: "Suspend", icon: Pause },
  reactivate: { fr: "Réactiver", en: "Reactivate", icon: Play },
  revoke: { fr: "Révoquer", en: "Revoke", icon: Ban },
} as const;
type RetentionDraft = { id: string | null; organizationId: string | null; dataCategory: string; legalBasis: string; retentionMonths: string; actionAfterExpiry: string; status: string; reason: string };
const emptyRetention = (): RetentionDraft => ({ id: null, organizationId: null, dataCategory: "", legalBasis: "", retentionMonths: "12", actionAfterExpiry: "review", status: "draft", reason: "" });

const subscriptionColumns = "id,organization_id,plan_version_id,billing_cycle,status,starts_at,renews_at,ends_at,is_current,source";

async function loadSaasControlPlane(operationsOnly: boolean) {
  const unused = Promise.resolve({ data: null, error: null });
  const readSubscriptions = operationsOnly
    ? readCurrentManualLicencePages<Subscription>((offset,limit) => supabase.from("platform_subscriptions")
      .select(subscriptionColumns, { count: "exact" })
      .eq("is_current", true)
      .order("organization_id")
      .range(offset, offset+limit-1)).then((data) => ({ data, error: null }))
    : supabase.from("platform_subscriptions").select(subscriptionColumns);
  const [founder, corePlans, catalogPlans, coreVersions, enrichedVersions, organizations, subscriptions, capacities, retentionPolicies, controlPlane] = await Promise.all([
    supabase.rpc("is_platform_superadmin"),
    supabase.from("platform_plans").select("id,code,name,description,status,featured,display_order").order("display_order"),
    operationsOnly ? unused : supabase.from("platform_plans").select("id,is_public,is_qa_only,self_service_enabled,quote_only").order("display_order"),
    supabase.from("platform_plan_versions").select("id,plan_id,version,currency,price_monthly,price_annual,included_seats,trial_days,entitlements,quotas,effective_from,effective_to").order("version", { ascending: false }),
    operationsOnly ? unused : supabase.from("platform_plan_versions").select("id,benefits").order("version", { ascending: false }),
    supabase.from("organizations").select("id,name,slug").order("name"),
    readSubscriptions,
    operationsOnly ? unused : supabase.from("organization_admin_capacity").select("organization_id,seats_limit"),
    operationsOnly ? unused : supabase.from("privacy_retention_policies").select("id,organization_id,data_category,legal_basis,retention_months,action_after_expiry,status").order("data_category"),
    operationsOnly ? unused : supabase.rpc("get_platform_admin_control_plane"),
  ]);
  for (const result of [corePlans, coreVersions, organizations, subscriptions]) if (result.error) throw new Error(result.error.message);
  if (capacities.error && !(demoLicence && missingSubscriptionCapacity(capacities.error))) {
    throw new Error(capacities.error.message);
  }
  const catalogById = new Map(((catalogPlans.error ? [] : catalogPlans.data || []) as Array<Pick<Plan, "id" | "is_public" | "is_qa_only" | "self_service_enabled" | "quote_only">>).map((plan) => [plan.id, plan]));
  const benefitsById = new Map(((enrichedVersions.error ? [] : enrichedVersions.data || []) as Array<Pick<PlanVersion, "id" | "benefits">>).map((version) => [version.id, version.benefits]));
  const planRows = ((corePlans.data || []) as Array<Omit<Plan, "is_public" | "is_qa_only" | "self_service_enabled" | "quote_only">>).map((plan) => ({
    ...plan,
    is_public: catalogById.get(plan.id)?.is_public ?? null,
    is_qa_only: catalogById.get(plan.id)?.is_qa_only ?? null,
    self_service_enabled: catalogById.get(plan.id)?.self_service_enabled ?? null,
    quote_only: catalogById.get(plan.id)?.quote_only ?? null,
  }));
  const versionRows = ((coreVersions.data || []) as Array<Omit<PlanVersion, "benefits">>).map((version) => ({
    ...version,
    benefits: benefitsById.get(version.id) ?? [],
  }));
  const currentVersion = new Map<string, PlanVersion>();
  for (const version of versionRows) if (!currentVersion.has(version.plan_id) || version.effective_to === null) currentVersion.set(version.plan_id, version);
  const planViews = planRows.map((plan) => ({ ...plan, version: currentVersion.get(plan.id) || null }));
  const versionById = new Map(versionRows.map((version) => [version.id, version]));
  const planById = new Map(planRows.map((plan) => [plan.id, plan]));
  const orgById = new Map(((organizations.data || []) as Organization[]).map((organization) => [organization.id, organization]));
  const capacityByOrg = new Map(((capacities.data || []) as Capacity[]).map((capacity) => [capacity.organization_id, capacity]));
  const subscriptionRows = (subscriptions.data || []) as Subscription[];
  const subscriptionViews = subscriptionRows.filter((subscription) => subscription.is_current).map((subscription) => {
    const version = versionById.get(subscription.plan_version_id);
    const plan = version ? planById.get(version.plan_id) : undefined;
    const amount = subscription.billing_cycle === "annual" ? version?.price_annual : version?.price_monthly;
    return {
      ...subscription,
      organization: orgById.get(subscription.organization_id)?.name || "Organisation non disponible",
      plan: plan?.name || unavailable,
      seats: capacityByOrg.get(subscription.organization_id)?.seats_limit ?? version?.included_seats ?? null,
      price: amount == null ? unavailable : formatCurrency(amount, version?.currency || "EUR"),
    };
  });
  return {
    founder: founder.data === true && !founder.error,
    plans: planViews,
    versions: versionRows,
    organizations: (organizations.data || []) as Organization[],
    subscriptions: subscriptionViews,
    subscriptionHistory: subscriptionRows,
    catalogAvailable: !catalogPlans.error && !enrichedVersions.error,
    retentionAvailable: !retentionPolicies.error,
    retentionPolicies: (retentionPolicies.error ? [] : retentionPolicies.data || []) as RetentionPolicy[],
    metrics: controlPlane.error ? null : controlPlane.data as ControlMetrics,
  };
}

export default function AdminSaasControlPlane({ view, operationsOnly = false, actorId, licenceContext = {state:"all"} }: Readonly<{
  view: "subscriptions" | "plans";
  operationsOnly?: boolean;
  actorId?: string;
  licenceContext?:OrganizationLicenceContext;
}>) {
  const router = useRouter();
  const operating = useRef(false);
  const [selectedLicenceId, setSelectedLicenceId] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["admin-saas-control-plane", operationsOnly, actorId],
    queryFn: () => loadSaasControlPlane(operationsOnly),
    enabled: !operationsOnly || (demoLicence && view === "subscriptions" && Boolean(actorId)),
  });
  const english = useP6SelectorLanguage() === "EN";
  const licenceTargets = useQuery({
    queryKey: ["admin-manual-subscription-targets", actorId],
    enabled: demoLicence && view === "subscriptions" && query.data?.founder === true,
    queryFn: async () => manualLicenceTargets(await supabase.rpc("p6_admin_manual_subscription_targets" as never)),
  });
  const permanentLicenceTargets = useQuery({
    queryKey: ["admin-permanent-manual-subscription-targets", actorId],
    enabled: demoLicence && view === "subscriptions" && query.data?.founder === true,
    queryFn: async () => manualLicenceTargets(await supabase.rpc("p6_admin_manual_subscription_targets" as never,
      {p_permanent_offered:true} as never)),
  });
  const lifecycleTargets = useQuery({
    queryKey: ["admin-manual-subscription-lifecycle-targets", actorId],
    enabled: demoLicence && view === "subscriptions" && query.data?.founder === true,
    queryFn: async () => {
      const result = await supabase.rpc("p6_admin_manual_subscription_lifecycle_targets" as never);
      return { ids: manualLicenceLifecycleIds(result), unavailable: Boolean(result.error) };
    },
  });
  const [licenceTransition, setLicenceTransition] = useState<LicenceTransitionDraft | null>(null);
  const [planDraft, setPlanDraft] = useState<PlanDraft | null>(null);
  const [assignment, setAssignment] = useState<AssignmentDraft | null>(null);
  const [retentionDraft, setRetentionDraft] = useState<RetentionDraft | null>(null);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [search, setSearch] = useState("");
  const [organizationFilter, setOrganizationFilter] = useState("");
  const [planFilter, setPlanFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [cycleFilter, setCycleFilter] = useState("");
  const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>({});

  const plans = useMemo(() => query.data?.plans || [], [query.data?.plans]);
  const commercialPlans = useMemo(
    () => plans.filter((plan) => plan.is_public === true && plan.is_qa_only !== true && plan.status === "active"),
    [plans],
  );
  const subscriptions = useMemo(() => query.data?.subscriptions || [], [query.data?.subscriptions]);
  const organizations = query.data?.organizations ?? [];
  const lifecycleRows = lifecycleTargets.isFetching ? [] : subscriptions.filter((row) => lifecycleTargets.data?.ids.includes(row.id)&&
    (licenceContext.state==="all"||licenceContext.state==="target"&&row.organization_id===licenceContext.id));
  const verifiedAssignmentIds = licenceTargets.data?.ids ?? [];
  const knownOrganizationIds = new Set(organizations.map(({ id }) => id));
  const missingLabelIds = demoLicence && view === "subscriptions" && query.data?.founder
    ? [...new Set([...verifiedAssignmentIds, ...lifecycleRows.map(({ organization_id }) => organization_id)])]
      .filter((id) => !knownOrganizationIds.has(id))
    : [];
  const registryOrganizations = useQueries({ queries: missingLabelIds.map((id) => ({
    queryKey: ["admin-manual-licence-organization-label", actorId, id],
    queryFn: () => readManualLicenceOrganization(id, (field, reference) => supabase.rpc("p6_admin_platform_organization_registry" as never, {
      p_offset: 0, p_field: field, p_query: reference,
    } as never)),
    staleTime: 60_000,
  })) }).flatMap(({ data }) => data ? [data] : []);
  const referenceLabel = english ? "Reference" : "Référence";
  const availableOrganizationLabels = [...organizations, ...registryOrganizations];
  const manualOrganizationLabel = (id: string) =>
    availableOrganizationLabels.find((organization) => organization.id === id)?.name ?? `${referenceLabel} ${id}`;
  const assignmentOrganizations = demoLicence
    ? organizationLicenceTargets(manualLicenceOrganizations(availableOrganizationLabels, verifiedAssignmentIds, referenceLabel),licenceContext)
    : organizations;
  const assignmentPlans = assignableManualLicencePlans(plans.filter((plan) => !customManualLicencePlanKind(plan.code)), query.data?.versions ?? []);
  const targetVersionId = assignment?.kind === "plan" ? assignment.planVersionId || null : null;
  const customOptions = useQuery({
    queryKey: ["admin-custom-manual-licence-options", actorId, assignment?.organizationId],
    enabled: demoLicence && view === "subscriptions" && query.data?.founder === true &&
      assignmentOrganizations.some(({ id }) => id === assignment?.organizationId),
    queryFn: async () => {
      const organizationId = assignment?.organizationId;
      if (!organizationId) return null;
      const result = await supabase.rpc("p6_admin_custom_manual_licence_options" as never, { p_tenant: organizationId } as never);
      return customManualLicenceOptions(result, organizationId);
    },
  });
  const selectableLicenceModules = customOptions.isFetching ? [] : customOptions.data?.modules ?? [];
  const featureOptions = useQuery({
    queryKey: ["admin-custom-manual-licence-feature-options", actorId, assignment?.organizationId, assignment?.expectedSubscriptionId],
    enabled: demoLicence && view === "subscriptions" && query.data?.founder === true &&
      Boolean(assignment?.kind !== "plan" && assignment?.modules.includes("quality")) &&
      selectableLicenceModules.includes("quality") && assignmentOrganizations.some(({ id }) => id === assignment?.organizationId),
    queryFn: async () => {
      if (!assignment) return false;
      const result = await supabase.rpc("p6_admin_custom_manual_licence_feature_options" as never,
        { p_tenant: assignment.organizationId } as never);
      return customManualLicenceFeatureAvailable(result, assignment.organizationId, assignment.expectedSubscriptionId);
    },
  });
  const canIncludeQualityAdvanced = featureOptions.data === true && !featureOptions.isFetching &&
    assignment?.modules.includes("quality") === true && selectableLicenceModules.includes("quality");
  const currentVersionId = assignment
    ? subscriptions.find((subscription) => subscription.organization_id === assignment.organizationId)?.plan_version_id ?? null
    : null;
  const assignmentPreview = useQuery({
    queryKey: ["admin-manual-licence-preview", actorId, targetVersionId, currentVersionId],
    enabled: demoLicence && view === "subscriptions" && query.data?.founder === true &&
      Boolean(targetVersionId) && assignmentOrganizations.some((organization) => organization.id === assignment?.organizationId),
    queryFn: async () => {
      if (!targetVersionId) return null;
      const versions = [...new Set([targetVersionId, currentVersionId].filter((id): id is string => id !== null))];
      const result = await supabase.from("canonical_plan_entitlements" as never)
        .select("plan_version_id,entitlement_key,enabled", { count: "exact" })
        .in("plan_version_id", versions).like("entitlement_key", "module.%");
      return manualLicenceModulePreview(result, targetVersionId, currentVersionId);
    },
  });
  const verifyAssignmentCoverage = demoLicence && view === "subscriptions" && query.data?.founder === true &&
    assignmentOrganizations.some(({ id }) => id === assignment?.organizationId);
  const coverageCatalogue = useQuery({
    queryKey: ["admin-manual-licence-feature-catalogue", actorId], enabled: verifyAssignmentCoverage,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("p6_admin_feature_catalog" as never);
      return error ? null : parseAdminPlatformFeatureCatalogue(data);
    },
  });
  const planAllocations = useQuery({
    queryKey: ["admin-manual-licence-feature-allocations", actorId, targetVersionId],
    enabled: verifyAssignmentCoverage && Boolean(targetVersionId),
    queryFn: async () => {
      if (!targetVersionId) return null;
      const result = await supabase.from("canonical_plan_entitlements" as never)
        .select("plan_version_id,entitlement_key,enabled,quota", { count: "exact" }).eq("plan_version_id", targetVersionId);
      return manualLicencePlanAllocations(result, targetVersionId);
    },
  });
  const shownCoverage = coverageCatalogue.isFetching || !coverageCatalogue.data || !assignment ? null
    : assignment.kind !== "plan" ? manualLicenceCapabilityCoverage(coverageCatalogue.data, {
      modules: assignment.modules, includeQualityAdvanced: assignment.includeQualityAdvanced && canIncludeQualityAdvanced,
    })
    : planAllocations.isFetching || !planAllocations.data ? null
    : manualLicenceCapabilityCoverage(coverageCatalogue.data, planAllocations.data);
  const coverageCopy = english
    ? { included: "Included", excluded: "Not included", planned: "Planned", contract: "Separate contract", unknown: "Activation pending" }
    : { included: "Inclus", excluded: "Non inclus", planned: "Prévu", contract: "Contrat distinct", unknown: "Activation à confirmer" };
  const locale = english ? "en" : "fr";
  const moduleNames = (keys: readonly string[]) => keys.map((key) => {
    const label = domainLabel(key, locale);
    return label === domainLabel("", locale) ? key : label;
  }).join(", ");
  const preview = assignmentPreview.isFetching ? null : assignmentPreview.data;
  const selectedAssignmentPlan=assignmentPlans.find(plan=>plan.version.id===assignment?.planVersionId);
  const canOfferPermanent=Boolean(assignment?.kind==="plan"&&assignment.status==="active"&&selectedAssignmentPlan&&
    !selectedAssignmentPlan.code.startsWith("qa-manual-")&&!permanentLicenceTargets.isFetching&&
    permanentLicenceTargets.data?.ids.includes(assignment.organizationId));
  const assignmentValid = demoLicence && !!assignment &&
    assignmentOrganizations.some((organization) => organization.id === assignment.organizationId) &&
    (!assignment.permanentOffered||canOfferPermanent)&&
    validManualLicence(assignment) && (assignment.kind === "plan"
      ? assignmentPlans.some((plan) => plan.version.id === assignment.planVersionId)
      : validCustomManualLicence(assignment.kind, assignment.modules, assignment.seats, selectableLicenceModules) &&
        (!assignment.includeQualityAdvanced || canIncludeQualityAdvanced));
  const licenceUnavailable = demoLicence && (
    (licenceTargets.isPending || licenceTargets.isFetching) ? (english ? "Checking licence assignment…" : "Vérification de l’attribution des licences…")
      : licenceTargets.data?.state === "not_deployed" ? (english ? "Manual licence assignment is not deployed." : "La commande d’attribution manuelle est en attente de déploiement.")
      : licenceTargets.data?.state === "restricted" ? (english ? "Assignment requires an AAL2 Founder session and an eligible DEMO organization." : "L’attribution requiert une session Founder AAL2 et une organisation DEMO éligible.")
      : !licenceTargets.data || licenceTargets.data.state === "unavailable" ? (english ? "Licence authorization could not be verified." : "La vérification de l’autorisation d’attribution est indisponible.")
      : !assignmentOrganizations.length ? (licenceContext.state==="all"
        ? (english ? "No eligible organization is visible." : "Aucune organisation éligible n’est visible.")
        : (english ? "This organization is not eligible for licence assignment." : "L’attribution de licence est indisponible pour cette organisation."))
      : "");
  const openAssignment = (subscription?: SubscriptionView) => {
    setFeedback(null);
    const planVersionId = subscription?.plan_version_id;
    const organizationId = subscription?.organization_id || assignmentOrganizations[0]?.id;
    if(!assignmentOrganizations.some(({id})=>id===organizationId)||!organizationId)return;
    setAssignment({
      kind: "plan", modules: [], seats: "", includeQualityAdvanced: false, permanentOffered:false,
      expectedSubscriptionId: query.data?.subscriptions.find(row=>row.organization_id===organizationId)?.id??null,
      organizationId,
      planVersionId: assignmentPlans.some((plan) => plan.version.id === planVersionId)
        ? planVersionId! : assignmentPlans[0]?.version.id || "",
      cycle: "manual",
      status: subscription?.status === "trialing" ? "trialing" : "active",
      startsAt: demoLicence ? new Date().toISOString().slice(0,10) : subscription?.starts_at.slice(0,10) || new Date().toISOString().slice(0,10),
      renewsAt: demoLicence ? "" : subscription?.renews_at?.slice(0,10) || "",
      endsAt: subscription?.ends_at?.slice(0,10) || "",
      reason: "",
    });
  };
  const subscriptionEvolution = useMemo(() => {
    const firstStartByTenant = new Map<string, number>();
    for (const subscription of query.data?.subscriptionHistory || []) {
      const startedAt = Date.parse(subscription.starts_at);
      if (!Number.isFinite(startedAt)) continue;
      const current = firstStartByTenant.get(subscription.organization_id);
      if (current === undefined || startedAt < current) firstStartByTenant.set(subscription.organization_id, startedAt);
    }
    const byMonth = new Map<string, { date: number; added: number }>();
    for (const startedAt of firstStartByTenant.values()) {
      const date = new Date(startedAt);
      const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
      const existing = byMonth.get(key);
      byMonth.set(key, { date: Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1), added: (existing?.added || 0) + 1 });
    }
    return [...byMonth.values()].sort((a, b) => a.date - b.date).reduce<Array<{ label: string; count: number }>>((points, point) => {
      const previousTotal = points.at(-1)?.count || 0;
      return [...points, {
        label: new Intl.DateTimeFormat("fr-FR", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(point.date)),
        count: previousTotal + point.added,
      }];
    }, []);
  }, [query.data?.subscriptionHistory]);
  const subscriptionValue = (row: SubscriptionView, key: string) => String(({
    organization: row.organization, plan: row.plan, status: subscriptionStatePresentation(row.status).label, cycle: subscriptionCycleLabel(row.billing_cycle), price: row.price,
    seats: row.seats ?? unavailable, start: formatDate(row.starts_at), renewal: formatDate(row.renews_at),
    end: formatDate(row.ends_at), source: row.source === "stripe_future" ? "Billing connecté" : "Administration manuelle",
  } as Record<string, unknown>)[key] ?? "—");
  const visibleSubscriptions = subscriptions.filter((row) =>
    (!search || Object.values(row).join(" ").toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr"))) &&
    (!organizationFilter || row.organization === organizationFilter) && (!planFilter || row.plan === planFilter) &&
    (!statusFilter || row.status === statusFilter) && (!cycleFilter || row.billing_cycle === cycleFilter) &&
    Object.entries(columnFilters).every(([key, selected]) => !selected.length || selected.includes(subscriptionValue(row, key))),
  );
  const planDistribution = useMemo(() => Array.from(subscriptions.reduce((map, row) => map.set(row.plan, (map.get(row.plan) || 0) + 1), new Map<string, number>())).map(([label, count]) => ({ label, count })), [subscriptions]);
  const statusDistribution = useMemo(() => Array.from(subscriptions.reduce((map, row) => map.set(row.status, (map.get(row.status) || 0) + 1), new Map<string, number>())).map(([status, count]) => ({ ...subscriptionStatePresentation(status), count })), [subscriptions]);
  const seatData = [{ label: "Utilisés", count: p6ChartMetric(query.data?.metrics?.seats_used) }, { label: "Réservés", count: p6ChartMetric(query.data?.metrics?.seats_reserved) }, { label: "Disponibles", count: p6ChartMetric(query.data?.metrics?.seats_available) }];
  const activationData = [{ label: "Invitations", count: p6ChartMetric(query.data?.metrics?.pending_invitations) }, { label: "Activées", count: p6ChartMetric(query.data?.metrics?.accepted_invitations) }];
  const chartColors = ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#f43f5e", "#8b5cf6"];
  const editPlan = (plan: PlanView) => setPlanDraft({
    id: plan.id, code: plan.code, name: plan.name, description: plan.description || "", status: plan.status,
    currency: plan.version?.currency || "EUR", priceMonthly: plan.version?.price_monthly?.toString() || "",
    priceAnnual: plan.version?.price_annual?.toString() || "", seats: String(plan.version?.included_seats || 1),
    trialDays: String(plan.version?.trial_days || 0), featured: plan.featured, displayOrder: String(plan.display_order),
    selection: decodeGoldenAccessSelection(plan.version?.entitlements), reason: "",
    benefits: Array.isArray(plan.version?.benefits) ? plan.version.benefits.map(String).join("\n") : "",
    isPublic: plan.is_public === true, isQaOnly: plan.is_qa_only === true, selfServiceEnabled: plan.self_service_enabled === true, quoteOnly: plan.quote_only === true,
  });
  const editPlanStatus = (plan: PlanView, status: "active" | "archived") => setPlanDraft({
    id: plan.id, code: plan.code, name: plan.name, description: plan.description || "", status,
    currency: plan.version?.currency || "EUR", priceMonthly: plan.version?.price_monthly?.toString() || "",
    priceAnnual: plan.version?.price_annual?.toString() || "", seats: String(plan.version?.included_seats || 1),
    trialDays: String(plan.version?.trial_days || 0), featured: plan.featured, displayOrder: String(plan.display_order),
    selection: decodeGoldenAccessSelection(plan.version?.entitlements), reason: "",
    benefits: Array.isArray(plan.version?.benefits) ? plan.version.benefits.map(String).join("\n") : "",
    isPublic: status === "active" && plan.is_qa_only !== true ? plan.is_public === true : false,
    isQaOnly: plan.is_qa_only === true, selfServiceEnabled: status === "active" && plan.is_qa_only !== true ? plan.self_service_enabled === true : false,
    quoteOnly: plan.quote_only === true,
  });
  const savePlan = async () => {
    if (!planDraft) return;
    setPending(true); setFeedback(null);
    const result = await (supabase.rpc as unknown as (name: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>)("manage_platform_plan_v2", {
      p_plan_id: planDraft.id, p_code: planDraft.code, p_name: planDraft.name, p_description: planDraft.description || null,
      p_status: planDraft.status, p_currency: planDraft.currency, p_price_monthly: planDraft.priceMonthly ? Number(planDraft.priceMonthly) : null,
      p_price_annual: planDraft.priceAnnual ? Number(planDraft.priceAnnual) : null, p_included_seats: Number(planDraft.seats),
      p_trial_days: Number(planDraft.trialDays), p_entitlements: encodeGoldenAccessSelection(planDraft.selection), p_quotas: {}, p_featured: planDraft.featured,
      p_benefits: planDraft.benefits.split("\n").map((value) => value.trim()).filter(Boolean),
      p_display_order: Number(planDraft.displayOrder), p_is_public: planDraft.isPublic, p_is_qa_only: planDraft.isQaOnly,
      p_self_service_enabled: planDraft.selfServiceEnabled, p_quote_only: planDraft.quoteOnly, p_reason: planDraft.reason.trim(),
    });
    setPending(false);
    if (result.error) { setFeedback({ tone: "error", message: result.error.message }); return; }
    await queryClient.invalidateQueries({ queryKey: ["admin-saas-control-plane"] });
    setFeedback({ tone: "success", message: "Plan enregistré, versionné et audité." });
    setPlanDraft(null);
  };
  const saveAssignment = async () => {
    if (!demoLicence || view !== "subscriptions" || query.data?.founder !== true ||
        !assignment || !assignmentValid || pending || operating.current) return;
    operating.current = true;
    setPending(true); setFeedback(null);
    try {
      const start=assignment.startsAt?new Date(`${assignment.startsAt}T00:00:00Z`).toISOString():null;
      const end=assignment.endsAt?new Date(`${assignment.endsAt}T00:00:00Z`).toISOString():null;
      const planArguments = {
        p_organization_id:assignment.organizationId,p_plan_version_id:assignment.planVersionId,p_billing_cycle:"manual",
        p_status:assignment.status,p_starts_at:start,p_renews_at:null,p_ends_at:end,p_reason:assignment.reason.trim(),
      };
      const customArguments = {
        p_tenant: assignment.organizationId, p_expected_subscription: assignment.expectedSubscriptionId,
        p_kind: assignment.kind, p_modules: assignment.modules, p_seats: Number(assignment.seats),
        p_starts_at:start,p_ends_at:end,p_reason:assignment.reason.trim(),
      };
      const result = assignment.kind !== "plan" ? assignment.includeQualityAdvanced
        ? await supabase.rpc("p6_admin_assign_custom_manual_licence_features" as never,
          { ...customArguments, p_features: [customQualityAdvancedEntitlement] } as never)
        : await supabase.rpc("p6_admin_assign_custom_manual_licence" as never, customArguments as never)
        : assignment.permanentOffered
          ? await supabase.rpc("assign_platform_subscription" as never,{...planArguments,p_permanent_offered:true,
            p_expected_subscription_id:assignment.expectedSubscriptionId} as never)
          : await supabase.rpc("assign_platform_subscription",planArguments);
      if (result.error) {
        if (result.error.code === "40001") {
          await queryClient.invalidateQueries({ queryKey: ["admin-saas-control-plane"] });
          router.refresh();
          setAssignment(null);
          setFeedback({ tone: "error", message: english ? "The current licence changed. Reopen its actions." : "La licence courante a changé. Rouvrez ses actions." });
          return;
        }
        setFeedback({ tone: "error", message: manualLicenceFailure(result.error.message, locale) });
        return;
      }
      const receipt = result.data as { subscription_id?: unknown; organization_id?: unknown; status?: unknown } | null;
      if (!receipt || typeof receipt.subscription_id !== "string" ||
          receipt.organization_id !== assignment.organizationId || receipt.status !== assignment.status ||
          (assignment.permanentOffered&&!permanentManualLicenceReceipt(receipt,assignment.planVersionId))||
          (assignment.kind !== "plan" && !customManualLicenceReceipt(receipt, assignment))) {
        router.refresh();
        setFeedback({ tone: "error", message: english ? "The result could not be verified. Check the current licence." : "Le résultat est incertain. Vérifiez la licence courante." });
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-saas-control-plane"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-manual-subscription-lifecycle-targets"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-permanent-manual-subscription-targets"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-manual-licence-history"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-subscriptions-golden"] }),
        queryClient.invalidateQueries({ queryKey: ["account-access-golden"] }),
      ]);
      router.refresh();
      setFeedback({ tone: "success", message: english ? "Manual licence recorded and audited." : "Licence manuelle enregistrée et auditée." });
      setAssignment(null);
    } catch (error) {
      setFeedback({ tone: "error", message: manualLicenceFailure(error, locale) });
    } finally {
      operating.current = false;
      setPending(false);
    }
  };
  const licenceExtension = licenceTransition ? manualLicenceExtension(licenceTransition.endsAt, licenceTransition.subscription.ends_at) : null;
  const licenceTransitionValid = Boolean(licenceTransition &&
    manualLicenceActions(licenceTransition.subscription, lifecycleTargets.data?.ids ?? []).includes(licenceTransition.action) &&
    licenceTransition.reason.trim().length >= 12 && licenceTransition.reason.trim().length <= 500 &&
    (licenceTransition.action !== "extend" || licenceExtension !== null));
  const saveLicenceTransition = async () => {
    if (!demoLicence || view !== "subscriptions" || query.data?.founder !== true ||
        !licenceTransition || !licenceTransitionValid || pending || operating.current) return;
    operating.current = true;
    const { subscription, action, reason } = licenceTransition;
    setPending(true);
    setFeedback(null);
    const refresh = () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-saas-control-plane"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-manual-subscription-lifecycle-targets"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-permanent-manual-subscription-targets"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-manual-licence-history"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-subscriptions-golden"] }),
      queryClient.invalidateQueries({ queryKey: ["account-access-golden"] }),
    ]);
    try {
      const result = await supabase.rpc("p6_admin_manual_subscription_transition" as never, {
        p_organization_id: subscription.organization_id,
        p_expected_subscription_id: subscription.id,
        p_action: action,
        p_ends_at: action === "extend" ? licenceExtension : null,
        p_reason: reason.trim(),
      } as never);
      if (result.error) {
        if (result.error.code === "40001") {
          await refresh();
          router.refresh();
          setFeedback({ tone: "error", message: english ? "The current licence changed. Reopen its actions." : "La licence courante a changé. Rouvrez ses actions." });
          return;
        }
        throw new Error(result.error.message);
      }
      const updated = result.data as { subscription_id?: unknown; organization_id?: unknown } | null;
      if (!updated || typeof updated.subscription_id !== "string" || updated.subscription_id === subscription.id ||
          updated.organization_id !== subscription.organization_id) {
        await refresh();
        setFeedback({ tone: "error", message: english ? "The result could not be verified. Check the current licence." : "Le résultat est incertain. Vérifiez la licence courante." });
        return;
      }
      await refresh();
      router.refresh();
      setFeedback({ tone: "success", message: english ? "Licence updated and recorded in the audit log." : "Licence mise à jour et journalisée." });
      setLicenceTransition(null);
    } catch (error) {
      setFeedback({ tone: "error", message: manualLicenceFailure(error, locale) });
    } finally {
      operating.current = false;
      setPending(false);
    }
  };
  const editRetention = (policy: RetentionPolicy) => setRetentionDraft({ id: policy.id, organizationId: policy.organization_id, dataCategory: policy.data_category, legalBasis: policy.legal_basis, retentionMonths: String(policy.retention_months), actionAfterExpiry: policy.action_after_expiry, status: policy.status, reason: "" });
  const saveRetention = async () => {
    if (!retentionDraft) return;
    setPending(true); setFeedback(null);
    const result = await (supabase.rpc as unknown as (name: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>)('manage_privacy_retention_policy', {
      p_policy_id: retentionDraft.id, p_organization_id: retentionDraft.organizationId,
      p_data_category: retentionDraft.dataCategory, p_legal_basis: retentionDraft.legalBasis,
      p_retention_months: Number(retentionDraft.retentionMonths), p_action_after_expiry: retentionDraft.actionAfterExpiry,
      p_status: retentionDraft.status, p_reason: retentionDraft.reason.trim(),
    });
    setPending(false);
    if (result.error) { setFeedback({ tone: "error", message: result.error.message }); return; }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-saas-control-plane"] }),
      queryClient.invalidateQueries({ queryKey: ["account-privacy"] }),
    ]);
    setFeedback({ tone: "success", message: "Politique de conservation enregistrée et auditée ; aucune purge automatique n’est exécutée." });
    setRetentionDraft(null);
  };

  if (operationsOnly && (!demoLicence || view !== "subscriptions" || !actorId)) return null;
  if (query.isLoading) return <GoldenBlock icon={CreditCard} title="Control Plane abonnements"><p className="text-sm text-slate-500">Chargement…</p></GoldenBlock>;
  if (query.error || !query.data) return <GoldenBlock icon={CreditCard} title="Control Plane abonnements" semantic="alert"><p role="alert" className="text-sm text-rose-700 dark:text-rose-300">Source canonique indisponible : {query.error instanceof Error ? query.error.message : "erreur inconnue"}</p></GoldenBlock>;

  const licenceDrawers = <>
    {licenceTransition && <GoldenDrawer
      title={licenceTransitionCopy[licenceTransition.action][english ? "en" : "fr"]}
      subtitle={manualOrganizationLabel(licenceTransition.subscription.organization_id)}
      onClose={() => { if (!pending) setLicenceTransition(null); }}
      footer={<div className="flex justify-end gap-2">
        <button type="button" className={goldenSecondaryButtonClassName} disabled={pending}
          onClick={() => setLicenceTransition(null)}>{english ? "Cancel" : "Annuler"}</button>
        <button type="button" className={goldenPrimaryButtonClassName} disabled={pending || !licenceTransitionValid}
          onClick={saveLicenceTransition}>{english ? "Confirm" : "Confirmer"}</button>
      </div>}>
      {feedback?.tone === "error" && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{feedback.message}</p>}
      <GoldenFormSection title={english ? "Licence and reason" : "Licence et motif"}
        description={english ? "This operation creates a version and an audit entry." : "Une version et une trace d’audit sont enregistrées."}>
        {licenceTransition.action === "extend" && <label>
          <span className="text-xs font-bold">{english ? "New expiry (00:00 UTC)" : "Nouvelle échéance (00 h UTC)"}</span>
          <input type="date" className={goldenInputClassName} value={licenceTransition.endsAt}
            onChange={(event) => setLicenceTransition({ ...licenceTransition, endsAt: event.target.value })} />
        </label>}
        <label className="md:col-span-2">
          <span className="text-xs font-bold">{english ? "Reason (12–500 characters)" : "Motif (12 à 500 caractères)"}</span>
          <textarea maxLength={500} className={goldenInputClassName} value={licenceTransition.reason}
            onChange={(event) => setLicenceTransition({ ...licenceTransition, reason: event.target.value })} />
        </label>
        {licenceTransition.action === "revoke" && <p className="md:col-span-2 text-sm text-rose-700 dark:text-rose-300">
          {english ? "Access from this licence ends immediately. This licence cannot be reactivated." : "Les accès issus de cette licence prennent fin immédiatement. Cette licence ne peut pas être réactivée."}
        </p>}
      </GoldenFormSection>
    </GoldenDrawer>}

    {assignment && <GoldenDrawer title={english ? "Assign a DEMO licence" : "Attribuer une licence DEMO"}
      subtitle={english ? "Manual, time-limited access. No payment or automatic renewal." : "Accès manuel à durée limitée, sans paiement ni renouvellement automatique."}
      onClose={() => { if (!pending) setAssignment(null); }} footer={<div className="flex justify-end gap-2"><button type="button" className={goldenSecondaryButtonClassName} disabled={pending} onClick={() => setAssignment(null)}>{english ? "Cancel" : "Annuler"}</button><button type="button" className={goldenPrimaryButtonClassName} disabled={pending || !assignmentValid} onClick={saveAssignment}>{pending ? (english ? "Saving…" : "Enregistrement…") : (english ? "Save licence" : "Enregistrer la licence")}</button></div>}>
      {feedback && <p role={feedback.tone === "error" ? "alert" : "status"} className={`rounded-xl border p-3 text-xs font-bold ${feedback.tone === "error" ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/35 dark:text-rose-200" : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200"}`}>{feedback.message}</p>}
      <GoldenFormSection title={english ? "Organization and plan" : "Tenant et plan"} description={english ? "Choose an eligible organization and a current plan version." : "Choisissez une organisation éligible et une version active du plan."}>
        <label><span className="text-xs font-bold">{english?"Organization":"Organisation"}</span><select className={`${goldenInputClassName} mt-1`} value={assignment.organizationId} disabled={licenceContext.state!=="all"} onChange={(event) => {
          const organizationId = event.target.value;
          setAssignment({ ...assignment, organizationId, kind: "plan", status: "active",permanentOffered:false,
            modules: [], seats: "", includeQualityAdvanced: false,
            expectedSubscriptionId:query.data?.subscriptions.find(row=>row.organization_id===organizationId)?.id??null });
        }}>{assignmentOrganizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}</select></label>
        {(selectableLicenceModules.length > 0 || assignment.kind !== "plan") && <label>
          <span className="text-xs font-bold">{english ? "Offer" : "Offre"}</span>
          <select className={`${goldenInputClassName} mt-1`} value={assignment.kind} onChange={(event) => {
            const kind = event.target.value as AssignmentDraft["kind"];
            setAssignment({ ...assignment, kind, status: kind === "pilot" ? "trialing" : "active",permanentOffered:false,
              includeQualityAdvanced: kind !== "plan" && assignment.includeQualityAdvanced,
              expectedSubscriptionId: kind === "plan" ? query.data?.subscriptions.find(row=>row.organization_id===assignment.organizationId)?.id??null
                : customOptions.data?.currentSubscriptionId ?? null });
          }}>
            <option value="plan">{english ? "Existing plan" : "Plan existant"}</option>
            {customManualLicenceKinds.map((kind) => <option key={kind} value={kind}>
              {customLicenceCopy[kind][english ? 1 : 0]} {english ? "· custom modules" : "· modules sur mesure"}
            </option>)}
          </select>
        </label>}
        {assignment.kind === "plan" ? <>
          <label><span className="text-xs font-bold">Plan / version</span><select className={`${goldenInputClassName} mt-1`} value={assignment.planVersionId} onChange={(event) => setAssignment({ ...assignment, planVersionId: event.target.value,permanentOffered:false })}>{assignmentPlans.map((plan) => <option key={plan.version.id} value={plan.version.id}>{plan.name} · v{plan.version.version} · {plan.version.included_seats} {english ? "seats" : "sièges"}</option>)}</select></label>
          <label><span className="text-xs font-bold">{english ? "Licence type" : "Type de licence"}</span><select className={`${goldenInputClassName} mt-1`} value={assignment.status} onChange={(event) => setAssignment({ ...assignment, status: event.target.value,permanentOffered:false })}><option value="trialing">{english ? "Pilot / trial" : "Pilote / essai"}</option><option value="active">{english ? "Complimentary" : "Offerte"}</option></select></label>
        </> : <label>
          <span className="text-xs font-bold">{english ? "Seat limit" : "Limite de sièges"}</span>
          <input type="number" min="1" step="1" className={`${goldenInputClassName} mt-1`} value={assignment.seats}
            onChange={(event) => setAssignment({ ...assignment, seats: event.target.value })} />
        </label>}
        <label><span className="text-xs font-bold">{english ? 'Start' : 'Début'}</span><input type="date" max={new Date().toISOString().slice(0,10)} className={`${goldenInputClassName} mt-1`} value={assignment.startsAt} onChange={(event) => setAssignment({ ...assignment, startsAt: event.target.value })} /></label>
        {(canOfferPermanent||assignment.permanentOffered)&&<label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={assignment.permanentOffered} disabled={pending} onChange={event=>{
            const permanentOffered=event.currentTarget.checked;
            setAssignment({...assignment,permanentOffered,endsAt:permanentOffered?"":assignment.endsAt});
          }}/>
          {english?"Complimentary licence with no expiry":"Licence offerte sans échéance"}
        </label>}
        {!assignment.permanentOffered&&<label><span className="text-xs font-bold">{english ? 'Expiry date (UTC, exclusive)' : 'Échéance (UTC, exclue)'}</span><input type="date" required className={`${goldenInputClassName} mt-1`} value={assignment.endsAt} onChange={(event) => setAssignment({ ...assignment, endsAt: event.target.value })} /></label>}
        <div className="flex items-end"><p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs font-semibold text-sky-900 dark:border-sky-900 dark:bg-sky-950/35 dark:text-sky-100"><CalendarClock className="mr-2 inline h-4 w-4" />{assignment.permanentOffered
          ? english?"The current licence stays in history. The offered access continues until an authorized administrator suspends, revokes or replaces it.":"La licence courante reste dans l’historique. L’accès offert reste actif jusqu’à sa suspension, sa révocation ou son remplacement par un administrateur habilité."
          : english ? "Saving replaces the current manual licence. The previous licence stays in history. Access from this licence ends at midnight UTC on the selected date." : "L’enregistrement remplace la licence manuelle courante et conserve son historique. L’accès lié à cette licence prend fin à minuit UTC à la date choisie."}</p></div>
      </GoldenFormSection>
      {assignment.kind !== "plan" ? <GoldenFormSection title={english ? "Included modules" : "Modules inclus"}
        description={english ? "Select the modules included in this contract. The offer does not grant user permissions." : "Sélectionnez les modules souscrits. L’offre n’accorde aucun droit utilisateur."}>
        {selectableLicenceModules.length === 0 ? <p role="status" className="md:col-span-2 text-sm">
          {english ? "The module catalogue is unavailable." : "Le catalogue des modules est indisponible."}
        </p> : <fieldset className="grid gap-2 sm:grid-cols-2 md:col-span-2">
          <legend className="sr-only">{english ? "Included modules" : "Modules inclus"}</legend>
          {selectableLicenceModules.map((key) => <label key={key} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={assignment.modules.includes(key)} onChange={(event) => {
              const modules = event.target.checked ? [...assignment.modules, key] : assignment.modules.filter((module) => module !== key);
              setAssignment({ ...assignment, modules, includeQualityAdvanced: modules.includes("quality") && assignment.includeQualityAdvanced });
            }} />
            {moduleNames([key])}
          </label>)}
        </fieldset>}
        {(canIncludeQualityAdvanced || assignment.includeQualityAdvanced) && <div className="space-y-1 md:col-span-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={assignment.includeQualityAdvanced} onChange={(event) =>
              setAssignment({ ...assignment, includeQualityAdvanced: event.target.checked })} />
            {english ? "Advanced Quality (Audits, nonconformities and CAPA)" : "Qualité avancée (Audits, non-conformités et CAPA)"}
          </label>
          {!canIncludeQualityAdvanced && <p role="status" className="text-sm">{english
            ? "This option is no longer verified. Clear it to save a module-only offer."
            : "Cette option ne peut plus être vérifiée. Décochez-la pour enregistrer une offre limitée aux modules."}</p>}
        </div>}
      </GoldenFormSection> : <GoldenFormSection title={english ? "Modules in the selected version" : "Modules de la version sélectionnée"}
        description={english ? "Plan coverage only. Each person’s role and access limits still apply." : "Périmètre souscrit du plan. Le rôle et les restrictions de chaque personne continuent de s’appliquer."}>
        {assignmentPreview.isFetching ? <p role="status" className="md:col-span-2 text-sm">
          {english ? "Checking the coverage of this version…" : "Vérification du périmètre de cette version…"}
        </p> : !preview ? <p role="status" className="md:col-span-2 text-sm">
          {english ? "The catalogue did not provide complete coverage for these versions." : "Le catalogue n’a pas fourni un périmètre complet pour ces versions."}
        </p> : <dl className="grid gap-3 text-sm md:col-span-2">
          <div><dt className="font-semibold">{english ? "Included modules" : "Modules inclus"}</dt>
            <dd>{moduleNames(preview.target) || (english ? "No module declared" : "Aucun module déclaré")}</dd></div>
          {preview.current && (preview.added.length > 0 || preview.removed.length > 0) && <>
            <div><dt className="font-semibold">{english ? "Added compared with the current contract" : "Ajoutés par rapport au contrat courant"}</dt>
              <dd>{moduleNames(preview.added) || (english ? "None" : "Aucun")}</dd></div>
            <div><dt className="font-semibold">{english ? "Removed compared with the current contract" : "Retirés par rapport au contrat courant"}</dt>
              <dd>{moduleNames(preview.removed) || (english ? "None" : "Aucun")}</dd></div>
          </>}
        </dl>}
      </GoldenFormSection>}
      {assignment.kind === "plan" || assignment.modules.length > 0 ? <details className="space-y-2 text-sm">
        <summary className="cursor-pointer font-semibold">{english ? "Commercial features by module" : "Fonctionnalités commerciales par module"}</summary>
        <p>{english
          ? "Catalogue coverage of this offer. Features can share a module entitlement or require a separate entitlement. User permissions are evaluated separately."
          : "Périmètre commercial de cette offre. Une fonctionnalité peut partager le droit du module ou nécessiter un droit dédié. Les droits utilisateur sont évalués séparément."}</p>
        {coverageCatalogue.isFetching || (assignment.kind === "plan" && planAllocations.isFetching)
          ? <p role="status">{english ? "Checking the catalogue…" : "Vérification du catalogue…"}</p>
          : shownCoverage === null
            ? <p role="status">{english ? "The feature coverage is unavailable." : "Le périmètre des fonctionnalités est indisponible."}</p>
            : shownCoverage.length === 0
              ? <p>{english ? "No feature is listed for the modules covered by this offer." : "Le catalogue ne répertorie aucune fonctionnalité pour les modules couverts par cette offre."}</p>
              : <ul className="space-y-2">
                {shownCoverage.map(({ feature, basis, state }) => <li key={feature.feature_key} className="rounded border p-2">
                  <p className="font-medium">{feature.fr_label} <span className="font-normal text-muted-foreground">· {feature.module_label}</span></p>
                  <p>{coverageCopy[state]} · {basis === "module" ? (english ? "Module entitlement" : "Droit du module")
                    : (english ? "Separate entitlement" : "Droit dédié")} <code>{feature.entitlement_key}</code></p>
                </li>)}
              </ul>}
      </details> : null}
      <GoldenFormSection title={english ? "Audit" : "Traçabilité"} description={english ? "Every assignment is recorded in history and audit." : "Toute affectation est historisée et auditée."}><label className="md:col-span-2"><span className="text-xs font-bold">{english ? "Reason (12 characters minimum)" : "Motif (12 caractères minimum)"}</span><textarea className={`${goldenInputClassName} mt-1 min-h-20 py-3`} value={assignment.reason} maxLength={500} onChange={(event) => setAssignment({ ...assignment, reason: event.target.value })} /></label></GoldenFormSection>
    </GoldenDrawer>}

  </>;

  if (operationsOnly) {
    if (!query.data.founder) return null;
    const selected = lifecycleRows.find((row) => row.id === selectedLicenceId);
    const historyReady = !licenceTargets.isFetching && licenceTargets.data?.state === "available" &&
      assignmentOrganizations.length > 0;
    const planHistoryLabels = new Map(plans.map((plan) => [plan.id, plan.name]));
    return <section aria-label={english ? "Manual DEMO licences" : "Licences manuelles DEMO"} className="space-y-3">
      {licenceContext.state!=="all"&&<div className="flex flex-wrap items-center gap-2 text-[13px]">
        {licenceContext.state==="target"?`${english?"Selected organization":"Organisation sélectionnée"} · ${manualOrganizationLabel(licenceContext.id)}`:
          (english?"Invalid organization reference":"Référence d’organisation invalide")}
        <Link href="/platform/admin/subscriptions" className={goldenSecondaryButtonClassName}>{english?"All organizations":"Toutes les organisations"}</Link>
      </div>}
      <div className="flex flex-wrap items-end gap-3">
        <button type="button" className={goldenPrimaryButtonClassName}
          disabled={pending || Boolean(licenceUnavailable)} onClick={() => openAssignment()}>
          <Plus className="h-4 w-4" />{english ? "Assign a licence" : "Attribuer une licence"}
        </button>
        {historyReady && <button type="button" className={goldenSecondaryButtonClassName} disabled={pending}
          onClick={() => setHistoryOpen(true)}>{english ? "Licence history" : "Historique des licences"}</button>}
        {lifecycleRows.length > 0 && <label className="min-w-52">
          <span className="text-xs font-semibold">{english ? "Current licence" : "Licence courante"}</span>
          <select className={goldenInputClassName} value={selectedLicenceId} disabled={pending}
            onChange={(event) => setSelectedLicenceId(event.target.value)}>
            <option value="">{english ? "Select a licence" : "Choisir une licence"}</option>
            {lifecycleRows.map((row) => <option key={row.id} value={row.id}>{manualOrganizationLabel(row.organization_id)} · {row.plan}</option>)}
          </select>
        </label>}
        {selected && manualLicenceActions(selected, lifecycleTargets.data?.ids ?? []).map((action) => (
          <button key={action} type="button" className={goldenSecondaryButtonClassName} disabled={pending}
            onClick={() => { setFeedback(null); setLicenceTransition({ subscription: selected, action, endsAt: "", reason: "" }); }}>
            {licenceTransitionCopy[action][english ? "en" : "fr"]}
          </button>
        ))}
      </div>
      {licenceUnavailable && <p className="text-xs text-muted-foreground" role="status">{licenceUnavailable}</p>}
      {(lifecycleTargets.isPending || lifecycleTargets.isFetching || lifecycleTargets.data?.unavailable) && <p className="text-xs text-muted-foreground" role="status">
        {(lifecycleTargets.isPending || lifecycleTargets.isFetching)
          ? (english ? "Checking licence actions…" : "Vérification des actions de licence…")
          : (english ? "Licence actions are not available." : "Les actions de licence sont indisponibles.")}
      </p>}
      {feedback && !assignment && !licenceTransition && <p role={feedback.tone === "error" ? "alert" : "status"} className="text-sm">{feedback.message}</p>}
      {licenceDrawers}
      {historyReady && historyOpen && <AdminManualLicenceHistory actorId={actorId}
        organizations={assignmentOrganizations} english={english} onClose={() => setHistoryOpen(false)}
        plans={(query.data.versions ?? []).flatMap((version) => {
          const label = planHistoryLabels.get(version.plan_id);
          return label ? [{ id: version.id, label: label + " · v" + version.version }] : [];
        })}/>}
    </section>;
  }

  const planColumns: GoldenColumn<PlanView>[] = [
    { key: "plan", label: "Plan", value: (row) => row.name, render: (row) => <PersonCell value={`${row.name} · ${row.code}`} /> },
    { key: "status", label: "Statut", value: (row) => row.status, render: (row) => <StatusCell value={row.status} /> },
    { key: "catalog", label: "Catalogue", value: (row) => row.is_qa_only === true ? "Fixture QA" : row.is_public === true ? "Public" : row.is_public === false ? "Privé" : "Métadonnées indisponibles", render: (row) => <StatusCell value={row.is_qa_only === true ? "qa" : row.is_public === true ? "active" : "inactive"} label={row.is_qa_only === true ? "Fixture QA" : row.is_public === true ? "Public" : row.is_public === false ? "Privé" : "Métadonnées indisponibles"} /> },
    { key: "version", label: "Version", value: (row) => row.version?.version || "—" },
    { key: "monthly", label: "Prix mensuel", value: (row) => row.version?.price_monthly == null ? unavailable : formatCurrency(row.version.price_monthly, row.version.currency) },
    { key: "annual", label: "Prix annuel", value: (row) => row.version?.price_annual == null ? unavailable : formatCurrency(row.version.price_annual, row.version.currency) },
    { key: "seats", label: "Sièges inclus", value: (row) => row.version?.included_seats ?? unavailable },
    { key: "trial", label: "Essai", value: (row) => row.version ? `${row.version.trial_days} jours` : unavailable },
    { key: "modules", label: "Modules inclus", value: (row) => decodeGoldenAccessSelection(row.version?.entitlements).moduleKeys.join(", ") || unavailable, render: (row) => <CompactListCell values={decodeGoldenAccessSelection(row.version?.entitlements).moduleKeys} emptyLabel={unavailable} /> },
  ];
  const subscriptionColumnsBase: GoldenColumn<SubscriptionView>[] = [
    { key: "organization", label: "Tenant", value: (row) => row.organization, render: (row) => <PersonCell value={row.organization} /> },
    { key: "plan", label: "Plan", value: (row) => row.plan, render: (row) => <SecondaryLabelCell value={row.plan} /> },
    { key: "status", label: "Statut", value: (row) => subscriptionStatePresentation(row.status).label, render: (row) => <P6SemanticBadge label={subscriptionStatePresentation(row.status).label} tone={subscriptionStatePresentation(row.status).tone} /> },
    { key: "cycle", label: "Cycle", value: (row) => subscriptionCycleLabel(row.billing_cycle) },
    { key: "price", label: "Prix de référence", value: (row) => row.price },
    { key: "seats", label: "Sièges limite", value: (row) => row.seats ?? unavailable },
    { key: "start", label: "Début", value: (row) => formatDate(row.starts_at) },
    { key: "renewal", label: "Renouvellement", value: (row) => formatDate(row.renews_at) },
    { key: "end", label: "Fin", value: (row) => formatDate(row.ends_at) },
    { key: "source", label: "Source", value: (row) => row.source === "stripe_future" ? "Billing connecté" : "Administration manuelle" },
  ];
  const subscriptionColumns: GoldenColumn<SubscriptionView>[] = subscriptionColumnsBase.map((column) => ({
    ...column,
    headerAddon: <GoldenColumnFilter label={column.label} values={[...new Set(subscriptions.map((row) => subscriptionValue(row, column.key)))]} selected={columnFilters[column.key] || []} onChange={(selection) => setColumnFilters((current) => ({ ...current, [column.key]: selection }))} />,
  }));

  return <div className="space-y-4">
    {feedback && <p role={feedback.tone === "error" ? "alert" : "status"} className={`rounded-xl border p-3 text-xs font-bold ${feedback.tone === "error" ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/35 dark:text-rose-200" : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200"}`}>{feedback.message}</p>}
    {view === "plans" ? <>
      <GoldenBlock icon={Tags} title="Catalogue commercial P6ONE" subtitle="Lecture décisionnelle des offres actives. L’offre recommandée et le plan actuel d’un tenant restent deux notions distinctes." semantic="finance" counter={commercialPlans.length}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {commercialPlans.map((plan) => {
            const access = decodeGoldenAccessSelection(plan.version?.entitlements);
            const benefits = Array.isArray(plan.version?.benefits) ? plan.version.benefits.map(String).filter(Boolean) : [];
            return <article key={plan.id} className={`rounded-2xl border p-4 ${plan.featured ? "border-indigo-400 bg-indigo-50/70 ring-2 ring-indigo-100 dark:border-indigo-700 dark:bg-indigo-950/30 dark:ring-indigo-950" : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"}`}>
              <div className="flex min-h-7 items-center justify-between gap-2">
                <h3 className="text-lg font-black text-slate-950 dark:text-white">{plan.name}</h3>
                {plan.featured && <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-[10px] font-black uppercase text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200">Recommandé</span>}
              </div>
              <p className="mt-2 min-h-12 text-sm text-slate-600 dark:text-slate-300">{plan.description || "Positionnement à compléter."}</p>
              <p className="mt-4 text-2xl font-black text-indigo-700 dark:text-indigo-300">{plan.quote_only ? "Sur devis" : plan.version?.price_monthly == null ? unavailable : `${formatCurrency(plan.version.price_monthly, plan.version.currency)} / mois`}</p>
              {!plan.quote_only && plan.version?.price_annual != null && <p className="mt-1 text-xs font-bold text-indigo-600 dark:text-indigo-300">{formatCurrency(plan.version.price_annual, plan.version.currency)} / an · 12 mois pour le prix de 10</p>}
              <p className="mt-1 text-xs font-semibold text-slate-500">{plan.version?.included_seats ?? unavailable} siège(s) · {plan.version?.trial_days ? `${plan.version.trial_days} jours d’essai` : "Sans essai"}</p>
              <ul className="mt-4 space-y-2 text-sm text-slate-700 dark:text-slate-200">
                {benefits.slice(0, 4).map((benefit) => <li key={benefit} className="flex gap-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />{benefit}</li>)}
              </ul>
              <div className="mt-4 flex flex-wrap gap-1.5">{access.moduleKeys.map((key) => <span key={key} className="rounded-full border border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">{moduleLabel(key)}</span>)}</div>
            </article>;
          })}
        </div>
      </GoldenBlock>
      <GoldenBlock icon={Tags} title="Plans & tarifs" subtitle={query.data.catalogAvailable ? "Catalogue versionné : une évolution crée une nouvelle version sans réécrire l’historique." : "Le schéma du catalogue commercial n’est pas encore actif sur cet environnement ; les mutations sont masquées pour éviter tout faux succès."} semantic="finance" counter={plans.length} right={query.data.founder && query.data.catalogAvailable ? <button type="button" className={goldenPrimaryButtonClassName} onClick={() => setPlanDraft(emptyPlan())}><Plus className="h-4 w-4" />Créer un plan</button> : undefined}>
        <GoldenTable rows={plans} columns={planColumns} label="Plans plateforme" actions={query.data.founder && query.data.catalogAvailable ? (row) => <ActionMenu label={row.name} archived={row.status !== "active"} onView={() => editPlan(row)} onEdit={() => editPlan(row)} onArchive={row.status === "active" ? () => editPlanStatus(row, "archived") : undefined} onReactivate={row.status !== "active" ? () => editPlanStatus(row, "active") : undefined} /> : undefined} emptyMessage="Aucun plan canonique disponible." />
      </GoldenBlock>
      {query.data.founder && <GoldenBlock icon={ShieldCheck} title="Politiques de conservation" subtitle={query.data.retentionAvailable ? "Configuration Founder auditable ; revue, archivage ou candidat à validation humaine, sans purge automatique." : "La source de politiques n’est pas active sur cet environnement ; aucune action n’est exposée."} semantic="information" counter={query.data.retentionPolicies.length} right={query.data.retentionAvailable ? <button type="button" className={goldenSecondaryButtonClassName} onClick={() => setRetentionDraft(emptyRetention())}><Plus className="h-4 w-4" />Ajouter une politique</button> : undefined}>
        <GoldenTable rows={query.data.retentionPolicies} columns={[
          { key: "category", label: "Catégorie", value: (row) => row.data_category, render: (row) => <PersonCell value={row.data_category} /> },
          { key: "basis", label: "Base légale", value: (row) => row.legal_basis },
          { key: "duration", label: "Durée", value: (row) => `${row.retention_months} mois` },
          { key: "expiry", label: "Après échéance", value: (row) => row.action_after_expiry },
          { key: "status", label: "Statut", value: (row) => row.status, render: (row) => <StatusCell value={row.status} /> },
        ] satisfies GoldenColumn<RetentionPolicy>[]} label="Politiques de conservation" actions={query.data.retentionAvailable ? (row) => <ActionMenu label={row.data_category} onView={() => editRetention(row)} onEdit={() => editRetention(row)} /> : undefined} emptyMessage={query.data.retentionAvailable ? "Aucune politique publiée. Aucune purge automatique n’est exécutée." : "Source de politiques indisponible."} />
      </GoldenBlock>}
    </> : <>
      {query.data.founder && <>
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <GoldenKpi icon={Building2} label="Tenants" value={query.data.metrics?.tenants ?? query.data.organizations.length} description="Organisations canoniques visibles au Founder." tone="indigo" />
          <GoldenKpi icon={CreditCard} label="Abonnements actifs" value={query.data.metrics?.subscriptions_active ?? subscriptions.filter((row) => row.status === "active").length} description="Souscriptions courantes actives." tone="indigo" />
          <GoldenKpi icon={CalendarClock} label="Essais" value={query.data.metrics?.trials_active ?? subscriptions.filter((row) => row.status === "trialing").length} description="Tenants en période d’essai." tone="amber" />
          <GoldenKpi icon={CreditCard} label="Résiliations programmées" value={subscriptions.filter((row) => row.status === "cancel_at_period_end").length} description="Fin de période, réactivation possible." tone="rose" />
          <GoldenKpi icon={Users} label="Sièges total" value={query.data.metrics?.seats_limit ?? unavailable} description="Capacité contractuelle configurée." tone="indigo" />
          <GoldenKpi icon={Users} label="Sièges utilisés" value={query.data.metrics?.seats_used ?? unavailable} description="Memberships actifs distincts." tone="emerald" />
          <GoldenKpi icon={Users} label="Sièges disponibles" value={query.data.metrics?.seats_available ?? unavailable} description={`${query.data.metrics?.seats_reserved ?? unavailable} réservé(s) par invitation.`} tone="emerald" />
          <GoldenKpi icon={Users} label="Utilisateurs actifs" value={query.data.metrics?.active_users ?? unavailable} description="Utilisateurs avec membership actif." tone="indigo" />
          <GoldenKpi icon={CalendarClock} label="Invitations en attente" value={query.data.metrics?.pending_invitations ?? unavailable} description="Invitations pending ou sent non expirées." tone="amber" />
        </section>
        <P6ChartGrid>
          <ProjectChartPanel title="Répartition par offre" description="Abonnements courants issus du catalogue versionné." exportConfig={{ type: "donut", data: planDistribution, nameKey: "label", series: [{ key: "count", label: "Tenants", color: "#4f46e5" }] }}><ResponsiveContainer width="100%" height={260}><PieChart><Pie data={planDistribution} dataKey="count" nameKey="label" innerRadius={52} outerRadius={90}>{planDistribution.map((entry, index) => <Cell key={entry.label} fill={chartColors[index % chartColors.length]} />)}</Pie><Tooltip /><Legend /></PieChart></ResponsiveContainer></ProjectChartPanel>
          <ProjectChartPanel title="Tenants par statut" description="Trial, active, suspendue ou résiliée selon les souscriptions réelles." exportConfig={{ type: "donut", data: statusDistribution, nameKey: "label", series: [{ key: "count", label: "Tenants", color: "#0ea5e9" }] }}><ResponsiveContainer width="100%" height={260}><PieChart><Pie data={statusDistribution} dataKey="count" nameKey="label" innerRadius={52} outerRadius={90}>{statusDistribution.map((entry, index) => <Cell key={entry.label} fill={chartColors[index % chartColors.length]} />)}</Pie><Tooltip /><Legend /></PieChart></ResponsiveContainer></ProjectChartPanel>
          <ProjectChartPanel title="Utilisation des sièges" description="Utilisés, réservés par invitation et disponibles." exportConfig={{ type: "bar", data: seatData, nameKey: "label", series: [{ key: "count", label: "Sièges", color: "#10b981" }] }}><ResponsiveContainer width="100%" height={260}><BarChart data={seatData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#10b981" radius={[6,6,0,0]} /></BarChart></ResponsiveContainer></ProjectChartPanel>
          <ProjectChartPanel title="Activation utilisateurs" description="Invitations en attente et invitations acceptées réelles." exportConfig={{ type: "bar", data: activationData, nameKey: "label", series: [{ key: "count", label: "Utilisateurs", color: "#8b5cf6" }] }}><ResponsiveContainer width="100%" height={260}><BarChart data={activationData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#8b5cf6" radius={[6,6,0,0]} /></BarChart></ResponsiveContainer></ProjectChartPanel>
          <ProjectChartPanel title="Évolution des abonnements" description="Cumul des tenants à partir de leur première souscription canonique ; les changements de plan ne sont pas recomptés." exportConfig={{ type: "bar", data: subscriptionEvolution, nameKey: "label", series: [{ key: "count", label: "Tenants abonnés", color: "#0f766e" }] }}><ResponsiveContainer width="100%" height={260}><BarChart data={subscriptionEvolution}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#0f766e" radius={[6,6,0,0]} /></BarChart></ResponsiveContainer></ProjectChartPanel>
          <GoldenBlock icon={Tags} title="Adoption des modules" subtitle="Mesure d’usage distincte des entitlements de plan." semantic="information"><p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Source de télémétrie produit non connectée. Aucun taux d’adoption n’est inventé à partir du seul catalogue.</p></GoldenBlock>
        </P6ChartGrid>
      </>}
      <GoldenFilterBlock resultCount={visibleSubscriptions.length} totalCount={subscriptions.length} active={Boolean(search || organizationFilter || planFilter || statusFilter || cycleFilter || Object.values(columnFilters).some((values) => values.length))} onReset={() => { setSearch(""); setOrganizationFilter(""); setPlanFilter(""); setStatusFilter(""); setCycleFilter(""); setColumnFilters({}); }} subtitle="Recherche puis filtres tenant, plan, statut et cycle ; le tableau et ses actions utilisent le résultat exact.">
        <label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" /><input aria-label="Rechercher un abonnement tenant" className={`${goldenInputClassName} pl-10`} placeholder="Tenant, plan, statut, cycle…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <select aria-label="Filtrer par organisation" className={goldenInputClassName} value={organizationFilter} onChange={(event) => setOrganizationFilter(event.target.value)}><option value="">Toutes les organisations</option>{[...new Set(subscriptions.map((row) => row.organization))].map((value) => <option key={value}>{value}</option>)}</select>
        <select aria-label="Filtrer par plan" className={goldenInputClassName} value={planFilter} onChange={(event) => setPlanFilter(event.target.value)}><option value="">Tous les plans</option>{[...new Set(subscriptions.map((row) => row.plan))].map((value) => <option key={value}>{value}</option>)}</select>
        <select aria-label="Filtrer par statut" className={goldenInputClassName} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="">Tous les statuts</option>{[...new Set(subscriptions.map((row) => row.status))].map((value) => <option key={value} value={value}>{subscriptionStatePresentation(value).label}</option>)}</select>
        <select aria-label="Filtrer par cycle" className={goldenInputClassName} value={cycleFilter} onChange={(event) => setCycleFilter(event.target.value)}><option value="">Tous les cycles</option>{[...new Set(subscriptions.map((row) => row.billing_cycle))].map((value) => <option key={value} value={value}>{subscriptionCycleLabel(value)}</option>)}</select>
      </GoldenFilterBlock>
      <GoldenBlock icon={Building2} title="Abonnements tenants" subtitle="Plan, cycle et capacité canonique. Le paiement reste explicitement séparé." semantic="finance" counter={visibleSubscriptions.length} right={query.data.founder && demoLicence ? (
        <button type="button" className={goldenPrimaryButtonClassName} disabled={Boolean(licenceUnavailable) || !assignmentPlans.length} onClick={() => openAssignment()}>
          <Plus className="h-4 w-4" />{demoLicence ? (english ? "Assign a licence" : "Attribuer une licence") : "Affecter un plan"}
        </button>
      ) : undefined}>
      {query.data.founder && licenceUnavailable && <p className="mb-3 text-xs text-muted-foreground" role="status">{licenceUnavailable}</p>}
      <GoldenTable rows={visibleSubscriptions} columns={subscriptionColumns} label="Abonnements tenants" actions={query.data.founder ? (row) => {
        if (!demoLicence || !assignmentOrganizations.some((organization) => organization.id === row.organization_id)) {
          return <span className="text-xs text-muted-foreground">{english ? "Read-only" : "Consultation"}</span>;
        }
        return <ActionMenu label={row.organization} onView={demoLicence ? undefined : () => openAssignment(row)}
          onEdit={() => openAssignment(row)}
          extraItems={demoLicence ? manualLicenceActions(row, lifecycleTargets.data?.ids ?? []).map((action) => ({
            icon: licenceTransitionCopy[action].icon,
            label: licenceTransitionCopy[action][english ? "en" : "fr"],
            ...(action === "revoke" ? { tone: "rose" as const } : {}),
            onSelect: () => { setFeedback(null); setLicenceTransition({ subscription: row, action, endsAt: "", reason: "" }); },
          })) : undefined} />;
      } : undefined} emptyMessage="Aucun abonnement tenant canonique ne correspond aux filtres. Aucune donnée Billing n’est simulée." />
      <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">Facturation non connectée : prix et cycle sont des références de plan ; aucun paiement, facture ou revenu n’est inventé.</p>
    </GoldenBlock></>}

    {planDraft && <GoldenDrawer title={planDraft.id ? "Nouvelle version du plan" : "Créer un plan"} subtitle="Plan, tarification, sièges, modules et quotas versionnés" onClose={() => setPlanDraft(null)} footer={<div className="flex justify-end gap-2"><button type="button" className={goldenSecondaryButtonClassName} onClick={() => setPlanDraft(null)}>Annuler</button><button type="button" className={goldenPrimaryButtonClassName} disabled={pending || planDraft.name.trim().length < 2 || planDraft.code.trim().length < 2 || Number(planDraft.seats) < 1 || planDraft.reason.trim().length < 12} onClick={savePlan}>{pending ? "Enregistrement…" : "Enregistrer la version"}</button></div>}>
      {feedback && <p role={feedback.tone === "error" ? "alert" : "status"} className={`rounded-xl border p-3 text-xs font-bold ${feedback.tone === "error" ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/35 dark:text-rose-200" : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200"}`}>{feedback.message}</p>}
      <GoldenFormSection title="Définition du plan" description="Le code devient stable ; chaque sauvegarde ultérieure crée une version tarifaire.">
        <label><span className="text-xs font-bold">Code</span><input className={`${goldenInputClassName} mt-1`} value={planDraft.code} disabled={Boolean(planDraft.id)} onChange={(event) => setPlanDraft({ ...planDraft, code: event.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "") })} /></label>
        <label><span className="text-xs font-bold">Nom</span><input className={`${goldenInputClassName} mt-1`} value={planDraft.name} onChange={(event) => setPlanDraft({ ...planDraft, name: event.target.value })} /></label>
        <label className="md:col-span-2"><span className="text-xs font-bold">Description</span><textarea className={`${goldenInputClassName} mt-1 min-h-20 py-3`} value={planDraft.description} onChange={(event) => setPlanDraft({ ...planDraft, description: event.target.value })} /></label>
        <label className="md:col-span-2"><span className="text-xs font-bold">Bénéfices principaux (un par ligne)</span><textarea className={`${goldenInputClassName} mt-1 min-h-24 py-3`} value={planDraft.benefits} onChange={(event) => setPlanDraft({ ...planDraft, benefits: event.target.value })} /></label>
        <label><span className="text-xs font-bold">Statut</span><select className={`${goldenInputClassName} mt-1`} value={planDraft.status} onChange={(event) => setPlanDraft({ ...planDraft, status: event.target.value })}><option value="draft">Brouillon</option><option value="active">Actif</option><option value="inactive">Inactif</option><option value="archived">Archivé</option></select></label>
        <label className="flex items-center gap-2 pt-6 text-xs font-bold"><input type="checkbox" checked={planDraft.featured} onChange={(event) => setPlanDraft({ ...planDraft, featured: event.target.checked })} />Plan mis en avant</label>
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-bold dark:border-slate-700"><input type="checkbox" checked={planDraft.isPublic} disabled={planDraft.isQaOnly} onChange={(event) => setPlanDraft({ ...planDraft, isPublic: event.target.checked })} />Visible dans le catalogue</label>
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-bold dark:border-slate-700"><input type="checkbox" checked={planDraft.selfServiceEnabled} disabled={planDraft.isQaOnly || planDraft.quoteOnly} onChange={(event) => setPlanDraft({ ...planDraft, selfServiceEnabled: event.target.checked })} />Changement self-service</label>
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-bold dark:border-slate-700"><input type="checkbox" checked={planDraft.quoteOnly} onChange={(event) => setPlanDraft({ ...planDraft, quoteOnly: event.target.checked, selfServiceEnabled: event.target.checked ? false : planDraft.selfServiceEnabled, priceMonthly: event.target.checked ? "" : planDraft.priceMonthly, priceAnnual: event.target.checked ? "" : planDraft.priceAnnual })} />Sur devis</label>
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-bold dark:border-slate-700"><input type="checkbox" checked={planDraft.isQaOnly} onChange={(event) => setPlanDraft({ ...planDraft, isQaOnly: event.target.checked, isPublic: event.target.checked ? false : planDraft.isPublic, selfServiceEnabled: event.target.checked ? false : planDraft.selfServiceEnabled })} />Fixture QA uniquement</label>
      </GoldenFormSection>
      <GoldenFormSection title="Tarification et capacité" description="Montants de référence, sans transaction de paiement.">
        <label><span className="text-xs font-bold">Devise</span><input className={`${goldenInputClassName} mt-1`} maxLength={3} value={planDraft.currency} onChange={(event) => setPlanDraft({ ...planDraft, currency: event.target.value.toUpperCase() })} /></label>
        <label><span className="text-xs font-bold">Sièges inclus</span><input type="number" min="1" className={`${goldenInputClassName} mt-1`} value={planDraft.seats} onChange={(event) => setPlanDraft({ ...planDraft, seats: event.target.value })} /></label>
        <label><span className="text-xs font-bold">Prix mensuel</span><input type="number" min="0" step="0.01" disabled={planDraft.quoteOnly} className={`${goldenInputClassName} mt-1`} value={planDraft.priceMonthly} onChange={(event) => setPlanDraft({ ...planDraft, priceMonthly: event.target.value })} /></label>
        <label><span className="text-xs font-bold">Prix annuel</span><input type="number" min="0" step="0.01" disabled={planDraft.quoteOnly} className={`${goldenInputClassName} mt-1`} value={planDraft.priceAnnual} onChange={(event) => setPlanDraft({ ...planDraft, priceAnnual: event.target.value })} /></label>
        <label><span className="text-xs font-bold">Essai (jours)</span><input type="number" min="0" max="365" className={`${goldenInputClassName} mt-1`} value={planDraft.trialDays} onChange={(event) => setPlanDraft({ ...planDraft, trialDays: event.target.value })} /></label>
        <label><span className="text-xs font-bold">Ordre d’affichage</span><input type="number" className={`${goldenInputClassName} mt-1`} value={planDraft.displayOrder} onChange={(event) => setPlanDraft({ ...planDraft, displayOrder: event.target.value })} /></label>
      </GoldenFormSection>
      <GoldenFormSection title="Fonctionnalités incluses" description="Sélection canonique ; aucun identifiant technique libre."><GoldenAccessSelector value={planDraft.selection} onChange={(selection) => setPlanDraft({ ...planDraft, selection })} /></GoldenFormSection>
      <GoldenFormSection title="Traçabilité" description="La création et chaque nouvelle version sont auditées."><label className="md:col-span-2"><span className="text-xs font-bold">Motif (12 caractères minimum)</span><textarea className={`${goldenInputClassName} mt-1 min-h-20 py-3`} value={planDraft.reason} onChange={(event) => setPlanDraft({ ...planDraft, reason: event.target.value })} /></label></GoldenFormSection>
    </GoldenDrawer>}

    {licenceDrawers}

    {retentionDraft && <GoldenDrawer title={retentionDraft.id ? "Modifier la politique" : "Ajouter une politique"} subtitle="Configuration de conservation Founder sans suppression automatique" onClose={() => setRetentionDraft(null)} footer={<div className="flex justify-end gap-2"><button type="button" className={goldenSecondaryButtonClassName} onClick={() => setRetentionDraft(null)}>Annuler</button><button type="button" className={goldenPrimaryButtonClassName} disabled={pending || retentionDraft.dataCategory.trim().length < 2 || retentionDraft.legalBasis.trim().length < 2 || Number(retentionDraft.retentionMonths) < 1 || retentionDraft.reason.trim().length < 12} onClick={saveRetention}>{pending ? "Enregistrement…" : "Enregistrer la politique"}</button></div>}>
      <GoldenFormSection title="Règle de conservation" description="La règle est auditable. Toute action destructive reste soumise à une validation future distincte.">
        <label><span className="text-xs font-bold">Périmètre</span><select className={`${goldenInputClassName} mt-1`} value={retentionDraft.organizationId || ""} onChange={(event) => setRetentionDraft({ ...retentionDraft, organizationId: event.target.value || null })}><option value="">Plateforme</option>{query.data.organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}</select></label>
        <label><span className="text-xs font-bold">Catégorie de données</span><input className={`${goldenInputClassName} mt-1`} value={retentionDraft.dataCategory} onChange={(event) => setRetentionDraft({ ...retentionDraft, dataCategory: event.target.value })} /></label>
        <label className="md:col-span-2"><span className="text-xs font-bold">Base légale</span><input className={`${goldenInputClassName} mt-1`} value={retentionDraft.legalBasis} onChange={(event) => setRetentionDraft({ ...retentionDraft, legalBasis: event.target.value })} /></label>
        <label><span className="text-xs font-bold">Durée (mois)</span><input type="number" min="1" max="1200" className={`${goldenInputClassName} mt-1`} value={retentionDraft.retentionMonths} onChange={(event) => setRetentionDraft({ ...retentionDraft, retentionMonths: event.target.value })} /></label>
        <label><span className="text-xs font-bold">Après échéance</span><select className={`${goldenInputClassName} mt-1`} value={retentionDraft.actionAfterExpiry} onChange={(event) => setRetentionDraft({ ...retentionDraft, actionAfterExpiry: event.target.value })}><option value="review">Revue humaine</option><option value="archive">Archivage contrôlé</option><option value="anonymize_candidate">Candidat à anonymisation</option><option value="delete_candidate">Candidat à suppression</option></select></label>
        <label><span className="text-xs font-bold">Statut</span><select className={`${goldenInputClassName} mt-1`} value={retentionDraft.status} onChange={(event) => setRetentionDraft({ ...retentionDraft, status: event.target.value })}><option value="draft">Brouillon</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archivée</option></select></label>
        <label className="md:col-span-2"><span className="text-xs font-bold">Motif (12 caractères minimum)</span><textarea className={`${goldenInputClassName} mt-1 min-h-20 py-3`} value={retentionDraft.reason} onChange={(event) => setRetentionDraft({ ...retentionDraft, reason: event.target.value })} /></label>
      </GoldenFormSection>
    </GoldenDrawer>}
  </div>;
}
