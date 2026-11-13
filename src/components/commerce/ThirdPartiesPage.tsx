"use client";

import { use } from "react";
import { useQuery } from "@tanstack/react-query";

import ThirdPartiesWorkspace from "@/components/commerce/ThirdPartiesWorkspace";
import {canonicalOrganizationWorkspace,type CanonicalBusinessOrganization,type CanonicalBusinessContact} from "@/lib/business/organizations";
import PageHelp, { type PageHelpContent } from "@/components/ui/PageHelp";
import PageHeader from "@/components/ui/PageHeader";
import { P6Button, P6PageShell } from "@/components/p6/P6Primitives";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import {
  buildExternalOrganizationBackfillPlan,
  type CanonicalContactDraft,
  type CanonicalExternalOrganizationDraft,
  type LegacyExternalOrganization,
} from "@/lib/canonical/adapters";
import { type ExternalOrganizationRole } from "@/lib/canonical/models";
import { createClient } from "@/lib/supabase/client";
import { resourcePagedCollection } from "@/lib/hr/resourcePagedCollection";

type QueryError = Readonly<{ message: string; code?: string }>;
type QueryResult<T> = Readonly<{ data: T | null; error: QueryError | null; count: number | null }>;

interface DynamicQuery<T> extends PromiseLike<QueryResult<T>> {
  select(columns?: string, options?: {count:'exact'}): DynamicQuery<T>;
  eq(column: string, value: unknown): DynamicQuery<T>;
  is(column: string, value: null): DynamicQuery<T>;
  neq(column: string, value: unknown): DynamicQuery<T>;
  order(column: string, options?: Readonly<{ ascending?: boolean }>): DynamicQuery<T>;
  range(from: number, to: number): DynamicQuery<T>;
  abortSignal(signal:AbortSignal): DynamicQuery<T>;
}

type DynamicClient = Readonly<{
  from: <T>(table: string) => DynamicQuery<T>;
}>;

type OrganizationRow = Readonly<{ id: string; name: string | null; slug: string | null }>;
type ThirdPartyView = Readonly<{
  id: string;
  name: string;
  tradeName: string | null;
  roles: readonly ExternalOrganizationRole[];
  city: string | null;
  country: string | null;
  industry: string | null;
  status: string;
  contactCount: number;
  reviewRequired: boolean;
}>;

type ContactView = Readonly<{
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  organizationName: string;
  externalOrganizationId?:string;
  relationship: string;
}>;

type PageData = Readonly<{
  organization: OrganizationRow;
  mode: "canonical" | "legacy-bridge";
  parties: readonly ThirdPartyView[];
  contacts: readonly ContactView[];
  reviewCount: number;
  excludedCount: number;
}>;

type LegacyClientRow = Readonly<{
  id: string;
  organization_id: string | null;
  name: string | null;
  address: string | null;
  zip: string | null;
  city: string | null;
  country: string | null;
  email: string | null;
  phone: string | null;
  contact: string | null;
  contact_role: string | null;
  sector: string | null;
}>;
type LegacyProjectClientRow = Readonly<{
  id: string;
  organization_id: string;
  name: string;
  legal_name: string | null;
}>;
type LegacyProspectRow = Readonly<{
  id: string;
  organization_id: string | null;
  client_id: string | null;
  titre: string;
}>;

const supabase = createClient();
const dynamicClient = supabase as unknown as DynamicClient;

function isMissingCanonicalTable(error: unknown): boolean {
  if (!error || typeof error!=='object'||!('code' in error)) return false;
  return error.code === "42P01" || error.code === "PGRST205";
}

async function resolveOrganization(orgId: string,signal:AbortSignal): Promise<OrganizationRow> {
  const request = supabase.from("organizations").select("id,name,slug").abortSignal(signal);
  const result = /^[0-9a-f-]{36}$/i.test(orgId)
    ? await request.eq("id", orgId).maybeSingle()
    : await request.eq("slug", orgId).maybeSingle();
  if (result.error) throw new Error(result.error.message);
  if (!result.data?.id) throw new Error("Organisation introuvable.");
  return result.data;
}

function legacyPartyView(row: CanonicalExternalOrganizationDraft): ThirdPartyView {
  return {
    id: row.adapterKey,
    name: row.legalName,
    tradeName: row.tradeName,
    roles: row.roles,
    city: null,
    country: null,
    industry: null,
    status: "bridge",
    contactCount: 0,
    reviewRequired: row.reviewRequired,
  };
}

