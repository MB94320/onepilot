"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {useSearchParams} from "next/navigation";
import {commercialBenefitLabel} from "@/lib/subscription/commercial";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CalendarClock, CheckCircle2, CreditCard, FileText, KeyRound, PackageCheck, RefreshCw, Scale, Search, XCircle } from "lucide-react";

import { domainLabel } from "@/lib/p6-ui/domainLabels";
import { P6SemanticBadge } from "@/components/p6/P6SemanticBadge";
import { applicablePublicCatalog } from "@/lib/subscription/catalogueSelection";
import { P6WorkflowSelector } from "@/components/p6/P6LocalSectionSelect";
import { P6Button, P6CoverageNotice, P6EmptyState, P6KpiCard, P6KpiGrid, P6PropertyGrid } from "@/components/p6/P6Primitives";
import { P6ViewSwitcher } from "@/components/p6/P6ViewSwitcher";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { useWorkspaceQuery } from "@/components/p6/useWorkspaceQuery";
import { formatP6Currency, formatP6Date, formatP6Number } from "@/lib/p6-ui/formatters";
import { activeProjectLimit, startOffer } from "@/lib/subscription/foundation";
import { accountCatalogAnnualOffer, accountCatalogCycle, accountCataloguePrice, accountCatalogQueryDefaults, accountCatalogState, getAccountCatalogCopy } from "./accountCatalogCopy";
import { P6ExportPolicyProvider } from "@/components/p6/P6ExportPolicy";
import SubscriptionCapabilityComparison from "@/components/profile/SubscriptionCapabilityComparison";
import {subscriptionCapabilityWorkspaceDefaults} from './subscriptionCapabilityWorkspace';
import { fetchCanonicalSeatUsage } from "@/lib/subscription/canonicalSeatUsage";
import {readAccountGrantRegister} from "@/lib/subscription/accountGrantRegister";
import {AccountSeatUsagePanel} from './AccountSeatUsagePanel';
import {accountSeatUsagePresentation,getAccountSeatUsageCopy} from './accountSeatUsageCopy';
import {AccountSubscriptionSummary} from './AccountSubscriptionSummary';
import {accountSubscriptionSummary,getAccountSubscriptionSummaryCopy} from './accountSubscriptionSummaryCopy';
import {accountAccessDefaults,accountAccessFilters,accountAccessSelection,getAccountAccessCopy} from './accountAccessCopy';
import { accountAccessExpiration, accountAccessUsage, accountExportGranted } from "@/lib/subscription/accessUsage";
import {accountPlanWorkspaceLinks,accountSubscriptionAdminHref} from '@/lib/subscription/accountSubscriptionNavigation';
import { useP6Tenant } from "@/components/p6/P6TenantContext";
import type { PublicCapability } from "@/lib/subscription/capabilityComparison";
import AccountSectionTabs from "@/components/profile/AccountSectionTabs";
import { GoldenBlock, GoldenDrawer, GoldenFilterBlock, GoldenFormSection, GoldenHeader, goldenInputClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { GoldenTable, type GoldenColumn } from "@/components/golden/GoldenTable";
import { P6ColumnFilter } from "@/components/p6/P6ColumnFilter";
import {isColumnFilterActive,matchesColumnFilter,type ColumnFilter,type ColumnFilterValue} from "@/lib/p6-ui/columnFilters";
import {normalizeSearch} from '@/lib/p6-ui/search';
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
import {accountSubscriptionConfirmed,accountSubscriptionReceipt,type SubscriptionOperation} from "@/lib/subscription/accountSubscriptionConfirmation";
import { createClient } from "@/lib/supabase/client";

type AccessRow = { id: string; account: string; organization: string; accessType: string; offer: string; status: string; startsAt: string | null; endsAt: string | null; category: string; modules: string; effect?:string|null; scopes: string; updatedAt: string | null; grant: OperableAccessSource };
type CatalogPlan = { capabilities?: PublicCapability[]; plan_id: string; plan_version_id: string; version?: number; pricing_status?: string; code: string; name: string; description: string | null; featured: boolean; quote_only: boolean; self_service_enabled: boolean; currency: string; price_monthly: number | null; price_annual: number | null; included_seats: number; trial_days: number; entitlements: unknown; quotas: unknown; benefits: string[] };
const subscriptionCommandCopy={
 FR:{confirmed:"Le nouveau contrat d’abonnement a été relu et confirmé.",denied:"Vous n’êtes pas autorisé à modifier ce contrat.",stale:"Le contrat a changé ou ne peut pas être vérifié. Rouvrez le formulaire depuis le contrat courant.",reason:"Le motif doit contenir de 12 à 2 000 caractères.",failed:"La modification de l’abonnement a été refusée.",unconfirmed:"Le résultat de l’opération n’a pas pu être confirmé. Actualisez et vérifiez le contrat courant avant toute nouvelle demande.",changePlan:"Changer d’offre",changeCycle:"Changer de périodicité",cancel:"Programmer la résiliation",cancelAction:"Résilier à l’échéance",reactivate:"Réactiver l’abonnement",subtitle:"Vérifiez la décision et indiquez son motif avant confirmation.",confirmation:"Confirmation",noPayment:"Aucun paiement n’est déclenché.",requiredReason:"Motif obligatoire",submit:"Confirmer"},
 EN:{confirmed:"The new subscription contract was read back and confirmed.",denied:"You are not allowed to change this contract.",stale:"The contract has changed or could not be verified. Reopen the form from the current contract.",reason:"Enter a reason between 12 and 2,000 characters.",failed:"The subscription change was rejected.",unconfirmed:"The result could not be confirmed. Reload and check the current contract before submitting a new request.",changePlan:"Change plan",changeCycle:"Change billing cycle",cancel:"Schedule cancellation",cancelAction:"Cancel at period end",reactivate:"Reactivate subscription",subtitle:"Check the decision and enter a reason before confirming.",confirmation:"Confirmation",noPayment:"This operation does not trigger a payment.",requiredReason:"Reason required",submit:"Confirm"},
} as const;
const knownSubscriptionRejections=new Set(["SUBSCRIPTION_OPERATION_INVALID","REASON_REQUIRED","CURRENT_SUBSCRIPTION_REQUIRED","BILLING_CYCLE_INVALID","PLAN_VERSION_REQUIRED","PLAN_VERSION_NOT_ASSIGNABLE"]);
const unavailable = "Non configuré";
const accountWorkspaceDefaults={...accountCatalogQueryDefaults,...accountAccessDefaults,'account.access.origin':'',...subscriptionCapabilityWorkspaceDefaults};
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
  const rpc = client.rpc.bind(client) as unknown as (fn: string, values: Record<string, unknown>) => Promise<{ data: T | null; error: { message: string; code?: string } | null }>;
  return rpc(name, args);
}

