"use client";

import { GoldenControlRow } from "@/components/golden/GoldenPage";

import { useMemo, useRef } from "react";
import { AlertTriangle, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Diamond } from "lucide-react";

import { P6RecordStatusBadge } from "@/components/p6/P6BusinessBadge";
import { P6Button, P6EntityCard, P6SemanticBadge, P6EmptyState } from "@/components/p6/P6Primitives";
import { P6FullscreenSurface } from "@/components/p6/P6FullscreenSurface";
import { ProgressCell } from "@/components/golden/GoldenCells";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import { formatP6Date } from "@/lib/p6-ui/formatters";

type TimelineRow = Record<string, unknown>;

function date(value: unknown) {
  const supported = typeof value === "string" || typeof value === "number" || value instanceof Date
    ? value
    : null;
  return formatP6Date(supported, { fallback: "À définir" });
}

function text(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function status(value: unknown) {
  const key = String(value || "planned").toLowerCase();
  return ({ planned: "Ouvert", open: "Ouvert", active: "En cours", in_progress: "En cours", completed: "Clos", closed: "Clos", blocked: "Bloqué", cancelled: "Annulé", on_hold: "En attente" } as Record<string, string>)[key] || "Ouvert";
}

function statusTone(value: unknown) {
  const key = String(value || "planned").toLowerCase();
  if (["completed", "closed"].includes(key)) return "completed";
  if (["active", "in_progress", "on_hold"].includes(key)) return "in_progress";
  if (key === "blocked") return "blocked";
  if (key === "cancelled") return "archived";
  return "planned";
}

export default function ProjectTimelineBoard({ projects, milestones, onOpenProject }: { projects: TimelineRow[]; milestones: TimelineRow[]; onOpenProject?: (project: TimelineRow) => void }) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const captureRef = useRef<HTMLElement | null>(null);
  const rows = useMemo(() => projects.slice().sort((a, b) => String(a.end_date || "9999-12-31").localeCompare(String(b.end_date || "9999-12-31")) || String(a.code || "").localeCompare(String(b.code || ""), "fr", { numeric: true })), [projects]);
  const milestonesByProject = useMemo(() => {
    const map = new Map<string, TimelineRow[]>();
    milestones.filter((row) => !row.archived_at).forEach((row) => map.set(String(row.project_id), [...(map.get(String(row.project_id)) || []), row]));
    return map;
  }, [milestones]);

  return <P6FullscreenSurface surfaceRef={captureRef} className="space-y-4">
    <GoldenControlRow left={<>
      <P6Button aria-label="Reculer dans la timeline" onClick={() => scrollerRef.current?.scrollBy({left:-760,behavior:"smooth"})}><ChevronLeft aria-hidden className="h-4 w-4" /></P6Button>
      <P6Button onClick={() => scrollerRef.current?.scrollTo({left:0,behavior:"smooth"})}><CalendarDays aria-hidden className="h-4 w-4" />Trajectoire complète</P6Button>
      <P6Button aria-label="Avancer dans la timeline" onClick={() => scrollerRef.current?.scrollBy({left:760,behavior:"smooth"})}><ChevronRight aria-hidden className="h-4 w-4" /></P6Button>
    </>} right={<ProjectVisualActions targetRef={captureRef} fileName="onepilot-timeline-portefeuille" label="la timeline" />} />
    <div className="flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
      <span><CheckCircle2 className="mr-1 inline h-4 w-4 text-emerald-600" />Clos</span>
      <span><CalendarDays className="mr-1 inline h-4 w-4 text-amber-600" />En cours</span>
      <span><AlertTriangle className="mr-1 inline h-4 w-4 text-rose-600" />Retard ou blocage</span>
      <span><Diamond className="mr-1 inline h-4 w-4 text-indigo-600" />Position temporelle</span>
      <span>Ordre croissant des dates de fin projet</span>
    </div>
    <div ref={scrollerRef} className="overflow-x-auto">
      <div className="relative min-w-max" style={{width:Math.max(1000,rows.length*300+160),height:540}}>
        <div aria-hidden className="absolute left-20 right-20 top-[260px] h-0.5 rounded-full bg-indigo-300 dark:bg-indigo-700" />
        <ChevronRight aria-hidden className="absolute right-[70px] top-[251px] h-5 w-5 text-indigo-500 dark:text-indigo-300" />
        {rows.map((project,index) => {
          const above=index%2===0;
          const projectMilestones=(milestonesByProject.get(String(project.id))||[]).slice().sort((a,b)=>String(a.forecast_date||a.planned_date||"").localeCompare(String(b.forecast_date||b.planned_date||"")));
          const nextMilestone=projectMilestones.find(row=>!row.actual_date)||projectMilestones[0];
          const late=project.end_date&&new Date(String(project.end_date)+"T12:00:00")<new Date()&&Number(project.progress_percent||0)<100;
          return <div key={String(project.id??index)} data-p6-timeline-card data-position={above?'above':'below'} className="absolute flex flex-col" style={{left:80+index*300,top:above?12:292,width:280,height:228,justifyContent:above?'flex-end':'flex-start'}}>
            <P6EntityCard density="compact" title={text(project.name,"Projet sans nom")} reference={text(project.code,"Sans référence")} description={text(project.client_name,"Client non renseigné")} onView={onOpenProject?()=>onOpenProject(project):undefined} badges={<><P6RecordStatusBadge status={statusTone(project.status)} label={status(project.status)} /><P6SemanticBadge tone={late?"danger":"neutral"} label={late?"En retard":date(project.end_date)} /></>}>
              <ProgressCell value={Number(project.progress_percent||0)} />
              <p className="mt-2 truncate text-xs text-slate-500 dark:text-slate-400" title={nextMilestone?text(nextMilestone.code,"Jalon")+" · "+date(nextMilestone.forecast_date||nextMilestone.planned_date):undefined}>{nextMilestone?"Jalon : "+date(nextMilestone.forecast_date||nextMilestone.planned_date):"Fin : "+date(project.end_date)}</p>
            </P6EntityCard>
            <span aria-hidden className={"absolute left-1/2 w-px -translate-x-1/2 "+(late?"bg-rose-400":"bg-indigo-300")} style={above?{top:228,height:20}:{top:-32,height:32}} />
            <span aria-hidden className={"absolute left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 "+(late?"bg-rose-400":"bg-indigo-400")} style={{top:above?242:-38}} />
          </div>;
        })}
        {!rows.length&&<div className="absolute inset-0 flex items-center justify-center"><P6EmptyState title="Aucun projet daté" description="Aucun projet réel à positionner sur la timeline dans le périmètre chargé." /></div>}
      </div>
    </div>
  </P6FullscreenSurface>;
}
