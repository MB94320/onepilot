"use client";
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {P6RadarChart as RadarChart} from "@/components/p6/P6RadarChart";
import {P6DonutPlot} from '@/components/p6/P6ChartComposition';

import { formatP6Currency, formatP6Number } from "@/lib/p6-ui/formatters";
import { goldenSectionTitleClassName } from "@/components/golden/GoldenPage";
import { P6ChartXAxis as XAxis, P6ChartYAxis as YAxis, P6ChartTooltip as Tooltip } from "@/components/p6/P6ChartFormatting";

import { useMemo, type ComponentProps } from "react";
import {useQuery} from '@tanstack/react-query';
import type {ProjectResourceProjection,projectResourceMonthlyProjection} from '@/lib/projects/projectResourceProjection';
import type {ProjectWorkloadChartProjection} from '@/lib/projects/projectWorkloadChartProjection';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import {requestProjectResourceExportAuthority} from '@/lib/projects/projectResourceExport';
import {ProjectResourceWorkloadChart} from './ProjectResourceWorkloadChart';
import {projectResourceSourceState} from '@/lib/projects/projectResourceSourceState';
import {
  Activity,
  BarChart3,
  CalendarClock,
  CircleDollarSign,
  Gauge,
  ShieldAlert,
  Target,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,

  ResponsiveContainer as RechartsResponsiveContainer,
} from "recharts";
import ProjectCostSCurve from "./ProjectCostSCurve";
import type { PerformanceSource } from "@/lib/projects/projectPerformanceSources";
import type { ProjectDedicatedView } from "@/lib/projects/projectDedicatedViews";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { monthlyProjectFinancialSeries } from "@/lib/projects/projectFinanceOverview";
import { p6ChartColors as colors } from "@/lib/p6-ui/chartStyle";
import { ProjectRiskMatrixGrid } from "@/components/projects/ProjectRiskMatrix";
import {riskScore} from '@/lib/business/taxonomies';
import {actionDistribution} from '@/lib/projects/actionPresentation';
import {qualityNcLabel} from '@/components/quality/qualityNcCopy';
import {projectHealthProjection} from '@/lib/projects/projectHealthProjection';
import {p6ChartStatusPresentation} from '@/lib/p6-ui/chartPresentation';
import {deliveryMetricReport,type DeliveryMetricContext} from '@/lib/projects/deliveryMetricSeries';
import {useDeliveryMetricSources} from './useDeliveryMetricSources';
import {DeliveryMetricReferences} from './DeliveryMetricReferences';
import {P6Loading} from '@/components/p6/P6Primitives';

function ResponsiveContainer(props: ComponentProps<typeof RechartsResponsiveContainer>) {
  return <RechartsResponsiveContainer minWidth={1} minHeight={1} initialDimension={{ width: 640, height: 300 }} {...props} />;
}

import { GoldenBlock, formatGoldenResultCount } from "@/components/golden/GoldenPage";
import { P6KpiCard as HrMetricCard, P6SectionCard as HrSectionCard } from "@/components/p6/P6Primitives";
import { ProjectChartPanel as HrChartCard } from "@/components/projects/ProjectChartPanel";
import { ProjectHealthTable } from "@/components/projects/ProjectReferenceUi";

export type ProjectAnalyticsMode =
  | "portfolio"
  | "timeline"
  | "gantt"
  | "actions"
  | "performance";

type AnyRow = Record<string, unknown>;
type ChartRow = Record<string, string | number>;
type ResourceAnalytics = Partial<ProjectResourceProjection> & {monthly:ReturnType<typeof projectResourceMonthlyProjection>;workloadChart?:ProjectWorkloadChartProjection;canExportWorkload?:boolean};

export type ProjectAnalyticsData = {
  projects?: AnyRow[];
  tasks?: AnyRow[];
  actions?: AnyRow[];
  health?: AnyRow[];
  deliverables?: AnyRow[];
  risks?: AnyRow[];
  nonconformities?: AnyRow[];
  financials?: AnyRow[];
  satisfaction?: AnyRow[];
  assignments?: AnyRow[];
  employees?: AnyRow[];
  milestones?: AnyRow[];
  resourceProjection?: ResourceAnalytics | null;
  resourceSource?: ReturnType<typeof projectResourceSourceState>;
};

type ProjectAnalyticsPanelProps = {
  orgId: string;
  mode: ProjectAnalyticsMode;
  view?: ProjectDedicatedView;
  unavailable?: Partial<Record<PerformanceSource, "denied" | "unavailable">>;
  data: ProjectAnalyticsData;
  projectActions?: Pick<ComponentProps<typeof ProjectHealthTable>, "canExport" | "onView" | "onEdit" | "onArchive" | "onReactivate">;
};

const monthFormatter = new Intl.DateTimeFormat("fr-FR", {
  month: "short",
  year: "numeric",
});

function numberValue(row: AnyRow, ...keys: string[]) {
  for (const key of keys) {
    const value = Number(row[key]);
    if (Number.isFinite(value)) return value;
  }
  return 0;
}

function optionalNumber(row: AnyRow, ...keys: string[]) {
  for (const key of keys) {
    if (row[key] === null || row[key] === undefined || row[key] === "") continue;
    const value = Number(row[key]);
    if (Number.isFinite(value)) return value;
  }
  return null;
}

