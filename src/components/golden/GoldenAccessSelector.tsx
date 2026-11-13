"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";

import { goldenInputClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { ORGANIZATION_ACTIONS } from "@/lib/server/authorization/requireOrganizationAccessCore";

type AccessScope = { key: string; label: string };
type AccessGroup = { key: string; label: string; scopes: readonly AccessScope[] };
const accessScope = (key: string, label: string): AccessScope => ({ key, label });

export const GOLDEN_ACCESS_GROUPS: readonly AccessGroup[] = [
  { key: "commerce", label: "Commerce", scopes: [accessScope("commerce.overview", "Vue d’ensemble Commerce"), accessScope("commerce.prospects", "Prospects"), accessScope("commerce.clients", "Clients"), accessScope("commerce.contacts", "Contacts"), accessScope("commerce.third_parties", "Tiers & contacts"), accessScope("commerce.opportunities", "Opportunités"), accessScope("commerce.presales", "Avant-vente"), accessScope("commerce.quotes", "Devis"), accessScope("commerce.orders", "Commandes"), accessScope("commerce.contracts", "Contrats"), accessScope("commerce.forecasts", "Prévisions commerciales")] },
  { key: "projects", label: "Projets", scopes: [accessScope("projects.overview", "Vue d’ensemble Projets"), accessScope("projects.portfolio", "Portefeuille projets"), accessScope("projects.detail", "Projet"), accessScope("projects.wbs", "WBS / Lots"), accessScope("projects.timeline", "Timeline globale"), accessScope("projects.planning", "Planification & Gantt"), accessScope("projects.staffing", "Staffing"), accessScope("projects.risks", "Risques"), accessScope("projects.quality", "Qualité"), accessScope("projects.deliverables", "Livrables"), accessScope("projects.costs", "Budget / coûts"), accessScope("projects.performance", "Performance projets"), accessScope("projects.reporting", "Reporting"), accessScope("projects.actions", "Actions")] },
  { key: "hr", label: "Ressources humaines", scopes: [accessScope("hr.overview", "Vue d’ensemble RH"), accessScope("hr.architecture", "Architecture RH"), accessScope("hr.resources", "Ressources"), accessScope("hr.absences", "Absences & congés"), accessScope("hr.staffing", "Staffing & capacité"), accessScope("hr.time", "Temps & activités"), accessScope("hr.skills", "Compétences"), accessScope("hr.onboarding", "Onboarding"), accessScope("hr.reviews", "Entretiens & objectifs")] },
  { key: "quality", label: "Qualité & risques", scopes: [accessScope("quality.overview", "Vue d’ensemble Qualité"), accessScope("quality.actions", "Actions"), accessScope("quality.audits", "Audits"), accessScope("quality.documents", "Documents qualité"), accessScope("quality.deliverables", "Livrables"), accessScope("quality.non_conformities", "Non-conformités"), accessScope("quality.risks", "Risques")] },
  { key: "finance", label: "Finance", scopes: [accessScope("finance.overview", "Vue d’ensemble Finance"), accessScope("finance.billing", "Facturation"), accessScope("finance.margins", "Marges"), accessScope("finance.cash", "Trésorerie"), accessScope("finance.collections", "Recouvrement"), accessScope("finance.expenses", "Notes de frais"), accessScope("finance.documents", "Documents financiers")] },
  { key: "workspace", label: "Documents", scopes: [accessScope("workspace.overview", "Vue d’ensemble Documents"), accessScope("workspace.library", "Bibliothèque & PDF"), accessScope("workspace.templates", "Modèles"), accessScope("workspace.processes", "Processus"), accessScope("workspace.shares", "Partages"), accessScope("workspace.automations", "Automatisations")] },
  { key: "pilotage", label: "Pilotage", scopes: [accessScope("pilotage.dashboard", "Tableau de bord"), accessScope("pilotage.objectives", "Objectifs"), accessScope("pilotage.reports", "Rapports"), accessScope("pilotage.access", "Accès & partage"), accessScope("pilotage.automations", "Automatisations")] },
  { key: "administration", label: "Administration", scopes: [accessScope("administration.overview", "Vue d’ensemble administration"), accessScope("administration.organizations", "Organisations"), accessScope("administration.users", "Utilisateurs & rôles"), accessScope("administration.subscriptions", "Offres & abonnements"), accessScope("administration.security", "Sécurité & audit"), accessScope("administration.platform", "Paramétrage plateforme")] },
] as const;

const actionLabels: Record<(typeof ORGANIZATION_ACTIONS)[number], string> = {
  view: "Voir", create: "Créer", edit: "Modifier", validate: "Valider", reject: "Rejeter",
  cancel: "Annuler", archive: "Archiver", export: "Exporter", admin: "Administrer le tenant", share: "Partager",
};

export type GoldenAccessSelection = { moduleKeys: string[]; scopeKeys: string[]; entitlementKeys: string[] };

export function encodeGoldenAccessSelection(value: GoldenAccessSelection): string[] {
  return [
    ...value.moduleKeys.map((key) => `module:${key}`),
    ...value.scopeKeys.map((key) => `scope:${key}`),
    ...value.entitlementKeys.map((key) => `permission:${key}`),
  ];
}

export function decodeGoldenAccessSelection(value: unknown): GoldenAccessSelection {
  const entries = Array.isArray(value) ? value.map(String) : [];
  const knownModules = new Set(GOLDEN_ACCESS_GROUPS.map((group) => group.key));
  return {
    moduleKeys: entries
      .filter((entry) => entry.startsWith("module:") || knownModules.has(entry))
      .map((entry) => entry.replace(/^module:/, "")),
    scopeKeys: entries
      .filter((entry) => entry.startsWith("scope:"))
      .map((entry) => entry.slice("scope:".length)),
    entitlementKeys: entries
      .filter((entry) => entry.startsWith("permission:"))
      .map((entry) => entry.slice("permission:".length)),
  };
}

function ParentCheckbox({ checked, partial, label, onChange }: Readonly<{ checked:boolean; partial:boolean; label:string; onChange:()=>void }>) {
  const ref = useRef<HTMLInputElement | null>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = partial; }, [partial]);
  return <label className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-white"><input ref={ref} type="checkbox" checked={checked} onChange={onChange} className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-900" />{label}</label>;
}

