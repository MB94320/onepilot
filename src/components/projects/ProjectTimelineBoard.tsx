"use client";

import { GoldenControlRow } from "@/components/golden/GoldenPage";

import { useMemo, useRef } from "react";
import { AlertTriangle, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Diamond } from "lucide-react";

import { P6RecordStatusBadge } from "@/components/p6/P6BusinessBadge";
import { P6Button, P6EntityCard, P6SemanticBadge, P6EmptyState } from "@/components/p6/P6Primitives";
import { P6FullscreenSurface } from "@/components/p6/P6FullscreenSurface";
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import { ProgressCell } from "@/components/golden/GoldenCells";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import { formatP6Date, p6MeasuredNumber } from "@/lib/p6-ui/formatters";

type TimelineRow = Record<string, unknown>;

export function timelineDate(value: unknown, english=false) {
  const supported = typeof value === "string" || typeof value === "number" || value instanceof Date
    ? value
    : null;
  return formatP6Date(supported, { locale:english?'en':'fr', fallback:english?'Not set':'À définir' });
}

export function timelineText(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value : fallback;
}

export function timelineStatus(value: unknown, english=false) {
  const key = String(value??'').toLowerCase();
  const labels:Record<string,string>=english
    ?{planned:'Planned',open:'Open',active:'In progress',in_progress:'In progress',completed:'Completed',closed:'Closed',blocked:'Blocked',cancelled:'Cancelled',on_hold:'On hold',archived:'Archived'}
    :{planned:'Planifié',open:'Ouvert',active:'En cours',in_progress:'En cours',completed:'Terminé',closed:'Clos',blocked:'Bloqué',cancelled:'Annulé',on_hold:'En attente',archived:'Archivé'};
  return labels[key]??(english?'Not provided':'Non renseigné');
}

export function timelineStatusTone(value: unknown) {
  const key = String(value || "planned").toLowerCase();
  if (["completed", "closed"].includes(key)) return "completed";
  if (["active", "in_progress", "on_hold"].includes(key)) return "in_progress";
  if (key === "blocked") return "blocked";
  if (["cancelled","archived"].includes(key)) return "archived";
  return "planned";
}