function legacyContactView(
  row: CanonicalContactDraft,
  organizationByAdapterKey: ReadonlyMap<string, CanonicalExternalOrganizationDraft>,
): ContactView {
  return {
    id: row.adapterKey,
    externalOrganizationId: row.externalOrganizationAdapterKey,
    displayName: row.displayName,
    email: row.email,
    phone: row.phone,
    jobTitle: row.jobTitle,
    organizationName: organizationByAdapterKey.get(row.externalOrganizationAdapterKey)?.legalName ?? "À rapprocher",
    relationship: "Bridge legacy",
  };
}

async function loadLegacyBridge(organization: OrganizationRow,signal:AbortSignal): Promise<PageData> {
  const [clients, projectClients, suppliers, prospects] = await Promise.all([
    readDirectory<LegacyClientRow>('clients','id,organization_id,name,address,zip,city,country,email,phone,contact,contact_role,sector',organization.id,signal),
    readDirectory<LegacyProjectClientRow>('project_clients','id,organization_id,name,legal_name',organization.id,signal),
    readDirectory<LegacyClientRow>('fournisseurs','id,organization_id,name,address,zip,city,country,email,phone,contact,contact_role,sector',organization.id,signal),
    readDirectory<LegacyProspectRow>('prospects','id,organization_id,client_id,titre',organization.id,signal),
  ]);
  const legacyRows: LegacyExternalOrganization[] = [
    ...clients.map((row) => ({
      source: "clients" as const,
      legacyId: row.id,
      organizationId: organization.id,
      name: row.name ?? "Client à qualifier",
      address: row.address,
      postalCode: row.zip,
      city: row.city,
      countryCode: row.country,
      email: row.email,
      phone: row.phone,
      contactName: row.contact,
      contactRole: row.contact_role,
    })),
    ...projectClients.map((row) => ({
      source: "project_clients" as const,
      legacyId: row.id,
      organizationId: organization.id,
      name: row.name,
      legalName: row.legal_name,
    })),
    ...suppliers.map((row) => ({
      source: "fournisseurs" as const,
      legacyId: row.id,
      organizationId: organization.id,
      name: row.name ?? "Fournisseur à qualifier",
      address: row.address,
      postalCode: row.zip,
      city: row.city,
      countryCode: row.country,
      email: row.email,
      phone: row.phone,
      contactName: row.contact,
      contactRole: row.contact_role,
    })),
    ...prospects.map((row) => ({
      source: "prospects" as const,
      legacyId: row.id,
      organizationId: organization.id,
      name: row.titre,
      linkedClientId: row.client_id,
    })),
  ];
  const plan = buildExternalOrganizationBackfillPlan(legacyRows);
  const organizationByAdapterKey = new Map(plan.organizations.map((row) => [row.adapterKey, row]));
  const contactCounts = new Map<string, number>();
  for (const contact of plan.contacts) {
    contactCounts.set(contact.externalOrganizationAdapterKey, (contactCounts.get(contact.externalOrganizationAdapterKey) ?? 0) + 1);
  }
  return {
    organization,
    mode: "legacy-bridge",
    parties: plan.organizations.map((row) => ({
      ...legacyPartyView(row),
      contactCount: contactCounts.get(row.adapterKey) ?? 0,
    })),
    contacts: plan.contacts.map((row) => legacyContactView(row, organizationByAdapterKey)),
    reviewCount: plan.organizations.filter((row) => row.reviewRequired).length,
    excludedCount: plan.excluded.length,
  };
}

function readDirectory<T extends {id:string}>(table:string,columns:string,organizationId:string,signal:AbortSignal,activeOnly=false){
  return resourcePagedCollection<T>((from,to)=>{
    signal.throwIfAborted();
    let request=dynamicClient.from<T[]>(table).select(columns,{count:'exact'}).eq('organization_id',organizationId);
    if(activeOnly)request=request.neq('status','ARCHIVED');
    return request.order('id').range(from,to).abortSignal(signal);
  },row=>row.id);
}

