"use client";

import { useId, useRef, useState } from "react";
import { ChevronDown, ChevronUp, GitBranch } from "lucide-react";
import ProjectPertBoard from "@/components/projects/ProjectPertBoard";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import { goldenPanelClassName, goldenPanelHeaderClassName, goldenSectionTitleClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";

type AnyRow = Record<string, unknown>;

export default function ProjectPertGroup({ project, tasks, dependencies }: { project: AnyRow; tasks: AnyRow[]; dependencies: AnyRow[] }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const captureRef = useRef<HTMLElement | null>(null);
  const code = String(project.code ?? "Projet");
  return <section ref={captureRef} data-p6-pert-surface className={`${goldenPanelClassName} fullscreen:flex fullscreen:h-screen fullscreen:flex-col fullscreen:overflow-auto fullscreen:bg-[var(--p6-fullscreen-surface)]`}>
    <div className={`${goldenPanelHeaderClassName} flex flex-wrap items-center justify-between gap-4`}>
      <button type="button" aria-expanded={open} aria-controls={contentId} onClick={() => setOpen((current) => !current)} className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500">
        <GitBranch aria-hidden className="h-4 w-4 shrink-0 text-slate-500" />
        <span className="min-w-0"><strong className={`${goldenSectionTitleClassName} block truncate`}>{code} · {String(project.name ?? "Non renseigné")}</strong><small className="mt-1 block text-xs text-[var(--text-secondary)]">{tasks.length} tâche(s) · réseau, dépendances et chemin critique calculé.</small></span>
      </button>
      <div className="flex items-center gap-2">{open && <ProjectVisualActions targetRef={captureRef} fileName={`p6one-pert-${code}`} label={`le chemin critique ${code}`} />}<button type="button" onClick={() => setOpen((current) => !current)} aria-expanded={open} aria-controls={contentId} aria-label={open ? "Réduire le chemin critique" : "Afficher le chemin critique"} className={`${goldenSecondaryButtonClassName} w-9 px-0`}>{open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</button></div>
    </div>
    {open && <div id={contentId} data-p6-pert-content className="min-h-0 flex-1 border-t border-[var(--p6-table-border)] p-4"><ProjectPertBoard tasks={tasks} dependencies={dependencies} /></div>}
  </section>;
}
