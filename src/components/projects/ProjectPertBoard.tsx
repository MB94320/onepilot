"use client";

import { P6Button } from "@/components/p6/P6Primitives";
import { p6Typography } from "@/lib/p6-ui/typography";
import { formatP6Metric } from "@/lib/p6-ui/formatters";
import { goldenPanelHeaderClassName, goldenSectionTitleClassName } from "@/components/golden/GoldenPage";

import { GoldenPanel } from "@/components/golden/GoldenPage";

import { useId, useMemo } from "react";
import { GitBranch, Route } from "lucide-react";

import { HrInfo, HrStatusBadge } from "@/components/hr/HrReferenceUi";

type AnyRow = Record<string, unknown>;

import { calculatePlanningNetwork, type PlanningNode as Node } from '@/lib/business/projectPlanning';

export default function ProjectPertBoard({ tasks, dependencies, onEditTask }: { tasks: AnyRow[]; dependencies: AnyRow[]; onEditTask?: (row: AnyRow) => void }) {
  const markerId = `pert-arrow-${useId().replace(/:/g, "")}`;
  const taskMap = useMemo(() => new Map(tasks.map((task) => [String(task.id), task])), [tasks]);
  const network = useMemo(() => calculatePlanningNetwork(tasks, dependencies), [dependencies, tasks]);
  const layout = useMemo(() => {
    const ranks = new Map<number, Node[]>();
    network.nodes.forEach((node) => ranks.set(node.rank, [...(ranks.get(node.rank) || []), node]));
    const maxRank = Math.max(0, ...network.nodes.map((node) => node.rank));
    const maxRows = Math.max(1, ...[...ranks.values()].map((rows) => rows.length));
    const width = Math.max(1200, 220 + (maxRank + 1) * 260);
    const height = Math.max(420, 120 + maxRows * 150);
    const positions = new Map<string, { x: number; y: number }>();
    ranks.forEach((nodes, rank) => nodes.forEach((node, index) => positions.set(node.id, { x: 90 + rank * 260, y: 75 + index * 150 + ((maxRows - nodes.length) * 75) }))); 
    return { width, height, positions };
  }, [network.nodes]);
  const critical = network.nodes.filter((node) => node.critical);
  const projectNumber = String(tasks[0]?.project_code || "Projet non renseigné");
  return (
    <section data-p6-pert className="flex min-w-0 flex-col gap-4 fullscreen:overflow-auto fullscreen:bg-[var(--p6-fullscreen-surface)]">
      <div className="order-1 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <HrInfo label="N° projet" value={projectNumber} accent="sky" />
        <HrInfo label="Durée calculée du projet" value={network.projectDuration===null?"Non disponible":`${network.projectDuration} j ouvrés`} accent="indigo" />
        <HrInfo label="Tâches du réseau" value={network.nodes.length} accent="emerald" />
        <HrInfo label="Tâches critiques" value={critical.length} accent={critical.length ? "rose" : "emerald"} />
        <HrInfo label="Marge moyenne" value={network.error?"Non disponible":formatP6Metric(network.nodes.length ? network.nodes.reduce((sum, node) => sum + node.float, 0) / network.nodes.length : 0, {unit: "days", precision: 1})} accent="amber" />
      </div>
      <p className="order-1 text-xs text-slate-600 dark:text-slate-300">Calendrier de calcul : lundi–vendredi, sans calendrier de jours fériés. Liaisons FS/SS/FF/SF et décalages en jours ouvrés. {network.excludedSummaries?`${network.excludedSummaries} lot(s) résumé(s) exclus du total des activités.`:""}</p>
      {network.error&&<p role="alert" className="order-1 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">{network.error}</p>}
      <GoldenPanel as="section" className="order-4 overflow-hidden">
        <div className={goldenPanelHeaderClassName + " flex items-center gap-3"}><span className="rounded-xl bg-rose-100 p-2.5 text-rose-700 dark:bg-rose-900/45 dark:text-rose-200"><Route className="h-4 w-4" /></span><div><h3 className="text-sm font-semibold text-slate-950 dark:text-white">Réseau PERT et chemin critique calculé</h3><p className="mt-1 text-xs text-slate-500 dark:text-slate-300">Les liaisons roses sont les contraintes actives entre tâches sans marge. Les branches parallèles restent distinctes.</p></div></div>
        <div data-p6-pert-viewport className="max-h-[560px] min-h-0 overflow-auto p-4">
          <svg data-visual-svg width={layout.width} height={layout.height} role="img" aria-label="Diagramme PERT du projet">
            <defs><marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" /></marker></defs>
            {network.links.map((edge) => { const node=network.nodes.find(n=>n.id===edge.from)!;const successorId=edge.to; const from = layout.positions.get(node.id)!; const to = layout.positions.get(successorId)!; const isCritical = edge?.critical; const startX = from.x + 190; const startY = from.y + 48; const endX = to.x; const endY = to.y + 48; const midX = (startX + endX) / 2; return <path key={`${node.id}-${successorId}-${edge?.type}`} d={`M ${startX} ${startY} H ${midX} V ${endY} H ${endX}`} fill="none" stroke={isCritical ? "#e11d48" : "#64748b"} strokeWidth={isCritical ? 3 : 1.5} strokeDasharray={isCritical ? undefined : "5 4"} markerEnd={`url(#${markerId})`} style={{ color: isCritical ? "#e11d48" : "#64748b" }}><title>{`${node.code} → ${network.nodes.find(item=>item.id===successorId)?.code} · ${edge?.type} · décalage ${edge?.lag} j ouvrés`}</title></path>; })}
            {network.nodes.map((node) => { const position = layout.positions.get(node.id)!; return <g key={node.id} transform={`translate(${position.x} ${position.y})`} role={onEditTask?"button":undefined} tabIndex={onEditTask?0:undefined} aria-label={onEditTask?`Modifier ${node.code} · ${node.name}`:undefined} onClick={onEditTask?() => onEditTask(taskMap.get(node.id)!):undefined} onKeyDown={onEditTask?e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();onEditTask(taskMap.get(node.id)!);}}:undefined} className={onEditTask ? "cursor-pointer focus:outline-2 focus:outline-sky-500" : ""}><title>{`${node.code} · ${node.name} · Début au plus tôt ${node.earliestStart}, fin au plus tôt ${node.earliestFinish}, début au plus tard ${node.latestStart}, fin au plus tard ${node.latestFinish}, marge ${node.float} j ouvrés`}</title><rect width="190" height="96" rx="18" fill={node.critical ? "var(--p6-pert-critical-surface)" : "var(--p6-table-background)"} stroke={node.critical ? "var(--p6-pert-critical-border)" : "var(--p6-table-border)"} strokeWidth={node.critical ? 2.5 : 1.5} /><line x1="0" y1="30" x2="190" y2="30" stroke="var(--p6-table-border)" /><line x1="63" y1="0" x2="63" y2="30" stroke="var(--p6-table-border)" /><line x1="127" y1="0" x2="127" y2="30" stroke="var(--p6-table-border)" /><text x="31" y="20" textAnchor="middle" fontSize="12" className={p6Typography.diagramValue} fill="#059669">{node.earliestStart}</text><text x="95" y="20" textAnchor="middle" fontSize="11" className={p6Typography.diagramValue} fill="var(--text-secondary)">{node.duration} j</text><text x="158" y="20" textAnchor="middle" fontSize="12" className={p6Typography.diagramValue} fill="#e11d48">{node.earliestFinish}</text><text x="95" y="53" textAnchor="middle" fontSize="12" className={p6Typography.diagramLabel} fill="var(--text-primary)">{node.code}</text><text x="95" y="71" textAnchor="middle" fontSize="10" fill="var(--text-secondary)">{node.name.length > 27 ? `${node.name.slice(0, 27)}…` : node.name}</text><text x="95" y="88" textAnchor="middle" fontSize="10" className={p6Typography.diagramValue} fill={node.critical ? "var(--p6-pert-critical-text)" : "var(--text-secondary)"}>Marge {node.float} j · {node.critical ? "CRITIQUE" : "non critique"}</text></g>; })}
          </svg>
        </div>
      </GoldenPanel>
      <GoldenPanel as="section" data-p6-pert-secondary className="order-2 overflow-hidden">
        <div className={goldenPanelHeaderClassName + " flex items-center gap-3"}><GitBranch className="h-4 w-4 text-rose-600" /><div><h3 className="text-sm font-semibold text-slate-950 dark:text-white">Activités critiques</h3><p className="mt-1 text-xs text-slate-500 dark:text-slate-300">Activités sans marge à sécuriser. Les connecteurs du réseau, et non une liste linéaire, décrivent les dépendances.</p></div></div>
        <div className="flex flex-wrap items-center gap-2 p-5">{critical.map((node) => <span key={node.id} className="inline-flex items-center gap-2">{onEditTask?<P6Button type="button" onClick={() => onEditTask!(taskMap.get(node.id)!)} variant="secondary">{node.code} · {node.duration} j</P6Button>:<span className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-900/25 dark:text-rose-200">{node.code} · {node.duration} j</span>}</span>)}{!critical.length && <HrStatusBadge status="draft" label="Aucun chemin critique calculable" />}</div>
      </GoldenPanel>
      <GoldenPanel as="section" data-p6-pert-secondary className="order-3 p-4"><h3 className={goldenSectionTitleClassName}>Analyse et recommandation planning</h3><p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">{network.error?"Calcul non disponible : corriger les entrées du réseau.":<>Le chemin critique comporte {critical.length} tâche(s) sans marge sur une durée calculée de {network.projectDuration} jours ouvrés. Sécuriser en priorité les responsables, dépendances et livrables de cette séquence ; toute dérive doit déclencher une replanification tracée ou un arbitrage de périmètre, charge et capacité.</>}</p></GoldenPanel>
    </section>
  );
}