async function loadThirdParties(orgId: string,signal:AbortSignal): Promise<PageData> {
  const organization = await resolveOrganization(orgId,signal);
  let parties:CanonicalBusinessOrganization[];
  try{
    parties=await readDirectory<CanonicalBusinessOrganization>('external_organizations','id,legal_name,trade_name,roles,address,status,registration_identifier,vat_number,email,phone',organization.id,signal,true);
  }catch(error){
    if(error instanceof Error&&isMissingCanonicalTable(error.cause))return loadLegacyBridge(organization,signal);
    throw error;
  }
  const contacts=await readDirectory<CanonicalBusinessContact>('contacts','id,external_organization_id,display_name,job_title,email,phone,status',organization.id,signal,true);
  parties.sort((a,b)=>a.legal_name.localeCompare(b.legal_name));
  contacts.sort((a,b)=>a.display_name.localeCompare(b.display_name));
  return {organization,mode:"canonical",...canonicalOrganizationWorkspace(parties,contacts),reviewCount:0,excludedCount:0};
}

export default function ThirdPartiesPage({ params, searchParams, canExport }: Readonly<{ params: Promise<{ orgId: string }>; searchParams: Promise<{ role?: string; tab?: string }>; canExport:boolean }>) {
  const { orgId } = use(params);
  const english=useP6SelectorLanguage()==='EN';
  const initialFilters = use(searchParams);
  const query = useQuery({
    queryKey: ["canonical-third-parties", orgId],
    queryFn: ({signal}) => loadThirdParties(orgId,signal),
  });

  const pageTitle = english ? "Organizations & contacts" : "Organisations & contacts";
  const helpContent: PageHelpContent = english ? {
    objective: "Maintain one identity for each external organization and its contacts, across business roles.",
    audience: ["Sales and presales", "Purchasing and Finance", "Project managers", "Quality and management"],
    whenToUse: ["Before creating an opportunity, order or project", "When a role, status or main contact changes", "When reviewing matches from historical records"],
    requiredInputs: ["Legal and trading names", "Business role and status", "Country, sector and contact details", "Main contact when known"],
    whyItMatters: "A single directory prevents duplicate customers and suppliers and keeps module links and tenant-level analysis traceable.",
    howToRead: ["KPIs summarize the records loaded in the current scope", "Roles describe relationships on the same organization", "Review required marks an ambiguous historical record"],
    howToAnalyze: ["Filter by role to assess customer or supplier coverage", "Compare location and sector to identify incomplete segments", "Open a row to check contacts and available details"],
    howToFill: ["Start with legal identity and roles", "Add location and sector", "Link a verified main contact"],
    recommendedActions: ["Complete identifiers before financial work", "Assign a main contact", "Resolve records flagged for review before relying on them"],
    expectedDecision: ["Check whether the organization is ready for an opportunity, order or project", "Decide whether matching or qualification is required"],
    expectedAction: ["Complete required information", "Link contacts", "Resolve confirmed duplicates"],
    otherModuleImpact: ["Presales reuses the customer and contacts", "Projects keeps the same customer identity", "Finance reuses identifiers and payment terms"],
    crossModuleLinks: [{ label: "Presales", href: `/${encodeURIComponent(orgId)}/avant-vente` }, { label: "Projects", href: `/${encodeURIComponent(orgId)}/projects` }, { label: "Finance", href: `/${encodeURIComponent(orgId)}/finance` }],
    commonMistakes: ["Creating another record when only the business relationship changes", "Confusing a contact with an organization", "Treating a historical bridge record as a canonical save"],
    bestPractices: ["Look up the organization first", "Keep one record per legal identity", "Flag missing information for review"],
    practicalExample: "Asteria can be both a customer and a partner. Keep one organization, two active roles and a main contact for the relationship.",
    glossary: { Organization: "External organization recorded in P6ONE SaaS.", Role: "Active business relationship such as customer or supplier.", "Main contact": "Point of contact for a particular relationship." },
    workflow: [
      { title: "Find", description: "Search for the legal name and check the existing roles." },
      { title: "Qualify", description: "Open the record and check the main contact and any missing details." },
      { title: "Reuse", description: "Select the same organization in a presales file or project." },
    ],
  } : {
    objective: "Maintenir une identité unique pour chaque organisation externe et ses contacts, quel que soit son rôle commercial.",
    audience: ["Commerce et avant-vente", "Achats et finance", "Chefs de projet", "Qualité et direction"],
    whenToUse: ["Avant de créer une opportunité, une commande ou un projet", "Quand un tiers change de rôle, de statut ou de contact principal", "Pour qualifier les rapprochements issus des tables legacy"],
    requiredInputs: ["Raison sociale et nom commercial", "Rôle métier et statut", "Pays, secteur et coordonnées utiles", "Contact principal lorsque connu"],
    whyItMatters: "Un référentiel unique évite les doublons client/fournisseur, sécurise les liens inter-modules et rend les analyses tenant-scopées explicables.",
    howToRead: ["Les KPI résument le périmètre réellement chargé", "Les rôles décrivent la relation, pas une copie du tiers", "Le statut Revue requise signale une donnée legacy ambiguë"],
    howToAnalyze: ["Filtrer par rôle pour contrôler la couverture clients ou fournisseurs", "Croiser localisation et secteur pour repérer les segments incomplets", "Ouvrir la ligne pour vérifier contacts et informations disponibles"],
    howToFill: ["Renseigner d’abord l’identité légale et les rôles", "Ajouter la localisation et le secteur", "Rattacher un contact principal vérifié"],
    recommendedActions: ["Compléter les identifiants avant toute écriture financière", "Nommer un contact principal", "Résoudre les éléments À vérifier avant utilisation opérationnelle"],
    expectedDecision: ["Valider si le tiers peut être utilisé dans une opportunité, une commande ou un projet", "Décider si un rapprochement ou une qualification est nécessaire"],
    expectedAction: ["Compléter les données obligatoires", "Rattacher les contacts", "Corriger les doublons confirmés"],
    otherModuleImpact: ["Avant-vente réutilise le client et ses contacts", "Projets conserve la même identité client", "Finance réutilise les identifiants et conditions de paiement"],
    crossModuleLinks: [{ label: "Avant-vente", href: `/${encodeURIComponent(orgId)}/avant-vente` }, { label: "Projets", href: `/${encodeURIComponent(orgId)}/projects` }, { label: "Finance", href: `/${encodeURIComponent(orgId)}/finance` }],
    commonMistakes: ["Créer un second tiers lorsque seule la relation métier change", "Confondre personne contact et organisation", "Considérer le mode bridge comme une persistance canonique"],
    bestPractices: ["Vérifier l’existence du tiers avant création", "Conserver une seule fiche par identité légale", "Tracer les informations à compléter plutôt que les inventer"],
    practicalExample: "Asteria peut être à la fois cliente et partenaire. On conserve une seule organisation, deux rôles actifs et un contact principal contextualisé.",
    glossary: { Organisation: "Organisation externe reliée à P6ONE SaaS.", Rôle: "Relation métier active : client, fournisseur, partenaire, etc.", "Contact principal": "Personne de référence pour une relation donnée." },
    workflow: [
      { title: "Rechercher", description: "Recherchez la raison sociale et vérifiez les rôles existants." },
      { title: "Qualifier", description: "Ouvrez la fiche, contrôlez le contact principal et les champs à compléter." },
      { title: "Réutiliser", description: "Sélectionnez le même tiers dans l’avant-vente ou le projet." },
    ],
  };

  const header = (
      <PageHeader
        title={pageTitle}
        subtitle={english ? "One directory for prospects, customers, suppliers, partners, subcontractors, service providers and their contacts." : "Un référentiel unique pour prospects, clients, fournisseurs, partenaires, sous-traitants, prestataires et leurs contacts."}
        helpAction={<PageHelp title={pageTitle} content={helpContent} />}
        flush
      />
  );

  const readStatus = <>
    {query.isLoading && <div role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">{english?'Loading the directory…':'Chargement du référentiel…'}</div>}
    {query.error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200"><p>{english?'The complete directory could not be read.':'Le référentiel complet n’a pas pu être lu.'}</p><P6Button onClick={()=>void query.refetch()}>{english?'Retry':'Réessayer'}</P6Button></div>}
  </>;
  if (!query.data||query.error) return <P6PageShell composition={{ header }}>{readStatus}</P6PageShell>;

  return (
    <ThirdPartiesWorkspace header={header} readStatus={readStatus} orgId={orgId}
      onChanged={() => query.refetch()} mode={query.data.mode} canExport={canExport&&query.data.mode==='canonical'}
      parties={query.data.parties} contacts={query.data.contacts}
      reviewCount={query.data.reviewCount} excludedCount={query.data.excludedCount}
      initialRole={initialFilters.role} initialTab={initialFilters.tab} />
  );
}
