"use client";

import { use } from "react";
import Link from "next/link";
import BrandWelcomeAccent from "@/components/branding/BrandWelcomeAccent";
import {P6BusinessAlert} from './P6BusinessAlert';
import { P6RecordStatusBadge } from "./P6BusinessBadge";
import { useQuery } from "@tanstack/react-query";
import { Bell, CalendarClock, Clock3, FolderOpen, ListChecks, Navigation } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { navigationModules, scopedBusinessDestinations, visibleBusinessNavigation } from "@/lib/business/navigation";
import { formatP6Date, formatP6DateTime } from "@/lib/p6-ui/formatters";
import { goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { P6CardGrid, P6EmptyState, P6EntityCard, P6PageHeader, P6PageShell, P6SectionCard, P6Loading, P6WorkspaceColumns } from "./P6Primitives";
import { useP6Tenant } from "./P6TenantContext";
import { useP6RecentVisits } from "./P6NavigationHistory";
import { loadGoldenProjects } from "@/lib/projects/loadGoldenProjects";
import { buildGoldenAlerts } from "@/lib/projects/goldenModel";
import { projectValueLabel } from "@/lib/projects/projectSemantics";
import {GateTemplates} from '@/lib/business/gates';
import {homeAuditTasks} from '@/lib/projects/homeAuditProjection';
import {homeMilestoneHref,homeOperationalDeadlines,homeQualityAlertHref,type HomeDeadlineModule,type HomeDeadlineRow} from '@/lib/projects/homeOperationalDeadlines';
import {getShellCopy,getShellModuleLabel,getShellRouteLabel,useShellLanguage} from '@/lib/p6-ui/shellCopy';
import {getP6HomeCopy,p6HomeAuditDescription,p6HomeLocale,p6HomeProjectValueLabel} from './P6HomeCopy';

type HomeModel = {
  rows: HomeDeadlineRow[];
  reviews: { id: string; target_id: string; target_type: string; canApprove: boolean; decision: string | null; snapshotFresh: boolean; kind: string }[];
  total: number;
};
const emptyModel: HomeModel = { rows: [], reviews: [], total: 0 };
/** Read existing permission-filtered models. Home neither invents tasks nor grants rights. */
export default function P6HomeWorkspace({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = use(params); const language=useShellLanguage(),copy=getP6HomeCopy(language),shellCopy=getShellCopy(language),locale=p6HomeLocale(language); const { user } = useAuth(); const tenant = useP6Tenant(); const recent = useP6RecentVisits();
  const base = `/${encodeURIComponent(orgId)}`;
  const modules = navigationModules(tenant.allowedModules,tenant.scopedProjectNavigation);
  const allowed = (module: string) => modules.includes(module);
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
  const readableSignals = allowed("projects") ? projectSignals.data : undefined;
  const visibleProjectIds = new Set((allowed("projects") ? projects.data?.rows ?? [] : []).map(row => row.id));
  const sourceModels: {module: HomeDeadlineModule; data: HomeModel}[] = [
    {module:"commerce",data:commerce.data??emptyModel},
    {module:"projects",data:projects.data??emptyModel},
  ];
  const models=sourceModels.filter(model=>allowed(model.module));
  const pending = models.flatMap(({ module, data }) => data.reviews.filter(review => review.canApprove && (!review.decision || !review.snapshotFresh || module==='projects'&&review.target_type==='project'&&review.decision==='NO_GO'&&data.rows.some(row=>row.id===review.target_id&&!['closed','completed','cancelled','archived'].includes(row.status.toLowerCase())))).map(review => ({ ...review, module, title: data.rows.find(row => row.id === review.target_id)?.title ?? copy.reviewFile, href: `${base}/${module === "commerce" ? "commerce" : "projects"}/workflow?section=reviews&reviewId=${encodeURIComponent(review.id)}` })));
  const today = new Date().toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const monthlyMilestones = (readableSignals?.milestones ?? []).filter(row => visibleProjectIds.has(row.project_id)).map(row => ({ ...row, due: row.forecast_date || row.planned_date, href:homeMilestoneHref(orgId,row.project_id,row.id) })).filter(row => row.due?.startsWith(month)).sort((a, b) => String(a.due).localeCompare(String(b.due)));
  const signalWarnings = readableSignals?.warnings ?? [];
  const projectAlerts = allowed('quality') && readableSignals ? buildGoldenAlerts(visibleProjectIds, readableSignals.risks, readableSignals.actions, readableSignals.deliverables, today) : [];
  const operationalTasks=[...pending.map(item=>({id:item.id,title:item.title,href:item.href,description:`${language==='EN'?copy.reviewType:GateTemplates.find(template=>template.kind===item.kind)?.title??copy.reviewType} · ${item.decision==='NO_GO'?copy.noGo:item.snapshotFresh?copy.decisionExpected:copy.staleReview}`})),...homeAuditTasks((readableSignals?.audits??[]) as unknown as Record<string,unknown>[],visibleProjectIds,allowed('quality'),base).map(item=>({...item,description:p6HomeAuditDescription(item.description,language)}))].slice(0,6);
  const {upcoming,overdue}=homeOperationalDeadlines(orgId,models,today);
  const spaces = visibleBusinessNavigation(tenant.allowedModules,tenant.canAccessPilotageRegistry,tenant.scopedProjectNavigation).filter(entry => entry.key !== "home");
  const scopedShortcuts = scopedBusinessDestinations(tenant.canAccessPilotageRegistry,null,
    {canRead:tenant.canReadDelegatedAdminAudit,english:language==="EN"});
  const loading = (allowed("commerce") && commerce.isPending) || (allowed("projects") && projects.isPending);
  const unavailable = (allowed("commerce") && commerce.isError) || (allowed("projects") && projects.isError);
  const partial = models.some(model => model.data.total > model.data.rows.length);
  const alerts = [
    ...pending.filter(item => !item.snapshotFresh).map(item => ({id:item.id,href:item.href,title:item.title,observed:copy.sections.alerts.renewReview,tone:'warning' as const,source:item.module==='commerce'?copy.alertDetail.commerceSource:copy.alertDetail.projectSource,owner:undefined,deadline:undefined,recommendation:undefined})),
    ...projectAlerts.map(item => ({
      id:item.id,href:homeQualityAlertHref(orgId,item),title:item.title,
      observed:item.kind==='risk'&&item.grossScore!==undefined?copy.alertDetail.risk(item.grossScore):item.kind==='deliverable'?copy.alertDetail.deliverable:copy.alertDetail.action,
      tone:item.severity==='Critique'?'critical' as const:'risk' as const,source:copy.alertDetail.source,
      owner:item.owner==='Non renseigné'?undefined:item.owner,deadline:item.due??undefined,
      recommendation:item.kind==='risk'?copy.alertDetail.riskNext:item.kind==='deliverable'?copy.alertDetail.deliveryNext:copy.alertDetail.actionNext,
    })),
    ...overdue.map(item => ({id:item.module+':'+item.id,href:item.href,title:item.title,observed:copy.sections.alerts.overdue,tone:'critical' as const,source:item.module==='commerce'?copy.alertDetail.commerceSource:copy.alertDetail.projectSource,owner:undefined,deadline:item.due,recommendation:undefined})),
  ].slice(0, 4);
  return <P6PageShell>
    <P6PageHeader title={`${copy.header.greeting}${user?.full_name ? `, ${user.full_name}` : ""}`} description={`${copy.header.operationalEntry} · ${tenant.active?.name ?? copy.header.activeOrganization}`} context={copy.header.context} actions={<BrandWelcomeAccent />} metadata={<p className="text-xs text-slate-500 dark:text-slate-400">{tenant.isFounder ? copy.header.founder : copy.header.authorizedScope} · <time>{formatP6Date(new Date(), { locale,timeZone: "Europe/Paris" })}</time></p>} help={{page:"home",why:copy.header.helpWhy,contains:copy.header.helpContains,audience:copy.header.helpAudience,actions:copy.header.helpActions,relations:copy.header.helpRelations}} />
    {unavailable && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">{copy.coverage.unavailable}</p>}
    {partial && <p role="note" className="text-xs text-slate-500 dark:text-slate-400">{copy.coverage.partial}</p>}
    <P6WorkspaceColumns primary={<>
      <P6SectionCard icon={ListChecks} title={copy.sections.now.title} headerTone="attention" description={copy.sections.now.description}>{loading ? <P6Loading /> : operationalTasks.length ? <P6CardGrid>{operationalTasks.map(item => <P6EntityCard key={item.id} title={item.title} description={item.description} actions={<Link className={goldenSecondaryButtonClassName} href={item.href}>{copy.common.open}</Link>} />)}</P6CardGrid> : <P6EmptyState title={unavailable ? copy.sections.now.emptyUnavailable : copy.sections.now.empty} description={copy.sections.now.emptyDescription} />}</P6SectionCard>
      <P6SectionCard icon={Clock3} title={copy.sections.resume.title} headerTone="primary" description={copy.sections.resume.description}>{recent.length ? <ul className="divide-y divide-slate-200/60 dark:divide-slate-700/50">{recent.map(visit => <li key={visit.href} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-bold">{visit.label}</p><p className="text-xs text-slate-500 dark:text-slate-400">{visit.moduleLabel} · {tenant.active?.name}</p><time className="text-xs text-slate-500 dark:text-slate-400">{formatP6DateTime(visit.visitedAt,{locale})}</time></div><Link href={visit.href} className={goldenSecondaryButtonClassName}>{copy.common.resume}</Link></li>)}</ul> : <P6EmptyState title={copy.sections.resume.empty} description={copy.sections.resume.emptyDescription} />}</P6SectionCard>
      <P6SectionCard icon={CalendarClock} title={copy.sections.upcoming.title} headerTone="information" description={copy.sections.upcoming.description}>{upcoming.length ? <ul className="divide-y divide-slate-200/60 dark:divide-slate-700/50">{upcoming.map(item => <li key={`${item.module}:${item.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><Link className={goldenSecondaryButtonClassName} href={item.href}>{item.title}</Link><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.module === "commerce" ? copy.sections.upcoming.commercial : copy.sections.upcoming.project}</p></div><div className="flex items-center gap-2"><time className="text-sm">{formatP6Date(item.due,{locale})}</time><P6RecordStatusBadge status={item.status} /></div></li>)}</ul> : <P6EmptyState title={copy.sections.upcoming.empty} description={copy.sections.upcoming.emptyDescription} />}</P6SectionCard>
{allowed("projects") && <P6SectionCard icon={CalendarClock} title={copy.sections.milestones.title} headerTone="information" description={copy.sections.milestones.description}>{projects.isError || projectSignals.isError || signalWarnings.some(warning => warning.startsWith("Jalons")) ? <P6EmptyState title={copy.sections.milestones.unavailable} description={copy.sections.milestones.unavailableDescription} /> : projects.isPending || projectSignals.isPending ? <P6Loading rows={2} /> : monthlyMilestones.length ? <ul className="space-y-3">{monthlyMilestones.map(item => <li key={item.id} className="flex flex-wrap items-start justify-between gap-2"><div><time className="text-xs text-slate-500 dark:text-slate-400">{formatP6Date(item.due,{locale})}</time><p className="text-sm">{item.href?<Link className={goldenSecondaryButtonClassName} href={item.href}>{item.name||copy.sections.milestones.milestone}</Link>:item.name||copy.sections.milestones.milestone}</p><p className="text-xs text-slate-500 dark:text-slate-400">{projectSignals.data?.projects.find(project => project.id === item.project_id)?.name ?? copy.common.accessibleProject} · {p6HomeProjectValueLabel(item.milestone_type,language)??projectValueLabel(item.milestone_type)}{item.critical ? ` · ${copy.common.critical}` : ""} · {copy.common.priorityMissing}</p></div><P6RecordStatusBadge status={item.status} /></li>)}</ul> : <P6EmptyState title={copy.sections.milestones.empty} description={copy.sections.milestones.emptyDescription} />}</P6SectionCard>}
    </>} secondary={<>
      <P6SectionCard icon={Bell} title={copy.sections.alerts.title} headerTone={alerts.some(item => item.tone === "critical") ? "danger" : "attention"} description={copy.sections.alerts.description}>{(unavailable || (allowed("projects") && projectSignals.isError) || signalWarnings.length > 0) && <p className="text-xs text-amber-700 dark:text-amber-300">{copy.coverage.partialSignal}</p>}{alerts.length>0&&<div className="space-y-3">{alerts.map(item=><P6BusinessAlert key={item.id} title={item.title} tone={item.tone} observed={item.observed} source={item.source} owner={item.owner} deadline={item.deadline?formatP6Date(item.deadline,{locale}):undefined} recommendation={item.recommendation} action={item.href?<Link href={item.href} className={goldenSecondaryButtonClassName}>{copy.common.open}</Link>:undefined}/>)}</div>}{!alerts.length && <p className="text-xs text-slate-500 dark:text-slate-400">{copy.sections.alerts.empty}</p>}</P6SectionCard>
      <P6SectionCard icon={Clock3} title={copy.sections.history.title} headerTone="neutral" description={copy.sections.history.description}>{recent.length ? <ul className="space-y-2">{recent.map(visit => <li key={visit.href} className="text-xs"><Link href={visit.href} className="text-slate-700 hover:underline dark:text-slate-200">{visit.label}</Link><time className="block text-slate-500 dark:text-slate-400">{formatP6DateTime(visit.visitedAt,{locale})}</time></li>)}</ul> : <p className="text-xs text-slate-500 dark:text-slate-400">{copy.sections.history.empty}</p>}</P6SectionCard>
      <P6SectionCard icon={CalendarClock} title={copy.sections.meetings.title} headerTone="information" description={copy.sections.meetings.description}><p className="text-xs text-slate-500 dark:text-slate-400">{copy.sections.meetings.unavailable}</p></P6SectionCard>
      <P6SectionCard icon={Navigation} title={copy.sections.shortcuts.title} description={copy.sections.shortcuts.description}><div className="flex flex-wrap gap-2">{allowed("commerce") && <Link className={goldenSecondaryButtonClassName} href={`${base}/commerce/workflow`}>{copy.sections.shortcuts.commerce}</Link>}{allowed("projects") && <Link className={goldenSecondaryButtonClassName} href={`${base}/projects`}>{copy.sections.shortcuts.projects}</Link>}{scopedShortcuts.map(link=><Link className={goldenSecondaryButtonClassName} key={link.href} href={`${base}${link.href}`} prefetch={false}>{getShellRouteLabel(shellCopy,link.href,link.label)}</Link>)}</div></P6SectionCard>
    </>} footer={<P6SectionCard icon={FolderOpen} title={copy.sections.spaces.title} description={copy.sections.spaces.description}><P6CardGrid>{spaces.map(entry => <Link key={entry.key} className={goldenSecondaryButtonClassName} href={`${base}${entry.href}`}><FolderOpen className="h-4 w-4" aria-hidden />{getShellModuleLabel(shellCopy,entry.module,entry.label)}</Link>)}</P6CardGrid></P6SectionCard>} />
  </P6PageShell>;
}
