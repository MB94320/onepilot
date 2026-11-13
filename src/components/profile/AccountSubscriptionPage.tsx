"use client";

import { use, useMemo, useRef, useState } from "react";
import {useSearchParams} from "next/navigation";
import {commercialBenefitLabel} from "@/lib/subscription/commercial";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CalendarClock, CheckCircle2, CreditCard, FileText, KeyRound, PackageCheck, RefreshCw, Scale, Search, XCircle } from "lucide-react";

import { subscriptionStatePresentation, subscriptionCycleLabel } from "@/lib/subscription/presentation";
import { domainLabel } from "@/lib/p6-ui/domainLabels";
import { P6SemanticBadge } from "@/components/p6/P6SemanticBadge";
import { applicablePublicCatalog } from "@/lib/subscription/catalogueSelection";
import { P6WorkflowSelector } from "@/components/p6/P6LocalSectionSelect";
import { P6Button, P6CoverageNotice, P6EmptyState } from "@/components/p6/P6Primitives";
import { P6ViewSwitcher } from "@/components/p6/P6ViewSwitcher";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { formatP6Currency, formatP6Number } from "@/lib/p6-ui/formatters";
import { accountCatalogAnnualOffer, accountCatalogState, getAccountCatalogCopy } from "./accountCatalogCopy";
import { P6ExportPolicyProvider } from "@/components/p6/P6ExportPolicy";
import SubscriptionCapabilityComparison from "@/components/profile/SubscriptionCapabilityComparison";
import { fetchCanonicalSeatUsage, hasCanonicalSeatMeasures } from "@/lib/subscription/canonicalSeatUsage";
import { accountAccessUsage, accountExportGranted } from "@/lib/subscription/accessUsage";
import type { PublicCapability } from "@/lib/subscription/capabilityComparison";
import AccountSectionTabs from "@/components/profile/AccountSectionTabs";
import { GoldenBlock, GoldenDrawer, GoldenFilterBlock, GoldenFormSection, GoldenHeader, GoldenKpi, goldenInputClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { GoldenTable, type GoldenColumn } from "@/components/golden/GoldenTable";
import { P6ColumnFilter } from "@/components/p6/P6ColumnFilter";
import {isColumnFilterActive,matchesColumnFilter,type ColumnFilter,type ColumnFilterValue} from "@/lib/p6-ui/columnFilters";
import { decodeGoldenAccessSelection, GOLDEN_ACCESS_GROUPS } from "@/components/golden/GoldenAccessSelector";
import { PersonCell, SecondaryLabelCell, StatusCell } from "@/components/golden/GoldenCells";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import ActionMenu from "@/components/ui/ActionMenu";
import AccessGrantOperatorDrawer, {
  isSuspendedAccess,
  type AccessGrantOperation,
  type OperableAccessSource,
} from "@/components/admin/AccessGrantOperatorDrawer";
import DataExportMenu, { type ExportColumn } from "@/components/ui/DataExportMenu";
import PageHelp from "@/components/ui/PageHelp";
import {P6BusinessForm} from "@/components/p6/P6BusinessForm";
import { useAuth } from "@/lib/AuthContext";
import type { AdminAccessRow } from "@/lib/admin/adminDirectory";
import {
  canonicalSubscriptionQueryKey,
  fetchCanonicalSubscription,
} from "@/lib/subscription/canonicalSubscription";
import { createClient } from "@/lib/supabase/client";

type AccessRow = { id: string; account: string; organization: string; accessType: string; offer: string; status: string; startsAt: string | null; endsAt: string | null; category: string; modules: string; scopes: string; updatedAt: string | null; grant: OperableAccessSource };
type CatalogPlan = { capabilities?: PublicCapability[]; plan_id: string; plan_version_id: string; version?: number; pricing_status?: string; code: string; name: string; description: string | null; featured: boolean; quote_only: boolean; self_service_enabled: boolean; currency: string; price_monthly: number | null; price_annual: number | null; included_seats: number; trial_days: number; entitlements: unknown; quotas: unknown; benefits: string[] };
type SubscriptionOperation = "CHANGE_PLAN" | "CHANGE_CYCLE" | "CANCEL_AT_PERIOD_END" | "REACTIVATE";
const unavailable = "Non configuré";
const formatDate = (value: string | null) => value && Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" }).format(new Date(value)) : "—";
const formatCurrency = (value: number, currency = "EUR") => new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency,
  currencyDisplay: "narrowSymbol",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}).format(value);
const moduleLabel = (key: string) => GOLDEN_ACCESS_GROUPS.find((group) => group.key === key)?.label || domainLabel(key);
const catalogDetails = (plan: CatalogPlan) => {
  const access = decodeGoldenAccessSelection(plan.entitlements);
  const canonicalModules = (Array.isArray(plan.entitlements) ? plan.entitlements : [])
    .filter((key): key is string => typeof key === "string" && key.startsWith("module."))
    .map((key) => key.slice(7))
    .map((key) => ({ resources: "hr", documents: "workspace", admin: "administration" } as Record<string, string>)[key] || key);
  const displayedModules = [...new Set([...access.moduleKeys, ...canonicalModules])];
  const quotaEntries = plan.quotas && typeof plan.quotas === "object" && !Array.isArray(plan.quotas)
    ? Object.entries(plan.quotas as Record<string, unknown>).filter(([, value]) => value !== null && value !== "")
    : [];
  return {
    moduleKeys: displayedModules,
    modules: displayedModules.map(moduleLabel),
    scopes: access.scopeKeys,
    permissions: access.entitlementKeys,
    quotas: quotaEntries.map(([key, value]) => `${key.replaceAll("_", " ")} : ${String(value)}`),
  };
};

async function invokeSubscriptionRpc<T>(client: ReturnType<typeof createClient>, name: string, args: Record<string, unknown>) {
  const rpc = client.rpc.bind(client) as unknown as (fn: string, values: Record<string, unknown>) => Promise<{ data: T | null; error: { message: string } | null }>;
  return rpc(name, args);
}

