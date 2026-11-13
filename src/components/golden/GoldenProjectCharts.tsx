"use client";
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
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

const palette = [p6ChartColors.indigo, p6ChartColors.emerald, p6ChartColors.amber, p6ChartColors.rose, p6ChartColors.sky, p6ChartColors.slate];
function ResponsiveContainer(props: ComponentProps<typeof RechartsResponsiveContainer>) {
  return <RechartsResponsiveContainer minWidth={1} minHeight={1} initialDimension={{ width: 640, height: 256 }} {...props} />;
}
export function GoldenEmpty({ children }: { children: ReactNode }) { return <P6EmptyState title={children} />; }
function ChartBlock({ title, subtitle, exportConfig, children, width }: { title: string; subtitle: string; exportConfig: ProjectChartExportConfig; children: ReactNode; width?:ComponentProps<typeof ProjectChartPanel>["width"] }) {
  return <ProjectChartPanel title={title} description={subtitle} exportConfig={exportConfig} width={width}>{children}</ProjectChartPanel>;
}
export function GoldenProjectCharts({ projects, risks, financials }: { projects: GoldenProject[]; risks: GoldenRisk[]; financials: Awaited<ReturnType<typeof loadGoldenProjects>>["financials"] }) {
  const ids = new Set(projects.map((row) => row.id));
  const currency = new Set(projects.map((row) => row.currency)).size === 1 ? projects[0].currency : null;
  const finance = financials.filter((row) => row.project_id && ids.has(row.project_id));
  const periods = [...new Set(finance.map((row) => row.period_start).filter((value): value is string => Boolean(value)))].sort();
  const financialSeries = periods.map((period) => {
    const rows = finance.filter((row) => row.period_start === period);
    const sum = (field: "pv" | "ev" | "ac") => rows.some((row) => row[field] !== null) ? rows.reduce((total, row) => total + (row[field] ?? 0), 0) : null;
    return { period, planifié: sum("pv"), acquis: sum("ev"), réel: sum("ac") };
  });
  const dateSeries = [...new Set(projects.map((row) => row.start_date?.slice(0, 7)).filter((value): value is string => Boolean(value)))].sort().map((period) => ({ period, démarrages: projects.filter((row) => row.start_date?.startsWith(period)).length }));
  const statusSeries = [...new Set(projects.map((row) => row.status))].map((status) => {const presentation=p6ChartStatusPresentation(status);return {name:presentation.label,color:presentation.color,value:projects.filter(row=>row.status===status).length};});
  const progressSeries = projects.slice(0, 12).map((row) => ({ name: row.code, avancement: row.progress_percent }));
  const riskRows = risks.filter((row) => ids.has(row.project_id) && !row.archived_at && !row.closed_at && !["closed", "completed", "cancelled","accepted"].includes(row.status));
  const financialExport = financialSeries.map((row) => ({ period: row.period, planifié: row.planifié ?? "Non disponible", acquis: row.acquis ?? "Non disponible", réel: row.réel ?? "Non disponible" }));
  return <P6ChartGrid>
    <ChartBlock title="Avancement déclaré" subtitle="12 premiers projets du périmètre · histogramme en %." exportConfig={{ type: "bar", data: progressSeries, nameKey: "name", series: [{ key: "avancement", label: "Avancement", color: palette[0] }], unit: " %" }}>{progressSeries.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={progressSeries}><CartesianGrid {...p6ChartGrid} /><XAxis {...p6ChartAxis} dataKey="name" /><YAxis {...p6ChartAxis} domain={[0, 100]} tickFormatter={value => formatP6Percent(value)} /><Tooltip {...p6ChartTooltip} formatter={(value, name) => [formatP6Percent(typeof value === "number" ? value : null, {precision: 1}), name]} /><Legend /><Bar {...p6ChartMotion} name="Avancement" dataKey="avancement" fill={palette[0]} radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer> : <GoldenEmpty>Aucun avancement disponible.</GoldenEmpty>}</ChartBlock>
    <ChartBlock title={financialSeries.length && currency ? "Valeur acquise" : "Démarrages planifiés"} subtitle={financialSeries.length && currency ? `Planifié / acquis / réel · ${currency} · périodes enregistrées` : "Alternative réelle : nombre de projets par mois de début."} exportConfig={financialSeries.length && currency ? { type: "line", data: financialExport, nameKey: "period", series: [{ key: "planifié", label: "Planifié", color: p6ChartMetrics.planned }, { key: "acquis", label: "Acquis", color: palette[1] }, { key: "réel", label: "Réel", color: p6ChartMetrics.actual }], unit: ` ${currency}` } : { type: "line", data: dateSeries, nameKey: "period", series: [{ key: "démarrages", label: "Démarrages", color: palette[0] }] }}>{financialSeries.length && currency ? <ResponsiveContainer width="100%" height="100%"><LineChart data={financialSeries}><CartesianGrid {...p6ChartGrid} /><XAxis {...p6ChartAxis} dataKey="period" tickFormatter={value => formatP6Date(value)} /><YAxis {...p6ChartAxis} width={96} tickFormatter={value => formatP6Currency(value, {currency: currency ?? "EUR"})} /><Tooltip {...p6ChartTooltip} labelFormatter={label => formatP6Date(String(label))} formatter={(value, name) => [formatP6Currency(typeof value === "number" ? value : null, {currency: currency ?? "EUR"}), name]} /><Legend /><Line {...p6ChartMotion} dataKey="planifié" name="Planifié" stroke={p6ChartMetrics.planned} strokeWidth={3} /><Line {...p6ChartMotion} dataKey="acquis" name="Acquis" stroke={palette[1]} strokeWidth={3} /><Line {...p6ChartMotion} dataKey="réel" name="Réel" stroke={p6ChartMetrics.actual} strokeWidth={3} /></LineChart></ResponsiveContainer> : dateSeries.length ? <ResponsiveContainer width="100%" height="100%"><LineChart data={dateSeries}><CartesianGrid {...p6ChartGrid} /><XAxis {...p6ChartAxis} dataKey="period" tickFormatter={value => formatP6Month(value)} /><YAxis {...p6ChartAxis} allowDecimals={false} tickFormatter={value => formatP6Number(value)} /><Tooltip {...p6ChartTooltip} labelFormatter={label => formatP6Month(String(label))} formatter={(value, name) => [formatP6Number(typeof value === "number" ? value : null), name]} /><Legend /><Line {...p6ChartMotion} dataKey="démarrages" name="Démarrages" stroke={palette[0]} strokeWidth={3} /></LineChart></ResponsiveContainer> : <GoldenEmpty>Aucune période financière ni date de début renseignée.</GoldenEmpty>}</ChartBlock>
    <ChartBlock title="Répartition des statuts" subtitle="Nombre de projets par statut · donut." exportConfig={{ type: "donut", data: statusSeries, nameKey: "name", series: [{ key: "value", label: "Projets", color: palette[0] }] }}>{statusSeries.length ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie {...p6ChartMotion} data={statusSeries} dataKey="value" nameKey="name" innerRadius="38%" outerRadius="72%">{statusSeries.map((item, index) => <Cell key={item.name} fill={palette[index % palette.length]} />)}</Pie><Tooltip {...p6ChartTooltip} formatter={(value, name) => [formatP6Number(typeof value === "number" ? value : null), name]} /><Legend verticalAlign="bottom" /></PieChart></ResponsiveContainer> : <GoldenEmpty>Aucun projet à répartir.</GoldenEmpty>}</ChartBlock>
    <ChartBlock width="full" title="Matrice des risques 4 × 4" subtitle="Implémentation partagée avec Qualité · probabilité × impact des risques ouverts." exportConfig={{ type: "matrix", data: riskRows.map((row) => ({ name: row.code || row.title || "Risque", score: riskScore(row.probability,row.impact) ?? "Non évalué" })), nameKey: "name", series: [{ key: "score", label: "Criticité", color: palette[3] }] }}>{riskRows.length ? <div className="h-full overflow-auto"><ProjectRiskMatrixGrid risks={riskRows} compact /></div> : <GoldenEmpty>Aucun risque ouvert évalué sur la matrice 4 × 4.</GoldenEmpty>}</ChartBlock>
  </P6ChartGrid>;
}
