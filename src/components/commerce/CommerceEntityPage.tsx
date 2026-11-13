"use client";

import { use, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Activity, BarChart3, Building2, CircleDollarSign, FileSearch, PackageCheck, Plus, Search, SlidersHorizontal, Target, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import ClientForm from "@/app/[orgId]/(protected)/clients/ClientForm";
import ProspectForm from "@/app/[orgId]/(protected)/prospects/ProspectForm";
import OffreForm from "@/app/[orgId]/(protected)/avant-vente/OffreForm";
import CommandeForm from "@/app/[orgId]/(protected)/commandes/CommandeForm";
import { HrChartCard, HrColumnFilterMenu, HrInfo, HrMetricCard, HrResetFilters, HrSectionCard, HrStatusBadge, hrInputClassName, hrSaveButtonClassName, hrSelectClassName } from "@/components/hr/HrReferenceUi";
import {GoldenTable} from "@/components/golden/GoldenTable";
import {P6ActionMenu,P6PageHeader,P6EntityCard,P6CardGrid,P6PropertyGrid,P6Button,P6EmptyState} from "@/components/p6/P6Primitives";
import {P6Kanban} from "@/components/p6/P6Kanban";
import {sortGoldenRows,type SortDirection} from "@/lib/projects/goldenModel";
import { ProjectAlertsPanel } from "@/components/projects/ProjectReferenceUi";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import DataExportMenu, { type ExportColumn } from "@/components/ui/DataExportMenu";
import PageTutorial from "@/components/ui/PageTutorial";
import {P6WorkflowSelector} from "@/components/p6/P6LocalSectionSelect";
import {P6TableToolbar,P6Pagination} from "@/components/p6/P6TableToolbar";
import {P6ViewSwitcher} from "@/components/p6/P6ViewSwitcher";
import {P6FullscreenSurface} from "@/components/p6/P6FullscreenSurface";
import {P6CommerceChoropleth} from "@/components/p6/P6CommerceChoropleth";
import {p6ChartMetrics} from '@/lib/p6-ui/chartStyle';
import { createClient } from "@/lib/supabase/client";
import {businessLabel} from '@/lib/business/labels';
import {formatP6Currency,formatP6Date,formatP6Percent,p6MeasuredNumber,p6SumMeasuredNumbers} from '@/lib/p6-ui/formatters';

// Explicit compatibility projection. Raw legacy fields remain unknown until coerced.
type AnyRow = {
 [key:string]:unknown;
 id?:string;name?:string;title?:string;titre?:string;code?:string;client_name?:string;client_city?:string;client_country?:string;client_region?:string;client_id?:string;country?:string;city?:string;region?:string;sector?:string;contact?:string;email?:string;
 created_at?:string;updated_at?:string;archived_at?:unknown;start_date?:string;expected_close_date?:string;target_date?:string;date_cible?:string;date_commande?:string;order_date?:string;date_diffusion_previsionnelle?:string;date_validation_previsionnelle?:string;date_passage_gonogo?:string;
 status?:string;statut?:string;statut_offre?:string;decision_calculee?:string;opportunity_id?:string;opportunity_number?:string;source_id?:string;source_reference?:string;prospect_id?:string;offre_id?:string;fournisseur_id?:string;
 num_commande?:string;numero_commande?:string;order_number?:string;command_type?:string;order_type?:string;type_commande?:string;entity_name?:string;commercial_id?:string;commercial?:string;owner_name?:string;responsable?:string;project_manager_name?:string;next_action?:string;prochaine_action?:string;
 linkedProject?:AnyRow;prospect?:AnyRow;technical?:AnyRow;goNoGo?:AnyRow;source_project_only?:boolean;project_code?:string;project_status?:string;opp_number?:string;display_status?:string;display_date?:string;display_owner?:string;display_gonogo?:string;
 amount?:number;display_amount?:number|null;display_probability?:number;display_cost?:number|null;display_margin?:number|null;project_count?:number;project_value?:number;key?:string;label?:string;volume?:number;
};
type LegacyResult={data:AnyRow[]|null;error:{message:string}|null};
interface LegacyQuery extends PromiseLike<LegacyResult>{select(columns?:string):LegacyQuery;eq(column:string,value:unknown):LegacyQuery;in(column:string,values:unknown[]):LegacyQuery;order(column:string,options?:{ascending?:boolean}):LegacyQuery;}
const legacyClient=createClient() as unknown as {from(table:string):LegacyQuery};
type Mode = "clients" | "prospects" | "offers" | "orders";
type TabKey = "pilotage" | "analyses" | "alerts";
type View = "cards" | "table" | "kanban" | "map";
type Column = { key: string; label: string; value: (row: AnyRow) => ReactNode; raw: (row: AnyRow) => unknown; width?: string };

const money = (value: unknown) => formatP6Currency(p6MeasuredNumber(value));
const date = (value: unknown) => formatP6Date(value ? String(value) : null, { fallback: "—" });
const plain = (value: unknown) => String(value ?? "").trim();

const config: Record<Mode, { title: string; subtitle: string; singular: string; icon: typeof Building2 }> = {
  clients: { title: "Clients", subtitle: "Centraliser comptes, contacts, secteurs et relation commerciale dans un référentiel partagé.", singular: "client", icon: Building2 },
  prospects: { title: "Prospects & opportunités", subtitle: "Qualifier le kanban commercial, la probabilité, la valeur, la prochaine action et la décision commerciale.", singular: "opportunité", icon: Target },
  offers: { title: businessLabel('offersQuotes'), subtitle: "Piloter offres, Go/No-Go, charge, coûts, marge, conformité et transformation en projet.", singular: "offre", icon: FileSearch },
  orders: { title: businessLabel('ordersContracts'), subtitle: "Suivre engagements clients et fournisseurs, livraison, facturation et continuité financière.", singular: "commande", icon: PackageCheck },
};

const stageOrder: Record<Mode, string[]> = {
  clients: ["Actif", "Archivé"],
  prospects: ["Découverte", "Contact", "Qualification", "Proposition", "Négociation", "Gagné", "Perdu", "No-Go"],
  offers: ["À faire", "En cours", "Diffusé", "Attente retour client", "Validation client", "Refus client", "No-Go"],
  orders: ["Brouillon", "Envoyée", "Validée", "En cours", "Livrée", "Facturée", "Annulée"],
};

const statusTranslation: Record<string, string> = {
  active: "Actif", archived: "Archivé", discovery: "Découverte", contact: "Contact", qualification: "Qualification", proposal: "Proposition", negotiation: "Négociation", won: "Gagné", lost: "Perdu", delivered: "Livré", planned: "Planifié", late: "En retard", draft: "Brouillon", submitted: "Envoyée", approved: "Validée", completed: "Clôturé", closed: "Clôturé", blocked: "Bloqué", cancelled: "Annulée", in_progress: "En cours",
};

function translatedStatus(value: unknown) {
  const raw = plain(value) || "Ouvert";
  return statusTranslation[raw.toLowerCase()] || raw.replaceAll("_", " ");
}

function statusTone(value: unknown) {
  const key = translatedStatus(value).toLocaleLowerCase("fr");
  if (key === "go" || ["gagné", "validé", "validée", "livré", "livrée", "facturé", "facturée", "actif", "clôturé"].some((item) => key.includes(item))) return "completed";
  if (["en cours", "négociation", "proposition", "diffusé", "attente", "envoyé"].some((item) => key.includes(item))) return "in_progress";
  if (["bloqué", "refus", "perdu", "no-go", "nogo", "retard"].some((item) => key.includes(item))) return "blocked";
  if (["annulé", "archivé"].some((item) => key.includes(item))) return "archived";
  return "planned";
}

function opportunityNumber(value: unknown, createdAt?: unknown) {
  const raw = plain(value);
  if (/^OPP-\d{4}-\d{4}$/i.test(raw)) return raw.toUpperCase();
  const year = String(createdAt || "").slice(0, 4).match(/^\d{4}$/)?.[0] || String(new Date().getFullYear());
  const digits = raw.match(/\d+/g)?.at(-1);
  return digits ? `OPP-${year}-${String(Number(digits)).padStart(4, "0")}` : "À générer";
}

async function resolveOrganization(orgId: string) {
  const result = await legacyClient.from('organizations').select('id,name,slug').eq(/^[0-9a-f-]{36}$/i.test(orgId)?'id':'slug',orgId);
  if (result.error) throw new Error(result.error.message);
  if (!result.data?.length||result.data.length!==1||!result.data[0].id) throw new Error("Organisation introuvable.");
  return result.data[0];
}

async function loadCommerce(orgId: string, mode: Mode) {
  const organization = await resolveOrganization(orgId);
  const table = (name: string) => legacyClient.from(name).select("*").eq("organization_id", organization.id);
  const [clientsResult, projectsResult] = await Promise.all([
    table("clients").order("name"),
    table("project_projects").order("code", { ascending: true }),
  ]);
  if (clientsResult.error) throw new Error(clientsResult.error.message);
  const clients: AnyRow[] = clientsResult.data || [];
  const projects: AnyRow[] = projectsResult.error ? [] : (projectsResult.data || []).filter((row: AnyRow) => !row.archived_at);
  const clientMap = new Map(clients.map((row) => [String(row.id), row]));
  const projectsByClient = new Map<string, AnyRow[]>();
  projects.forEach((project) => { const key = plain(project.client_name).toLocaleLowerCase("fr"); if (!key) return; projectsByClient.set(key, [...(projectsByClient.get(key) || []), project]); });
  if (mode === "clients") return { organization, clients, projects, rows: clients.map((row) => { const linkedProjects = projectsByClient.get(plain(row.name).toLocaleLowerCase("fr")) || []; return { ...row, linkedProjects, project_count: linkedProjects.length, project_value: linkedProjects.reduce((sum, project) => sum + Number(project.ordered_budget || project.sold_amount || 0), 0), display_status: row.archived_at ? "Archivé" : "Actif", display_date: row.updated_at || row.created_at, display_owner: row.contact || "Contact à renseigner" }; }) };

  const prospectsResult = await table("prospects").order("opp_number", { ascending: true });
  if (prospectsResult.error) throw new Error(prospectsResult.error.message);
  const projectByOpportunity = new Map<string, AnyRow>();
  projects.forEach((project) => { const key = opportunityNumber(project.opportunity_number || project.source_reference, project.created_at); if (key !== "À générer") projectByOpportunity.set(key, project); });
  const prospects: AnyRow[] = (prospectsResult.data || []).map((row: AnyRow) => {
    const oppNumber = opportunityNumber(row.opp_number || row.opportunity_number, row.created_at);
    const linkedProject = projects.find((project) => String(project.opportunity_id || project.source_id || "") === String(row.id)) || projectByOpportunity.get(oppNumber);
    return ({
    ...row,
    linkedProject,
    project_code: linkedProject?.code,
    project_status: linkedProject?.status,
    opp_number: oppNumber,
    client_name: clientMap.get(String(row.client_id))?.name || "Client à renseigner",
    client_city: clientMap.get(String(row.client_id))?.city,
    client_country: clientMap.get(String(row.client_id))?.country,
    client_region: clientMap.get(String(row.client_id))?.region,
    display_status: translatedStatus(row.statut || row.status || "Découverte"),
    display_date: row.date_cible || row.target_date || row.expected_close_date,
    display_amount: row["ca_estime_k€"] != null ? Number(row["ca_estime_k€"]) * 1000 : p6MeasuredNumber(row.montant??row.amount),
    display_probability: Number(row.probabilite_gain || row.probability || row.probabilite || 0),
    display_owner: row.commercial_id || row.commercial || row.owner_name || "Non affecté",
    next_action: row.next_action || row.prochaine_action || (linkedProject ? "Suivre le projet transformé" : "À planifier"),
  }); });
  const knownProspectOpportunities = new Set(prospects.map((row) => row.opp_number));
  const projectHistoryRows = projects.filter((project) => { const key = opportunityNumber(project.opportunity_number || project.source_reference, project.created_at); return key !== "À générer" && !knownProspectOpportunities.has(key); }).map((project) => ({ id: `project-${project.id}`, source_project_only: true, linkedProject: project, project_code: project.code, project_status: project.status, opp_number: opportunityNumber(project.opportunity_number || project.source_reference, project.created_at), titre: project.name, title: project.name, client_name: project.client_name || "Client projet", display_status: "Gagné", display_date: project.start_date || project.created_at, display_amount: p6MeasuredNumber(project.sold_amount), display_probability: 100, display_owner: project.project_manager_name || "Chef de projet", next_action: "Suivre dans le portefeuille projets" }));
  const correlatedProspects = [...prospects, ...projectHistoryRows];
  if (mode === "prospects") return { organization, clients, projects, prospects: correlatedProspects, rows: correlatedProspects };

  if (mode === "offers") {
    const offersResult = await table("offres").order("created_at", { ascending: false });
    if (offersResult.error) throw new Error(offersResult.error.message);
    const offers: AnyRow[] = offersResult.data || [];
    const offerIds = offers.map((row) => row.id).filter(Boolean);
    const [technicalResult, goNoGoResult] = offerIds.length ? await Promise.all([
      legacyClient.from("offres_fiche_technique").select("*").in("offre_id", offerIds),
      legacyClient.from("offres_gonogo").select("*").in("offre_id", offerIds),
    ]) : [{ data: [], error: null }, { data: [], error: null }];
    if (technicalResult.error) throw new Error(technicalResult.error.message);
    if (goNoGoResult.error) throw new Error(goNoGoResult.error.message);
    const prospectMap = new Map(prospects.map((row) => [String(row.id), row]));
    const technicalMap = new Map((technicalResult.data || []).map((row: AnyRow) => [String(row.offre_id), row]));
    const goNoGoMap = new Map((goNoGoResult.data || []).map((row: AnyRow) => [String(row.offre_id), row]));
    const rows = offers.map((row) => {
      const prospect = prospectMap.get(String(row.prospect_id)) as AnyRow | undefined;
      const technical = technicalMap.get(String(row.id)) as AnyRow | undefined;
      const goNoGo = goNoGoMap.get(String(row.id)) as AnyRow | undefined;
      const oppNumber = opportunityNumber(prospect?.opp_number || row.opportunity_number, row.created_at);
      const linkedProject = prospect?.linkedProject || projectByOpportunity.get(oppNumber);
      return { ...row, prospect, technical, goNoGo, linkedProject, project_code: linkedProject?.code, project_status: linkedProject?.status, opp_number: oppNumber, title: prospect?.titre || row.title || "Offre sans désignation", client_name: prospect?.client_name || linkedProject?.client_name || "Client à renseigner", client_city: prospect?.client_city, client_country: prospect?.client_country, client_region: prospect?.client_region, display_status: translatedStatus(row.statut_offre || "À faire"), display_date: row.date_validation_previsionnelle || row.date_diffusion_previsionnelle || prospect?.display_date, display_amount: p6MeasuredNumber(technical?.total_prix_vente_ca??row.amount??linkedProject?.sold_amount), display_cost: technical?.total_couts_ressources!=null&&technical?.total_couts_achats!=null?Number(technical.total_couts_ressources)+Number(technical.total_couts_achats):null, display_margin: p6MeasuredNumber(technical?.marge_brute_calculee_pourcent??row.margin_percent??linkedProject?.target_margin_rate), display_gonogo: goNoGo?.date_passage_gonogo ? translatedStatus(goNoGo.decision_calculee || "À faire") : linkedProject ? "GO" : "À faire", display_owner: prospect?.display_owner || linkedProject?.project_manager_name || row.owner_name || "Non affecté" };
    });
    return { organization, clients, projects, prospects, rows };
  }

  const [ordersResult, suppliersResult] = await Promise.all([table("commandes").order("created_at", { ascending: false }), table("fournisseurs").order("name")]);
  if (ordersResult.error) throw new Error(ordersResult.error.message);
  if (suppliersResult.error) throw new Error(suppliersResult.error.message);
  const supplierMap = new Map<string, AnyRow>((suppliersResult.data || []).map((row: AnyRow) => [String(row.id), row]));
  const prospectMap = new Map(prospects.map((row) => [String(row.id), row]));
  const rows = (ordersResult.data || []).map((row: AnyRow) => {
    const prospect = prospectMap.get(String(row.prospect_id)) as AnyRow | undefined;
    const isSupplier = String(row.type_commande || row.command_type || "CLIENT").toUpperCase() === "FOURNISSEUR";
    const oppNumber = opportunityNumber(prospect?.opp_number || row.opp_number, row.created_at);
    const linkedProject = prospect?.linkedProject || projectByOpportunity.get(oppNumber);
    return { ...row, linkedProject, project_code: linkedProject?.code, project_status: linkedProject?.status, opp_number: oppNumber, title: row.titre || row.title || prospect?.titre || linkedProject?.name || "Commande sans désignation", entity_name: isSupplier ? supplierMap.get(String(row.fournisseur_id))?.name || "Fournisseur à renseigner" : clientMap.get(String(row.client_id || prospect?.client_id))?.name || prospect?.client_name || linkedProject?.client_name || "Client à renseigner", display_status: translatedStatus(row.statut || row.status || "Brouillon"), display_date: row.date_commande || row.order_date || row.created_at, display_amount: p6MeasuredNumber(row.montant_total??row.amount??row.total_amount??linkedProject?.sold_amount), display_owner: row.responsable || row.owner_name || linkedProject?.project_manager_name || "Non affecté", order_type: isSupplier ? "Fournisseur" : "Client" };
  });
  return { organization, clients, projects, prospects, rows };
}

export default function CommerceEntityPage({ params, mode }: { params: Promise<{ orgId: string }>; mode: Mode }) {
  const { orgId } = use(params);
  const router = useRouter();
  const page = config[mode];
  const query = useQuery({ queryKey: ["commerce-decisionnel", mode, orgId], queryFn: () => loadCommerce(orgId, mode) });
  const [tab, setTab] = useState<TabKey>("pilotage");
  const [view, setView] = useState<View>(mode === "prospects" ? "kanban" : "cards");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [owner, setOwner] = useState("");
  const [client, setClient] = useState("");
  const [end, setEnd] = useState("");
  const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>({});
  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState<AnyRow | null>(null);
  const tableRef = useRef<HTMLElement | null>(null);
  const rows: AnyRow[] = query.data?.rows || [];
  const columns: Column[] = (() => {
    if (mode === "clients") return [column("name", "Client", (row) => row.name, (row) => row.name, "min-w-56"), column("sector", "Secteur", (row) => row.sector || "—", (row) => row.sector || "—"), column("country", "Pays", (row) => row.country || "—", (row) => row.country || "—"), column("city", "Ville", (row) => row.city || "—", (row) => row.city || "—"), column("contact", "Contact", (row) => row.contact || "—", (row) => row.contact || "—"), column("projects", "Projets liés", (row) => row.project_count || 0, (row) => row.project_count || 0), column("projectValue", "Valeur projets", (row) => money(row.project_value), (row) => row.project_value), column("email", "E-mail", (row) => row.email || "—", (row) => row.email || "—", "min-w-56"), statusColumn()];
    if (mode === "prospects") return [column("number", "N° Opportunité", (row) => row.opp_number, (row) => row.opp_number, "min-w-44"), column("title", "Désignation", (row) => row.titre || "—", (row) => row.titre || "—", "min-w-64"), column("client", "Client", (row) => row.client_name, (row) => row.client_name), column("owner", "Commercial", (row) => row.display_owner, (row) => row.display_owner), statusColumn("Étape"), column("project", "Projet transformé", (row) => row.project_code ? <button type="button" onClick={() => router.push(`/${orgId}/projects/${row.linkedProject?.id}`)} className="font-bold text-indigo-700 hover:underline">{row.project_code}</button> : "—", (row) => row.project_code || "—"), column("date", "Décision prévue", (row) => date(row.display_date), (row) => date(row.display_date)), column("amount", "CA estimé", (row) => money(row.display_amount), (row) => row.display_amount), column("probability", "Probabilité", (row) => row.display_probability == null ? "Non renseignée" : formatP6Percent(row.display_probability,{precision:1}), (row) => row.display_probability == null ? "Non renseignée" : formatP6Percent(row.display_probability,{precision:1})), column("weighted", "CA pondéré", (row) => money(row.display_amount!=null&&row.display_probability!=null?row.display_amount*row.display_probability/100:null), (row) => row.display_amount!=null&&row.display_probability!=null?row.display_amount*row.display_probability/100:null), column("action", "Prochaine action", (row) => row.next_action, (row) => row.next_action, "min-w-56")];
    if (mode === "offers") return [column("number", "N° Opportunité", (row) => row.opp_number, (row) => row.opp_number, "min-w-44"), column("title", "Désignation", (row) => row.title, (row) => row.title, "min-w-64"), column("client", "Client", (row) => row.client_name, (row) => row.client_name), column("owner", "Responsable", (row) => row.display_owner, (row) => row.display_owner), column("gonogo", "Go/No-Go", (row) => <HrStatusBadge status={statusTone(row.display_gonogo)} label={row.display_gonogo} />, (row) => row.display_gonogo), column("dossier", "Dossier AVV", (row) => <div className="flex flex-wrap gap-1"><P6Button type="button" onClick={() => router.push(`/${orgId}/avant-vente/${row.id}?onglet=gonogo`)} variant="secondary">Go/No-Go</P6Button><P6Button type="button" onClick={() => router.push(`/${orgId}/avant-vente/${row.id}?onglet=ft`)} variant="secondary">Fiche technique</P6Button></div>, () => "Go/No-Go · Fiche technique", "min-w-56"), column("project", "Projet transformé", (row) => row.project_code ? <button type="button" onClick={() => router.push(`/${orgId}/projects/${row.linkedProject?.id}`)} className="font-bold text-indigo-700 hover:underline">{row.project_code}</button> : "—", (row) => row.project_code || "—"), statusColumn(), column("date", "Validation prévue", (row) => date(row.display_date), (row) => date(row.display_date)), column("amount", "Prix de vente", (row) => money(row.display_amount), (row) => row.display_amount), column("cost", "Coûts prévus", (row) => money(row.display_cost), (row) => row.display_cost), column("margin", "Marge prévue", (row) => formatP6Percent(p6MeasuredNumber(row.display_margin),{precision:1}), (row) => formatP6Percent(p6MeasuredNumber(row.display_margin),{precision:1}))];
    return [column("number", "N° Commande", (row) => row.num_commande || row.numero_commande || row.order_number || "—", (row) => row.num_commande || row.numero_commande || row.order_number || "—", "min-w-44"), column("opportunity", "N° Opportunité", (row) => row.opp_number, (row) => row.opp_number, "min-w-44"), column("title", "Désignation", (row) => row.title, (row) => row.title, "min-w-64"), column("entity", "Client / fournisseur", (row) => row.entity_name, (row) => row.entity_name), column("type", "Type", (row) => row.order_type, (row) => row.order_type), column("dossier", "Dossier commande", (row) => <div className="flex flex-wrap gap-1"><P6Button type="button" onClick={() => router.push(`/${orgId}/commandes/${row.id}?onglet=revue`)} variant="secondary">Revue</P6Button><P6Button type="button" onClick={() => router.push(`/${orgId}/commandes/${row.id}?onglet=kpis`)} variant="secondary">Synthèse</P6Button></div>, () => "Revue · Synthèse", "min-w-48"), column("project", "Projet lié", (row) => row.project_code || "—", (row) => row.project_code || "—"), statusColumn(), column("date", "Date", (row) => date(row.display_date), (row) => date(row.display_date)), column("amount", "Montant", (row) => money(row.display_amount), (row) => row.display_amount)];
  })();

  const valueFor = (row: AnyRow, item: Column) => plain(item.raw(row)) || "—";
  const statuses = [...new Set(rows.map((row) => translatedStatus(row.display_status)))].sort((a, b) => a.localeCompare(b, "fr"));
  const owners = [...new Set(rows.map((row) => plain(row.display_owner)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  const clientOptions = [...new Set(rows.map((row) => plain(row.client_name || row.name)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  const visibleRows = rows.filter((row) => {
    const haystack = columns.map((item) => valueFor(row, item)).join(" ").toLocaleLowerCase("fr");
    const rowDate = plain(row.display_date).slice(0, 10);
    return (!search || haystack.includes(search.toLocaleLowerCase("fr"))) && (!status || translatedStatus(row.display_status) === status) && (!owner || row.display_owner === owner) && (!client || (row.client_name || row.name) === client) && (!end || !rowDate || rowDate <= end) && columns.every((item) => !columnFilters[item.key]?.length || columnFilters[item.key].includes(valueFor(row, item)));
  });
  const filtersActive = Boolean(search || status || owner || client || end || Object.values(columnFilters).some((values) => values.length));
  const resetFilters = () => { setSearch(""); setStatus(""); setOwner(""); setClient(""); setEnd(""); setColumnFilters({}); };
  const exportColumns: ExportColumn<AnyRow>[] = columns.map((item) => ({ key: item.key, label: item.label, value: (row) => valueFor(row, item) }));
  const totalAmount = p6SumMeasuredNumbers(visibleRows.map(row=>row.display_amount));
  const weightedAmount = p6SumMeasuredNumbers(visibleRows.map(row=>{const amount=p6MeasuredNumber(row.display_amount),probability=p6MeasuredNumber(row.display_probability);return amount!==null&&probability!==null?amount*probability/100:null;}));
  const activeCount = visibleRows.filter((row) => !["completed", "archived", "blocked"].includes(statusTone(row.display_status))).length;
  const missingCount = visibleRows.filter((row) => mode !== "clients" && (!row.display_date || !row.display_owner || p6MeasuredNumber(row.display_amount)===null)).length;
  const wonCount = visibleRows.filter((row) => ["gagné", "validation client", "validée", "livrée", "facturée"].includes(translatedStatus(row.display_status).toLowerCase())).length;
  const goCount = visibleRows.filter((row) => plain(row.display_gonogo).toUpperCase() === "GO").length;
  const measuredMargins=visibleRows.map(row=>p6MeasuredNumber(row.display_margin)).filter((value):value is number=>value!==null);
  const averageMargin=measuredMargins.length?measuredMargins.reduce((sum,value)=>sum+value,0)/measuredMargins.length:null;
  const monthly = (() => aggregateBy(visibleRows, (row) => { const key = plain(row.display_date || row.created_at).slice(0, 7); return key ? { key, label: new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit" }).format(new Date(`${key}-01T12:00:00`)) } : null; }))();
  const statusSeries = (() => aggregateBy(visibleRows, (row) => ({ key: translatedStatus(row.display_status), label: translatedStatus(row.display_status) })))();
  const geographySeries = (() => aggregateBy(visibleRows, (row) => ({ key: plain(row.country || "Non renseigné"), label: plain(row.country || "Non renseigné") })))();

  if (query.isLoading) return <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm font-semibold text-slate-500">Chargement du module Commerce…</div>;
  if (query.error || !query.data) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-semibold text-rose-700">Impossible de charger {page.title.toLocaleLowerCase("fr")} : {query.error instanceof Error ? query.error.message : "erreur inconnue"}</div>;
  const openItem = (row: AnyRow) => { if (row.source_project_only && row.linkedProject?.id) router.push(`/${orgId}/projects/${row.linkedProject.id}`); else if (mode === "offers") router.push(`/${orgId}/avant-vente/${row.id}`); else if (mode === "orders") router.push(`/${orgId}/commandes/${row.id}`); else { setSelected(row); setFormOpen(true); } };
  const alerts = [
    { label: "Données incomplètes", count: missingCount, impact: "La prévision commerciale et la transformation deviennent moins fiables.", action: "Compléter responsable, échéance, valeur, prochaine action et rattachement client.", accent: "rose" as const },
    { label: "Éléments actifs", count: activeCount, impact: "Volume de travail nécessitant une prochaine action datée.", action: "Vérifier la priorité, le propriétaire et le prochain engagement.", accent: "amber" as const },
    { label: mode === "offers" ? "Go/No-Go à passer" : "Sans valeur", count: mode === "offers" ? visibleRows.filter((row) => row.display_gonogo === "À faire").length : visibleRows.filter((row) => mode !== "clients" && p6MeasuredNumber(row.display_amount)===null).length, impact: mode === "offers" ? "L’engagement ne doit pas être pris sans décision documentée." : "La valeur du pipeline ou de l’engagement est incomplète.", action: mode === "offers" ? "Compléter la check-list, les risques et la décision Go/No-Go." : "Renseigner la valeur depuis l’opportunité ou l’offre source.", accent: "sky" as const },
    { label: "Chronos à sécuriser", count: visibleRows.filter((row) => mode !== "clients" && String(row.opp_number || row.num_commande || "").includes("À générer")).length, impact: "Le rapprochement Commerce–Projets–Finance est fragilisé.", action: "Générer le numéro métier avant validation.", accent: "indigo" as const },
  ];
  const Icon = page.icon;
  const helpAction = <PageTutorial compact title="Guide de la page" description={`${page.subtitle}\nLes données saisies ici alimentent le kanban, l’avant-vente, les projets, le pilotage et la finance sans ressaisie.`} objectives={["Disposer d’une source commerciale unique, fiable et partageable.", "Sécuriser chaque passage de jalon jusqu’à la commande et au projet."]} steps={[{ title: "Qualifier", description: "Compléter client, responsable, échéance, valeur, probabilité et prochaine action." }, { title: "Décider", description: "Analyser capacité, risques, conformité, rentabilité et décision Go/No-Go." }, { title: "Transformer", description: "Transmettre automatiquement les données validées à Commandes, Projets et Finance." }]} analyses={[{ title: "Lecture décisionnelle", description: "Les KPI, cartes, tableaux, kanban, graphiques, alertes et exports suivent le même périmètre filtré." }]} recommendations={["Ne jamais recréer un client ou une opportunité déjà existante.", "Justifier tout changement majeur de valeur, probabilité, marge ou date.", "Conserver une prochaine action datée sur chaque élément actif."]} />;

  return <div className="onepilot-business-page space-y-6">
    <P6PageHeader title={page.title} description={page.subtitle} actions={<>{helpAction}<button type="button" onClick={() => { setSelected(null); setFormOpen(true); }} className={hrSaveButtonClassName}><Plus className="h-4 w-4" />{businessLabel(mode==='orders'?'newOrder':mode==='offers'?'newOffer':mode==='prospects'?'newOpportunity':'newClient')}</button></>} />
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><HrMetricCard icon={Icon} label="Volume filtré" value={visibleRows.length} description="Éléments du périmètre courant." accent="indigo" /><HrMetricCard icon={Activity} label="Actifs" value={activeCount} description="Objets encore à piloter." accent="emerald" /><HrMetricCard icon={CircleDollarSign} label={mode === "prospects" ? "CA pondéré" : "Valeur"} value={money(mode === "prospects" ? weightedAmount : totalAmount)} description="Valeur cohérente avec les filtres." accent="amber" /><HrMetricCard icon={TrendingUp} label={mode === "offers" ? "Marge moyenne" : "Transformés"} value={mode === "offers" ? formatP6Percent(averageMargin,{precision:1}) : wonCount} description={mode === "offers" ? "Marge issue de la fiche technique." : "Éléments gagnés, validés ou livrés."} accent="sky" /></section>
    <details data-p6-advanced-filters className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"><summary className="cursor-pointer px-4 py-2 text-xs font-semibold">Périmètre & filtres · {visibleRows.length} résultats{filtersActive?" · filtres actifs":""}</summary><HrSectionCard icon={SlidersHorizontal} title="Périmètre d’analyse" description="La recherche et les filtres pilotent KPI, cartes, tableau, kanban, analyses, alertes et export."><div className="space-y-4"><label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" /><input value={search} onChange={(event) => setSearch(event.target.value)} className={`${hrInputClassName} w-full pl-10`} placeholder={`Rechercher dans ${page.title.toLocaleLowerCase("fr")}…`} /></label><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5"><select value={status} onChange={(event) => setStatus(event.target.value)} className={hrSelectClassName}><option value="">Tous les statuts</option>{statuses.map((value) => <option key={value}>{value}</option>)}</select><select value={owner} onChange={(event) => setOwner(event.target.value)} className={hrSelectClassName}><option value="">Tous les responsables</option>{owners.map((value) => <option key={value}>{value}</option>)}</select><select value={client} onChange={(event) => setClient(event.target.value)} className={hrSelectClassName}><option value="">Tous les clients</option>{clientOptions.map((value) => <option key={value}>{value}</option>)}</select><input type="date" value={end} onChange={(event) => setEnd(event.target.value)} className={hrInputClassName} /><div className="flex items-center justify-end"><HrStatusBadge status="planned" label={`${visibleRows.length} résultat(s) sur ${rows.length}`} /></div></div>{filtersActive && <HrResetFilters onReset={resetFilters} />}</div></HrSectionCard></details>
    <P6WorkflowSelector label="Section du workflow" description={page.title} value={tab} onChange={setTab} items={[{key:"pilotage",label:"Exploitation"},{key:"analyses",label:"Analyses"},{key:"alerts",label:"Alertes"}]}/>

    {tab === "pilotage" && <P6FullscreenSurface surfaceRef={tableRef} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm fullscreen:overflow-auto dark:border-slate-700 dark:bg-slate-900"><P6TableToolbar title={page.title} summary={`${visibleRows.length} résultats`} actions={<><ProjectVisualActions targetRef={tableRef} fileName={`p6one_${mode}`} label={page.title} betweenActions={<DataExportMenu data={visibleRows} columns={exportColumns} fileName={`p6one_${mode}`} sheetName={page.title} disabled={!visibleRows.length}/>}/><P6ViewSwitcher label="Représentation" value={view} onChange={setView} items={[{key:"table",label:"Tableau"},{key:"cards",label:"Cartes"},...(["prospects","offers"].includes(mode)?[{key:"kanban" as const,label:"Kanban"}]:[])]}/></>}/>{view === "cards" && <CommerceCards rows={visibleRows} mode={mode} onOpen={openItem} onSection={(row, section) => { if (mode === "offers") router.push(`/${orgId}/avant-vente/${row.id}?onglet=${section}`); if (mode === "orders") router.push(`/${orgId}/commandes/${row.id}?onglet=${section}`); }} />}{view === "table" && <CommerceTable rows={visibleRows} allRows={rows} columns={columns} filters={columnFilters} onFilters={setColumnFilters} mode={mode} onOpen={openItem} />}{view === "kanban" && <CommerceKanban rows={visibleRows} mode={mode} onOpen={openItem} />}</P6FullscreenSurface>}
    {tab === "analyses" && <div className="space-y-6"><section className="grid gap-5 xl:grid-cols-2"><CommerceBar title={`Volumes mensuels — ${page.title}`} description="Nombre d’éléments positionnés sur chaque mois du périmètre." data={monthly} dataKey="volume" label="Volume" color={p6ChartMetrics.count} /><CommerceBar title={`Valeur mensuelle — ${page.title}`} description="Montants commerciaux disponibles par mois de référence." data={monthly} dataKey="amount" label="Montant" color={p6ChartMetrics.pipeline} unit=" €" /><CommerceBar title="Répartition par statut" description="Volume selon l’étape réelle du processus commercial." data={statusSeries} dataKey="volume" label="Volume" color={p6ChartMetrics.count} /><CommerceBar title="Valeur par statut" description="Concentration de la valeur et points de passage à sécuriser." data={statusSeries} dataKey="amount" label="Montant" color={p6ChartMetrics.pipeline} unit=" €" />{mode === "clients" && <CommerceBar title="Cartographie commerciale" description="Répartition du portefeuille client par pays renseigné." data={geographySeries} dataKey="volume" label="Clients" color={p6ChartMetrics.count} />}{mode === "offers" && <CommerceBar title="Marge par offre" description="Marge prévisionnelle issue du prix de vente et des coûts de la fiche technique." data={visibleRows.map((row) => ({ label: row.opp_number, value: row.display_margin }))} dataKey="value" label="Marge" color={p6ChartMetrics.margin} unit=" %" />}</section><HrSectionCard icon={BarChart3} title="Synthèse décisionnelle" description="Comprendre la transformation, la valeur, la rentabilité et les actions attendues."><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"><HrInfo label="Volume" value={visibleRows.length} accent="indigo" /><HrInfo label="Actifs" value={activeCount} accent="emerald" /><HrInfo label="Valeur" value={money(totalAmount)} accent="amber" /><HrInfo label="CA pondéré" value={money(weightedAmount)} accent="sky" /><HrInfo label="À compléter" value={missingCount} accent="rose" /></div><p className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 text-xs leading-5 text-indigo-950">{decisionText(mode, { missingCount, averageMargin, goCount, activeCount })}</p></HrSectionCard></div>}
    {tab === "analyses" && mode === "offers" && <P6CommerceChoropleth measures={visibleRows.map(row=>({country:plain(row.client_country||row.country),region:plain(row.client_region||row.region),count:1,amount:row.display_amount===null||row.display_amount===undefined||!Number.isFinite(Number(row.display_amount))?null:Number(row.display_amount)}))} />}
    {tab === "alerts" && <ProjectAlertsPanel title="Alertes commerciales" description="Qualité des données, continuité du processus et actions attendues." items={alerts} />}
    {formOpen && mode === "clients" && <ClientForm modalMode={selected ? "edit" : "create"} clientData={selected || undefined} orgSlugOrId={orgId} onClose={() => { setFormOpen(false); setSelected(null); }} onSave={() => { setFormOpen(false); setSelected(null); void query.refetch(); }} />}
    {formOpen && mode === "prospects" && <ProspectForm selectedProspect={selected} clientsList={query.data.clients} currentOrgId={query.data.organization.id ?? null} prospectsCount={rows} onClose={() => { setFormOpen(false); setSelected(null); }} onRefresh={() => { setFormOpen(false); setSelected(null); void query.refetch(); }} />}
    {formOpen && mode === "offers" && <OffreForm currentOrgId={query.data.organization.id ?? null} onClose={() => setFormOpen(false)} onRefresh={() => { setFormOpen(false); void query.refetch(); }} />}
    {formOpen && mode === "orders" && <CommandeForm currentOrgId={query.data.organization.id ?? null} onClose={() => setFormOpen(false)} onRefresh={() => { setFormOpen(false); void query.refetch(); }} />}
  </div>;
}

function column(key: string, label: string, value: Column["value"], raw: Column["raw"], width?: string): Column { return { key, label, value, raw, width }; }
function statusColumn(label = "Statut"): Column { return column("status", label, (row) => <HrStatusBadge status={statusTone(row.display_status)} label={translatedStatus(row.display_status)} />, (row) => translatedStatus(row.display_status)); }

function CommerceCards({ rows, mode, onOpen, onSection }: { rows: AnyRow[]; mode: Mode; onOpen: (row: AnyRow) => void; onSection: (row: AnyRow, section: string) => void }) {
  return <P6CardGrid className="p-4">{rows.map((row, index) => <P6EntityCard key={row.id ?? index}
    reference={plain(mode === "clients" ? row.name : row.opp_number || row.num_commande) || "À générer"}
    title={plain(mode === "clients" ? row.sector : row.title || row.titre) || "Non renseigné"}
    onView={() => onOpen(row)} actions={<P6ActionMenu label={plain(row.title || row.name || row.opp_number) || "Dossier commercial"} onView={() => onOpen(row)} onEdit={() => onOpen(row)} />}
    badges={<><HrStatusBadge status={statusTone(row.display_status)} label={translatedStatus(row.display_status)} />{row.display_gonogo && <HrStatusBadge status={statusTone(row.display_gonogo)} label={`Go/No-Go : ${row.display_gonogo}`} />}</>}>
    <P6PropertyGrid columns={2} items={[{label:"Client / contact",value:row.client_name || row.contact || "À renseigner"},{label:"Responsable",value:row.display_owner || "Non affecté"},{label:"Échéance",value:date(row.display_date)},{label:"Valeur",value:money(row.display_amount)}]} />
    {mode === "offers" && <div className="mt-3 flex flex-wrap gap-2"><P6Button onClick={() => onSection(row, "gonogo")}>Check-list Go/No-Go</P6Button><P6Button onClick={() => onSection(row, "ft")}>Fiche technique</P6Button></div>}
    {mode === "orders" && <div className="mt-3 flex flex-wrap gap-2"><P6Button onClick={() => onSection(row, "revue")}>Revue de commande</P6Button><P6Button onClick={() => onSection(row, "kpis")}>Synthèse commande</P6Button></div>}
  </P6EntityCard>)}{!rows.length && <P6EmptyState title="Aucun élément dans ce périmètre" description="Adaptez les filtres pour consulter les dossiers disponibles." />}</P6CardGrid>;
}

function CommerceTable({ rows, allRows, columns, filters, onFilters, mode, onOpen }: { rows: AnyRow[]; allRows: AnyRow[]; columns: Column[]; filters: Record<string, string[]>; onFilters: (value: Record<string, string[]>) => void; mode: Mode; onOpen: (row: AnyRow) => void }) {
  const [sort,setSort]=useState({key:"",direction:"asc" as SortDirection});
  const [page,setPage]=useState(0);const pages=Math.max(1,Math.ceil(rows.length/25));const currentPage=Math.min(page,pages-1);
  const value=(row:AnyRow,item:Column)=>{const raw=item.raw(row);return typeof raw==="number"?raw:String(raw??"");};
  const selectedColumn=columns.find(item=>item.key===sort.key);const sorted=selectedColumn?sortGoldenRows(rows,row=>value(row,selectedColumn),sort.direction):rows;
  return <><GoldenTable label={config[mode].title} rows={sorted.slice(currentPage*25,(currentPage+1)*25)} columns={columns.map((item,index)=>({key:item.key,label:item.label,value:(row:AnyRow)=>value(row,item),render:item.value,sticky:index===0,cellClassName:item.width,headerAddon:<HrColumnFilterMenu compact label={item.label} values={allRows.map(row=>plain(item.raw(row))||"—")} selected={filters[item.key]||[]} onChange={values=>{onFilters({...filters,[item.key]:values});setPage(0);}}/>}))} stickyActions={false} minWidthClassName="min-w-[1650px]" allowSortReset sortState={sort} onSortChange={next=>{setSort(next);setPage(0);}} actions={row=><P6ActionMenu label={plain(row.title||row.name||row.opp_number)} onView={()=>onOpen(row)} onEdit={()=>onOpen(row)}/>}/><P6Pagination count={rows.length} page={currentPage} pages={pages} onPage={setPage}/></>;
}

function CommerceKanban({ rows, mode, onOpen }: { rows: AnyRow[]; mode: Mode; onOpen: (row: AnyRow) => void }) {
  const stages = [...stageOrder[mode], ...rows.map((row) => translatedStatus(row.display_status)).filter((value) => !stageOrder[mode].includes(value))];
  const columns = [...new Set(stages)].map(stage => {
    const items = rows.filter(row => translatedStatus(row.display_status).toLocaleLowerCase("fr") === stage.toLocaleLowerCase("fr"));
    return {key:stage,label:stage,rows:items,summary:money(p6SumMeasuredNumbers(items.map(row=>row.display_amount)))};
  });
  return <div data-visual-diagram className="p-4"><P6Kanban label={config[mode].title} columns={columns} renderCard={row=><P6EntityCard
    reference={plain(row.opp_number)} title={plain(row.title || row.titre) || "Non renseigné"} onView={()=>onOpen(row)}
    description={plain(row.client_name)}><P6PropertyGrid columns={2} items={[{label:"Valeur",value:money(row.display_amount)},{label:"Échéance",value:date(row.display_date)},{label:"Responsable",value:row.display_owner || "Non affecté"}]} /></P6EntityCard>} /></div>;
}

function CommerceBar({ title, description, data, dataKey, label, color, unit = "" }: { title: string; description: string; data: {label?:string;value?:number|null;volume?:number|null;amount?:number|null}[]; dataKey: "value"|"volume"|"amount"; label: string; color: string; unit?: string }) {
  return <HrChartCard title={title} description={description} exportConfig={{ type: "bar", data: data.map(row=>({label:row.label ?? "Non renseigné",[dataKey]:p6MeasuredNumber(row[dataKey])})), nameKey: "label", series: [{ key: dataKey, label, color }], unit }}><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" interval={data.length > 8 ? 1 : 0} tick={{ fontSize: 10 }} /><YAxis /><Tooltip formatter={(value) => unit.includes("€") ? money(value) : `${Number(value).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}${unit}`} /><Legend /><Bar dataKey={dataKey} name={label} fill={color} radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></HrChartCard>;
}

function aggregateBy(rows: AnyRow[], keyOf: (row: AnyRow) => { key: string; label: string } | null) {
  const map = new Map<string, {key:string;label:string;volume:number;amount:number|null}>();
  rows.forEach((row) => { const key = keyOf(row); if (!key) return; const item = map.get(key.key) || { key: key.key, label: key.label, volume: 0, amount: null }; item.volume += 1; item.amount = p6SumMeasuredNumbers([item.amount,row.display_amount]); map.set(key.key, item); });
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key, "fr", { numeric: true }));
}

function decisionText(mode: Mode, data: { missingCount: number; averageMargin: number|null; goCount: number; activeCount: number }) {
  if (data.missingCount) return `${data.missingCount} élément(s) ne permettent pas encore une décision fiable. Compléter la valeur, l’échéance, le responsable et la prochaine action avant la revue.`;
  if(mode==='offers'&&data.averageMargin===null)return 'Marge non calculable : aucune marge prévisionnelle renseignée dans ce périmètre.';
  if (mode === "offers" && data.averageMargin!==null && data.averageMargin < 20) return "La marge moyenne est inférieure à 20 %. Revoir la charge, les achats, les hypothèses et le prix avant toute validation Go/No-Go.";
  if (mode === "offers" && !data.goCount && data.activeCount) return "Aucune décision GO n’est tracée sur le périmètre actif. Passer les check-lists avant engagement client.";
  return "Le périmètre est exploitable. Conserver la traçabilité des décisions et surveiller toute variation de probabilité, de date, de coût ou de marge.";
}