export default function AccountSubscriptionPage({ params }: Readonly<{ params: Promise<{ orgId: string }> }>) {
  const { orgId } = use(params);
  const catalogLanguage = useP6SelectorLanguage();
  const catalogLocale = catalogLanguage === "EN" ? "en" : "fr";
  const catalogCopy = getAccountCatalogCopy(catalogLanguage);
  const { rawUser } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [accessType, setAccessType] = useState("");
  const [status, setStatus] = useState("");
  const [organizationFilter, setOrganizationFilter] = useState("");
  const [expirationFilter, setExpirationFilter] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [offerFilter, setOfferFilter] = useState("");
  const [columnFilters, setColumnFilters] = useState<Record<string, ColumnFilterValue>>({});
  const [selected, setSelected] = useState<AccessRow | null>(null);
  const [accessOperation, setAccessOperation] = useState<{ grant: OperableAccessSource; operation: AccessGrantOperation } | null>(null);
  const searchParams=useSearchParams();
  const catalogOpen=searchParams.get("account.catalogue")==="1";
  const setAccountParam=(key:"account.catalogue"|"account.view",value:string|null)=>{
    const url=new URL(window.location.href);
    if(value===null)url.searchParams.delete(key);else url.searchParams.set(key,value);
    window.history.replaceState(null,"",`${url.pathname}${url.search}${url.hash}`);
  };
  const setCatalogOpen=(open:boolean)=>setAccountParam("account.catalogue",open?"1":null);
  const [catalogCycle, setCatalogCycle] = useState<"monthly" | "annual">("monthly");
  const [subscriptionOperation, setSubscriptionOperation] = useState<{ operation: SubscriptionOperation; plan?: CatalogPlan; cycle?: "monthly" | "annual" } | null>(null);
  const [subscriptionReason, setSubscriptionReason] = useState("");
  const [subscriptionFeedback, setSubscriptionFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const panelParam=searchParams.get("account.view");
  const subscriptionPanel=panelParam==="access"||panelParam==="usage"||panelParam==="analytics"?panelParam:"subscription";
  const setSubscriptionPanel=(value:"subscription"|"access"|"usage"|"analytics")=>setAccountParam("account.view",value==="subscription"?null:value);
  const tableRef = useRef<HTMLDivElement | null>(null);
  const query = useQuery({ queryKey: ["account-access-golden", orgId, rawUser?.id], enabled: Boolean(rawUser?.id), queryFn: async () => {
    const client = createClient();
    const request = client.from("organizations").select("id,name,slug");
    const organization = /^[0-9a-f-]{36}$/i.test(orgId) ? await request.eq("id", orgId).single() : await request.eq("slug", orgId).single();
    if (organization.error) throw organization.error;
    const [grants, membershipResult, founderResult, accessAuthorityResult] = await Promise.all([
      client.from("platform_access_grants").select("id,organization_id,user_id,external_email,module_key,submodule_keys,action_keys,access_level,status,starts_at,ends_at,suspended_at,can_export,can_share,updated_at,effect").eq("organization_id", organization.data.id).eq("user_id", rawUser!.id),
      client.from("organization_members").select("*").eq("organization_id", organization.data.id).eq("user_id", rawUser!.id).maybeSingle(),
      client.rpc("is_platform_superadmin"),
      invokeSubscriptionRpc<boolean>(client, "has_organization_role", {target_organization_id:organization.data.id,allowed_roles:["owner","admin"]}),
    ]);
    if (grants.error) throw grants.error;
    if (membershipResult.error) throw membershipResult.error;
    const sourceErrors = {
      founder: founderResult.error?.message || null,
    };
    if (
      process.env.NODE_ENV !== "production" &&
      Object.values(sourceErrors).some(Boolean)
    ) {
      console.warn("Account subscription source diagnostics", sourceErrors);
    }
    return { canManageAccess:accessAuthorityResult.data===true&&!accessAuthorityResult.error, organization: organization.data, grants: grants.data || [], membership: membershipResult.data, founder: founderResult.data === true && !founderResult.error, sourceErrors, loadedAt: Date.now() };
  }});
  const catalogueQuery = useQuery({
    queryKey: ["account-public-plan-catalogue", orgId, rawUser?.id],
    enabled: Boolean(rawUser?.id),
    queryFn: async () => {
      const result = await invokeSubscriptionRpc<CatalogPlan[]>(createClient(), "get_public_plan_catalog", {});
      if (result.error || result.data === null) throw Error("PUBLIC_CATALOG_UNAVAILABLE");
      return applicablePublicCatalog(result.data);
    },
  });
  const organization = query.data?.organization;
  const canonicalSubscriptionQuery = useQuery({
    queryKey: canonicalSubscriptionQueryKey(organization?.id),
    enabled: Boolean(organization?.id),
    queryFn: () => fetchCanonicalSubscription(createClient(), organization!.id),
  });
  const seatUsageQuery=useQuery({
    queryKey:["canonical-account-seat-usage",organization?.id,rawUser?.id,canonicalSubscriptionQuery.data?.planVersionId],
    enabled:Boolean(organization?.id&&canonicalSubscriptionQuery.data?.planCode&&[canonicalSubscriptionQuery.data.seatsLimit,canonicalSubscriptionQuery.data.seatsUsed,canonicalSubscriptionQuery.data.seatsReserved,canonicalSubscriptionQuery.data.seatsAvailable].some(value=>value==null)),
    queryFn:()=>fetchCanonicalSeatUsage(createClient(),organization!.id,canonicalSubscriptionQuery.data!.planCode!),
  });
  const verifiedSeatUsage=seatUsageQuery.data;
  const usageSeats=hasCanonicalSeatMeasures(verifiedSeatUsage)?verifiedSeatUsage:canonicalSubscriptionQuery.data;
  const membership = query.data?.membership as Record<string, unknown> | null | undefined;
  const canonicalSubscription = canonicalSubscriptionQuery.data;
  const catalog = catalogueQuery.isError ? [] : catalogueQuery.data ?? [];
  const catalogState = accountCatalogState({
    hasData: Boolean(catalogueQuery.data), loading: catalogueQuery.isPending, error: catalogueQuery.isError, count: catalog.length,
  });
  // Benefits belong to the subscribed version, never to a newer advertised tariff.
  const currentCatalogPlan = catalog.find((item) => item.plan_version_id === canonicalSubscription?.planVersionId);
  const canonicalPlan = canonicalSubscription?.planName || "";
  const billingCycle = canonicalSubscription?.billingCycle || "";
  const referencePrice = billingCycle === "annual" ? Number(canonicalSubscription?.priceAnnual ?? NaN) : Number(canonicalSubscription?.priceMonthly ?? NaN);
  const planAccess = decodeGoldenAccessSelection(canonicalSubscription?.entitlementSet);
  const includedModules = planAccess.moduleKeys;
  const includedModuleLabels = [...new Set([
    ...includedModules.map(moduleLabel),
    ...(Array.isArray(canonicalSubscription?.entitlementSet) ? canonicalSubscription.entitlementSet : [])
      .filter((key): key is string => typeof key === "string" && key.startsWith("module."))
      .map((key) => domainLabel(key.slice(7))),
  ])];
  const includedBenefits = canonicalSubscription?.benefits.length ? canonicalSubscription.benefits : currentCatalogPlan?.benefits || [];
  const currentQuotas = canonicalSubscription?.quotas && typeof canonicalSubscription.quotas === "object" && !Array.isArray(canonicalSubscription.quotas)
    ? Object.entries(canonicalSubscription.quotas as Record<string, unknown>).filter(([, value]) => value !== null && value !== "")
    : [];
  const rows = useMemo<AccessRow[]>(() => {
    const grants = ((query.data?.grants || []) as unknown as (AdminAccessRow & { id:string })[]).filter((grant) => grant.user_id === rawUser?.id || (grant.external_email && grant.external_email === rawUser?.email));
    const account = String(rawUser?.user_metadata?.display_name || rawUser?.user_metadata?.full_name || rawUser?.email || "Compte courant");
    const result: AccessRow[] = [];
    if (organization && membership && rawUser?.id) result.push({ id:`membership-${organization.id}`, account, organization:organization.name||organization.slug||"Organisation", accessType:String(membership.access_type||"internal"), offer:canonicalPlan||unavailable, status:String(membership.status||"active"), startsAt:typeof membership.starts_at==="string"?membership.starts_at:null, endsAt:typeof membership.ends_at==="string"?membership.ends_at:null, category:"Accès principal", modules:Array.isArray(membership.module_keys)?membership.module_keys.join(", ")||"Selon rôle organisation":"Selon rôle organisation", scopes:[...(Array.isArray(membership.scope_keys)?membership.scope_keys:[]),...(Array.isArray(membership.entitlement_keys)?membership.entitlement_keys:[])].join(", ")||String(membership.role||"Non renseigné"), updatedAt:typeof membership.updated_at==="string"?membership.updated_at:null, grant:{ id:String(membership.id||rawUser.id), organizationId:organization.id, targetUserId:rawUser.id, sourceType:"membership", label:"Accès principal de l’organisation", role:String(membership.role||"member"), accessType:String(membership.access_type||"internal"), moduleKeys:Array.isArray(membership.module_keys)?membership.module_keys as string[]:[], entitlementKeys:Array.isArray(membership.entitlement_keys)?membership.entitlement_keys as string[]:[], scopeKeys:Array.isArray(membership.scope_keys)?membership.scope_keys as string[]:[], status:String(membership.status||"active"), startsAt:typeof membership.starts_at==="string"?membership.starts_at:null, endsAt:typeof membership.ends_at==="string"?membership.ends_at:null, suspendedAt:typeof membership.suspended_at==="string"?membership.suspended_at:null } });
    for (const grant of grants.filter((candidate) => candidate.user_id)) {
      const operableGrant: OperableAccessSource = {
        id: grant.id, grantId: grant.id, organizationId: String(grant.organization_id), targetUserId: String(grant.user_id),
        sourceType: "grant", label: grant.module_key || "Accès explicite", accessType: grant.access_type,
        moduleKey: grant.module_key, entitlementKeys: grant.action_keys, scopeKeys: grant.submodule_keys,
        accessLevel: grant.access_level, status: grant.status, startsAt: grant.starts_at, endsAt: grant.ends_at,
        suspendedAt: grant.suspended_at, canExport: grant.can_export, canShare: grant.can_share,
      };
      result.push({
        id: grant.id, account, organization: organization?.name || "Organisation indisponible",
        accessType: String(grant.access_type || (grant.external_email ? "external_client" : "exceptional")),
        offer: canonicalPlan || unavailable, status: grant.status || "active", startsAt: grant.starts_at ?? null,
        endsAt: grant.ends_at ?? null, category: grant.external_email ? "Externe" : "Manuel",
        modules: grant.module_key || "Tous les modules autorisés",
        scopes: [...(grant.submodule_keys || []), ...(grant.action_keys || [])].join(", ") || grant.access_level || "Périmètre standard",
        updatedAt: grant.updated_at ?? null, grant: operableGrant,
      });
    }
    return result;
  }, [canonicalPlan, membership, organization, query.data?.grants, rawUser]);
  const columnValue = (row: AccessRow, key: string) => String(({ account: row.account, organization: row.organization, accessType: row.accessType, offer: row.offer, status: row.status, start: formatDate(row.startsAt), end: formatDate(row.endsAt), category: row.category, modules: row.modules, scopes: row.scopes, updated: formatDate(row.updatedAt) } as Record<string, string>)[key] ?? "—");
  const columnFilterDefinition=(key:string):ColumnFilter=>({kind:["start","end","updated"].includes(key)?"date":"text"});
  const columnFilterSource=(row:AccessRow,key:string)=>key==="start"?row.startsAt:key==="end"?row.endsAt:key==="updated"?row.updatedAt:columnValue(row,key);
  const expiration = (row: AccessRow) => !row.endsAt ? "Sans expiration" : Date.parse(row.endsAt) < (query.data?.loadedAt || 0) ? "Expiré" : Date.parse(row.endsAt) < (query.data?.loadedAt || 0) + 30 * 86_400_000 ? "Expire bientôt" : "À venir";
  const visibleRows = rows.filter((row) => (!search || Object.values(row).join(" ").toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr"))) && (!organizationFilter || row.organization === organizationFilter) && (!accessType || row.accessType === accessType) && (!status || row.status === status) && (!expirationFilter || expiration(row) === expirationFilter) && (!moduleFilter || row.modules === moduleFilter) && (!offerFilter || row.offer === offerFilter) && Object.entries(columnFilters).every(([key, selected]) => matchesColumnFilter(columnFilterSource(row,key),columnFilterDefinition(key),selected)));
  const exportColumns: ExportColumn<AccessRow>[] = [
    { key: "account", label: "Utilisateur / Compte", value: (row) => row.account }, { key: "organization", label: "Organisation", value: (row) => row.organization }, { key: "accessType", label: "Type d’accès", value: (row) => row.accessType }, { key: "offer", label: "Offre", value: (row) => row.offer }, { key: "status", label: "Statut", value: (row) => row.status }, { key: "start", label: "Date début", value: (row) => formatDate(row.startsAt) }, { key: "end", label: "Date fin / expiration", value: (row) => formatDate(row.endsAt) }, { key: "category", label: "Origine de l’accès", value: (row) => row.category }, { key: "modules", label: "Modules", value: (row) => row.modules }, { key: "scopes", label: "Périmètres et permissions", value: (row) => row.scopes }, { key: "updated", label: "Dernière modification", value: (row) => formatDate(row.updatedAt) },
  ];
  const columns: GoldenColumn<AccessRow>[] = exportColumns.map((column, index) => ({ key: column.key, label: column.label, value: (row) => columnValue(row, column.key), sticky: index === 0, render: index === 0 ? (row) => <PersonCell value={row.account} /> : column.key === "status" ? (row) => <StatusCell value={row.status} /> : (row) => <SecondaryLabelCell value={columnValue(row, column.key)} />, headerAddon: <P6ColumnFilter label={column.label} filter={{...columnFilterDefinition(column.key),options:[...new Set(rows.map(row=>columnValue(row,column.key)))].map(value=>({value,label:value}))}} value={columnFilters[column.key] || {}} onChange={(selection) => setColumnFilters((current) => ({ ...current, [column.key]: selection }))} /> }));
  const accessUsage = accountAccessUsage(rows, query.data?.loadedAt || 0);
  const activeCount = accessUsage.active;
  const expiringCount = accessUsage.expiring;
  const canManageSubscription = Boolean(query.data?.founder || (query.data?.canManageAccess && ["owner","tenant_owner"].includes(String(membership?.role || ""))) || ((query.data?.grants || []) as Array<{ user_id?: string | null; module_key?: string | null; action_keys?: string[] | null; status?: string | null }>).some((grant) => grant.user_id === rawUser?.id && grant.module_key === "administration" && grant.status === "active" && grant.action_keys?.includes("billing")));
  const canManageAccess = Boolean(query.data?.founder || query.data?.canManageAccess);
  const canExportAccess = Boolean(query.data?.founder || accountExportGranted(query.data?.grants || [],rawUser?.id || "",query.data?.loadedAt || 0));
  const exportAccessPolicy = {
    allowed:canExportAccess,
    authorize:async()=>{
      const result=await query.refetch();
      if(result.error||!result.data||(!result.data.founder&&!accountExportGranted(result.data.grants,rawUser?.id||"",Date.now()))) throw new Error("Export non autorisé pour ce périmètre.");
    },
    copy:{allowed:Boolean(query.data&&!query.error),authorize:async()=>{const result=await query.refetch();if(result.error||!result.data)throw new Error("Lecture des accès indisponible. Actualisez la page.");}},
  };
  const currentBillingStatus = canonicalSubscription?.status || "";
  const subscriptionMutation = useMutation({
    mutationFn: async (draft: { operation: SubscriptionOperation; plan?: CatalogPlan; cycle?: "monthly" | "annual"; reason: string }) => {
      if (!organization?.id) throw new Error("Organisation introuvable.");
      if (draft.reason.trim().length < 12) throw new Error("Le motif doit contenir au moins 12 caractères.");
      const client = createClient();
      const result = await invokeSubscriptionRpc<Record<string, unknown>>(client, "operate_tenant_subscription", {
        p_organization_id: organization.id,
        p_operation: draft.operation,
        p_plan_version_id: draft.plan?.plan_version_id || null,
        p_billing_cycle: draft.cycle || billingCycle || "monthly",
        p_reason: draft.reason.trim(),
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: async () => {
      await Promise.all([
        query.refetch(),
        canonicalSubscriptionQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: ["admin-saas-control-plane"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-subscriptions-golden"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-users-golden"] }),
      ]);
      setSubscriptionFeedback({ tone: "success", message: "Abonnement mis à jour, versionné et audité." });
      setSubscriptionOperation(null); setSubscriptionReason(""); setCatalogOpen(false);
    },
    onError: (error) => setSubscriptionFeedback({ tone: "error", message: error instanceof Error ? error.message : "La modification de l’abonnement a échoué." }),
  });
  const help = { objective: "Consultez votre contrat, comparez les offres et vérifiez vos accès.", audience: ["Utilisateur", "Propriétaire de l’organisation", "Responsable de facturation", "Administrateur plateforme"], whenToUse: ["Vérifier le tarif souscrit et l’échéance", "Comparer les offres mensuelles ou annuelles", "Consulter les licences et les accès personnels"], requiredInputs: ["Organisation sélectionnée", "Contrat d’abonnement"], whyItMatters: "Les fonctionnalités de l’offre et vos droits individuels sont distincts.", howToRead: ["Votre contrat conserve le tarif et la version souscrits", "Le catalogue présente les offres actuellement proposées", "Une fonction prévue n’est pas encore disponible", "Les licences contractuelles restent distinctes du plafond technique"], recommendedActions: ["Comparer les offres", "Faire confirmer tout changement de contrat par une personne habilitée", "Consulter l’administration pour corriger un accès"], commonMistakes: ["Confondre offre recommandée et contrat actif", "Interpréter un accès comme un paiement", "Confondre limite technique et licences achetées"], practicalExample: "Un contrat existant peut conserver son ancien prix alors que le catalogue présente un nouveau tarif.", glossary: { "Résiliation à l’échéance": "Le contrat reste actif jusqu’à sa date de fin programmée.", "Siège réservé": "Licence réservée par une invitation en attente." } } as const;

  return <div className="space-y-4">
    <GoldenHeader title="Abonnement & accès" subtitle="Votre abonnement, ses conditions et vos accès autorisés." helpAction={<> {<PageHelp title="Abonnement & accès" content={help} />} </>}  />
    <AccountSectionTabs orgId={orgId} actions={<P6WorkflowSelector compact label="Vue abonnement" value={subscriptionPanel} onChange={setSubscriptionPanel} items={[{key:"subscription",label:"Abonnement"},{key:"access",label:"Accès"},{key:"usage",label:"Utilisation"},{key:"analytics",label:"Analyses d’usage"}]} />} />
    {canonicalSubscriptionQuery.isLoading && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">Chargement de l’abonnement…</p>}
    {(query.error || canonicalSubscriptionQuery.error) && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">L’abonnement ou ses droits ne peuvent pas être lus. Réessayez ou contactez votre administrateur.</p>}
    {subscriptionPanel==="access"&&<P6ExportPolicyProvider value={exportAccessPolicy}><GoldenFilterBlock subtitle="Les filtres s’appliquent aux accès de ce compte et à leur export." resultCount={visibleRows.length} totalCount={rows.length} active={Boolean(search || organizationFilter || accessType || status || expirationFilter || moduleFilter || offerFilter || Object.values(columnFilters).some(isColumnFilterActive))} onReset={() => { setSearch(""); setOrganizationFilter(""); setAccessType(""); setStatus(""); setExpirationFilter(""); setModuleFilter(""); setOfferFilter(""); setColumnFilters({}); }}><label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" /><input aria-label="Rechercher dans les accès" className={`${goldenInputClassName} pl-10`} placeholder="Utilisateur, offre, accès, organisation..." value={search} onChange={(event) => setSearch(event.target.value)} /></label><select aria-label="Organisation" className={goldenInputClassName} value={organizationFilter} onChange={(event) => setOrganizationFilter(event.target.value)}><option value="">Toutes les organisations</option>{[...new Set(rows.map((row) => row.organization))].map((value) => <option key={value}>{value}</option>)}</select><select aria-label="Type d’accès" className={goldenInputClassName} value={accessType} onChange={(event) => setAccessType(event.target.value)}><option value="">Tous les types</option>{[...new Set(rows.map((row) => row.accessType))].map((value) => <option key={value}>{value}</option>)}</select><select aria-label="Statut d’accès" className={goldenInputClassName} value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Tous les statuts</option>{[...new Set(rows.map((row) => row.status))].map((value) => <option key={value}>{value}</option>)}</select><select aria-label="Expiration" className={goldenInputClassName} value={expirationFilter} onChange={(event) => setExpirationFilter(event.target.value)}><option value="">Toutes les expirations</option>{[...new Set(rows.map(expiration))].map((value) => <option key={value}>{value}</option>)}</select><select aria-label="Module" className={goldenInputClassName} value={moduleFilter} onChange={(event) => setModuleFilter(event.target.value)}><option value="">Tous les modules</option>{[...new Set(rows.map((row) => row.modules))].map((value) => <option key={value}>{value}</option>)}</select><select aria-label="Offre" className={goldenInputClassName} value={offerFilter} onChange={(event) => setOfferFilter(event.target.value)}><option value="">Toutes les offres</option>{[...new Set(rows.map((row) => row.offer))].map((value) => <option key={value}>{value}</option>)}</select></GoldenFilterBlock>{query.isLoading ? <GoldenBlock icon={PackageCheck} title="Accès courant"><p className="text-sm text-slate-500 dark:text-slate-400">Chargement…</p></GoldenBlock> : query.error ? <GoldenBlock icon={PackageCheck} title="Accès courant" semantic="alert"><p role="alert" className="text-sm text-rose-700 dark:text-rose-300">Source d’accès indisponible : {query.error instanceof Error ? query.error.message.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, "[identifiant masqué]").slice(0, 180) : "erreur inconnue"}.</p></GoldenBlock> : <div ref={tableRef}><GoldenBlock icon={PackageCheck} title="Accès courant" subtitle={query.data?.founder?"Votre accès de super administrateur est actif. Les attributions personnelles enregistrées sont listées ici.":"Vos accès dans cette organisation."} semantic="operational" counter={visibleRows.length} right={<div className="flex gap-2"><ProjectVisualActions targetRef={tableRef} fileName="onepilot_compte_acces" label="les accès du compte"  betweenActions={<DataExportMenu data={visibleRows} columns={exportColumns} fileName="onepilot_compte_acces" sheetName="Accès" disabled={!visibleRows.length} />}/></div>}><GoldenTable rows={visibleRows} columns={columns} label="Accès du compte" minWidthClassName="min-w-[1380px]" selectedId={selected?.id} onSelect={setSelected} actions={(row) => { const suspended = row.grant ? isSuspendedAccess(row.grant) : false; return <ActionMenu label={row.organization} archived={suspended} onView={() => setSelected(row)} onEdit={canManageAccess && row.grant ? () => setAccessOperation({ grant: row.grant!, operation: "MODIFY_ACCESS" }) : undefined} onArchive={canManageAccess && row.grant && !suspended ? () => setAccessOperation({ grant: row.grant!, operation: "SUSPEND_ACCESS" }) : undefined} onReactivate={canManageAccess && row.grant && suspended ? () => setAccessOperation({ grant: row.grant!, operation: "REACTIVATE_ACCESS" }) : undefined} showUnavailableStandardActions={false} />; }} emptyMessage="Aucun accès autorisé n’est visible pour ce périmètre." /></GoldenBlock></div>}</P6ExportPolicyProvider>}
    {subscriptionPanel==="subscription"&&<><GoldenBlock semantic="finance" icon={CreditCard} title="Mon abonnement" subtitle="Conditions de la version souscrite par votre organisation."><dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><div><dt className="text-xs font-bold text-slate-500">Plan</dt><dd className="mt-1 text-lg font-semibold text-indigo-700 dark:text-indigo-300">{canonicalPlan || unavailable}{canonicalSubscription?.planVersion != null && <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">Version {canonicalSubscription.planVersion}</span>}</dd></div><div><dt className="text-xs font-bold text-slate-500">Statut</dt><dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{currentBillingStatus ? <P6SemanticBadge {...subscriptionStatePresentation(currentBillingStatus)} /> : unavailable}</dd></div><div><dt className="text-xs font-bold text-slate-500">Tarif de référence</dt><dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{Number.isFinite(referencePrice) ? `${formatCurrency(referencePrice, canonicalSubscription?.currency || "EUR")} / ${billingCycle === "annual" ? "an" : "mois"}` : unavailable}</dd></div><div><dt className="text-xs font-bold text-slate-500">Périodicité</dt><dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{billingCycle ? subscriptionCycleLabel(billingCycle) : unavailable}</dd></div><div><dt className="text-xs font-bold text-slate-500">Début</dt><dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{formatDate(canonicalSubscription?.currentPeriodStart || canonicalSubscription?.activatedAt || null)}</dd></div><div><dt className="text-xs font-bold text-slate-500">Prochaine échéance</dt><dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{formatDate(canonicalSubscription?.currentPeriodEnd || null)}</dd></div><div><dt className="text-xs font-bold text-slate-500">Essai</dt><dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{canonicalSubscription?.trialEnd ? `Jusqu’au ${formatDate(canonicalSubscription.trialEnd)}` : "Aucun essai actif"}</dd></div><div><dt className="text-xs font-bold text-slate-500">Renouvellement</dt><dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{currentBillingStatus === "cancel_at_period_end" ? `Résiliation programmée au ${formatDate(canonicalSubscription?.currentPeriodEnd || null)}` : currentBillingStatus === "active" ? "Selon échéance configurée" : unavailable}</dd></div></dl></GoldenBlock>
    </>}
    {subscriptionPanel==="usage"&&<GoldenBlock semantic="operational" icon={Building2} title="Utilisation" subtitle="Utilisateurs actifs et invitations réservées dans votre organisation.">
      {usageSeats && [usageSeats.seatsLimit,usageSeats.seatsUsed,usageSeats.seatsReserved,usageSeats.seatsAvailable].some(value=>value!=null) ? <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["Limite technique de sièges",usageSeats.seatsLimit],["Sièges utilisés",usageSeats.seatsUsed],["Invitations réservées",usageSeats.seatsReserved],["Sièges disponibles",usageSeats.seatsAvailable]].map(([label,value])=><div key={label}><dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt><dd className={`mt-1 text-lg font-semibold ${value==null?"text-slate-500 dark:text-slate-400":"text-slate-950 dark:text-white"}`}>{value??"Indisponible"}</dd></div>)}</dl> : <div className="space-y-2 text-sm"><p className="font-medium text-slate-900 dark:text-slate-100">{seatUsageQuery.data?.state==="forbidden"?"Le décompte des licences est réservé aux administrateurs de l’organisation.":seatUsageQuery.isLoading?"Chargement du décompte des licences…":"Le décompte des licences est indisponible pour cette organisation."}</p><p className="text-slate-600 dark:text-slate-300">Votre administrateur doit rétablir le suivi des licences pour consulter les utilisateurs actifs et les invitations réservées. Les conditions de votre contrat restent consultables dans Abonnement.</p>{canManageAccess&&<a className="inline-flex font-medium text-indigo-700 underline underline-offset-4 dark:text-indigo-300" href={`/${encodeURIComponent(orgId)}/admin/abonnements`}>Consulter l’administration des abonnements</a>}</div>}
    </GoldenBlock>}
    {subscriptionPanel==="subscription"&&<><GoldenBlock semantic="information" icon={PackageCheck} title="Ce qui est inclus" subtitle="Bénéfices métier, modules et limites de la version du plan ; les droits individuels restent gérés séparément."><div className="grid gap-5 lg:grid-cols-2"><section><h3 className="text-sm font-semibold text-slate-950 dark:text-white">Bénéfices principaux</h3>{includedBenefits.length ? <ul className="mt-3 space-y-2 text-sm text-slate-700 dark:text-slate-200">{includedBenefits.map((benefit) => <li key={benefit} className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{commercialBenefitLabel(benefit)}</li>)}</ul> : <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Bénéfices à configurer dans la version du plan.</p>}</section><section><h3 className="text-sm font-semibold text-slate-950 dark:text-white">Modules disponibles</h3>{includedModuleLabels.length ? <div className="mt-3 flex flex-wrap gap-2">{includedModuleLabels.map((module) => <span key={module} className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/35 dark:text-indigo-200">{module}</span>)}</div> : <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Aucun module n’est déclaré pour cette version du contrat.</p>}</section><section className="lg:col-span-2"><h3 className="text-sm font-semibold text-slate-950 dark:text-white">Quotas et limites</h3>{currentQuotas.length ? <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{currentQuotas.map(([key, value]) => <div key={key} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><dt className="text-xs font-bold capitalize text-slate-500">{key.replaceAll("_", " ")}</dt><dd className="mt-1 text-sm font-semibold text-slate-950 dark:text-white">{String(value)}</dd></div>)}</dl> : <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Aucun quota complémentaire n’est déclaré ; la limite de sièges reste affichée dans Utilisation.</p>}</section></div></GoldenBlock>
    <GoldenBlock semantic="information" icon={FileText} title="Gérer mon offre" subtitle="Comparez les offres et consultez les actions autorisées sur votre contrat.">
      {subscriptionFeedback && <p role={subscriptionFeedback.tone === "error" ? "alert" : "status"} className={`mb-3 rounded-xl border p-3 text-sm font-semibold ${subscriptionFeedback.tone === "error" ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200" : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200"}`}>{subscriptionFeedback.message}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <P6Button variant="primary" onClick={() => setCatalogOpen(true)}>{catalogCopy.open}</P6Button>
        {canManageSubscription && (currentBillingStatus === "active" || currentBillingStatus === "trialing") && <button type="button" onClick={() => setSubscriptionOperation({ operation: "CANCEL_AT_PERIOD_END" })} className={goldenSecondaryButtonClassName}><XCircle className="h-4 w-4" />Résilier à l’échéance</button>}
        {canManageSubscription && currentBillingStatus === "cancel_at_period_end" && <button type="button" onClick={() => setSubscriptionOperation({ operation: "REACTIVATE" })} className={goldenSecondaryButtonClassName}><RefreshCw className="h-4 w-4" />Réactiver</button>}
      </div>
      {!canManageSubscription && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Le changement de contrat nécessite un responsable de facturation habilité.</p>}
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Paiement en ligne et factures non disponibles sur cet environnement. Les changements de contrat ne déclenchent aucun paiement.</p>
    </GoldenBlock></>}
    {subscriptionPanel==="analytics"&&<><section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><GoldenKpi icon={Building2} label="Organisation" value={organization?.name || "Indisponible"} description="Organisation sélectionnée." tone="indigo" /><GoldenKpi icon={CreditCard} label="Plan actuel" value={canonicalPlan || unavailable} description={canonicalSubscription ? `Statut : ${subscriptionStatePresentation(canonicalSubscription.status).label}` : "Source abonnement indisponible."} tone="emerald" /><GoldenKpi icon={KeyRound} label="Accès personnels actifs" value={activeCount} description="Accès personnels en cours de validité." tone="amber" /><GoldenKpi icon={CalendarClock} label="Échéances proches" value={expiringCount} description="Dans les 30 prochains jours." tone="rose" /></section><GoldenBlock icon={Scale} title="Analyses d’usage" subtitle="Synthèse de vos accès dans cette organisation."><p className="text-sm leading-6 text-slate-600 dark:text-slate-300">Les indicateurs portent sur vos accès personnels. Pour la consommation des licences de l’organisation, consultez la vue Utilisation. Les indicateurs de facturation apparaîtront lorsque ce service sera connecté.</p></GoldenBlock></>}
    {selected && <GoldenDrawer title={selected.organization} subtitle="Accès du compte" onClose={() => setSelected(null)}><dl className="grid gap-3 sm:grid-cols-2">{exportColumns.map((column) => <div key={column.key} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><dt className="text-xs font-bold text-slate-500 dark:text-slate-400">{column.label}</dt><dd className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{String(column.value(selected))}</dd></div>)}</dl>{canManageAccess && selected.grant ? <div className="flex flex-wrap gap-2"><button type="button" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200" onClick={() => { setSelected(null); setAccessOperation({ grant: selected.grant!, operation: "MODIFY_ACCESS" }); }}>Modifier</button><button type="button" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/35 dark:text-amber-200" onClick={() => { const grant = selected.grant!; setSelected(null); setAccessOperation({ grant, operation: isSuspendedAccess(grant) ? "REACTIVATE_ACCESS" : "SUSPEND_ACCESS" }); }}>{isSuspendedAccess(selected.grant) ? "Réactiver" : "Suspendre"}</button></div> : <p className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs text-sky-900 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100">Vous pouvez consulter cet accès. Sa modification nécessite une autorisation d’administration.</p>}</GoldenDrawer>}
    {canManageAccess && accessOperation && <AccessGrantOperatorDrawer grant={accessOperation.grant} operation={accessOperation.operation} onClose={() => setAccessOperation(null)} onSuccess={async () => { await query.refetch(); }} />}
    {catalogOpen && <GoldenDrawer title={catalogCopy.title} size="xl" subtitle={catalogCopy.description} onClose={() => setCatalogOpen(false)}>
      <div className="space-y-4">
        {catalogState === "loading" && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{catalogCopy.loading}</p>}
        {catalogState === "unavailable" && <P6CoverageNotice title={catalogCopy.unavailable} tone="warning"
          action={<P6Button onClick={() => void catalogueQuery.refetch()} loading={catalogueQuery.isFetching}>{catalogCopy.retry}</P6Button>}>
          {catalogCopy.unavailableDetail}
        </P6CoverageNotice>}
        {catalogState === "empty" && <P6EmptyState title={catalogCopy.empty} description={catalogCopy.emptyDetail}/>}
        {catalogState === "ready" && <>
          <P6ViewSwitcher value={catalogCycle} onChange={setCatalogCycle} label={catalogCopy.cycle}
            items={[{key:"monthly", label:catalogCopy.monthly}, {key:"annual", label:catalogCopy.annual}]}/>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{catalog.map(item => {
            const details = catalogDetails(item);
            const isCurrent = item.plan_version_id === canonicalSubscription?.planVersionId;
            const selectedPrice = catalogCycle === "annual" ? item.price_annual : item.price_monthly;
            const unit = catalogCycle === "annual" ? catalogCopy.perYear : catalogCopy.perMonth;
            const formattedPrice = formatP6Currency(selectedPrice, {currency:item.currency, locale:catalogLocale, precision:2, fallback:catalogCopy.unknown});
            const trial = item.trial_days > 0 ? catalogCopy.trial + ' · ' + formatP6Number(item.trial_days, {locale:catalogLocale}) : catalogCopy.noTrial;
            return <article key={item.plan_id} data-plan-card={item.code} className={'min-w-0 rounded-2xl border p-5 ' + (item.featured
              ? 'border-indigo-400 bg-indigo-50/70 ring-2 ring-indigo-100 dark:border-indigo-700 dark:bg-indigo-950/30 dark:ring-indigo-950'
              : 'border-slate-200 dark:border-slate-700')}>
              <div className="flex flex-wrap gap-2">
                {isCurrent && <P6SemanticBadge label={catalogCopy.current} tone="success" semanticValue="active"/>}
                {item.featured && <P6SemanticBadge label={catalogCopy.featured} tone="info" semanticValue="recommended"/>}
              </div>
              <h3 className="mt-2 text-xl font-semibold text-slate-950 dark:text-white">{item.name}</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{item.description || catalogCopy.fallback}</p>
              <p className="mt-4 text-2xl font-semibold text-indigo-700 dark:text-indigo-300">
                {item.quote_only ? catalogCopy.quote : selectedPrice == null ? catalogCopy.unknown : formattedPrice + ' / ' + unit}
              </p>
              {!item.quote_only && catalogCycle === "annual" && accountCatalogAnnualOffer(item.price_monthly, item.price_annual) &&
                <p className="mt-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">{catalogCopy.annualOffer}</p>}
              <p className="mt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {item.quote_only ? catalogCopy.contract : trial} · {catalogCopy.technicalLimit} {formatP6Number(item.included_seats,{locale:catalogLocale})}
              </p>
              <div className="mt-4 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{catalogCopy.benefits}</p>
                  {item.benefits?.length ? <ul className="mt-2 space-y-2 text-sm text-slate-700 dark:text-slate-200">{item.benefits.slice(0, 5).map(benefit =>
                    <li key={benefit} className="flex gap-2"><CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"/>{commercialBenefitLabel(benefit)}</li>)}</ul>
                    : <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{catalogCopy.noBenefits}</p>}
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{catalogCopy.modules}</p>
                  <div className="mt-2 flex flex-wrap gap-2">{details.modules.length ? details.modules.map(module =>
                    <span key={module} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">{module}</span>)
                    : <span className="text-sm text-slate-600 dark:text-slate-300">{catalogCopy.noModules}</span>}</div>
                </div>
                {details.quotas.length > 0 && <div><p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{catalogCopy.limits}</p>
                  <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">{details.quotas.slice(0, 4).map(quota => <li key={quota}>{quota}</li>)}</ul>
                </div>}
              </div>
              {canManageSubscription && item.self_service_enabled && !isCurrent && <P6Button variant="primary" className="mt-5 w-full"
                onClick={() => setSubscriptionOperation({operation:"CHANGE_PLAN", plan:item, cycle:catalogCycle})}>{catalogCopy.choose(item.name)}</P6Button>}
              {item.quote_only && <p className="mt-5 text-xs text-slate-600 dark:text-slate-300">{catalogCopy.bespoke}</p>}
            </article>;
          })}</div>
          <P6ExportPolicyProvider value={exportAccessPolicy}><SubscriptionCapabilityComparison offers={catalog}/></P6ExportPolicyProvider>
        </>}
      </div>
    </GoldenDrawer>}
    {subscriptionOperation && <GoldenDrawer title={subscriptionOperation.operation === "CHANGE_PLAN" ? `Changer vers ${subscriptionOperation.plan?.name || "une offre"}` : subscriptionOperation.operation === "CHANGE_CYCLE" ? `Passer en cycle ${subscriptionOperation.cycle === "annual" ? "annuel" : "mensuel"}` : subscriptionOperation.operation === "CANCEL_AT_PERIOD_END" ? "Programmer la résiliation" : "Réactiver l’abonnement"} subtitle="Vérifiez la décision et indiquez son motif avant confirmation." onClose={() => { if (!subscriptionMutation.isPending) { setSubscriptionOperation(null); setSubscriptionReason(""); } }}><P6BusinessForm dirty={Boolean(subscriptionReason)} valid={subscriptionReason.trim().length>=12} disabledReason={!canManageSubscription?"Vous n’êtes pas autorisé à modifier ce contrat.":undefined} submitLabel="Confirmer" onCancel={()=>{setSubscriptionOperation(null);setSubscriptionReason("");}} onSave={async()=>{await subscriptionMutation.mutateAsync({...subscriptionOperation,reason:subscriptionReason});}}><GoldenFormSection title="Confirmation" description="Aucun paiement n’est déclenché."><label className="block space-y-1 sm:col-span-2"><span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Motif obligatoire</span><textarea required minLength={12} maxLength={2000} aria-label="Motif obligatoire" value={subscriptionReason} onChange={(event)=>setSubscriptionReason(event.target.value)} rows={3} className={`${goldenInputClassName} h-auto min-h-24 resize-y py-2`} placeholder="Expliquez la décision métier (12 caractères minimum)." /></label></GoldenFormSection></P6BusinessForm></GoldenDrawer>}
  </div>;
}