export default function ProjectTimelineBoard({ projects, milestones, onOpenProject, onOpenMilestone }: { projects: TimelineRow[]; milestones: TimelineRow[]; onOpenProject?: (project: TimelineRow) => void; onOpenMilestone?: (milestone: TimelineRow) => void }) {
  const english=useP6SelectorLanguage()==='EN';
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const captureRef = useRef<HTMLElement | null>(null);
  const copy = english
    ? {previous:"Scroll timeline back",next:"Scroll timeline forward",reset:"Full timeline",surface:"timeline",closed:"Closed",
       active:"In progress",late:"Late or blocked",position:"Position in time",sort:"Sorted by project end date",
       empty:"No projects in scope",emptyDetail:"Check the project and milestone filters to display authorized projects."}
    : {previous:"Reculer dans la timeline",next:"Avancer dans la timeline",reset:"Trajectoire complète",surface:"la timeline",closed:"Clos",
       active:"En cours",late:"Retard ou blocage",position:"Position temporelle",sort:"Ordre croissant des dates de fin projet",
       empty:"Aucun projet dans le périmètre",emptyDetail:"Vérifiez les filtres des projets et jalons pour afficher les projets autorisés."};
  const rows = useMemo(() => projects.slice().sort((a, b) => String(a.end_date || "9999-12-31").localeCompare(String(b.end_date || "9999-12-31")) || String(a.code || "").localeCompare(String(b.code || ""), "fr", { numeric: true })), [projects]);
  const milestonesByProject = useMemo(() => {
    const map = new Map<string, TimelineRow[]>();
    milestones.filter((row) => !row.archived_at).forEach((row) => map.set(String(row.project_id), [...(map.get(String(row.project_id)) || []), row]));
    return map;
  }, [milestones]);

  return <P6FullscreenSurface surfaceRef={captureRef} className="space-y-4">
    <GoldenControlRow left={<>
      <P6Button aria-label={copy.previous} onClick={() => scrollerRef.current?.scrollBy({left:-760,behavior:"smooth"})}><ChevronLeft aria-hidden className="h-4 w-4" /></P6Button>
      <P6Button onClick={() => scrollerRef.current?.scrollTo({left:0,behavior:"smooth"})}><CalendarDays aria-hidden className="h-4 w-4" />{copy.reset}</P6Button>
      <P6Button aria-label={copy.next} onClick={() => scrollerRef.current?.scrollBy({left:760,behavior:"smooth"})}><ChevronRight aria-hidden className="h-4 w-4" /></P6Button>
    </>} right={<ProjectVisualActions targetRef={captureRef} fileName="onepilot-timeline-portefeuille" label={copy.surface} />} />
    <div className="flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
      <span><CheckCircle2 className="mr-1 inline h-4 w-4 text-emerald-600" />{copy.closed}</span>
      <span><CalendarDays className="mr-1 inline h-4 w-4 text-amber-600" />{copy.active}</span>
      <span><AlertTriangle className="mr-1 inline h-4 w-4 text-rose-600" />{copy.late}</span>
      <span><Diamond className="mr-1 inline h-4 w-4 text-indigo-600" />{copy.position}</span>
      <span>{copy.sort}</span>
    </div>
    <div ref={scrollerRef} className="overflow-x-auto">
      <div className="relative min-w-max" style={{width:Math.max(1000,rows.length*300+160),height:540}}>
        <div aria-hidden className="absolute left-20 right-20 top-[260px] h-0.5 rounded-full bg-indigo-300 dark:bg-indigo-700" />
        <ChevronRight aria-hidden className="absolute right-[70px] top-[251px] h-5 w-5 text-indigo-500 dark:text-indigo-300" />
        {rows.map((project,index) => {
          const above=index%2===0;
          const projectMilestones=(milestonesByProject.get(String(project.id))||[]).slice().sort((a,b)=>String(a.forecast_date||a.planned_date||"").localeCompare(String(b.forecast_date||b.planned_date||"")));
          const nextMilestone=projectMilestones.find(row=>!row.actual_date)||projectMilestones[0];
          const progress = p6MeasuredNumber(project.progress_percent);
          const late = progress !== null && project.end_date && new Date(String(project.end_date)+"T12:00:00") < new Date() && progress < 100;
          return <div key={String(project.id??index)} data-p6-timeline-card data-position={above?'above':'below'} className="absolute flex flex-col" style={{left:80+index*300,top:above?12:292,width:280,height:228,justifyContent:above?'flex-end':'flex-start'}}>
            <P6EntityCard density="compact" title={timelineText(project.name,english?'Unnamed project':'Projet sans nom')} reference={timelineText(project.code,english?'No reference':'Sans référence')} description={timelineText(project.client_name,english?'Client not provided':'Client non renseigné')} onView={onOpenProject?()=>onOpenProject(project):undefined} badges={<><P6RecordStatusBadge status={timelineStatusTone(project.status)} label={timelineStatus(project.status,english)} /><P6SemanticBadge tone={late?"danger":"neutral"} label={late?(english?'Late':'En retard'):timelineDate(project.end_date,english)} /></>}>
              <ProgressCell value={progress} />
              {nextMilestone&&typeof nextMilestone.id==='string'&&nextMilestone.id&&onOpenMilestone
                ?<P6Button variant="ghost" className="mt-1 max-w-full" aria-label={`${english?'Open milestone':'Ouvrir le jalon'} · ${timelineText(nextMilestone.name,timelineText(nextMilestone.code,english?'Milestone':'Jalon'))}`} onClick={()=>onOpenMilestone(nextMilestone)}><span className="truncate">{english?'Milestone':'Jalon'} · {timelineDate(nextMilestone.forecast_date||nextMilestone.planned_date,english)}</span></P6Button>
                :<p className="mt-2 truncate text-xs text-slate-500 dark:text-slate-400">{nextMilestone?`${english?'Milestone':'Jalon'} · ${timelineDate(nextMilestone.forecast_date||nextMilestone.planned_date,english)}`:(english?'No milestone in the current scope':'Aucun jalon dans le périmètre courant')}</p>}
            </P6EntityCard>
            <span aria-hidden className={"absolute left-1/2 w-px -translate-x-1/2 "+(late?"bg-rose-400":"bg-indigo-300")} style={above?{top:228,height:20}:{top:-32,height:32}} />
            <span aria-hidden className={"absolute left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 "+(late?"bg-rose-400":"bg-indigo-400")} style={{top:above?242:-38}} />
          </div>;
        })}
        {!rows.length&&<div className="absolute inset-0 flex items-center justify-center"><P6EmptyState title={copy.empty} description={copy.emptyDetail} /></div>}
      </div>
    </div>
  </P6FullscreenSurface>;
}