export default function GoldenAccessSelector({ value, onChange, lockedModuleKey }: Readonly<{ value:GoldenAccessSelection; onChange:(value:GoldenAccessSelection)=>void; lockedModuleKey?:string|null }>) {
  const [search, setSearch] = useState("");
  const selectedScopes = new Set(value.scopeKeys);
  const selectedEntitlements = new Set(value.entitlementKeys);
  const groups = useMemo(() => GOLDEN_ACCESS_GROUPS.filter((group) => !lockedModuleKey || group.key === lockedModuleKey), [lockedModuleKey]);
  const normalizedQuery = search.trim().toLocaleLowerCase("fr");
  const visibleGroups = groups.map((group) => ({ ...group, scopes: group.scopes.filter((scope) => !normalizedQuery || `${group.label} ${scope.label}`.toLocaleLowerCase("fr").includes(normalizedQuery)) })).filter((group) => !normalizedQuery || group.scopes.length > 0 || group.label.toLocaleLowerCase("fr").includes(normalizedQuery));
  const isSelected = (scope: AccessScope) => selectedScopes.has(scope.key) || selectedScopes.has(scope.label);

  const emit = (scopes: Set<string>, entitlements = selectedEntitlements) => {
    const modules = [...new Set(groups.filter((group) => group.scopes.some((scope) => scopes.has(scope.key) || scopes.has(scope.label))).map((group) => group.key))];
    onChange({ moduleKeys: modules, scopeKeys: [...scopes], entitlementKeys: [...entitlements] });
  };
  const toggleGroup = (group: AccessGroup) => { const next = new Set(selectedScopes); const complete = group.scopes.every(isSelected); group.scopes.forEach((scope) => { next.delete(scope.label); if (complete) next.delete(scope.key); else next.add(scope.key); }); emit(next); };
  const toggleScope = (scope: AccessScope) => { const next = new Set(selectedScopes); const checked = isSelected(scope); next.delete(scope.label); if (checked) next.delete(scope.key); else next.add(scope.key); emit(next); };
  const toggleEntitlement = (action: string) => { const next = new Set(selectedEntitlements); if (next.has(action)) next.delete(action); else next.add(action); emit(new Set(selectedScopes), next); };
  const selectAll = () => emit(new Set(groups.flatMap((group) => group.scopes.map((scope) => scope.key))), new Set(ORGANIZATION_ACTIONS));

  return <div data-golden-access-selector className="space-y-4 md:col-span-2">
    <div className="flex flex-wrap items-center gap-2"><label className="relative min-w-64 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" /><input className={`${goldenInputClassName} pl-10`} placeholder="Rechercher un module ou un domaine…" value={search} onChange={(event) => setSearch(event.target.value)} /></label><button type="button" onClick={selectAll} className={goldenSecondaryButtonClassName}>Tout sélectionner</button><button type="button" onClick={() => onChange({ moduleKeys: [], scopeKeys: [], entitlementKeys: [] })} className={goldenSecondaryButtonClassName}>Tout désélectionner</button></div>
    <div className="grid gap-3 lg:grid-cols-2">{visibleGroups.map((group) => { const checked = group.scopes.length > 0 && group.scopes.every(isSelected); const partial = !checked && group.scopes.some(isSelected); return <section key={`${group.key}-${group.label}`} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"><ParentCheckbox checked={checked} partial={partial} label={`Tout ${group.label}`} onChange={() => toggleGroup(group)} /><div className="mt-3 grid gap-2 sm:grid-cols-2">{group.scopes.map((scope) => <label key={scope.key} className="flex items-start gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200"><input type="checkbox" checked={isSelected(scope)} onChange={() => toggleScope(scope)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-950" />{scope.label}</label>)}</div></section>; })}</div>
    <fieldset className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700"><legend className="px-2 text-xs font-semibold text-slate-950 dark:text-white">Permissions / entitlements</legend><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">{ORGANIZATION_ACTIONS.map((action) => <label key={action} className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200"><input type="checkbox" checked={selectedEntitlements.has(action)} onChange={() => toggleEntitlement(action)} className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-950" />{actionLabels[action]}</label>)}</div><p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">Le privilège Platform Superadmin n’est jamais assignable depuis ce sélecteur.</p></fieldset>
  </div>;
}