function textValue(row: AnyRow, ...keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function dateValue(row: AnyRow, ...keys: string[]) {
  const value = textValue(row, ...keys);
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(key: string) {
  const [year, month] = key.split("-").map(Number);
  if (!year || !month) return key;
  return monthFormatter.format(new Date(year, month - 1, 1)).replace(".", "");
}

function statusLabel(value: string) {
  const labels: Record<string, string> = {
    draft: "Brouillon",
    planned: "Ouvert",
    open: "Ouvert",
    active: "En cours",
    in_progress: "En cours",
    on_hold: "En attente",
    blocked: "Bloqué",
    completed: "Clos",
    closed: "Clos",
    cancelled: "Annulé",
    low: "Faible",
    medium: "Moyenne",
    high: "Haute",
    critical: "Critique",
    compliant: "Conforme",
    partially_compliant: "Partiellement conforme",
    non_compliant: "Non conforme",
    todo: "Ouverte",
    pending: "En attente",
    review: "En revue",
    done: "Clôturée",
    archived: "Archivée",
    project: "Projet",
    risk: "Risque",
    nonconformity: "Non-conformité",
    non_conformity: "Non-conformité",
    audit: "Audit",
    quality: "Qualité",
    customer: "Client",
    finance: "Finance",
    management: "Management",
    generic: "Générique",
  };
  return labels[value.toLowerCase()] || value || "Non renseigné";
}

function projectName(row: AnyRow) {
  return (
    textValue(
      row,
      "code",
      "project_code",
      "project_number",
      "name",
      "project_name",
      "title",
    ) || "Projet"
  );
}

function groupCount(rows: AnyRow[], keys: string[], fallback = "Non renseigné", semanticStatus=false) {
  const grouped = new Map<string, number>();
  rows.forEach((row) => {
    const label = textValue(row, ...keys) || fallback;
    grouped.set(label, (grouped.get(label) || 0) + 1);
  });
  return [...grouped.entries()]
    .map(([name, value]) => {
      const presentation=semanticStatus?p6ChartStatusPresentation(name):null;
      const item:ChartRow&{value:number}={name:presentation?.label??statusLabel(name),value};
      if(presentation)item.color=presentation.color;
      return item;
    })
    .sort((a, b) => b.value - a.value);
}

function average(rows: AnyRow[], ...keys: string[]) {
  const values = rows
    .map((row) => optionalNumber(row, ...keys))
    .filter((value): value is number => value !== null);
  return values.length
    ? values.reduce((total, value) => total + value, 0) / values.length
    : null;
}

function projectLookup(projects: AnyRow[]) {
  return new Map(
    projects.map((project) => [
      textValue(project, "id"),
      {
        name: projectName(project),
        client:
          textValue(project, "client_name", "customer_name", "account_name") ||
          "Client non renseigné",
        sector:
          textValue(project, "sector_name", "business_sector", "industry") ||
          "Secteur non renseigné",
      },
    ]),
  );
}

function EmptyChart({ label }: { label: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-6 text-center text-xs font-semibold text-slate-500 dark:border-slate-600 dark:bg-slate-700/45 dark:text-slate-300">
      {label}
    </div>
  );
}

function DonutChart({ data, emptyLabel = "Aucune donnée disponible sur le périmètre." }: { data: ChartRow[]; emptyLabel?: string }) {
  if (!data.length) return <EmptyChart label={emptyLabel} />;
  return <P6DonutPlot config={{type:'donut',data,nameKey:'name',series:[{key:'value',label:'Volume',color:colors.indigo}]}}/>;
}

function ChartGrid({ children }: { children: React.ReactNode }) {
  return <P6ChartGrid>{children}</P6ChartGrid>;
}

function AnalysisSection({
  count,
  description,
  children,
  title = "Analyse décisionnelle",
}: {
  count: number;
  title?: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <HrSectionCard
      icon={BarChart3}
      title={title}
      description={description}
      right={
        <span className="rounded-full border border-indigo-100 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm dark:border-indigo-800/70 dark:bg-slate-600/70 dark:text-indigo-200">
          {formatGoldenResultCount(count, count)}
        </span>
      }
    >
      {children}
    </HrSectionCard>
  );
}

function PortfolioAnalytics({ data }: { data: ProjectAnalyticsData }) {
  const projects = data.projects || [];
  const status = groupCount(projects, ["status"], "Non renseigné", true);
  const load = assignmentPerformance(data.resourceProjection);
  const criticalProjects = projects.filter((project) => numberValue(project, "critical_risks") > 0 || ["red", "blocked"].includes(textValue(project, "health_status", "status"))).length;
  const budgetOverruns = projects.filter((project) => numberValue(project, "ordered_budget", "budget_amount") > 0 && numberValue(project, "consumed_budget", "actual_cost_total") > numberValue(project, "ordered_budget", "budget_amount")).length;
  const today = new Date();
  const delayedMilestones = (data.milestones || []).filter((milestone) => { const due = dateValue(milestone, "forecast_date", "planned_date", "due_date"); return due && due < today && !["done", "completed", "closed", "cancelled"].includes(textValue(milestone, "status").toLowerCase()) && !dateValue(milestone, "actual_date"); }).length;
  const criticalOpenRisks = (data.risks || []).filter((risk) => (riskScore(risk.probability,risk.impact)??0)>=8 && !["done", "completed", "closed", "cancelled","accepted"].includes(textValue(risk, "status").toLowerCase()) && !dateValue(risk, "closed_at")).length;
  const budgets = projects.slice(0, 14).map((project) => {
    const ordered = numberValue(
      project,
      "ordered_budget",
      "budget_ordered",
      "budget_amount",
      "contract_value",
    );
    const consumed = numberValue(
      project,
      "consumed_budget",
      "actual_cost",
      "cost_to_date",
    );
    return {
      name: projectName(project),
      ordered,
      consumed,
      remaining: Math.max(0, ordered - consumed),
    };
  });
  const healthScores = projects.map(projectHealthProjection);
  const healthData = [
    ["Planning", "schedule"], ["Ressources", "resources"], ["Budget", "budget"],
    ["Risques", "risks"], ["Qualité", "quality"], ["Satisfaction", "satisfaction"],
  ].map(([name, key]) => {const scores=healthScores.map(row=>row[key as keyof typeof row]);return {name,score:scores.length&&scores.every((value):value is number=>value!==null)?Math.round(scores.reduce((sum,value)=>sum+value,0)/scores.length):null};});

  return (
    <div className="space-y-5">
      <GoldenBlock semantic="decision-summary" icon={BarChart3} title="Analyse décisionnelle" subtitle="Quatre indicateurs d’arbitrage ; même composant que les KPI principaux.">
        <div data-decision-indicators="portfolio" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <HrMetricCard icon={Target} label="Projets à surveiller" value={criticalProjects} description="Santé rouge, projet bloqué ou risques critiques." accent="amber" />
          <HrMetricCard icon={CircleDollarSign} label="Budgets dépassés" value={budgetOverruns} description="Consommé supérieur au budget de référence." accent="rose" />
          <HrMetricCard icon={CalendarClock} label="Jalons en retard" value={delayedMilestones} description="Échéance dépassée sans date réelle." accent="amber" />
          <HrMetricCard icon={ShieldAlert} label="Risques critiques ouverts" value={criticalOpenRisks} description="Criticité au moins égale à 12." accent="rose" />
        </div>
      </GoldenBlock>
      <div className="py-2"><h3 className={goldenSectionTitleClassName + " mb-5 mt-2"}>Trajectoire et santé du portefeuille</h3>
      <ChartGrid>
        <HrChartCard
          title="Répartition des projets par statut"
          description="Lecture immédiate du volume de projets ouverts, en cours, clos, bloqués ou annulés."
          exportConfig={{
            type: "donut",
            data: status,
            nameKey: "name",
            series: [{ key: "value", label: "Projets", color: colors.indigo }],
          }}
        >
          <DonutChart data={status} />
        </HrChartCard>
        <HrChartCard
          title="Budget commandé, consommé et restant"
          description="Comparaison par projet des engagements contractuels, coûts consommés et reste disponible."
          exportConfig={{
            type: "bar",
            data: budgets,
            nameKey: "name",
            series: [{ key: "consumed", label: "Consommé", color: colors.rose }, { key: "remaining", label: "Restant", color: colors.emerald }],
            unit: " €",
          }}
        >
          {budgets.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={budgets}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar stackId="budget" dataKey="consumed" name="Consommé" fill={colors.rose} />
                <Bar stackId="budget" dataKey="remaining" name="Restant" fill={colors.emerald} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart label="Aucun budget projet disponible." />
          )}
        </HrChartCard>
        <HrChartCard
          title="Radar de santé du portefeuille"
          description="Scores moyens planning, ressources, budget, risques, qualité et satisfaction, identiques au tableau de santé."
          exportConfig={{
            type: "radar",
            data: healthData,
            nameKey: "name",
            series: [{ key: "score", label: "Santé", color: colors.emerald }],
          }}
        >
          {healthData.every(row=>row.score!==null)?<ResponsiveContainer width="100%" height="100%">
            <RadarChart data={healthData}>
              <PolarGrid />
              <PolarAngleAxis dataKey="name" />
              <Radar
                name="Santé"
                dataKey="score"
                stroke={colors.emerald}
                fill={colors.emerald}
                fillOpacity={0.24}
              />
              <Tooltip />
              <Legend />
            </RadarChart>
          </ResponsiveContainer>:<EmptyChart label="Santé du portefeuille non évaluée : mesures incomplètes, aucun score par défaut." />}
        </HrChartCard>
        <HrChartCard title="Taux de charge affecté et réel" description="Heures affectées ou réalisées approuvées rapportées à la capacité nette du moteur Ressources, sur un projet sélectionné. L’affecté n’est pas le plan des tâches." canCopy={data.resourceProjection?.canExportWorkload===true} canExport={data.resourceProjection?.canExportWorkload===true} exportConfig={{ type: "line", data: load, nameKey: "name", series: [{ key: "plannedRate", label: "Affecté", color: colors.indigo }, { key: "actualRate", label: "Réel approuvé", color: colors.sky }],unit:' %' }}>
          {load.length ? <ResponsiveContainer width="100%" height="100%"><LineChart data={load}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis unit=" %" /><Tooltip /><Legend /><Line type="monotone" dataKey="plannedRate" name="Charge affectée (%)" stroke={colors.indigo} strokeWidth={3} /><Line type="monotone" dataKey="actualRate" name="Réel approuvé (%)" stroke={colors.sky} strokeWidth={3} /></LineChart></ResponsiveContainer> : <EmptyChart label="Sélectionnez un projet disposant d’un horizon WBS et d’un accès Ressources. Aucune capacité n’est déduite des affectations." />}
        </HrChartCard>
      </ChartGrid>
      </div>
    </div>
  );
}

function ActionsAnalytics({ data }: { data: ProjectAnalyticsData }) {
  const english=useP6SelectorLanguage()==="EN";
  const localized=(fr:string,en:string)=>english?en:fr;
  const actions = data.actions || [];
  const lookup = projectLookup(data.projects || []);
  const distribution=(reference:'action_status'|'action_priority'|'effectiveness'|'action_origin',keys:string[])=>
    actionDistribution(actions,reference,keys,raw=>qualityNcLabel(reference,raw,english));
  const status = distribution('action_status',["status"]);
  const priorities = distribution('action_priority',["priority"]);
  const effectiveness = distribution('effectiveness',["effectiveness_status", "effectiveness", "efficiency_status"]);
  const origins = distribution('action_origin',["origin_type", "origin", "source_module", "source_type"]);
  const enriched = actions.map((action) => {
    const project = lookup.get(textValue(action, "project_id"));
    return {
      ...action,
      resolved_project: project?.name || textValue(action, "project_name") || localized("Sans projet","No project"),
      resolved_client: project?.client || textValue(action, "client_name") || localized("Client non renseigné","Customer not specified"),
      resolved_sector: project?.sector || textValue(action, "sector_name") || localized("Secteur non renseigné","Sector not specified"),
    };
  });
  const projects = groupCount(enriched, ["resolved_project"]);
  const clients = groupCount(enriched, ["resolved_client"]);
  const sectors = groupCount(enriched, ["resolved_sector"]);
  const monthlyMap = new Map<string, { created: number; closed: number; late: number }>();
  actions.forEach((action) => {
    const created = dateValue(action, "opened_at", "created_at");
    const closed = dateValue(action, "actual_completion_date", "closed_at");
    if (created) { const key = monthKey(created); const current = monthlyMap.get(key) || { created: 0, closed: 0, late: 0 }; current.created += 1; monthlyMap.set(key, current); }
    if (closed) { const key = monthKey(closed); const current = monthlyMap.get(key) || { created: 0, closed: 0, late: 0 }; current.closed += 1; monthlyMap.set(key, current); }
  });
  const monthly = [...monthlyMap.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([key, value]) => ({ name: english?new Intl.DateTimeFormat("en",{month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(key+"-01T12:00:00Z")):monthLabel(key), ...value }));

  const donut = (title: string, description: string, rows: ChartRow[]) => (
    <HrChartCard
      title={title}
      description={description}
      exportConfig={{
        type: "donut",
        data: rows,
        nameKey: "name",
        series: [{ key: "value", label: "Actions", color: colors.indigo }],
      }}
    >
      <DonutChart data={rows} emptyLabel={localized("Aucune donnée disponible sur le périmètre.","No actions in the selected scope.")} />
    </HrChartCard>
  );
  const bars = (
    title: string,
    description: string,
    rows: ChartRow[],
    vertical = true,
  ) => (
    <HrChartCard
      title={title}
      description={description}
      exportConfig={{
        type: "bar",
        data: rows,
        nameKey: "name",
        series: [{ key: "value", label: "Actions", color: colors.sky }],
      }}
    >
      {rows.length ? (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout={vertical ? "vertical" : "horizontal"}>
            <CartesianGrid strokeDasharray="3 3" />
            {vertical ? (
              <>
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={115} />
              </>
            ) : (
              <>
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
              </>
            )}
            <Tooltip />
            <Legend />
            <Bar dataKey="value" name="Actions" fill={colors.sky} radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <EmptyChart label={localized("Aucune action disponible sur le périmètre.","No actions in the selected scope.")} />
      )}
    </HrChartCard>
  );

  return (
    <AnalysisSection
      title={localized("Analyse décisionnelle","Action analysis")}
      count={actions.length}
      description={localized("Analyse transverse des actions par statut, priorité, efficacité, origine et rattachement commercial.","Analyze actions by status, priority, effectiveness, source and commercial context.")}
    >
      <ChartGrid>
        {donut(localized("Répartition par statut","Actions by status"), localized("Équilibre des actions ouvertes, en cours, closes, en attente ou bloquées.","Open, in progress, closed, pending and blocked actions."), status)}
        {donut(localized("Répartition par priorité","Actions by priority"), localized("Volume d’actions selon leur niveau de priorité opérationnelle.","Volume by operational priority."), priorities)}
        {donut(localized("Répartition par efficacité","Actions by effectiveness"), localized("Conformité et efficacité vérifiée des actions réalisées.","Recorded compliance and verified effectiveness."), effectiveness)}
        {donut(localized("Répartition par origine","Actions by source"), localized("Actions issues des risques, non-conformités, audits, projets ou autres modules.","Actions from risks, nonconformities, audits, projects and other modules."), origins)}
        {bars(localized("Volume par projet","Actions by project"), localized("Concentration des actions par projet pour identifier les zones de dérive.","Review the concentration of actions by project."), projects, false)}
        {bars(localized("Volume par client","Actions by customer"), localized("Exposition des clients au volume d’actions correctives ou préventives.","Review corrective and preventive actions by customer."), clients)}
        {bars(localized("Volume par secteur d’activité","Actions by sector"), localized("Comparaison des volumes d’actions selon les secteurs servis.","Compare volumes across sectors."), sectors)}
        <HrChartCard title={localized("Créations et clôtures par mois","Actions opened and closed by month")} description={localized("Évolution mensuelle du flux entrant et du débit de clôture pour détecter une croissance du stock.","Compare monthly intake and closures to identify changes in the backlog.")} exportConfig={{ type: "line", data: monthly, nameKey: "name", series: [{ key: "created", label: localized("Créées","Opened"), color: colors.indigo }, { key: "closed", label: localized("Clôturées","Closed"), color: colors.emerald }] }}>
          {monthly.length ? <ResponsiveContainer width="100%" height="100%"><LineChart data={monthly}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Line type="monotone" dataKey="created" name={localized("Créées","Opened")} stroke={colors.indigo} strokeWidth={3} /><Line type="monotone" dataKey="closed" name={localized("Clôturées","Closed")} stroke={colors.emerald} strokeWidth={3} /></LineChart></ResponsiveContainer> : <EmptyChart label={localized("Aucun historique d’action disponible.","No action history in the selected scope.")} />}
        </HrChartCard>
      </ChartGrid>
    </AnalysisSection>
  );
}

function assignmentPerformance(projection:ResourceAnalytics|null|undefined) {
  return (projection?.monthly??[]).map(period=>({name:monthLabel(period.month),planned:period.planned,actual:period.actualEntries?period.actual:null,capacity:period.capacity,plannedRate:period.capacity>0?period.planned/period.capacity*100:null,actualRate:period.actualEntries&&period.capacity>0?period.actual/period.capacity*100:null}));
}

function assignmentPerformanceByResource(projection:ResourceAnalytics|null|undefined) {
  return (projection?.rows??[]).map(row=>({name:row.name,planned:row.planned,actual:row.actualEntries?row.actual:null,actualRate:row.actualEntries&&row.capacity>0?row.actual/row.capacity*100:null}));
}

function satisfactionData(rows: AnyRow[]) {
  const dimensions = [
    ["Écoute client", ["customer_listening_score", "listening_score"]],
    ["Planification", ["planning_score", "project_planning_score"]],
    ["Compétences", ["technical_skills_score", "skills_score"]],
    ["Indicateurs", ["monitoring_score", "kpi_score"]],
    ["Risques", ["risk_management_score", "risks_score"]],
  ] as const;
  const radar = dimensions.map(([name, keys]) => ({
    name,
    score: average(rows,...keys)===null?null:Math.round(average(rows,...keys)!*10)/10,
  }));
  const monthly = new Map<string, Record<string, number[]>>();
  rows.forEach((row) => {
    const date = dateValue(row, "survey_month", "survey_date", "period_date", "month", "created_at");
    if (!date) return;
    const key = monthKey(date);
    const current = monthly.get(key) || Object.fromEntries(dimensions.map(([name]) => [name, []]));
    dimensions.forEach(([name, keys]) => {
      const value = optionalNumber(row, ...keys);
      if (value !== null) current[name].push(value);
    });
    monthly.set(key, current);
  });
  return {
    radar,
    monthly: [...monthly.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, values]) => ({
        name: monthLabel(key),
        ...Object.fromEntries(dimensions.map(([name]) => {
          const scores = values[name] || [];
          return [name, scores.length ? Math.round((scores.reduce((total, value) => total + value, 0) / scores.length) * 10) / 10 : null];
        })),
      })),
  };
}

