"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { GoldenBlock, GoldenDrawer, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { P6DataTable } from "@/components/p6/P6DataTable";
import { useWorkspaceQuery } from "@/components/p6/useWorkspaceQuery";
import { formatP6Date } from "@/lib/p6-ui/formatters";
type HistoricalGrant = { id: string; external_name: string | null; access_level: string; scopes: string[]; starts_at: string; ends_at: string | null; archived_at: string | null };
export default function ProjectAccessHistory({ orgId, projectId }: { orgId: string; projectId: string }) {
  const [context,setContext]=useWorkspaceQuery({project_access_record:""});
  const query = useQuery({ queryKey: ["project-access-history", orgId, projectId], retry: false, queryFn: async () => {
    const response = await fetch(`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/access-history`);
    const body = await response.json() as { grants?: HistoricalGrant[]; error?: string };
    if (!response.ok) throw new Error(body.error || "Registre non accessible.");
    return (body.grants || []).map((grant) => ({
      ...grant,
      starts_at: formatP6Date(grant.starts_at),
      ends_at: grant.ends_at ? formatP6Date(grant.ends_at) : null,
    }));
  } });
  const selected=query.data?.find(grant=>grant.id===context.project_access_record)??null;
  const setSelected=(grant:HistoricalGrant|null)=>setContext({project_access_record:grant?.id??""});
  return <><p className="text-xs leading-5 text-slate-500 dark:text-slate-400">Les droits effectifs sont évalués par le serveur : organisation, membership, grants actifs, refus explicites et périmètre Projet. Aucun droit legacy n’est réactivé automatiquement.</p>
    <P6DataTable label="Historique des accès Projet" rows={query.data || []} loading={query.isPending} error={query.error?.message} onRetry={() => void query.refetch()} onSelect={setSelected} selectedId={selected?.id} canExport={false} toolbarActions={<Link className={goldenSecondaryButtonClassName} href={`/${encodeURIComponent(orgId)}/pilotage/acces-partage`}>Gestion centralisée</Link>} columns={[{ key: "identity", label: "Bénéficiaire historique", value: (row) => row.external_name || "Ressource interne" }, { key: "level", label: "Niveau historique", value: (row) => row.access_level }, { key: "scopes", label: "Périmètre", value: (row) => row.scopes.join(", ") }, { key: "start", label: "Début", value: (row) => row.starts_at }, { key: "end", label: "Fin", value: (row) => row.ends_at || "Non renseignée" }, { key: "status", label: "Registre", value: (row) => row.archived_at ? "Archivé" : "Non archivé (pas une autorisation)" }]} />
    {selected && <GoldenDrawer title={selected.external_name || "Accès historique · ressource interne"} status={selected.archived_at ? "Archivé" : "Registre conservé"} onClose={() => setSelected(null)}><GoldenBlock icon={ShieldCheck} title="Périmètre historique"><dl className="space-y-3 text-sm"><div><dt>Niveau enregistré</dt><dd>{selected.access_level}</dd></div><div><dt>Sections</dt><dd>{selected.scopes.join(", ")}</dd></div><div><dt>Début</dt><dd>{selected.starts_at}</dd></div><div><dt>Fin</dt><dd>{selected.ends_at || "Non renseignée"}</dd></div></dl><p className="mt-4 text-xs text-amber-700 dark:text-amber-300">Ces valeurs historiques ne constituent pas une autorisation actuelle.</p></GoldenBlock></GoldenDrawer>}</>;
}