function AccountPlanWorkspaces({planCode,orgId,allowedModules,english}:{
  planCode:string|null;orgId:string;allowedModules:readonly string[];english:boolean;
}) {
  const links=accountPlanWorkspaceLinks(planCode,orgId,allowedModules);
  if(!links.length)return null;
  const guided=planCode==="start";
  const heading=guided?(english?"Your START roadmap":"Votre parcours START"):(english?"Your SOLO workspaces":"Vos espaces SOLO");
  return <GoldenBlock semantic="operational" icon={PackageCheck} title={heading}>
    <nav aria-label={heading}>
      {guided?<ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {links.map(({href,fr,en})=><li key={href}><Link className={goldenSecondaryButtonClassName} href={href}>{english?en:fr}</Link></li>)}
      </ol>:<ul className="flex flex-wrap gap-2">
        {links.map(({href,fr,en})=><li key={href}><Link className={goldenSecondaryButtonClassName} href={href}>{english?en:fr}</Link></li>)}
      </ul>}
    </nav>
  </GoldenBlock>;
}

export default function AccountSubscriptionPage({ params }: Readonly<{ params: Promise<{ orgId: string }> }>) {
  const { orgId } = use(params);
  const catalogLanguage = useP6SelectorLanguage();
  const tenantContext = useP6Tenant();
  const catalogLocale = catalogLanguage === "EN" ? "en" : "fr";
  const catalogCopy = getAccountCatalogCopy(catalogLanguage);
  const usageCopy=getAccountSeatUsageCopy(catalogLanguage);
  const subscriptionCopy=getAccountSubscriptionSummaryCopy(catalogLanguage);
  const commandCopy=subscriptionCommandCopy[catalogLanguage==='EN'?'EN':'FR'];
  const { rawUser } = useAuth();
  const queryClient = useQueryClient();
  const [search,setSearch]=useState('');
  const [organizationFilter,setOrganizationFilter]=useState('');
  const [columnFilters, setColumnFilters] = useState<Record<string, ColumnFilterValue>>({});
  const [accessOperation, setAccessOperation] = useState<{ grant: OperableAccessSource; operation: AccessGrantOperation } | null>(null);
  const searchParams=useSearchParams();
  const [accountWorkspace,updateAccountWorkspace]=useWorkspaceQuery(accountWorkspaceDefaults);
  const accessCopy=getAccountAccessCopy(catalogLanguage);
  const formatDate=(value:string|null)=>formatP6Date(value,{locale:catalogLocale,fallback:'—'});
  const accessType=accountWorkspace['account.access.type'];
  const status=accountWorkspace['account.access.status'];
  const expirationFilter=accountWorkspace['account.access.expiration'];
  const moduleFilter=accountWorkspace['account.access.module'];
  const offerFilter=accountWorkspace['account.access.offer'];
  const catalogOpen=accountWorkspace['account.catalogue']==='1';
  const setCatalogOpen=(open:boolean)=>updateAccountWorkspace({
    'account.catalogue':open?'1':'',
    ...(!open?subscriptionCapabilityWorkspaceDefaults:{}),
  });
  const catalogCycle=accountCatalogCycle(searchParams.getAll('account.catalogue.cycle'));
  const setCatalogCycle=(value:'monthly'|'annual')=>updateAccountWorkspace({'account.catalogue.cycle':value==='annual'?'annual':''});
  const [subscriptionOperation, setSubscriptionOperation] = useState<{ operation: SubscriptionOperation; plan?: CatalogPlan; cycle?: "monthly" | "annual"; tenantId:string; previousId:string } | null>(null);
  const [subscriptionReason, setSubscriptionReason] = useState("");
  const [catalogReturnPlan,setCatalogReturnPlan]=useState<string|null>(null);
  const returnFocus=useRef<HTMLElement>(null);
  const restoreCatalogFocus=useRef(false);
  const [confirmedTenant,setConfirmedTenant]=useState<string|null>(null);
  const [unconfirmedTenant,setUnconfirmedTenant]=useState<string|null>(null);
  const subscriptionCommandInFlight=useRef(false);
  const panelParam=accountWorkspace['account.view'];
  const subscriptionPanel=panelParam==="access"||panelParam==="usage"||panelParam==="analytics"?panelParam:"subscription";
  const setSubscriptionPanel=(value:"subscription"|"access"|"usage"|"analytics")=>updateAccountWorkspace({
    'account.view':value==='subscription'?'':value,
    ...(value!=='access'?{'account.access':'','account.access.origin':''}:{}),
  });
  const tableRef = useRef<HTMLDivElement | null>(null);
  const query = useQuery({ queryKey: ["account-access-golden", orgId, rawUser?.id], enabled: Boolean(rawUser?.id), queryFn: async () => {
    const client = createClient();
    const request = client.from("organizations").select("id,name,slug");
    const organization = /^[0-9a-f-]{36}$/i.test(orgId) ? await request.eq("id", orgId).single() : await request.eq("slug", orgId).single();
    if (organization.error) throw organization.error;
    const userId = rawUser!.id, organizationId = organization.data.id;
    const [grantRegister, membershipResult, founderResult, accessAuthorityResult] = await Promise.all([
      readAccountGrantRegister((from, to) =>
        client.from("platform_access_grants").select("id,organization_id,user_id,external_email,module_key,submodule_keys,action_keys,access_level,status,starts_at,ends_at,suspended_at,can_export,can_share,updated_at,effect", {count:"exact"}).eq("organization_id", organizationId).eq("user_id", userId).order("id").range(from, to),
        organizationId, userId),
      client.from("organization_members").select("*").eq("organization_id", organization.data.id).eq("user_id", rawUser!.id).maybeSingle(),
      client.rpc("is_platform_superadmin"),
      invokeSubscriptionRpc<boolean>(client, "has_organization_role", {target_organization_id:organization.data.id,allowed_roles:["owner","admin"]}),
    ]);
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
    return { canManageAccess:accessAuthorityResult.data===true&&!accessAuthorityResult.error, organization: organization.data, ...grantRegister, membership: membershipResult.data, founder: founderResult.data === true && !founderResult.error, sourceErrors, loadedAt: Date.now() };
  }});
  const catalogueQuery = useQuery({
    queryKey: ["account-public-plan-catalogue", orgId, rawUser?.id],
    enabled: Boolean(rawUser?.id),
    queryFn: async () => {
      const result = await invokeSubscriptionRpc<CatalogPlan[]>(createClient(), "get_public_plan_catalog", {});
      if (result.error?.code === "PGRST202" && result.error.message.includes("get_public_plan_catalog")) return {source:"reference" as const,plans:[]};
      if (result.error || result.data === null) throw Error("PUBLIC_CATALOG_UNAVAILABLE");
      return {source:"live" as const,plans:applicablePublicCatalog(result.data)};
    },
  });
  const organization = query.data?.organization;
  const canonicalSubscriptionQuery = useQuery({
    queryKey: canonicalSubscriptionQueryKey(organization?.id),
    enabled: Boolean(organization?.id),
    queryFn: () => fetchCanonicalSubscription(createClient(), organization!.id),
  });
  const canReadSeatComplement=Boolean(organization?.id&&canonicalSubscriptionQuery.data?.planCode&&[canonicalSubscriptionQuery.data.seatsLimit,canonicalSubscriptionQuery.data.seatsUsed,canonicalSubscriptionQuery.data.seatsReserved,canonicalSubscriptionQuery.data.seatsAvailable].some(value=>value==null));
  const seatUsageQuery=useQuery({
    queryKey:["canonical-account-seat-usage",organization?.id,rawUser?.id,canonicalSubscriptionQuery.data?.planVersionId],
    enabled:canReadSeatComplement,
    queryFn:()=>fetchCanonicalSeatUsage(createClient(),organization!.id,canonicalSubscriptionQuery.data!.planCode!),
  });
  const seatPresentation=accountSeatUsagePresentation({subscription:canonicalSubscriptionQuery.data,usage:canReadSeatComplement?seatUsageQuery.data:undefined,
    contextLoading:query.isLoading||canonicalSubscriptionQuery.isLoading,contextFailed:query.isError||canonicalSubscriptionQuery.isError,
    usageLoading:canReadSeatComplement&&seatUsageQuery.isLoading,usageFailed:canReadSeatComplement&&seatUsageQuery.isError});
  const retrySeatUsage=()=>{
    if(query.isError){void query.refetch();return;}
    if(!organization)return;
    if(canonicalSubscriptionQuery.isError||!canReadSeatComplement){void canonicalSubscriptionQuery.refetch();return;}
    void seatUsageQuery.refetch();
  };
  const membership = query.data?.membership as Record<string, unknown> | null | undefined;
  const canonicalSubscription = canonicalSubscriptionQuery.data;
  const catalog = catalogueQuery.isError ? [] : catalogueQuery.data?.plans ?? [];
  const catalogueReference = !catalogueQuery.isError && catalogueQuery.data?.source === "reference";
  const catalogState = accountCatalogState({
    hasData: Boolean(catalogueQuery.data), loading: catalogueQuery.isPending, error: catalogueQuery.isError, count: catalog.length,
  });
  useEffect(()=>{
    if(!catalogOpen||subscriptionOperation||catalogState!=='ready'||!restoreCatalogFocus.current)return;
    const frame=requestAnimationFrame(()=>{
      restoreCatalogFocus.current=false;
      const selectedCard=returnFocus.current;
      (selectedCard?.querySelector<HTMLButtonElement>('button:not([disabled])')??selectedCard)?.focus();
    });
    return ()=>cancelAnimationFrame(frame);
  },[catalogOpen,subscriptionOperation,catalogState]);
  // Benefits belong to the subscribed version, never to a newer advertised tariff.
  const currentCatalogPlan = catalog.find((item) => item.plan_version_id === canonicalSubscription?.planVersionId);
  const canonicalPlan = canonicalSubscription?.planName || "";
  const planAccess = decodeGoldenAccessSelection(canonicalSubscription?.entitlementSet);
  const includedModules = planAccess.moduleKeys;
  const includedModuleLabels = [...new Set([
    ...includedModules.map(key=>catalogLocale==='en'?domainLabel(({workspace:'documents',administration:'admin'} as Record<string,string>)[key]??key,catalogLocale):moduleLabel(key)),
    ...(Array.isArray(canonicalSubscription?.entitlementSet) ? canonicalSubscription.entitlementSet : [])
      .filter((key): key is string => typeof key === "string" && key.startsWith("module."))
      .map((key) => domainLabel(key.slice(7),catalogLocale)),
  ])];
  const includedBenefits = canonicalSubscription?.benefits.length ? canonicalSubscription.benefits : currentCatalogPlan?.benefits || [];
  const currentQuotas = canonicalSubscription?.quotas && typeof canonicalSubscription.quotas === "object" && !Array.isArray(canonicalSubscription.quotas)
    ? Object.entries(canonicalSubscription.quotas as Record<string, unknown>).filter(([, value]) => value !== null && value !== "")
    : [];
  const rows = useMemo<AccessRow[]>(() => {
    const grants = ((query.data?.grants || []) as unknown as (AdminAccessRow & { id:string; effect?:string|null })[]).filter((grant) => grant.user_id === rawUser?.id || (grant.external_email && grant.external_email === rawUser?.email));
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
        updatedAt: grant.updated_at ?? null, effect:grant.effect, grant: operableGrant,
      });
    }
    return result;
  }, [canonicalPlan, membership, organization, query.data?.grants, rawUser]);
  const accessReadReady=Boolean(rawUser?.id)&&query.isSuccess&&!query.isFetching&&!query.isPlaceholderData;
  const accessSelection=accountAccessSelection(searchParams,rows,accessReadReady&&query.data?.grantsComplete===true);
  const selected=subscriptionPanel==='access'?accessSelection.row:null;
  const setSelected=(row:AccessRow|null)=>updateAccountWorkspace({'account.access':row?.id??''});
  const typeLabel=(value:string)=>accessCopy.types[value as keyof typeof accessCopy.types]??value;
  const statusLabel=(value:string)=>accessCopy.statuses[value as keyof typeof accessCopy.statuses]??value;
  const moduleLabel=(value:string)=>value==='Selon rôle organisation'?accessCopy.roleModules
    :value==='Tous les modules autorisés'?accessCopy.allAllowedModules:value.split(', ').map(key=>{
      const name=domainLabel(key,catalogLocale);
      return name===domainLabel('',catalogLocale)?key:name;
    }).join(', ');
  const columnValue = (row: AccessRow, key: string) => String(({ account: row.account, organization: row.organization, accessType: row.accessType, offer: row.offer, status: row.status, start: formatDate(row.startsAt), end: formatDate(row.endsAt), category: row.category, modules: row.modules, scopes: row.scopes, updated: formatDate(row.updatedAt) } as Record<string, string>)[key] ?? "—");
  const accessDisplayValue=(row:AccessRow,key:string)=>{
    const value=columnValue(row,key);
    switch(key){
      case 'accessType':return typeLabel(value);
      case 'status':return statusLabel(value);
      case 'offer':return value===unavailable?accessCopy.missingPlan:value;
      case 'organization':return value==='Organisation indisponible'?accessCopy.missingOrganization:value;
      case 'category':return accessCopy.categories[row.grant.sourceType==='membership'?'membership':row.category==='Externe'?'external':'manual'];
      case 'modules':return moduleLabel(value);
      case 'scopes':return value==='Périmètre standard'?accessCopy.standardScope:value==='Non renseigné'?accessCopy.unknown:value;
      default:return value;
    }
  };
  const columnFilterDefinition=(key:string):ColumnFilter=>({kind:["start","end","updated"].includes(key)?"date":"text"});
  const columnFilterSource=(row:AccessRow,key:string)=>key==="start"?row.startsAt:key==="end"?row.endsAt:key==="updated"?row.updatedAt:columnValue(row,key);
  const loadedAt=query.data?.loadedAt??NaN;
  const accessDates=(row:AccessRow)=>({status:row.grant.status??'',startsAt:row.startsAt,endsAt:row.endsAt,suspendedAt:row.grant.suspendedAt,effect:row.effect});
  const expiration=(row:AccessRow)=>accountAccessExpiration(accessDates(row),loadedAt);
  const expiryFromAnalytics=subscriptionPanel==='access'&&expirationFilter==='soon'&&
    searchParams.getAll('account.access.origin').length===1&&searchParams.get('account.access.origin')==='analytics';
  const analyticsCopy=accessCopy.analytics;
  function openExpiringAccess(){
    setSearch('');
    setOrganizationFilter('');
    setColumnFilters({});
    updateAccountWorkspace({...accountAccessFilters,'account.view':'access','account.access':'',
      'account.access.expiration':'soon','account.access.origin':'analytics'});
  }
  const searchTerm=normalizeSearch(search);
  const visibleRows = rows.filter(row => (!searchTerm||Object.keys(accessCopy.columns).some(key=>normalizeSearch(accessDisplayValue(row,key)).includes(searchTerm))) &&
    (!organizationFilter||row.organization===organizationFilter)&&(!accessType||row.accessType===accessType)&&(!status||row.status===status)&&
    (!expirationFilter||expiration(row)===expirationFilter)&&(!moduleFilter||row.modules===moduleFilter)&&(!offerFilter||row.offer===offerFilter)&&
    Object.entries(columnFilters).every(([key,selected])=>matchesColumnFilter(columnFilterSource(row,key),columnFilterDefinition(key),selected)));
  const contextSelect=(key:keyof typeof accountAccessFilters,label:string,empty:string,options:string[],format:(value:string)=>string)=><select
   aria-label={label} className={goldenInputClassName} value={accountWorkspace[key]} onChange={event=>updateAccountWorkspace({[key]:event.target.value})}>
    <option value="">{empty}</option>
    {[...new Set(options)].map(value=><option key={value} value={value}>{format(value)}</option>)}
  </select>;
  const exportColumns: ExportColumn<AccessRow>[] = Object.entries(accessCopy.columns).map(([key,label])=>({
    key,label,value:row=>accessDisplayValue(row,key),
  }));
  const columns: GoldenColumn<AccessRow>[] = exportColumns.map((column,index)=>({
    key:column.key,label:column.label,value:row=>columnValue(row,column.key),sticky:index===0,
    render:index===0?row=><PersonCell value={row.account}/>
      :column.key==='status'?row=><StatusCell value={row.status} label={statusLabel(row.status)}/>
      :row=><SecondaryLabelCell value={accessDisplayValue(row,column.key)}/>,
    headerAddon:<P6ColumnFilter label={column.label} filter={{...columnFilterDefinition(column.key),
      options:[...new Map(rows.map(row=>[columnValue(row,column.key),accessDisplayValue(row,column.key)]))]
        .map(([value,label])=>({value,label}))}} value={columnFilters[column.key]||{}}
      onChange={selection=>setColumnFilters(current=>({...current,[column.key]:selection}))}/>,
  }));
  const accessUsage = accessReadReady&&query.data?.grantsComplete?accountAccessUsage(rows.map(accessDates),loadedAt):null;
  const canManageSubscription = Boolean(query.data?.founder || (query.data?.canManageAccess && ["owner","tenant_owner"].includes(String(membership?.role || ""))) || (query.data?.grantsComplete && ((query.data?.grants || []) as Array<{ user_id?: string | null; module_key?: string | null; action_keys?: string[] | null; status?: string | null }>).some((grant) => grant.user_id === rawUser?.id && grant.module_key === "administration" && grant.status === "active" && grant.action_keys?.includes("billing"))));
  const canManageAccess = Boolean(query.data?.founder || query.data?.canManageAccess);
  const organizationMatchesRoute=Boolean(organization&&(organization.id===orgId||organization.slug===orgId));
  const canonicalSubscriptionReady=Boolean(organizationMatchesRoute&&canonicalSubscriptionQuery.isSuccess&&
    !canonicalSubscriptionQuery.isFetching&&!canonicalSubscriptionQuery.isPlaceholderData&&canonicalSubscription?.tenantId===organization?.id);
  const adminSubscriptionHref=accountSubscriptionAdminHref(orgId,canonicalSubscription?.subscriptionId,
    accessReadReady&&canonicalSubscriptionReady&&canManageAccess);
  const accessArtifactsReady=Boolean(accessReadReady&&organizationMatchesRoute&&query.data?.grantsComplete);
  const canExportAccess = accessArtifactsReady&&Boolean(query.data?.founder || accountExportGranted(query.data?.grants || [],rawUser?.id || "",query.data?.loadedAt || 0));
  const exportAccessPolicy = {
    allowed:canExportAccess,
    authorize:async()=>{
      const result=await query.refetch();
      if(result.error||!result.data?.grantsComplete||result.data.organization.id!==organization?.id||(!result.data.founder&&!accountExportGranted(result.data.grants,rawUser?.id||"",result.data.loadedAt))) throw new Error("Export non autorisé pour ce périmètre.");
    },
    copy:{allowed:accessArtifactsReady,authorize:async()=>{const result=await query.refetch();if(result.error||!result.data?.grantsComplete||result.data.organization.id!==organization?.id)throw new Error(accessCopy.sourceError);}},
  };
  const currentBillingStatus = canonicalSubscription?.status || "";
  const needsSubscriptionReview=Boolean(organization?.id&&unconfirmedTenant===organization.id);
  const subscriptionCommandDisabledReason=catalogueReference?catalogCopy.referenceDetail:needsSubscriptionReview?commandCopy.unconfirmed:!canManageSubscription?commandCopy.denied:
    !canonicalSubscription?.subscriptionId||canonicalSubscriptionQuery.isError||
    (subscriptionOperation&&(subscriptionOperation.tenantId!==organization?.id||subscriptionOperation.previousId!==canonicalSubscription.subscriptionId))?commandCopy.stale:undefined;
  function openSubscriptionOperation(operation:SubscriptionOperation,plan?:CatalogPlan,cycle?:"monthly"|"annual"){
    if(subscriptionCommandDisabledReason||!organization?.id||!canonicalSubscription?.subscriptionId)return;
    setConfirmedTenant(null);
    setSubscriptionReason("");
    if(plan)setCatalogReturnPlan(plan.plan_version_id);
    setSubscriptionOperation({operation,plan,cycle,tenantId:organization.id,previousId:canonicalSubscription.subscriptionId});
  }
  function closeSubscriptionOperation(){
    if(subscriptionMutation.isPending)return;
    restoreCatalogFocus.current=catalogOpen&&Boolean(subscriptionOperation?.plan);
    setSubscriptionOperation(null);
    setSubscriptionReason("");
  }
  const subscriptionMutation = useMutation({
    retry:false,
    mutationFn: async (draft: NonNullable<typeof subscriptionOperation>&{reason:string}) => {
      if(subscriptionCommandDisabledReason)throw new Error(subscriptionCommandDisabledReason);
      const organizationId=organization?.id;
      const previousId=canonicalSubscription?.subscriptionId;
      if(!organizationId||!previousId||draft.tenantId!==organizationId||draft.previousId!==previousId)throw new Error(commandCopy.stale);
      const reason=draft.reason.trim();
      if(reason.length<12||reason.length>2000)throw new Error(commandCopy.reason);
      if(subscriptionCommandInFlight.current)throw new Error(commandCopy.unconfirmed);
      const client = createClient();
      subscriptionCommandInFlight.current=true;
      let commandSent=false;
      try{
        const before=await fetchCanonicalSubscription(client,organizationId).catch(()=>null);
        if(before?.subscriptionId!==previousId||!before.billingCycle||!before.planVersionId)throw new Error(commandCopy.stale);
        const nextCycle=draft.cycle??before.billingCycle;
        commandSent=true;
        const result=await invokeSubscriptionRpc<unknown>(client,"operate_tenant_subscription",{
          p_organization_id:organizationId,
          p_operation:draft.operation,
          p_plan_version_id:draft.plan?.plan_version_id??null,
          p_billing_cycle:nextCycle,
          p_reason:reason,
        });
        if(result.error){
          if(result.error.message==='AUTH_REQUIRED'||result.error.message==='SUBSCRIPTION_OPERATION_FORBIDDEN'){
            commandSent=false;
            throw new Error(commandCopy.denied);
          }
          if(knownSubscriptionRejections.has(result.error.message)){
            commandSent=false;
            throw new Error(commandCopy.failed);
          }
          throw new Error(commandCopy.unconfirmed);
        }
        const receipt=accountSubscriptionReceipt(result.data,draft.operation,previousId);
        if(!receipt)throw new Error(commandCopy.unconfirmed);
        const observed=await fetchCanonicalSubscription(client,organizationId);
        const expected={organizationId,planVersionId:draft.plan?.plan_version_id??before.planVersionId,billingCycle:nextCycle};
        if(!accountSubscriptionConfirmed(receipt,observed,expected))throw new Error(commandCopy.unconfirmed);
        return observed;
      }catch(error){
        if(!commandSent)throw error;
        setUnconfirmedTenant(organizationId);
        void queryClient.invalidateQueries({queryKey:canonicalSubscriptionQueryKey(organizationId),exact:true});
        throw new Error(commandCopy.unconfirmed);
      }finally{
        subscriptionCommandInFlight.current=false;
      }
    },
    onSuccess: (confirmed) => {
      queryClient.setQueryData(canonicalSubscriptionQueryKey(confirmed.tenantId),confirmed);
      void Promise.allSettled([
        query.refetch(),
        queryClient.invalidateQueries({ queryKey: ["admin-saas-control-plane"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-subscriptions-golden"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-users-golden"] }),
      ]);
      setConfirmedTenant(confirmed.tenantId);
      setSubscriptionOperation(null); setSubscriptionReason(""); setCatalogOpen(false); setCatalogReturnPlan(null);
    },
  });

  const confirmationPlan=subscriptionOperation?.plan;
  const confirmationCycle=subscriptionOperation?.cycle;
  const confirmationPrice=confirmationPlan&&confirmationCycle?accountCataloguePrice(confirmationPlan,confirmationCycle):null;
  const currentTerms=canonicalSubscription?.subscriptionId&&!canonicalSubscriptionQuery.isError?accountSubscriptionSummary(canonicalSubscription,catalogLanguage):null;
  const proposedAmount=confirmationPlan?.quote_only?catalogCopy.quote:confirmationPrice?.amount==null?catalogCopy.unknown:
    `${formatP6Currency(confirmationPrice.amount,{currency:confirmationPrice.currency,locale:catalogLocale,precision:2})} / ${confirmationPrice.cycle==='annual'?catalogCopy.perYear:catalogCopy.perMonth}`;
  return <div className="space-y-4">
    <GoldenHeader title={usageCopy.accountTitle} subtitle={usageCopy.accountDescription} helpAction={<PageHelp title={usageCopy.accountTitle} content={subscriptionPanel==='usage'?usageCopy.help:subscriptionPanel==='subscription'?subscriptionCopy.help:accessCopy.help}/>}/>
    <AccountSectionTabs orgId={orgId} actions={<P6WorkflowSelector compact label={usageCopy.selector} value={subscriptionPanel} onChange={setSubscriptionPanel} items={[{key:"subscription",label:usageCopy.views.subscription},{key:"access",label:usageCopy.views.access},{key:"usage",label:usageCopy.views.usage},{key:"analytics",label:usageCopy.views.analytics}]} />} />
    {(subscriptionPanel==='access'||subscriptionPanel==='analytics')&&canonicalSubscriptionQuery.isLoading && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{accessCopy.loadSubscription}</p>}
    {(subscriptionPanel==='access'||subscriptionPanel==='analytics')&&canonicalSubscriptionQuery.error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{accessCopy.subscriptionError}</p>}
    {subscriptionPanel==='analytics'&&query.isError&&<p role="alert" className="text-sm">{accessCopy.sourceError}</p>}
    {subscriptionPanel==='access'&&<P6ExportPolicyProvider value={exportAccessPolicy}>
      {expiryFromAnalytics&&<P6CoverageNotice title={analyticsCopy.soon}
        action={<P6Button onClick={()=>setSubscriptionPanel('analytics')}>{analyticsCopy.back}</P6Button>}>
        {analyticsCopy.scopeActive}
      </P6CoverageNotice>}
      {accessReadReady&&!query.data?.grantsComplete&&<P6CoverageNotice title={accessCopy.current} tone="warning" action={<P6Button onClick={()=>void query.refetch()}>{accessCopy.retry}</P6Button>}>{analyticsCopy.partial}</P6CoverageNotice>}
      <GoldenFilterBlock subtitle={accessCopy.filter} resultCount={visibleRows.length} totalCount={rows.length}
        active={Boolean(search||organizationFilter||accessType||status||expirationFilter||moduleFilter||offerFilter||Object.values(columnFilters).some(isColumnFilterActive))}
        onReset={()=>{updateAccountWorkspace({...accountAccessFilters,'account.access.origin':''});setSearch('');setOrganizationFilter('');setColumnFilters({});}}>
        <label className="relative block">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" />
          <input type="search" aria-label={accessCopy.search} className={`${goldenInputClassName} pl-10`} placeholder={accessCopy.placeholder} value={search}
            onChange={event=>setSearch(event.target.value)}/>
        </label>
        <select aria-label={accessCopy.columns.organization} className={goldenInputClassName} value={organizationFilter}
          onChange={event=>setOrganizationFilter(event.target.value)}>
          <option value="">{accessCopy.allOrganizations}</option>
          {[...new Set(rows.map(row=>row.organization))].map(value=><option key={value} value={value}>{value}</option>)}
        </select>
        {contextSelect('account.access.type',accessCopy.columns.accessType,accessCopy.allTypes,rows.map(row=>row.accessType),typeLabel)}
        {contextSelect('account.access.status',accessCopy.columns.status,accessCopy.allStatuses,rows.map(row=>row.status),statusLabel)}
        {contextSelect('account.access.expiration',accessCopy.expiration,accessCopy.allExpirations,rows.map(expiration),value=>accessCopy.expiry[value as keyof typeof accessCopy.expiry])}
        {contextSelect('account.access.module',accessCopy.columns.modules,accessCopy.allModules,rows.map(row=>row.modules),moduleLabel)}
        {contextSelect('account.access.offer',accessCopy.columns.offer,accessCopy.allPlans,rows.map(row=>row.offer),value=>value===unavailable?accessCopy.missingPlan:value)}
      </GoldenFilterBlock>
      {query.isError?<P6CoverageNotice title={accessCopy.current} tone="warning" action={<P6Button onClick={()=>void query.refetch()}>{accessCopy.retry}</P6Button>}>{accessCopy.sourceError}</P6CoverageNotice>
        :!accessReadReady?<p role="status" className="text-sm">{accessCopy.loading}</p>
        :<div ref={tableRef}><GoldenBlock icon={PackageCheck} title={accessCopy.current} subtitle={query.data?.founder?accessCopy.founder:accessCopy.currentDetail}
          semantic="operational" counter={visibleRows.length} right={<ProjectVisualActions targetRef={tableRef} fileName="onepilot_compte_acces" label={accessCopy.title}
            betweenActions={<DataExportMenu data={visibleRows} columns={exportColumns} fileName="onepilot_compte_acces" sheetName={accessCopy.title} disabled={!visibleRows.length}/>}/>}>
          <GoldenTable rows={visibleRows} columns={columns} label={accessCopy.title} minWidthClassName="min-w-[1380px]" selectedId={selected?.id} onSelect={setSelected}
            actions={row=>{
              const suspended=isSuspendedAccess(row.grant);
              return <ActionMenu label={row.organization} archiveLabel="Suspendre" archived={suspended} onView={()=>setSelected(row)}
                onEdit={canManageAccess?()=>setAccessOperation({grant:row.grant,operation:"MODIFY_ACCESS"}):undefined}
                onArchive={canManageAccess&&!suspended?()=>setAccessOperation({grant:row.grant,operation:"SUSPEND_ACCESS"}):undefined}
                onReactivate={canManageAccess&&suspended?()=>setAccessOperation({grant:row.grant,operation:"REACTIVATE_ACCESS"}):undefined}
                showUnavailableStandardActions={false}/>;
            }} emptyMessage={accessCopy.empty}/>
        </GoldenBlock></div>}
      {accessSelection.requested&&!selected&&(accessSelection.valid&&!accessReadReady&&!query.isError
        ?<p role="status" className="text-sm">{accessCopy.checking}</p>
        :<P6CoverageNotice title={accessCopy.title} tone="warning" action={<P6Button onClick={()=>setSelected(null)}>{accessCopy.back}</P6Button>}>
          {!accessSelection.valid?accessCopy.invalid:query.isError?accessCopy.sourceError:!query.data?.grantsComplete?analyticsCopy.partial:accessCopy.missing}
        </P6CoverageNotice>)}
    </P6ExportPolicyProvider>}
    {subscriptionPanel==='subscription'&&<AccountSubscriptionSummary subscription={canonicalSubscription} language={catalogLanguage}
      loading={query.isLoading||canonicalSubscriptionQuery.isLoading} error={query.isError||canonicalSubscriptionQuery.isError}
      retrying={query.isFetching||canonicalSubscriptionQuery.isFetching}
      onRetry={()=>{if(query.isError)void query.refetch();else if(organization)void canonicalSubscriptionQuery.refetch();}}/>}
    {subscriptionPanel==='usage'&&<AccountSeatUsagePanel presentation={seatPresentation} language={catalogLanguage}
      adminHref={adminSubscriptionHref??undefined}
      onViewSubscription={()=>setSubscriptionPanel('subscription')} onRetry={retrySeatUsage}
      retrying={query.isFetching||canonicalSubscriptionQuery.isFetching||seatUsageQuery.isFetching}/>}
    {subscriptionPanel==="subscription"&&canonicalSubscriptionReady&&tenantContext.active?.id===organization?.id
      &&!tenantContext.loading&&!tenantContext.error&&!tenantContext.switching
      &&(canonicalSubscription?.status==="active"||canonicalSubscription?.status==="trialing")
      &&<AccountPlanWorkspaces planCode={canonicalSubscription.planCode} orgId={orgId} allowedModules={tenantContext.allowedModules} english={catalogLanguage==="EN"}/>}
    {subscriptionPanel==="subscription"&&<>{canonicalSubscription?.subscriptionId&&!query.isError&&!canonicalSubscriptionQuery.isError&&<GoldenBlock semantic="information" icon={PackageCheck} title={subscriptionCopy.included} subtitle={subscriptionCopy.includedDetail}>
      <div className="grid gap-5 lg:grid-cols-2">
        <section><h3 className="text-sm font-semibold text-slate-950 dark:text-white">{subscriptionCopy.benefits}</h3>{includedBenefits.length ? <ul className="mt-3 space-y-2 text-sm text-slate-700 dark:text-slate-200">{includedBenefits.map((benefit) => <li key={benefit} className="flex gap-2"><CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{commercialBenefitLabel(benefit)}</li>)}</ul> : <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{subscriptionCopy.noBenefits}</p>}</section>
        <section><h3 className="text-sm font-semibold text-slate-950 dark:text-white">{subscriptionCopy.modules}</h3>{includedModuleLabels.length ? <div className="mt-3 flex flex-wrap gap-2">{includedModuleLabels.map((module) => <span key={module} className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/35 dark:text-indigo-200">{module}</span>)}</div> : <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{subscriptionCopy.noModules}</p>}</section>
        <section className="lg:col-span-2"><h3 className="text-sm font-semibold text-slate-950 dark:text-white">{subscriptionCopy.quotas}</h3>{currentQuotas.length ? <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{currentQuotas.map(([key, value]) => <div key={key} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><dt className="text-xs font-bold capitalize text-slate-500">{key.replaceAll("_", " ")}</dt><dd className="mt-1 text-sm font-semibold text-slate-950 dark:text-white">{typeof value==='number'?formatP6Number(value,{locale:catalogLocale}):String(value)}</dd></div>)}</dl> : <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{subscriptionCopy.noQuotas}</p>}</section>
      </div>
    </GoldenBlock>}
    <GoldenBlock semantic="information" icon={FileText} title={subscriptionCopy.manage} subtitle={subscriptionCopy.manageDetail}>
      {needsSubscriptionReview&&<p role="alert" className="mb-3 text-sm font-semibold text-rose-700 dark:text-rose-300">{commandCopy.unconfirmed}</p>}
      {!needsSubscriptionReview&&confirmedTenant===organization?.id&&<p role="status" className="mb-3 text-sm font-semibold text-emerald-700 dark:text-emerald-300">{commandCopy.confirmed}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <P6Button variant="primary" onClick={() => setCatalogOpen(true)}>{catalogCopy.open}</P6Button>
        {adminSubscriptionHref&&<Link prefetch={false} className={goldenSecondaryButtonClassName} href={adminSubscriptionHref}>{usageCopy.admin}</Link>}
        {canManageSubscription && (currentBillingStatus === "active" || currentBillingStatus === "trialing") && <P6Button disabled={Boolean(subscriptionCommandDisabledReason)} disabledReason={subscriptionCommandDisabledReason} onClick={()=>openSubscriptionOperation("CANCEL_AT_PERIOD_END")}><XCircle aria-hidden className="h-4 w-4" />{commandCopy.cancelAction}</P6Button>}
        {canManageSubscription && currentBillingStatus === "cancel_at_period_end" && <P6Button disabled={Boolean(subscriptionCommandDisabledReason)} disabledReason={subscriptionCommandDisabledReason} onClick={()=>openSubscriptionOperation("REACTIVATE")}><RefreshCw aria-hidden className="h-4 w-4" />{commandCopy.reactivate}</P6Button>}
      </div>
      {!canManageSubscription && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{subscriptionCopy.billingAuthority}</p>}
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{subscriptionCopy.paymentUnavailable}</p>
    </GoldenBlock></>}
    {subscriptionPanel==='analytics'&&<div className="space-y-3">
      <P6KpiGrid>
        <P6KpiCard icon={Building2} label={analyticsCopy.scope} description={analyticsCopy.scopeDetail} value={accessReadReady?organization?.name??usageCopy.unavailableValue:usageCopy.unavailableValue} accent="indigo"/>
        <P6KpiCard icon={CreditCard} label={analyticsCopy.plan} description={analyticsCopy.planDetail} value={canonicalSubscriptionReady?canonicalPlan||subscriptionCopy.none:usageCopy.unavailableValue} tone="info"/>
        <P6KpiCard icon={KeyRound} label={analyticsCopy.active} description={analyticsCopy.activeDetail} value={accessUsage?formatP6Number(accessUsage.active,{locale:catalogLocale}):usageCopy.unavailableValue} tone="success"/>
        <P6KpiCard icon={CalendarClock} label={analyticsCopy.soon} description={analyticsCopy.soonDetail} value={accessUsage?formatP6Number(accessUsage.expiring,{locale:catalogLocale}):usageCopy.unavailableValue} tone={accessUsage?.expiring?'warning':'neutral'}/>
      </P6KpiGrid>
      {accessReadReady&&!query.data?.grantsComplete&&<P6CoverageNotice title={analyticsCopy.title} tone="warning">{analyticsCopy.partial}</P6CoverageNotice>}
      <GoldenBlock icon={Scale} title={analyticsCopy.title} subtitle={subscriptionCopy.paymentUnavailable}>
        <div className="flex flex-wrap gap-2">
          <P6Button onClick={openExpiringAccess} disabled={!accessUsage}>{analyticsCopy.open}</P6Button>
          <P6Button onClick={()=>setSubscriptionPanel('usage')}>{analyticsCopy.usage}</P6Button>
        </div>
      </GoldenBlock>
    </div>}
    {selected && <GoldenDrawer title={selected.organization} subtitle={accessCopy.title} onClose={()=>setSelected(null)}
      actions={<P6Button onClick={()=>setSelected(null)}>{accessCopy.back}</P6Button>}>
      <P6PropertyGrid columns={2} items={exportColumns.map(column=>({label:column.label,value:String(column.value(selected))}))}/>
      {canManageAccess?<div className="flex flex-wrap gap-2">
        <P6Button onClick={()=>{setSelected(null);setAccessOperation({grant:selected.grant,operation:"MODIFY_ACCESS"});}}>{accessCopy.modify}</P6Button>
        <P6Button onClick={()=>{const grant=selected.grant;setSelected(null);setAccessOperation({grant,operation:isSuspendedAccess(grant)?"REACTIVATE_ACCESS":"SUSPEND_ACCESS"});}}>
          {isSuspendedAccess(selected.grant)?accessCopy.reactivate:accessCopy.suspend}
        </P6Button>
      </div>:<P6CoverageNotice title={accessCopy.title}>{accessCopy.readOnly}</P6CoverageNotice>}
    </GoldenDrawer>}
    {canManageAccess && accessOperation && <AccessGrantOperatorDrawer grant={accessOperation.grant} operation={accessOperation.operation} onClose={() => setAccessOperation(null)} onSuccess={async () => { await query.refetch(); }} />}
    {catalogOpen && !subscriptionOperation && <GoldenDrawer title={catalogCopy.title} size="xl" subtitle={catalogCopy.description} onClose={() => {setCatalogReturnPlan(null);setCatalogOpen(false);}}>
      <div className="space-y-4">
        {catalogState === "loading" && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{catalogCopy.loading}</p>}
        {catalogState === "unavailable" && <P6CoverageNotice title={catalogCopy.unavailable} tone="warning"
          action={<P6Button onClick={() => void catalogueQuery.refetch()} loading={catalogueQuery.isFetching}>{catalogCopy.retry}</P6Button>}>
          {catalogCopy.unavailableDetail}
        </P6CoverageNotice>}
        {catalogueReference && <div className="space-y-4">
          <P6CoverageNotice title={catalogCopy.referenceTitle} tone="warning">{catalogCopy.referenceDetail}</P6CoverageNotice>
          <div className="grid gap-4 sm:grid-cols-2">
            <section className="rounded-xl border p-4">
              <h3 className="font-semibold">START</h3>
              <p>{formatP6Currency(startOffer.monthlyTtcCents/100,{currency:startOffer.currency,locale:catalogLocale,precision:2})} / {catalogCopy.perMonth} · {catalogCopy.taxIncluded}</p>
              <p>{catalogCopy.activeProjects(startOffer.activeProjectLimit)}</p>
              <p>{catalogCopy.startGuide}</p>
            </section>
            <section className="rounded-xl border p-4">
              <h3 className="font-semibold">SOLO</h3>
              <p>{catalogCopy.activeProjects(activeProjectLimit("solo")!)}</p>
              <p>{catalogCopy.soloModules}</p>
            </section>
          </div>
        </div>}
        {!catalogueReference && catalogState === "empty" && <P6EmptyState title={catalogCopy.empty} description={catalogCopy.emptyDetail}/>}
        {catalogState === "ready" && <>
          <P6ViewSwitcher value={catalogCycle} onChange={setCatalogCycle} label={catalogCopy.cycle}
            items={[{key:"monthly", label:catalogCopy.monthly}, {key:"annual", label:catalogCopy.annual}]}/>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{catalog.map(item => {
            const details = catalogDetails(item);
            const isCurrent = item.plan_version_id === canonicalSubscription?.planVersionId;
            const wasSelected=item.plan_version_id===catalogReturnPlan;
            const selectedPrice = accountCataloguePrice(item,catalogCycle).amount;
            const unit = catalogCycle === "annual" ? catalogCopy.perYear : catalogCopy.perMonth;
            const formattedPrice = formatP6Currency(selectedPrice, {currency:item.currency, locale:catalogLocale, precision:2, fallback:catalogCopy.unknown});
            const trial = item.trial_days > 0 ? catalogCopy.trial + ' · ' + formatP6Number(item.trial_days, {locale:catalogLocale}) : catalogCopy.noTrial;
            return <article key={item.plan_id} ref={wasSelected?returnFocus:undefined} tabIndex={wasSelected?-1:undefined} data-plan-card={item.code} className={'min-w-0 rounded-2xl border p-5 ' + (item.featured
              ? 'border-indigo-400 bg-indigo-50/70 ring-2 ring-indigo-100 dark:border-indigo-700 dark:bg-indigo-950/30 dark:ring-indigo-950'
              : 'border-slate-200 dark:border-slate-700')}>
              <div className="flex flex-wrap gap-2">
                {isCurrent && <P6SemanticBadge label={catalogCopy.current} tone="success" semanticValue="active"/>}
                {item.featured && <P6SemanticBadge label={catalogCopy.featured} tone="info" semanticValue="recommended"/>}
                {wasSelected && <P6SemanticBadge label={catalogCopy.selection} tone="info" semanticValue="selected"/>}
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
                disabled={Boolean(subscriptionCommandDisabledReason)} disabledReason={subscriptionCommandDisabledReason}
                onClick={()=>openSubscriptionOperation("CHANGE_PLAN",item,catalogCycle)}>{catalogCopy.choose(item.name)}</P6Button>}
              {item.quote_only && <p className="mt-5 text-xs text-slate-600 dark:text-slate-300">{catalogCopy.bespoke}</p>}
            </article>;
          })}</div>
          <P6ExportPolicyProvider value={exportAccessPolicy}><SubscriptionCapabilityComparison offers={catalog}/></P6ExportPolicyProvider>
        </>}
      </div>
    </GoldenDrawer>}
    {subscriptionOperation && <GoldenDrawer
      title={subscriptionOperation.operation==="CHANGE_PLAN"?commandCopy.changePlan:subscriptionOperation.operation==="CHANGE_CYCLE"?commandCopy.changeCycle:subscriptionOperation.operation==="CANCEL_AT_PERIOD_END"?commandCopy.cancel:commandCopy.reactivate}
      subtitle={commandCopy.subtitle}
      onClose={closeSubscriptionOperation}>
      <P6BusinessForm dirty={Boolean(subscriptionReason)} valid={subscriptionReason.trim().length>=12} disabledReason={subscriptionCommandDisabledReason} submitLabel={commandCopy.submit}
        onCancel={closeSubscriptionOperation} onSave={async()=>{await subscriptionMutation.mutateAsync({...subscriptionOperation,reason:subscriptionReason});}}>
        <GoldenFormSection title={commandCopy.confirmation} description={commandCopy.noPayment}>
          <dl className="col-span-full grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="font-semibold">{catalogCopy.currentTerms}</dt><dd>{currentTerms?.plan??catalogCopy.unknown}</dd>{currentTerms?.version&&<dd>{currentTerms.version}</dd>}{currentTerms&&<><dd>{currentTerms.cycle}</dd><dd>{currentTerms.referencePrice}</dd></>}</div>
            {confirmationPlan&&<div><dt className="font-semibold">{catalogCopy.proposedTerms}</dt><dd>{confirmationPlan.name}</dd>{confirmationPlan.version!=null&&<dd>{catalogCopy.version(formatP6Number(confirmationPlan.version,{locale:catalogLocale}))}</dd>}{confirmationCycle&&<><dd>{confirmationCycle==='annual'?catalogCopy.annual:catalogCopy.monthly}</dd><dd>{proposedAmount}</dd></>}</div>}
          </dl>
          <label className="block space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{commandCopy.requiredReason}</span>
            <textarea required minLength={12} maxLength={2000} aria-label={commandCopy.requiredReason} value={subscriptionReason}
              onChange={event=>setSubscriptionReason(event.target.value)} rows={3}
              className={goldenInputClassName+" h-auto min-h-24 resize-y py-2"} placeholder={commandCopy.reason}/>
          </label>
        </GoldenFormSection>
      </P6BusinessForm>
    </GoldenDrawer>}
  </div>;
}