function riskMatrix(rows: AnyRow[]) {
  const grouped = new Map<string, ChartRow>();
  rows.forEach((row) => {
    const probability = Number(row.probability ?? row.probability_score);
    const impact = Number(row.impact ?? row.impact_score);
    if(riskScore(probability,impact)===null)return;
    const key = `${probability}-${impact}`;
    const current = grouped.get(key);
    grouped.set(key, {
      name: `P${probability} × I${impact}`,
      probability,
      impact,
      count: Number(current?.count || 0) + 1,
    });
  });
  return [...grouped.values()];
}

function PerformanceAnalytics({ data, showMetrics = true,deliveryContext,deliveryLoading,deliveryError }: { data: ProjectAnalyticsData; showMetrics?: boolean;deliveryContext:DeliveryMetricContext;deliveryLoading:boolean;deliveryError:boolean }) {
  if(deliveryLoading)return <P6Loading label="Chargement des sources de mesure des livrables…" rows={2}/>;
  const euroProjectIds = new Set((data.projects ?? []).filter(project => project.currency === "EUR").map(project => project.id));
  const financial = monthlyProjectFinancialSeries((data.financials ?? []).filter(row => euroProjectIds.has(row.project_id)))
    .map(row => ({ ...row, name: monthLabel(row.month) }));
  const deliveryReport=deliveryMetricReport(data.deliverables||[],deliveryContext);
  const deliveries=deliveryReport.series.map(period=>({name:monthLabel(period.key),deliverables:period.planned,OTD:period.otd,OQD:period.oqd,DoD:period.delay}));
  const load = assignmentPerformance(data.resourceProjection);
  const resourceLoad = assignmentPerformanceByResource(data.resourceProjection);

  const satisfaction = satisfactionData(data.satisfaction || []);
  const latest = financial[financial.length - 1];
  const cpi = latest && latest.CR !== null && latest.CR > 0 && latest.VA !== null ? latest.VA / latest.CR : null;
  const spi = latest && latest.VP !== null && latest.VP > 0 && latest.VA !== null ? latest.VA / latest.VP : null;
  const costVariance = latest && latest.VA !== null && latest.CR !== null ? latest.VA - latest.CR : null;

  return (
    <div className="space-y-5">
      {showMetrics && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <HrMetricCard
          icon={CircleDollarSign}
          label="Écart de coûts"
          value={costVariance === null ? 'Non calculable' : formatP6Currency(costVariance)}
          description="EV = valeur acquise (VA) − coûts réels (CR). Une valeur négative signale un dépassement."
          accent={costVariance === null ? 'slate' : costVariance >= 0 ? 'emerald' : 'rose'}
        />
        <HrMetricCard
          icon={Gauge}
          label="IPC / CPI"
          value={cpi!==null ? formatP6Number(cpi, {precision:2}) : "Non calculable"}
          description="IPC = VA ÷ CR. Supérieur à 1 : coût maîtrisé ; inférieur à 1 : dérive de coût."
          accent={cpi===null?'slate':cpi>=1?'emerald':'rose'}
        />
        <HrMetricCard
          icon={CalendarClock}
          label="IPD / SPI"
          value={spi!==null ? formatP6Number(spi, {precision:2}) : "Non calculable"}
          description="IPD = VA ÷ VP. Supérieur à 1 : avance ; inférieur à 1 : retard sur le plan de référence."
          accent={spi===null?'slate':spi>=1?'emerald':'amber'}
        />
        <HrMetricCard
          icon={Activity}
          label="Taux d’activité réel approuvé"
          value={data.resourceProjection?.actualEntries&&typeof data.resourceProjection.actual==='number'&&typeof data.resourceProjection.capacity==='number'&&data.resourceProjection.capacity>0 ? `${formatP6Number(data.resourceProjection.actual/data.resourceProjection.capacity*100,{precision:1})} %` : "Non renseigné"}
          description="Heures Projet approuvées ÷ capacité nette du moteur Ressources. Ce n’est ni la charge planifiée ni une mesure de productivité."
          accent="indigo"
        />
      </div>}
      <div className="py-2"><h3 className={goldenSectionTitleClassName + " mb-5 mt-2"}>Finance, délais, qualité, charge et performance</h3>
      <DeliveryMetricReferences references={deliveryReport.references} rows={data.deliverables??[]} pending={deliveryLoading} error={deliveryError}/>
      <ChartGrid>
        <HrChartCard title="Livrables prévus par mois" description="Nombre de livrables devant être remis sur chaque mois du périmètre." exportConfig={{ type: "bar", data: deliveries, nameKey: "name", series: [{ key: "deliverables", label: "Livrables", color: colors.indigo }] }}>
          {deliveries.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={deliveries}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="deliverables" name="Livrables" fill={colors.indigo} radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer> : <EmptyChart label="Aucun livrable daté disponible." />}
        </HrChartCard>
        <HrChartCard title="Ponctualité des livrables — OTD" description="Livrés à temps / livrés dans le mois réel. Dernière baseline validée applicable avant la livraison ; aucune révision rétroactive." exportConfig={{ type: "bar", data: deliveries, nameKey: "name", series: [{ key: "OTD", label: "OTD (%)", color: colors.emerald }], unit: " %" }}>
          {deliveries.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={deliveries}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis domain={[0, 100]} /><Tooltip /><Legend /><Bar dataKey="OTD" name="OTD (%)" fill={colors.emerald} radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer> : <EmptyChart label="Aucune mesure OTD disponible." />}
        </HrChartCard>
        <HrChartCard title="Qualité des livrables — OQD" description="Premier passage conforme / livrés dans le mois réel. État manquant = non renseigné ; acceptation client ≠ premier passage conforme." exportConfig={{ type: "bar", data: deliveries, nameKey: "name", series: [{ key: "OQD", label: "OQD (%)", color: colors.sky }], unit: " %" }}>
          {deliveries.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={deliveries}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis domain={[0, 100]} /><Tooltip /><Legend /><Bar dataKey="OQD" name="OQD (%)" fill={colors.sky} radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer> : <EmptyChart label="Aucune mesure OQD disponible." />}
        </HrChartCard>
        <HrChartCard
          title="Profondeur de retard — DoD"
          description="Jours ouvrés de retard sur référence figée. Non calculable sans baseline et calendrier métier applicable explicitement raccordés."
          exportConfig={{
            type: "bar",
            data: deliveries,
            nameKey: "name",
            series: [{ key: "DoD", label: "DoD (jours)", color: colors.rose }],
            unit: " j",
          }}
        >
          {deliveries.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deliveries}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="DoD" name="DoD (jours)" fill={colors.rose} radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart label="Aucune mesure de retard disponible." />
          )}
        </HrChartCard>
        <HrChartCard
          title="Coûts, production et marge"
          description="Périodes des projets en EUR : coûts, production et marge réalisée disponibles."
          exportConfig={{
            type: "bar",
            data: financial,
            nameKey: "name",
            series: [
              { key: "costs", label: "Coûts", color: colors.rose },
              { key: "production", label: "Production", color: colors.emerald },
              { key: "margin", label: "Marge (%)", color: colors.indigo, unit: "%" },
            ],
          unit: " €",
          }}
        >
          {financial.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={financial}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis yAxisId="amount" unit=" €" />
                <YAxis yAxisId="margin" orientation="right" unit=" %" />
                <Tooltip />
                <Legend />
                <Bar yAxisId="amount" dataKey="costs" name="Coûts" fill={colors.rose} />
                <Bar yAxisId="amount" dataKey="production" name="Production" fill={colors.emerald} />
                <Line yAxisId="margin" type="monotone" dataKey="margin" name="Marge (%)" stroke={colors.indigo} strokeWidth={3} />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart label="Aucune donnée financière mensuelle disponible." />
          )}
        </HrChartCard>
        <HrChartCard
          title="Satisfaction client par dimension"
          description="Écoute client, planification, compétences, indicateurs de suivi et gestion des risques sur 5."
          exportConfig={{
            type: "radar",
            data: satisfaction.radar,
            nameKey: "name",
            series: [{ key: "score", label: "Satisfaction", color: colors.sky }],
          }}
        >
          {satisfaction.radar.every(row=>row.score!==null)?<ResponsiveContainer width="100%" height="100%">
            <RadarChart data={satisfaction.radar}>
              <PolarGrid />
              <PolarAngleAxis dataKey="name" />
              <Radar name="Satisfaction" dataKey="score" stroke={colors.sky} fill={colors.sky} fillOpacity={0.25} />
              <Tooltip />
              <Legend />
            </RadarChart>
          </ResponsiveContainer>:<EmptyChart label="Satisfaction client non évaluée : aucun score supposé." />}
        </HrChartCard>
        <HrChartCard
          title="Satisfaction client mensuelle"
          description="Comparaison mensuelle des cinq critères de satisfaction client, sur une échelle de 0 à 5."
          exportConfig={{
            type: "bar",
            data: satisfaction.monthly,
            nameKey: "name",
            series: [
              { key: "Écoute client", label: "Écoute client", color: colors.indigo },
              { key: "Planification", label: "Planification", color: colors.emerald },
              { key: "Compétences", label: "Compétences", color: colors.amber },
              { key: "Indicateurs", label: "Indicateurs", color: colors.sky },
              { key: "Risques", label: "Risques", color: colors.rose },
            ],
          }}
        >
          {satisfaction.monthly.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={satisfaction.monthly}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis domain={[0, 5]} />
                <Tooltip />
                <Legend />
                <Bar dataKey="Écoute client" fill={colors.indigo} radius={[5, 5, 0, 0]} />
                <Bar dataKey="Planification" fill={colors.emerald} radius={[5, 5, 0, 0]} />
                <Bar dataKey="Compétences" fill={colors.amber} radius={[5, 5, 0, 0]} />
                <Bar dataKey="Indicateurs" fill={colors.sky} radius={[5, 5, 0, 0]} />
                <Bar dataKey="Risques" fill={colors.rose} radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart label="Aucune enquête de satisfaction datée disponible." />
          )}
        </HrChartCard>
        <HrChartCard
          title="Taux d’activité réel approuvé mensuel"
          description="Heures Projet approuvées rapportées à la capacité nette du moteur Ressources ; les absences sont déjà déduites."
          canCopy={data.resourceProjection?.canExportWorkload===true}
          canExport={data.resourceProjection?.canExportWorkload===true}
          exportConfig={{
            type: "line",
            data: load,
            nameKey: "name",
            series: [{ key: "actualRate", label: "Activité réelle approuvée", color: colors.sky }],
            unit: " %",
          }}
        >
          {load.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={load}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis unit=" %" />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="actualRate" name="Activité réelle approuvée (%)" stroke={colors.sky} strokeWidth={3} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart label="Aucune donnée de capacité productive disponible." />
          )}
        </HrChartCard>
        <HrChartCard title="Activité réelle approuvée par ressource" description="Heures Projet approuvées rapportées à la capacité nette, distinctes du niveau de compétence et de la productivité." canCopy={data.resourceProjection?.canExportWorkload===true} canExport={data.resourceProjection?.canExportWorkload===true} exportConfig={{ type: "bar", data: resourceLoad, nameKey: "name", series: [{ key: "actualRate", label: "Activité réelle approuvée", color: colors.sky }], unit: " %" }}>
          {resourceLoad.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={resourceLoad}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis unit=" %" /><Tooltip /><Legend /><Bar dataKey="actualRate" name="Activité réelle approuvée (%)" fill={colors.sky} radius={[7, 7, 0, 0]} /></BarChart></ResponsiveContainer> : <EmptyChart label="Sélectionnez un projet pour lire sa capacité canonique." />}
        </HrChartCard>
      </ChartGrid>
      </div>
    </div>
  );
}

