"use client";

import { useId, useMemo } from "react";
import { GitBranch, Route } from "lucide-react";
import { P6Button } from "@/components/p6/P6Primitives";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { p6Typography } from "@/lib/p6-ui/typography";
import { formatP6Metric } from "@/lib/p6-ui/formatters";
import { GoldenPanel, goldenPanelHeaderClassName, goldenSectionTitleClassName } from "@/components/golden/GoldenPage";
import { HrInfo, HrStatusBadge } from "@/components/hr/HrReferenceUi";
import type { PlanningNetwork, PlanningNode } from "@/lib/business/projectPlanning";

type AnyRow = Record<string, unknown>;

export default function ProjectPertBoard({tasks,network,hiddenActivities,onViewTask}:{
  tasks:AnyRow[];
  network:PlanningNetwork;
  hiddenActivities:number;
  onViewTask:(row:AnyRow)=>void;
}) {
  const markerId = `pert-arrow-${useId().replace(/:/g, "")}`;
  const english=useP6SelectorLanguage()==='EN';
  const locale=english?'en':'fr';
  const labels=english
    ?{open:'Open task',project:'Project no.',unknown:'Unavailable',duration:'Project network duration',count:'Visible network tasks',critical:'Visible critical tasks',average:'Average float (visible)',diagram:'PERT network and calculated critical path',legend:'Solid links show active constraints between tasks with zero float. Parallel branches remain distinct.',activities:'Critical activities',activitiesDescription:'Prioritize activities with zero float. The network links describe their dependencies.',noPath:'No critical path can be calculated',analysis:'Planning recommendation',failed:'Calculation unavailable. Check task references and dates, dependency types and lags, and possible cycles.',constraint:'lag',float:'Float',criticalState:'CRITICAL',nonCritical:'non-critical',earliestStart:'Earliest start',earliestFinish:'earliest finish',latestStart:'latest start',latestFinish:'latest finish'}
    :{open:'Ouvrir la tâche',project:'N° projet',unknown:'Indisponible',duration:'Durée du réseau projet',count:'Tâches visibles du réseau',critical:'Tâches critiques visibles',average:'Marge moyenne (visible)',diagram:'Réseau PERT et chemin critique calculé',legend:'Les liaisons pleines représentent les contraintes actives entre tâches sans marge. Les branches parallèles restent distinctes.',activities:'Activités critiques',activitiesDescription:'Sécurisez en priorité les activités sans marge. Les liaisons du réseau décrivent leurs dépendances.',noPath:'Aucun chemin critique calculable',analysis:'Recommandation planning',failed:'Calcul indisponible. Vérifier les références et dates des tâches, les types et décalages des dépendances ainsi que les cycles éventuels.',constraint:'décalage',float:'Marge',criticalState:'CRITIQUE',nonCritical:'non critique',earliestStart:'Début au plus tôt',earliestFinish:'fin au plus tôt',latestStart:'début au plus tard',latestFinish:'fin au plus tard'};
  const taskMap = useMemo(() => new Map(tasks.map(task=>[String(task.id),task])), [tasks]);
  const layout = useMemo(() => {
    const ranks = new Map<number, PlanningNode[]>();
    network.nodes.forEach(node=>ranks.set(node.rank,[...(ranks.get(node.rank)??[]),node]));
    const columns=[...ranks.entries()].sort(([left],[right])=>left-right);
    const maxRows = Math.max(1,...columns.map(([,rows])=>rows.length));
    const width = Math.max(1200,220+columns.length*260);
    const height = Math.max(420,120+maxRows*150);
    const positions = new Map<string,{x:number;y:number;code:string}>();
    columns.forEach(([,nodes],rank)=>nodes.forEach((node,index)=>positions.set(node.id,{
      x:90+rank*260,y:75+index*150+(maxRows-nodes.length)*75,code:node.code,
    })));
    return {width,height,positions};
  }, [network.nodes]);
  const critical = network.nodes.filter(node=>node.critical);
  const days=(count:number)=>formatP6Metric(count,{unit:'days',locale});
  const averageFloat=network.error||!network.nodes.length
    ? labels.unknown
    : formatP6Metric(network.nodes.reduce((total,node)=>total+node.float,0)/network.nodes.length,{unit:'days',precision:1,locale});
  function openTask(id:string){
    const row=taskMap.get(id);
    if(row)onViewTask(row);
  }

  return <section data-p6-pert className="flex min-w-0 flex-col gap-4 fullscreen:overflow-auto fullscreen:bg-[var(--p6-fullscreen-surface)]">
    <div className="order-1 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <HrInfo label={labels.project} value={String(tasks[0]?.project_code??labels.unknown)} accent="sky" />
      <HrInfo label={labels.duration} value={network.projectDuration===null?labels.unknown:days(network.projectDuration)} accent="indigo" />
      <HrInfo label={labels.count} value={network.error?labels.unknown:network.nodes.length} accent="emerald" />
      <HrInfo label={labels.critical} value={network.error?labels.unknown:critical.length} accent={critical.length?"rose":"emerald"} />
      <HrInfo label={labels.average} value={averageFloat} accent="amber" />
    </div>
    <p className="order-1 text-xs text-slate-600 dark:text-slate-300">
      {english?'Working calendar: Monday to Friday, with no public holiday calendar. FS/SS/FF/SF links and lags are expressed in working days.':'Calendrier de calcul : lundi–vendredi, sans calendrier de jours fériés. Liaisons FS/SS/FF/SF et décalages en jours ouvrés.'}
      {network.excludedSummaries>0&&(english?` ${network.excludedSummaries} summary tasks excluded.`:` ${network.excludedSummaries} lots résumés exclus.`)}
    </p>
    {hiddenActivities>0&&<p role="status" className="order-1 text-xs text-slate-600 dark:text-slate-300">{english?'Duration and float use the authorized project network. The diagram and activity counts follow the display filters.':'La durée et les marges utilisent le réseau projet autorisé. Le graphe et les nombres d’activités suivent les filtres d’affichage.'}</p>}
    {network.error&&<p role="alert" className="order-1 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">{english?labels.failed:network.error}</p>}
    {network.nodes.length>0&&<GoldenPanel as="section" className="order-4 overflow-hidden">
      <div className={goldenPanelHeaderClassName+" flex items-center gap-3"}>
        <span className="rounded-xl bg-rose-100 p-2.5 text-rose-700 dark:bg-rose-900/45 dark:text-rose-200"><Route aria-hidden className="h-4 w-4" /></span>
        <div><h3 className={goldenSectionTitleClassName}>{labels.diagram}</h3><p className="mt-1 text-xs text-slate-500 dark:text-slate-300">{labels.legend}</p></div>
      </div>
      <div data-p6-pert-viewport className="max-h-[560px] min-h-0 overflow-auto p-4">
        <svg data-visual-svg width={layout.width} height={layout.height} role="group" aria-label={labels.diagram}>
          <defs><marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" /></marker></defs>
          {network.links.map(edge=>{
            const from=layout.positions.get(edge.from)!;
            const to=layout.positions.get(edge.to)!;
            const startX=from.x+190;
            const startY=from.y+48;
            const endX=to.x;
            const endY=to.y+48;
            const midX=(startX+endX)/2;
            const color=edge.critical?"#e11d48":"#64748b";
            return <path key={`${edge.from}-${edge.to}-${edge.type}`} d={`M ${startX} ${startY} H ${midX} V ${endY} H ${endX}`}
              fill="none" stroke={color} strokeWidth={edge.critical?3:1.5} strokeDasharray={edge.critical?undefined:"5 4"}
              markerEnd={`url(#${markerId})`} style={{color}}>
              <title>{`${from.code} → ${to.code} · ${edge.type} · ${labels.constraint} ${days(edge.lag)}`}</title>
            </path>;
          })}
          {network.nodes.map(node=>{
            const position=layout.positions.get(node.id)!;
            const label=`${labels.open} ${node.code} · ${node.name}`;
            return <g key={node.id} transform={`translate(${position.x} ${position.y})`} role="button" tabIndex={0} aria-label={label}
              onClick={()=>openTask(node.id)} onKeyDown={event=>{
                if(event.key!=="Enter"&&event.key!==" ")return;
                event.preventDefault();
                openTask(node.id);
              }} className="cursor-pointer focus:outline-2 focus:outline-sky-500">
              <title>{`${node.code} · ${node.name} · ${labels.earliestStart} ${node.earliestStart}, ${labels.earliestFinish} ${node.earliestFinish}, ${labels.latestStart} ${node.latestStart}, ${labels.latestFinish} ${node.latestFinish}, ${labels.float.toLowerCase()} ${days(node.float)}`}</title>
              <rect width="190" height="96" rx="18" fill={node.critical?"var(--p6-pert-critical-surface)":"var(--p6-table-background)"} stroke={node.critical?"var(--p6-pert-critical-border)":"var(--p6-table-border)"} strokeWidth={node.critical?2.5:1.5} />
              <line x1="0" y1="30" x2="190" y2="30" stroke="var(--p6-table-border)" />
              <line x1="63" y1="0" x2="63" y2="30" stroke="var(--p6-table-border)" />
              <line x1="127" y1="0" x2="127" y2="30" stroke="var(--p6-table-border)" />
              <text x="31" y="20" textAnchor="middle" fontSize="12" className={p6Typography.diagramValue} fill="#059669">{node.earliestStart}</text>
              <text x="95" y="20" textAnchor="middle" fontSize="11" className={p6Typography.diagramValue} fill="var(--text-secondary)">{days(node.duration)}</text>
              <text x="158" y="20" textAnchor="middle" fontSize="12" className={p6Typography.diagramValue} fill="#e11d48">{node.earliestFinish}</text>
              <text x="95" y="53" textAnchor="middle" fontSize="12" className={p6Typography.diagramLabel} fill="var(--text-primary)">{node.code}</text>
              <text x="95" y="71" textAnchor="middle" fontSize="10" fill="var(--text-secondary)">{node.name.length>27?`${node.name.slice(0,27)}…`:node.name}</text>
              <text x="95" y="88" textAnchor="middle" fontSize="10" className={p6Typography.diagramValue} fill={node.critical?"var(--p6-pert-critical-text)":"var(--text-secondary)"}>
                {labels.float} {days(node.float)} · {node.critical?labels.criticalState:labels.nonCritical}
              </text>
            </g>;
          })}
        </svg>
      </div>
    </GoldenPanel>}
    <GoldenPanel as="section" data-p6-pert-secondary className="order-2 overflow-hidden">
      <div className={goldenPanelHeaderClassName+" flex items-center gap-3"}>
        <GitBranch aria-hidden className="h-4 w-4 text-rose-600" />
        <div><h3 className={goldenSectionTitleClassName}>{labels.activities}</h3><p className="mt-1 text-xs text-slate-500 dark:text-slate-300">{labels.activitiesDescription}</p></div>
      </div>
      <div className="flex flex-wrap items-center gap-2 p-5">
        {critical.map(node=><P6Button key={node.id} onClick={()=>openTask(node.id)} variant="secondary"
          aria-label={`${labels.open} ${node.code} · ${node.name}`}>{node.code} · {days(node.duration)}</P6Button>)}
        {!critical.length&&<HrStatusBadge status="draft" label={network.error?labels.noPath:(english?'No critical activity shown':'Aucune activité critique affichée')} />}
      </div>
    </GoldenPanel>
    {network.projectDuration!==null&&<GoldenPanel as="section" data-p6-pert-secondary className="order-3 p-4">
      <h3 className={goldenSectionTitleClassName}>{labels.analysis}</h3>
      <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
        {english?'Check owners, dependencies and deliverables for these activities first. If dates slip, record the replan or review scope and capacity.':'Vérifier en priorité les responsables, dépendances et livrables de ces activités. En cas de dérive, tracer la replanification ou arbitrer le périmètre et la capacité.'}
      </p>
    </GoldenPanel>}
  </section>;
}
