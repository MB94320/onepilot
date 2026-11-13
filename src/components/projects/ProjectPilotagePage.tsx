"use client";
import { use, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { FileText, Target } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { GoldenBlock, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { P6Drawer, P6PageHeader, P6PageShell } from "@/components/p6/P6Primitives";
import { P6DataTable } from "@/components/p6/P6DataTable";
import { goldenStatus } from "@/lib/projects/goldenModel";
import { formatP6Date } from "@/lib/p6-ui/formatters";
import { useP6Tenant } from "@/components/p6/P6TenantContext";
import { pilotageProjectDetailHref, pilotageProjectRegisterHref, pilotageProjectSourceModules, pilotageRowsForProject } from "@/lib/pilotage/projectScope";
type BusinessRecord = { id: string; code: string; title: string; status: string; owner: string; content: string; decision: string; periodStart?:string|null; periodEnd?:string|null; currentValue?:number|null; targetValue?:number|null; unit?:string|null; targetDate?:string|null };
export default function ProjectPilotagePage({ params, mode }: { params: Promise<{ orgId: string; id: string }>; mode: "reports" | "objectives" }) {
  const { orgId, id } = use(params); const [selected, setSelected] = useState<BusinessRecord | null>(null);
  const { active, allowedModules } = useP6Tenant();
  const reports = mode === "reports";
  const query = useQuery({ queryKey: ["project-pilotage-records", orgId, id, mode], queryFn: async () => {
    const supabase = createClient(); const request = supabase.from("organizations").select("id");
    const organization = await (/^[0-9a-f-]{36}$/i.test(orgId) ? request.eq("id", orgId) : request.eq("slug", orgId)).single();
    if (organization.error) throw organization.error;
    const project = await supabase.from("project_projects").select("id,code,name").eq("organization_id", organization.data.id).eq("id", id).single();
    if (project.error) throw project.error;
    let rows: BusinessRecord[] = []; let partial = false;
    if (reports) {
      const result = await supabase.from("pilotage_reports").select("*").eq("organization_id", organization.data.id).is("archived_at", null).order("period_end", { ascending: false }).limit(1000);
      if (result.error) throw result.error;
      partial = result.data.length === 1000;
      rows = pilotageRowsForProject(result.data, "reports", project.data.id).map((row) => ({ id: row.id, code: row.code, title: row.title, status: row.status, owner: row.owner_name || "Non renseigné", content: row.executive_summary || "Synthèse non renseignée", decision: row.decisions || "Aucune décision enregistrée", periodStart:row.period_start,periodEnd:row.period_end }));
    } else {
      const result = await supabase.from("pilotage_objectives").select("*").eq("organization_id", organization.data.id).eq("source_entity_id", id).in("source_module", [...pilotageProjectSourceModules]).is("archived_at", null).order("target_date").limit(1000);
      if (result.error) throw result.error;
      partial = result.data.length === 1000;
      rows = result.data.map((row) => ({ id: row.id, code: row.code, title: row.title, status: row.status, owner: row.owner_name || "Non renseigné", content: row.description || "Description non renseignée", decision: row.management_comment || "Aucun commentaire enregistré", currentValue:row.current_value,targetValue:row.target_value,unit:row.unit,targetDate:row.target_date }));
    }
    return { project: project.data, organizationId: organization.data.id, rows, partial };
  } });
  const detailHref = query.data ? pilotageProjectDetailHref(orgId, query.data.project.id) : null;
  const registerHref = query.data && active?.id === query.data.organizationId && allowedModules.includes("pilotage")
    ? pilotageProjectRegisterHref(orgId, mode, query.data.project.id) : null;
  const label = reports ? "Rapports rattachés au projet" : "Objectifs rattachés au projet";
  return <P6PageShell><P6PageHeader title={reports ? "Rapports du projet" : "Objectifs du projet"} description={query.data ? `${query.data.project.code} · ${query.data.project.name}` : "Chargement du contexte Projet"} actions={<>{detailHref && <Link href={detailHref} className={goldenSecondaryButtonClassName}>Projet 360</Link>}{registerHref && <Link href={registerHref} className={goldenSecondaryButtonClassName}>Ouvrir le registre Pilotage</Link>}</>} />
    {query.data?.partial && <p role="status" className="text-xs text-amber-700">Lecture limitée à 1 000 enregistrements : périmètre potentiellement partiel.</p>}
    <P6DataTable<BusinessRecord> label={label} rows={query.data?.rows || []} loading={query.isPending} error={query.error?.message} onRetry={() => void query.refetch()} onSelect={setSelected} selectedId={selected?.id} exportConfig={{ fileName: reports ? "rapports-projet" : "objectifs-projet" }} columns={[
      {key:'code',label:'Référence',value:row=>row.code,filter:{kind:'text'}},
      {key:'title',label:'Intitulé',value:row=>row.title,filter:{kind:'text'}},
      {key:'owner',label:'Responsable',value:row=>row.owner,filter:{kind:'text'}},
      {key:'status',label:'Statut',value:row=>goldenStatus(row.status),filter:{kind:'text'}},
      ...(reports?[
        {key:'periodStart',label:'Début de période',value:(row:BusinessRecord)=>row.periodStart||null,filter:{kind:'date' as const},render:(row:BusinessRecord)=>formatP6Date(row.periodStart)},
        {key:'periodEnd',label:'Fin de période',value:(row:BusinessRecord)=>row.periodEnd||null,filter:{kind:'date' as const},render:(row:BusinessRecord)=>formatP6Date(row.periodEnd)},
      ]:[
        {key:'currentValue',label:'Valeur mesurée',value:(row:BusinessRecord)=>row.currentValue??null,filter:{kind:'number' as const}},
        {key:'targetValue',label:'Cible',value:(row:BusinessRecord)=>row.targetValue??null,filter:{kind:'number' as const}},
        {key:'unit',label:'Unité',value:(row:BusinessRecord)=>row.unit||null,filter:{kind:'text' as const}},
        {key:'targetDate',label:'Échéance',value:(row:BusinessRecord)=>row.targetDate||null,filter:{kind:'date' as const},render:(row:BusinessRecord)=>formatP6Date(row.targetDate)},
      ]),
      {key:'content',label:'Description / synthèse',value:row=>row.content,filter:{kind:'text'},secondary:true},
    ]} />
    {selected && <P6Drawer title={selected.title} status={goldenStatus(selected.status)} onClose={() => setSelected(null)}><GoldenBlock icon={reports ? FileText : Target} title={reports ? "Synthèse" : "Objectif"}><p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">{selected.content}</p></GoldenBlock><GoldenBlock icon={FileText} title="Décisions & commentaires"><p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">{selected.decision}</p></GoldenBlock></P6Drawer>}
  </P6PageShell>;
}