function PlanningAnalytics({ mode, data }: { mode: "timeline" | "gantt"; data: ProjectAnalyticsData }) {
  const tasks = mode === "timeline" ? [...(data.tasks || []), ...(data.milestones || [])] : data.tasks || [];
  const now = new Date();
  const milestones = tasks.filter((task) => {
    const type = textValue(task, "task_type", "type", "kind").toLowerCase();
    return type === "milestone" || task.is_milestone === true || numberValue(task, "duration_days") === 0;
  });
  const dated = tasks.filter((task) => dateValue(task, "due_date", "end_date", "forecast_date"));
  const grouped = new Map<string, { milestones: number; late: number; planned: number; actual: number }>();
  dated.forEach((task) => {
    const due = dateValue(task, "due_date", "end_date", "forecast_date");
    if (!due) return;
    const key = monthKey(due);
    const current = grouped.get(key) || { milestones: 0, late: 0, planned: 0, actual: 0 };
    if (milestones.includes(task)) current.milestones += 1;
    const closed = ["done", "completed", "closed", "cancelled"].includes(textValue(task, "status").toLowerCase());
    if (!closed && due < now) current.late += 1;
    current.planned += numberValue(task, "planned_hours", "forecast_hours", "work_hours");
    current.actual += numberValue(task, "actual_hours", "worked_hours", "consumed_hours");
    grouped.set(key, current);
  });
  const monthly = [...grouped.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => ({ name: monthLabel(key), ...value }));
  const projectNames = projectLookup(data.projects || []);
  const critical = tasks.filter((task) => {
    const float = optionalNumber(task, "total_float_days", "free_float_days", "slack_days");
    return task.is_critical === true || task.critical_path === true || float === 0;
  });
  const criticalByProject = new Map<string, number>();
  critical.forEach((task) => {
    const projectId = textValue(task, "project_id");
    const name = projectNames.get(projectId)?.name || textValue(task, "project_name") || "Sans projet";
    criticalByProject.set(name, (criticalByProject.get(name) || 0) + 1);
  });
  const criticalRows = [...criticalByProject.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((left, right) => right.value - left.value);
  const projectStatus = groupCount(data.projects || [], ["status"], "Non renseigné", true);
  const startsEndsMap = new Map<string, { starts: number; ends: number }>();
  (data.projects || []).forEach((project) => {
    const start = dateValue(project, "start_date");
    const end = dateValue(project, "end_date", "forecast_end_date");
    if (start) { const key = monthKey(start); const current = startsEndsMap.get(key) || { starts: 0, ends: 0 }; current.starts += 1; startsEndsMap.set(key, current); }
    if (end) { const key = monthKey(end); const current = startsEndsMap.get(key) || { starts: 0, ends: 0 }; current.ends += 1; startsEndsMap.set(key, current); }
  });
  const startsEnds = [...startsEndsMap.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([key, value]) => ({ name: monthLabel(key), ...value }));

  return (
    <AnalysisSection
      count={tasks.length}
      description={
        mode === "gantt"
          ? "Analyse de la planification, des jalons, retards, charges et tâches du chemin critique."
          : "Vision temporelle consolidée des jalons, retards, charges et échéances critiques du portefeuille."
      }
    >
      <ChartGrid>
        <HrChartCard
          title="Jalons par mois"
          description="Volume mensuel des jalons contractuels, décisionnels et opérationnels planifiés."
          exportConfig={{
            type: "bar",
            data: monthly,
            nameKey: "name",
            series: [{ key: "milestones", label: "Jalons", color: colors.indigo }],
          }}
        >
          {monthly.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="milestones" name="Jalons" fill={colors.indigo} radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart label="Aucun jalon daté disponible." />
          )}
        </HrChartCard>
        <HrChartCard
          title="Échéances en retard"
          description="Tâches et jalons non clos dont l’échéance est dépassée, regroupés par mois."
          exportConfig={{
            type: "bar",
            data: monthly,
            nameKey: "name",
            series: [{ key: "late", label: "Retards", color: colors.rose }],
          }}
        >
          {monthly.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="late" name="Retards" fill={colors.rose} radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart label="Aucune échéance projet disponible." />
          )}
        </HrChartCard>
        <HrChartCard
          title="Charge planifiée et réalisée"
          description="Comparaison mensuelle de la charge de référence avec les heures réellement consommées."
          exportConfig={{
            type: "bar",
            data: monthly,
            nameKey: "name",
            series: [
              { key: "planned", label: "Planifiée", color: colors.sky },
              { key: "actual", label: "Réalisée", color: colors.emerald },
            ],
            unit: " h",
          }}
        >
          {monthly.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="planned" name="Planifiée" fill={colors.sky} />
                <Bar dataKey="actual" name="Réalisée" fill={colors.emerald} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart label="Aucune charge de tâche disponible." />
          )}
        </HrChartCard>
        <HrChartCard
          title="Tâches du chemin critique"
          description="Volume de tâches sans marge totale par projet, à sécuriser en priorité dans le planning."
          exportConfig={{
            type: "bar",
            data: criticalRows,
            nameKey: "name",
            series: [{ key: "value", label: "Tâches critiques", color: colors.amber }],
          }}
        >
          {criticalRows.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={criticalRows} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={120} />
                <Tooltip />
                <Legend />
                <Bar dataKey="value" name="Tâches critiques" fill={colors.amber} radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart label="Aucune tâche identifiée sur le chemin critique." />
          )}
        </HrChartCard>
        {mode === "timeline" && <HrChartCard title="Répartition des projets par statut" description="Équilibre temporel entre projets ouverts, en cours, bloqués, clos et annulés." exportConfig={{ type: "donut", data: projectStatus, nameKey: "name", series: [{ key: "value", label: "Projets", color: colors.indigo }] }}><DonutChart data={projectStatus} /></HrChartCard>}
        {mode === "timeline" && <HrChartCard title="Démarrages et clôtures par mois" description="Concentration des lancements et fins de projet pour anticiper les périodes d’arbitrage." exportConfig={{ type: "bar", data: startsEnds, nameKey: "name", series: [{ key: "starts", label: "Démarrages", color: colors.sky }, { key: "ends", label: "Clôtures prévues", color: colors.emerald }] }}>{startsEnds.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={startsEnds}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="starts" name="Démarrages" fill={colors.sky} /><Bar dataKey="ends" name="Clôtures prévues" fill={colors.emerald} /></BarChart></ResponsiveContainer> : <EmptyChart label="Aucune date projet disponible." />}</HrChartCard>}
      </ChartGrid>
    </AnalysisSection>
  );
}

