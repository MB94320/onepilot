"use client";
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {getP6AnalyticsCopy} from "@/lib/p6-ui/analyticsCopy";
import { type ComponentProps, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer as RechartsResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ProjectChartPanel, type ProjectChartExportConfig } from "@/components/projects/ProjectChartPanel";
import { ProjectRiskMatrixGrid } from "@/components/projects/ProjectRiskMatrix";
import type { GoldenProject, GoldenRisk } from "@/lib/projects/goldenModel";
import {p6ChartStatusPresentation} from '@/lib/p6-ui/chartPresentation';
import { P6EmptyState } from "@/components/p6/P6Primitives";
import { p6ChartAxis, p6ChartColors, p6ChartGrid, p6ChartMetrics, p6ChartMotion, p6ChartTooltip } from "@/lib/p6-ui/chartStyle";
import { formatP6Currency, formatP6Date, formatP6Month, formatP6Number, formatP6Percent } from "@/lib/p6-ui/formatters";
import type { loadGoldenProjects } from "@/lib/projects/loadGoldenProjects";
import {riskScore} from '@/lib/business/taxonomies';

const projectStatusEnglish = new Map([
  ["draft", "Draft"], ["planned", "Planned"], ["open", "Open"], ["active", "Active"],
  ["in_progress", "In progress"], ["in_review", "In review"], ["pending", "Pending"],
  ["on_hold", "On hold"], ["blocked", "Blocked"], ["suspended", "Suspended"],
  ["completed", "Completed"], ["done", "Completed"], ["closed", "Closed"],
  ["cancelled", "Cancelled"], ["archived", "Archived"],
]);
const palette = [p6ChartColors.indigo, p6ChartColors.emerald, p6ChartColors.amber, p6ChartColors.rose, p6ChartColors.sky, p6ChartColors.slate];
function ResponsiveContainer(props: ComponentProps<typeof RechartsResponsiveContainer>) {
  return <RechartsResponsiveContainer minWidth={1} minHeight={1} initialDimension={{ width: 640, height: 256 }} {...props} />;
}
export function GoldenEmpty({ children }: { children: ReactNode }) { return <P6EmptyState title={children} />; }
function ChartBlock({ title, subtitle, exportConfig, children, width, canExport }: { title: string; subtitle: string; exportConfig: ProjectChartExportConfig; children: ReactNode; width?:ComponentProps<typeof ProjectChartPanel>["width"]; canExport: boolean }) {
  return <ProjectChartPanel title={title} description={subtitle} exportConfig={exportConfig} width={width} canCopy={canExport} canExport={canExport}>{children}</ProjectChartPanel>;
}
export function GoldenProjectCharts({ projects, risks, financials, canExport }: { projects: GoldenProject[]; risks: GoldenRisk[]; financials: Awaited<ReturnType<typeof loadGoldenProjects>>["financials"]; canExport: boolean }) {
  const language = useP6SelectorLanguage();
  const locale = language === "EN" ? "en" : "fr";
  const t = (fr: string, en: string) => locale === "en" ? en : fr;
  const copy = getP6AnalyticsCopy(language);
  const ids = new Set(projects.map((row) => row.id));
  const currency = new Set(projects.map((row) => row.currency)).size === 1 ? projects[0].currency : null;
  const finance = financials.filter((row) => row.project_id && ids.has(row.project_id));
  const periods = [...new Set(finance.map((row) => row.period_start).filter((value): value is string => Boolean(value)))].sort();
  const financialSeries = periods.map((period) => {
    const rows = finance.filter((row) => row.period_start === period);
    const sum = (field: "pv" | "ev" | "ac") => rows.every((row) => typeof row[field] === "number" && Number.isFinite(row[field]))
      ? rows.reduce((total, row) => total + (row[field] as number), 0) : null;
    return { period, planifié: sum("pv"), acquis: sum("ev"), réel: sum("ac") };
  });
  const dateSeries = [...new Set(projects.map((row) => row.start_date?.slice(0, 7)).filter((value): value is string => Boolean(value)))].sort().map((period) => ({ period, démarrages: projects.filter((row) => row.start_date?.startsWith(period)).length }));
  const statusSeries = [...new Set(projects.map((row) => row.status))].map((status) => {
    const presentation = p6ChartStatusPresentation(status);
    const statusEnglish = projectStatusEnglish.get(status?.toLowerCase() ?? "");
    const name = locale === "en" ? statusEnglish ?? (status ? "Unmapped status" : copy.missing) : presentation.label;
    return {name, color: presentation.color, value: projects.filter(row => row.status === status).length};
  });
  const progressSeries = projects.slice(0, 12).map((row) => ({ name: row.code, avancement: row.progress_percent }));
  const riskRows = risks.filter((row) => ids.has(row.project_id) && !row.archived_at && !row.closed_at && !["closed", "completed", "cancelled","accepted"].includes(row.status));
  const financialExport = financialSeries.map((row) => ({ ...row, period: formatP6Date(row.period, { locale }) }));
  const startExport = dateSeries.map((row) => ({ ...row, period: formatP6Month(row.period, { locale }) }));
  return <P6ChartGrid>
    <ChartBlock canExport={canExport} title={t("Avancement déclaré", "Reported progress")} subtitle={t("12 premiers projets du périmètre · histogramme en %.", "First 12 projects in scope · percentage bar chart.")} exportConfig={{ type: "bar", data: progressSeries, nameKey: "name", series: [{ key: "avancement", label: t("Avancement", "Progress"), color: palette[0] }], unit: " %" }}>{progressSeries.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={progressSeries}><CartesianGrid {...p6ChartGrid} /><XAxis {...p6ChartAxis} dataKey="name" /><YAxis {...p6ChartAxis} domain={[0, 100]} tickFormatter={value => formatP6Percent(value, { locale })} /><Tooltip {...p6ChartTooltip} formatter={(value, name) => [formatP6Percent(typeof value === "number" ? value : null, {precision: 1, locale}), name]} /><Legend /><Bar {...p6ChartMotion} name={t("Avancement", "Progress")} dataKey="avancement" fill={palette[0]} radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer> : <GoldenEmpty>{t("Aucun avancement disponible.", "No progress data available.")}</GoldenEmpty>}</ChartBlock>
    <ChartBlock canExport={canExport} title={financialSeries.length && currency ? t("Valeur acquise", "Earned value") : t("Démarrages planifiés", "Planned starts")} subtitle={financialSeries.length && currency ? t(`Planifié / acquis / réel · ${currency} · périodes enregistrées`, `Planned / earned / actual · ${currency} · recorded periods`) : t("Nombre de projets par mois de début planifié.", "Project count by planned start month.")} exportConfig={financialSeries.length && currency ? { type: "line", data: financialExport, nameKey: "period", series: [{ key: "planifié", label: t("Planifié", "Planned"), color: p6ChartMetrics.planned }, { key: "acquis", label: t("Acquis", "Earned"), color: palette[1] }, { key: "réel", label: t("Réel", "Actual"), color: p6ChartMetrics.actual }], unit: ` ${currency}` } : { type: "line", data: startExport, nameKey: "period", series: [{ key: "démarrages", label: t("Démarrages", "Starts"), color: palette[0] }] }}>{financialSeries.length && currency ? <ResponsiveContainer width="100%" height="100%"><LineChart data={financialSeries}><CartesianGrid {...p6ChartGrid} /><XAxis {...p6ChartAxis} dataKey="period" tickFormatter={value => formatP6Date(value, { locale })} /><YAxis {...p6ChartAxis} width={96} tickFormatter={value => formatP6Currency(value, {currency, locale})} /><Tooltip {...p6ChartTooltip} labelFormatter={label => formatP6Date(String(label), { locale })} formatter={(value, name) => [formatP6Currency(typeof value === "number" ? value : null, {currency, locale}), name]} /><Legend /><Line {...p6ChartMotion} dataKey="planifié" name={t("Planifié", "Planned")} stroke={p6ChartMetrics.planned} strokeWidth={3} /><Line {...p6ChartMotion} dataKey="acquis" name={t("Acquis", "Earned")} stroke={palette[1]} strokeWidth={3} /><Line {...p6ChartMotion} dataKey="réel" name={t("Réel", "Actual")} stroke={p6ChartMetrics.actual} strokeWidth={3} /></LineChart></ResponsiveContainer> : dateSeries.length ? <ResponsiveContainer width="100%" height="100%"><LineChart data={dateSeries}><CartesianGrid {...p6ChartGrid} /><XAxis {...p6ChartAxis} dataKey="period" tickFormatter={value => formatP6Month(value, { locale })} /><YAxis {...p6ChartAxis} allowDecimals={false} tickFormatter={value => formatP6Number(value, { locale })} /><Tooltip {...p6ChartTooltip} labelFormatter={label => formatP6Month(String(label), { locale })} formatter={(value, name) => [formatP6Number(typeof value === "number" ? value : null, { locale }), name]} /><Legend /><Line {...p6ChartMotion} dataKey="démarrages" name={t("Démarrages", "Starts")} stroke={palette[0]} strokeWidth={3} /></LineChart></ResponsiveContainer> : <GoldenEmpty>{t("Aucune période financière ni date de début renseignée.", "No financial period or start date recorded.")}</GoldenEmpty>}</ChartBlock>
    <ChartBlock canExport={canExport} title={t("Répartition des statuts", "Projects by status")} subtitle={t("Nombre de projets par statut.", "Project count by status.")} exportConfig={{ type: "donut", data: statusSeries, nameKey: "name", series: [{ key: "value", label: t("Projets", "Projects"), color: palette[0] }] }}>{statusSeries.length ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie {...p6ChartMotion} data={statusSeries} dataKey="value" nameKey="name" innerRadius="38%" outerRadius="72%">{statusSeries.map((item, index) => <Cell key={item.name} fill={palette[index % palette.length]} />)}</Pie><Tooltip {...p6ChartTooltip} formatter={(value, name) => [formatP6Number(typeof value === "number" ? value : null, { locale }), name]} /><Legend verticalAlign="bottom" /></PieChart></ResponsiveContainer> : <GoldenEmpty>{t("Aucun projet à répartir.", "No projects to group.")}</GoldenEmpty>}</ChartBlock>
    <ChartBlock canExport={canExport} width="full" title={t("Matrice des risques 4 × 4", "4 × 4 risk matrix")} subtitle={t("Risques ouverts · probabilité × impact.", "Open risks · probability × impact.")} exportConfig={{ type: "matrix", data: riskRows.map((row) => ({ name: row.code || row.title || t("Risque", "Risk"), score: riskScore(row.probability,row.impact) ?? copy.missing })), nameKey: "name", series: [{ key: "score", label: t("Criticité", "Risk score"), color: palette[3] }] }}>{riskRows.length ? <div className="h-full overflow-auto"><ProjectRiskMatrixGrid risks={riskRows} compact /></div> : <GoldenEmpty>{t("Aucun risque ouvert évalué sur la matrice 4 × 4.", "No assessed open risks on the 4 × 4 matrix.")}</GoldenEmpty>}</ChartBlock>
  </P6ChartGrid>;
}
