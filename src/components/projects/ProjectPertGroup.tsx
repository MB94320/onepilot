"use client";

import { useId, useRef, useState } from "react";
import { ChevronDown, ChevronUp, GitBranch } from "lucide-react";
import ProjectPertBoard from "@/components/projects/ProjectPertBoard";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import {exitP6FullscreenSurface} from "@/components/p6/P6FullscreenSurface";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import type {PlanningNetwork} from "@/lib/business/projectPlanning";
import { goldenPanelClassName, goldenPanelHeaderClassName, goldenSectionTitleClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";

type AnyRow = Record<string, unknown>;

export default function ProjectPertGroup({project,tasks,network,hiddenActivities,selectedTaskId,onViewTask,canExport}:{
 project:AnyRow; tasks:AnyRow[]; network:PlanningNetwork; hiddenActivities:number; selectedTaskId:string;
 onViewTask:(task:AnyRow)=>void; canExport:boolean;
}){
  const [open, setOpen] = useState(false);
  const english=useP6SelectorLanguage()==='EN';
  const contentId = useId();
  const captureRef = useRef<HTMLElement | null>(null);
  const code = String(project.code ?? (english?'Project':'Projet'));
  const expanded = open || tasks.some(task=>String(task.id)===selectedTaskId);
  const toggle=()=>setOpen(!expanded);
  function viewTask(task:AnyRow){
    // The outer visual dialog and the task drawer must not compete for focus.
    exitP6FullscreenSurface(captureRef.current);
    setOpen(true);
    onViewTask(task);
  }
  return <section ref={captureRef} data-p6-pert-surface className={`${goldenPanelClassName} fullscreen:flex fullscreen:h-screen fullscreen:flex-col fullscreen:overflow-auto fullscreen:bg-[var(--p6-fullscreen-surface)]`}>
    <div className={`${goldenPanelHeaderClassName} flex flex-wrap items-center justify-between gap-4`}>
      <button type="button" aria-expanded={expanded} aria-controls={contentId} onClick={toggle} className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500">
        <GitBranch aria-hidden className="h-4 w-4 shrink-0 text-slate-500" />
        <span className="min-w-0">
          <strong className={`${goldenSectionTitleClassName} block truncate`}>{code} · {String(project.name ?? (english?'Not provided':'Non renseigné'))}</strong>
          <small className="mt-1 block text-xs text-[var(--text-secondary)]">
            {english?`${tasks.length} visible tasks · authorized project network`:`${tasks.length} tâches visibles · réseau projet autorisé`}
          </small>
        </span>
      </button>
      <div className="flex items-center gap-2">
        {expanded && <ProjectVisualActions targetRef={captureRef} fileName={`p6one-pert-${code}`} label={english?`critical path ${code}`:`le chemin critique ${code}`} canCopy={canExport&&!network.error}/>}
        <button type="button" onClick={toggle} aria-expanded={expanded} aria-controls={contentId}
          aria-label={expanded?(english?'Collapse critical path':'Réduire le chemin critique'):(english?'Show critical path':'Afficher le chemin critique')}
          className={`${goldenSecondaryButtonClassName} w-9 px-0`}>
          {expanded ? <ChevronUp aria-hidden className="h-4 w-4" /> : <ChevronDown aria-hidden className="h-4 w-4" />}
        </button>
      </div>
    </div>
    <div id={contentId} hidden={!expanded} data-p6-pert-content className="min-h-0 flex-1 border-t border-[var(--p6-table-border)] p-4">
      {expanded && <ProjectPertBoard tasks={tasks} network={network} hiddenActivities={hiddenActivities} onViewTask={viewTask}/>}
    </div>
  </section>;
}
