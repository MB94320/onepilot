"use client";

import { use } from "react";
import Link from "next/link";
import BrandWelcomeAccent from "@/components/branding/BrandWelcomeAccent";
import { P6RecordStatusBadge } from "./P6BusinessBadge";
import { useQuery } from "@tanstack/react-query";
import { Bell, CalendarClock, Clock3, FolderOpen, ListChecks, Navigation } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { BusinessNavigationRegistry } from "@/lib/business/navigation";
import { formatP6Date, formatP6DateTime } from "@/lib/p6-ui/formatters";
import { goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { P6CardGrid, P6EmptyState, P6EntityCard, P6PageHeader, P6PageShell, P6SectionCard, P6Loading, P6WorkspaceColumns, P6SemanticBadge } from "./P6Primitives";
import { useP6Tenant } from "./P6TenantContext";
import { useP6RecentVisits } from "./P6NavigationHistory";
import { loadGoldenProjects } from "@/lib/projects/loadGoldenProjects";
import { buildGoldenAlerts } from "@/lib/projects/goldenModel";
import { projectValueLabel } from "@/lib/projects/projectSemantics";
import {GateTemplates} from '@/lib/business/gates';
import {homeAuditTasks} from '@/lib/projects/homeAuditProjection';
import {getShellCopy,getShellModuleLabel,useShellLanguage} from '@/lib/p6-ui/shellCopy';
import {getP6HomeCopy,p6HomeAuditDescription,p6HomeLocale,p6HomeProjectValueLabel} from './P6HomeCopy';

type HomeModel = {
  rows: { id: string; title: string; close_date?: string | null; end_date?: string | null; status: string }[];
  reviews: { id: string; target_id: string; target_type: string; canApprove: boolean; decision: string | null; snapshotFresh: boolean; kind: string }[];
  total: number;
};
const emptyModel: HomeModel = { rows: [], reviews: [], total: 0 };
/** Read existing permission-filtered models. Home neither invents tasks nor grants rights. */
export default function P6HomeWorkspace({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = use(params); const language=useShellLanguage(),copy=getP6HomeCopy(language),shellCopy=getShellCopy(language),locale=p6HomeLocale(language); const { user } = useAuth(); const tenant = useP6Tenant(); const recent = useP6RecentVisits();
  const base = `/${encodeURIComponent(orgId)}`;
  const allowed = (module: string) => tenant.allowedModules.includes(module);
  async function load(module: "commerce" | "projects", signal: AbortSignal): Promise<HomeModel> {
    const response = await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?module=${module}&offset=0`, { signal, cache: "no-store" });
    if (!response.ok) throw new Error(copy.readUnavailable);
    return response.json();
  }
  const commerce = useQuery({ queryKey: ["p6-home", orgId, user?.id, "commerce"], enabled: allowed("commerce"), queryFn: ({ signal }) => load("commerce", signal) });
  const projects = useQuery({ queryKey: ["p6-home", orgId, user?.id, "projects"], enabled: allowed("projects"), queryFn: ({ signal }) => load("projects", signal) });
  // Reuse the existing Project read model and RLS. Only objects present in the
  // permission-filtered business model may contribute to this operational Home.
  const projectSignals = useQuery({ queryKey: ["p6-home", orgId, user?.id, "project-signals"], enabled: allowed("projects") && Boolean(projects.data), queryFn: () => loadGoldenProjects(orgId) });
  const visibleProjectIds = new Set((projects.data?.rows ?? []).map(row => row.id));
  const models = [{ module: "commerce", data: commerce.data ?? emptyModel }, { module: "projects", data: projects.data ?? emptyModel }].filter(model => allowed(model.module));
  const pending = models.flatMap(({ module, data }) => data.reviews.filter(review => review.canApprove && (!review.decision || !review.snapshotFresh || module==='projects'&&review.target_type==='project'&&review.decision==='NO_GO'&&data.rows.some(row=>row.id===review.target_id&&!['closed','completed','cancelled','archived'].includes(row.status.toLowerCase())))).map(review => ({ ...review, module, title: data.rows.find(row => row.id === review.target_id)?.title ?? copy.reviewFile, href: `${base}/${module === "commerce" ? "commerce" : "projects"}/workflow?section=reviews&reviewId=${encodeURIComponent(review.id)}` })));
  const today = new Date().toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const monthlyMilestones = (projectSignals.data?.milestones ?? []).filter(row => visibleProjectIds.has(row.project_id)).map(row => ({ ...row, due: row.forecast_date || row.planned_date })).filter(row => row.due?.startsWith(month)).sort((a, b) => String(a.due).localeCompare(String(b.due)));
  const signalWarnings = projectSignals.data?.warnings ?? [];
  const projectAlerts = projectSignals.data ? buildGoldenAlerts(visibleProjectIds, projectSignals.data.risks, projectSignals.data.actions, projectSignals.data.deliverables, today) : [];
  const operationalTasks=[...pending.map(item=>({id:item.id,title:item.title,href:item.href,description:`${language==='EN'?copy.reviewType:GateTemplates.find(template=>template.kind===item.kind)?.title??copy.reviewType} · ${item.decision==='NO_GO'?copy.noGo:item.snapshotFresh?copy.decisionExpected:copy.staleReview}`})),...homeAuditTasks((projectSignals.data?.audits??[]) as unknown as Record<string,unknown>[],visibleProjectIds,allowed('quality'),base).map(item=>({...item,description:p6HomeAuditDescription(item.description,language)}))].slice(0,6);
  const upcoming = models.flatMap(({ module, data }) => data.rows.filter(row => !["CLOSED", "CANCELLED", "LOST", "closed", "cancelled", "archived"].includes(row.status)).map(row => ({ ...row, module, due: row.close_date || row.end_date, href: `${base}/${module === "commerce" ? "commerce/workflow" : "projects/workflow"}` }))).filter(row => row.due && row.due >= today).sort((a, b) => String(a.due).localeCompare(String(b.due)));
  const overdue = models.flatMap(({ module, data }) => data.rows.filter(row => !["CLOSED", "CANCELLED", "LOST", "closed", "cancelled", "archived"].includes(row.status)).map(row => ({ ...row, module, due: row.close_date || row.end_date, href: `${base}/${module === "commerce" ? "commerce/workflow" : "projects/workflow"}` }))).filter(row => row.due && row.due < today).slice(0, 3);
  const spaces = BusinessNavigationRegistry.filter(entry => entry.key !== "home" && entry.href && allowed(entry.module));
  const loading = (allowed("commerce") && commerce.isPending) || (allowed("projects") && projects.isPending);
  const unavailable = (allowed("commerce") && commerce.isError) || (allowed("projects") && projects.isError);
  const partial = models.some(model => model.data.total > model.data.rows.length);
  const alerts = [
    ...pending.filter(item => !item.snapshotFresh).map(item => ({ id: item.id, href: item.href, text: `${item.title} — ${copy.sections.alerts.renewReview}`, severity: "warning" as const, label: copy.sections.alerts.review })),
    ...projectAlerts.map(item => ({ id: item.id, href: `${base}/projects/${encodeURIComponent(item.projectId)}/quality`, text: `${item.title} — ${item.message}`, severity: item.severity === "Critique" ? "danger" as const : "warning" as const, label: item.severity })),
    ...overdue.map(item => ({ id: `${item.module}:${item.id}`, href: item.href, text: `${item.title} — ${copy.sections.alerts.overdueOn} ${formatP6Date(item.due,{locale})}`, severity: "danger" as const, label: copy.sections.alerts.overdue })),
  ].slice(0, 4);
  return <P6PageShell>
    <P6PageHeader title={`${copy.header.greeting}${user?.full_name ? `, ${user.full_name}` : ""}`} description={`${copy.header.operationalEntry} · ${tenant.active?.name ?? copy.header.activeOrganization}`} context={copy.header.context} actions={<BrandWelcomeAccent />} metadata={<p className="text-xs text-slate-500 dark:text-slate-400">{tenant.isFounder ? copy.header.founder : copy.header.authorizedScope} · <time>{formatP6Date(new Date(), { locale,timeZone: "Europe/Paris" })}</time></p>} help={{page:"home",why:copy.header.helpWhy,contains:copy.header.helpContains,audience:copy.header.helpAudience,actions:copy.header.helpActions,relations:copy.header.helpRelations}} />
    {unavailable && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">{copy.coverage.unavailable}</p>}
    {partial && <p role="note" className="text-xs text-slate-500 dark:text-slate-400">{copy.coverage.partial}</p>}
    <P6WorkspaceColumns primary={<>
      <P6SectionCard icon={ListChecks} title={copy.sections.now.title} headerTone="attention" description={copy.sections.now.description}>{loading ? <P6Loading /> : operationalTasks.length ? <P6CardGrid>{operationalTasks.map(item => <P6EntityCard key={item.id} title={item.title} description={item.description} actions={<Link className={goldenSecondaryButtonClassName} href={item.href}>{copy.common.open}</Link>} />)}</P6CardGrid> : <P6EmptyState title={unavailable ? copy.sections.now.emptyUnavailable : copy.sections.now.empty} description={copy.sections.now.emptyDescription} />}</P6SectionCard>
      <P6SectionCard icon={Clock3} title={copy.sections.resume.title} headerTone="primary" description={copy.sections.resume.description}>{recent.length ? <ul className="divide-y divide-slate-200/60 dark:divide-slate-700/50">{recent.map(visit => {const entry=BusinessNavigationRegistry.find(item=>visit.href.includes(item.href??"\u0000"));return <li key={visit.href} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-bold">{visit.label}</p><p className="text-xs text-slate-500 dark:text-slate-400">{entry?getShellModuleLabel(shellCopy,entry.module,entry.label):copy.common.authorizedSpace} · {tenant.active?.name}</p><time className="text-xs text-slate-500 dark:text-slate-400">{formatP6DateTime(visit.visitedAt,{locale})}</time></div><Link href={visit.href} className={goldenSecondaryButtonClassName}>{copy.common.resume}</Link></li>;})}</ul> : <P6EmptyState title={copy.sections.resume.empty} description={copy.sections.resume.emptyDescription} />}</P6SectionCard>
      <P6SectionCard icon={CalendarClock} title={copy.sections.upcoming.title} headerTone="information" description={copy.sections.upcoming.description}>{upcoming.length ? <ul className="divide-y divide-slate-200/60 dark:divide-slate-700/50">{upcoming.map(item => <li key={`${item.module}:${item.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><Link className={goldenSecondaryButtonClassName} href={item.href}>{item.title}</Link><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.module === "commerce" ? copy.sections.upcoming.commercial : copy.sections.upcoming.project}</p></div><div className="flex items-center gap-2"><time className="text-sm">{formatP6Date(item.due,{locale})}</time><P6RecordStatusBadge status={item.status} /></div></li>)}</ul> : <P6EmptyState title={copy.sections.upcoming.empty} description={copy.sections.upcoming.emptyDescription} />}</P6SectionCard>
{allowed("projects") && <P6SectionCard icon={CalendarClock} title={copy.sections.milestones.title} headerTone="information" description={copy.sections.milestones.description}>{projects.isError || projectSignals.isError || signalWarnings.some(warning => warning.startsWith("Jalons")) ? <P6EmptyState title={copy.sections.milestones.unavailable} description={copy.sections.milestones.unavailableDescription} /> : projects.isPending || projectSignals.isPending ? <P6Loading rows={2} /> : monthlyMilestones.length ? <ul className="space-y-3">{monthlyMilestones.map(item => <li key={item.id} className="flex flex-wrap items-start justify-between gap-2"><div><time className="text-xs text-slate-500 dark:text-slate-400">{formatP6Date(item.due,{locale})}</time><p className="text-sm"><Link href={`${base}/projects/${encodeURIComponent(item.project_id)}/planning`}>{item.name || copy.sections.milestones.milestone}</Link></p><p className="text-xs text-slate-500 dark:text-slate-400">{projectSignals.data?.projects.find(project => project.id === item.project_id)?.name ?? copy.common.accessibleProject} · {p6HomeProjectValueLabel(item.milestone_type,language)??projectValueLabel(item.milestone_type)}{item.critical ? ` · ${copy.common.critical}` : ""} · {copy.common.priorityMissing}</p></div><P6RecordStatusBadge status={item.status} /></li>)}</ul> : <P6EmptyState title={copy.sections.milestones.empty} description={copy.sections.milestones.emptyDescription} />}</P6SectionCard>}
    </>} secondary={<>
      <P6SectionCard icon={Bell} title={copy.sections.alerts.title} headerTone={alerts.some(item => item.severity === "danger") ? "danger" : "attention"} description={copy.sections.alerts.description}>{(unavailable || projectSignals.isError || signalWarnings.length > 0) && <p className="text-xs text-amber-700 dark:text-amber-300">{copy.coverage.partialSignal}</p>}{alerts.map(item => <p key={item.id} className="py-2 text-xs text-slate-700 dark:text-slate-200"><P6SemanticBadge label={item.label} tone={item.severity} /> <Link href={item.href}>{item.text}</Link></p>)}{!alerts.length && <p className="text-xs text-slate-500 dark:text-slate-400">{copy.sections.alerts.empty}</p>}</P6SectionCard>
      <P6SectionCard icon={Clock3} title={copy.sections.history.title} headerTone="neutral" description={copy.sections.history.description}>{recent.length ? <ul className="space-y-2">{recent.map(visit => <li key={visit.href} className="text-xs"><Link href={visit.href} className="text-slate-700 hover:underline dark:text-slate-200">{visit.label}</Link><time className="block text-slate-500 dark:text-slate-400">{formatP6DateTime(visit.visitedAt,{locale})}</time></li>)}</ul> : <p className="text-xs text-slate-500 dark:text-slate-400">{copy.sections.history.empty}</p>}</P6SectionCard>
      <P6SectionCard icon={CalendarClock} title={copy.sections.meetings.title} headerTone="information" description={copy.sections.meetings.description}><p className="text-xs text-slate-500 dark:text-slate-400">{copy.sections.meetings.unavailable}</p></P6SectionCard>
      <P6SectionCard icon={Navigation} title={copy.sections.shortcuts.title} description={copy.sections.shortcuts.description}><div className="flex flex-wrap gap-2">{allowed("commerce") && <Link className={goldenSecondaryButtonClassName} href={`${base}/commerce/workflow`}>{copy.sections.shortcuts.commerce}</Link>}{allowed("projects") && <Link className={goldenSecondaryButtonClassName} href={`${base}/projects`}>{copy.sections.shortcuts.projects}</Link>}</div></P6SectionCard>
    </>} footer={<P6SectionCard icon={FolderOpen} title={copy.sections.spaces.title} description={copy.sections.spaces.description}><P6CardGrid>{spaces.map(entry => <Link key={entry.key} className={goldenSecondaryButtonClassName} href={`${base}${entry.href}`}><FolderOpen className="h-4 w-4" aria-hidden />{getShellModuleLabel(shellCopy,entry.module,entry.label)}</Link>)}</P6CardGrid></P6SectionCard>} />
  </P6PageShell>;
}
