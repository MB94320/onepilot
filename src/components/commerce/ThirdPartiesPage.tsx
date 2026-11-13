"use client";

import { use } from "react";
import { useQuery } from "@tanstack/react-query";

import ThirdPartiesWorkspace from "@/components/commerce/ThirdPartiesWorkspace";
import {canonicalOrganizationWorkspace,type CanonicalBusinessOrganization,type CanonicalBusinessContact} from "@/lib/business/organizations";
import PageHelp from "@/components/ui/PageHelp";
import PageHeader from "@/components/ui/PageHeader";
import { P6PageShell } from "@/components/p6/P6Primitives";
import {
  buildExternalOrganizationBackfillPlan,
  type CanonicalContactDraft,
  type CanonicalExternalOrganizationDraft,
  type LegacyExternalOrganization,
} from "@/lib/canonical/adapters";
import { type ExternalOrganizationRole } from "@/lib/canonical/models";
import { createClient } from "@/lib/supabase/client";

type QueryError = Readonly<{ message: string; code?: string }>;
type QueryResult<T> = Readonly<{ data: T | null; error: QueryError | null }>;

interface DynamicQuery<T> extends PromiseLike<QueryResult<T>> {
  select(columns?: string): DynamicQuery<T>;
  eq(column: string, value: unknown): DynamicQuery<T>;
  is(column: string, value: null): DynamicQuery<T>;
  neq(column: string, value: unknown): DynamicQuery<T>;
  order(column: string, options?: Readonly<{ ascending?: boolean }>): DynamicQuery<T>;
  limit(count: number): DynamicQuery<T>;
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

function isMissingCanonicalTable(error: QueryError | null): boolean {
  if (!error) return false;
  return error.code === "42P01"
    || error.code === "PGRST205"
    || /external_organizations|schema cache|does not exist/i.test(error.message);
}

async function resolveOrganization(orgId: string): Promise<OrganizationRow> {
  const request = supabase.from("organizations").select("id,name,slug");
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

async function loadLegacyBridge(organization: OrganizationRow): Promise<PageData> {
  const [clientsResult, projectClientsResult, suppliersResult, prospectsResult] = await Promise.all([
    dynamicClient.from<LegacyClientRow[]>("clients").select("id,organization_id,name,address,zip,city,country,email,phone,contact,contact_role,sector").eq("organization_id", organization.id).limit(250),
    dynamicClient.from<LegacyProjectClientRow[]>("project_clients").select("id,organization_id,name,legal_name").eq("organization_id", organization.id).limit(250),
    dynamicClient.from<LegacyClientRow[]>("fournisseurs").select("id,organization_id,name,address,zip,city,country,email,phone,contact,contact_role,sector").eq("organization_id", organization.id).limit(250),
    dynamicClient.from<LegacyProspectRow[]>("prospects").select("id,organization_id,client_id,titre").eq("organization_id", organization.id).limit(250),
  ]);
  for (const result of [clientsResult, projectClientsResult, suppliersResult, prospectsResult]) {
    if (result.error) throw new Error(result.error.message);
  }
  const legacyRows: LegacyExternalOrganization[] = [
    ...(clientsResult.data ?? []).map((row) => ({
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
    ...(projectClientsResult.data ?? []).map((row) => ({
      source: "project_clients" as const,
      legacyId: row.id,
      organizationId: organization.id,
      name: row.name,
      legalName: row.legal_name,
    })),
    ...(suppliersResult.data ?? []).map((row) => ({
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
    ...(prospectsResult.data ?? []).map((row) => ({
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

async function loadThirdParties(orgId: string): Promise<PageData> {
  const organization = await resolveOrganization(orgId);
  const organizationsResult = await dynamicClient.from<CanonicalBusinessOrganization[]>("external_organizations").select("id,legal_name,trade_name,roles,address,status,registration_identifier,vat_number,email,phone").eq("organization_id",organization.id).neq("status","ARCHIVED").order("legal_name").limit(500);
  if(isMissingCanonicalTable(organizationsResult.error))return loadLegacyBridge(organization);
  if(organizationsResult.error)throw new Error("Le référentiel des organisations n’est pas disponible.");
  const contactsResult=await dynamicClient.from<CanonicalBusinessContact[]>("contacts").select("id,external_organization_id,display_name,job_title,email,phone,status").eq("organization_id",organization.id).neq("status","ARCHIVED").order("display_name").limit(500);
  if(contactsResult.error)throw new Error("Le référentiel des contacts n’est pas disponible.");
  return {organization,mode:"canonical",...canonicalOrganizationWorkspace(organizationsResult.data??[],contactsResult.data??[]),reviewCount:0,excludedCount:0};
}

export default function ThirdPartiesPage({ params, searchParams }: Readonly<{ params: Promise<{ orgId: string }>; searchParams: Promise<{ role?: string; tab?: string }> }>) {
  const { orgId } = use(params);
  const initialFilters = use(searchParams);
  const query = useQuery({
    queryKey: ["canonical-third-parties", orgId],
    queryFn: () => loadThirdParties(orgId),
  });

  const header = (
      <PageHeader
        title="Organisations & contacts"
        subtitle="Un référentiel unique pour prospects, clients, fournisseurs, partenaires, sous-traitants, prestataires et leurs contacts."
        helpAction={<PageHelp title="Organisations & contacts" content={{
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
          futureImageSupport: ["Repère du bloc de filtres", "Exemple de fiche tiers complète", "Lecture des rôles et du contact principal"],
        }} />}
        flush
      />
  );

  const readStatus = <>
    {query.isLoading && <div role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">Chargement du référentiel…</div>}
    {query.error && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">{query.error.message}</div>}
  </>;
  if (!query.data) return <P6PageShell composition={{ header }}>{readStatus}</P6PageShell>;

  return (
    <ThirdPartiesWorkspace header={header} readStatus={readStatus} orgId={orgId}
      onChanged={() => query.refetch()} mode={query.data.mode}
      parties={query.data.parties} contacts={query.data.contacts}
      reviewCount={query.data.reviewCount} excludedCount={query.data.excludedCount}
      initialRole={initialFilters.role} initialTab={initialFilters.tab} />
  );
}