export default function ProjectAnalyticsPanel({ orgId,mode,view,unavailable,data,projectActions }: ProjectAnalyticsPanelProps) {
  const english = useP6SelectorLanguage() === 'EN';
  const deliverySources=useDeliveryMetricSources(orgId,data.deliverables??[],!view&&(mode==='portfolio'||mode==='performance'));
  const deliveryProps={deliveryContext:{asOf:new Date().toISOString().slice(0,10),sources:deliverySources.isError?[]:deliverySources.data?.sources??[]},deliveryLoading:deliverySources.isFetching&&!deliverySources.data,deliveryError:deliverySources.isError};
  const selectedProjectId=data.projects?.length===1?String(data.projects[0].id):null;
  const resources=useQuery<{workload:ResourceAnalytics|null;workloadWarning?:string|null}>({queryKey:['project-staffing',orgId,selectedProjectId],enabled:Boolean(selectedProjectId)&&(!view||view==='capacity')&&(mode==='portfolio'||mode==='performance'),retry:false,queryFn:async({signal})=>{const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(selectedProjectId!)}/staffing`,{signal,cache:'no-store'});if(!response.ok)throw Error('Projection Ressources indisponible');return response.json();}});
  const normalized = useMemo<ProjectAnalyticsData>(
    () => ({
      projects: data.projects || [],
      tasks: data.tasks || [],
      actions: data.actions || [],
      health: data.health || [],
      deliverables: data.deliverables || [],
      risks: data.risks || [],
      nonconformities: data.nonconformities || [],
      financials: data.financials || [],
      satisfaction: data.satisfaction || [],
      assignments: data.assignments || [],
      employees: data.employees || [],
      milestones: data.milestones || [],
      resourceProjection: resources.data?.workload??null,
      resourceSource: projectResourceSourceState({selected:!!selectedProjectId,loading:resources.isPending&&!resources.isError,failed:resources.isError,warning:resources.data?.workloadWarning,available:!!resources.data?.workload?.workloadChart},english),
    }),
    [data,resources.data,resources.isPending,resources.isError,selectedProjectId],
  );

  if (view === "costCurve") {
    const projects = normalized.projects ?? [];
    const euroProjects = projects.filter(project => project.currency === "EUR");
    return <P6ChartGrid><ProjectCostSCurve orgId={orgId} projectIds={euroProjects.map(project => String(project.id))} excludedProjects={projects.length - euroProjects.length} canExport={projectActions?.canExport === true} /></P6ChartGrid>;
  }
  if (view === "capacity") {
    const allowed=normalized.resourceProjection?.canExportWorkload===true;
    return <P6ExportPolicyProvider value={{allowed,authorize:()=>requestProjectResourceExportAuthority(orgId,selectedProjectId)}}>
      <ProjectResourceWorkloadChart projection={normalized.resourceProjection?.workloadChart} canExport={allowed} source={normalized.resourceSource} />
    </P6ExportPolicyProvider>;
  }
  if (view === "riskMatrix") {
    if (unavailable?.risks) return <HrSectionCard title={english ? "Risk matrix" : "Matrice des risques"}><EmptyChart label={english ? "Risk records are unavailable in this scope." : "Les risques sont indisponibles dans ce périmètre."} /></HrSectionCard>;
    const risks = riskMatrix(normalized.risks ?? []);
    const label = english ? "Risks" : "Risques";
    return <HrChartCard
      title={english ? "4 × 4 risk matrix" : "Matrice des risques 4 × 4"}
      description={english ? "Probability and revenue impact, each rated from 1 to 4." : "Positionnement selon probabilité (1 à 4) et impact chiffre d’affaires (1 à 4)."}
      width="full" canExport={projectActions?.canExport === true}
      exportConfig={{type:"matrix",data:risks,nameKey:"name",series:[{key:"count",label,color:colors.rose}]}}
    >
      <div className="h-full overflow-auto"><ProjectRiskMatrixGrid risks={risks} compact /></div>
    </HrChartCard>;
  }
  if (mode === "portfolio") return <div className="space-y-5"><PortfolioAnalytics data={normalized} /><PerformanceAnalytics data={normalized} showMetrics={false} {...deliveryProps}/><ProjectHealthTable projects={normalized.projects || []} {...projectActions} /></div>;
  if (mode === "actions") return <ActionsAnalytics data={normalized} />;
  if (mode === "performance") return <AnalysisSection count={(normalized.projects || []).length} description="Pilotage intégré valeur acquise, livrables, risques, capacité, rentabilité, satisfaction et performance ESN."><PerformanceAnalytics data={normalized} {...deliveryProps}/></AnalysisSection>;
  return <PlanningAnalytics mode={mode} data={normalized} />;
}
