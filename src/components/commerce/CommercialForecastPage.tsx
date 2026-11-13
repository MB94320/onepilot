"use client";

import { useMemo } from "react";
import Link from "next/link";
import { BellRing, CalendarClock, Target, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer } from "recharts";
import { goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { P6ChartGrid } from "@/components/p6/P6ChartGrid";
import { P6ChartTooltip, P6ChartXAxis, P6ChartYAxis } from "@/components/p6/P6ChartFormatting";
import { P6DataTable } from "@/components/p6/P6DataTable";
import { P6BusinessAlert } from "@/components/p6/P6BusinessAlert";
import { P6OpportunityStageBadge } from "@/components/p6/P6BusinessBadge";
import { P6WorkflowSelector } from "@/components/p6/P6LocalSectionSelect";
import {
  P6Button,
  P6CoverageNotice,
  P6EmptyState,
  P6EntityCard,
  P6FilterBar,
  P6KpiCard,
  P6KpiGrid,
  P6PageHeader,
  P6PageShell,
  P6PropertyGrid,
} from "@/components/p6/P6Primitives";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { useWorkspaceQuery } from "@/components/p6/useWorkspaceQuery";
import { ProjectChartPanel } from "@/components/projects/ProjectChartPanel";
import PageHelp from "@/components/ui/PageHelp";
import { commercialForecast, type ForecastOpportunity } from "@/lib/business/commercialForecast";
import { commercialStageKey, commercialStageLabel, type CommercialOrganizationMetric } from "@/lib/business/commerceMetrics";
import { p6ChartGrid, p6ChartMargins, p6ChartMotion, p6ChartSeries } from "@/lib/p6-ui/chartStyle";
import { p6CommerceAnalysisStage } from "@/lib/p6-ui/commerceAnalysisCopy";
import { formatP6Currency, formatP6Date, formatP6Month, formatP6Number, formatP6Percent } from "@/lib/p6-ui/formatters";
import { commerceForecastOpportunityHref } from "@/lib/business/commerceContinuity";
import { commerceAlertIssue, commerceAlertRows } from "./commerceAlertScope";
import { getCommercialForecastCopy } from "./commercialForecastCopy";

const forecastContext = { view: "summary", forecastSearch: "", forecastIssue: "" };
const forecastSections = ["summary", "analysis", "alerts"] as const;

export function CommercialForecastUnavailable({ reason, orgId }: { reason: "denied" | "tenant" | "source"; orgId: string }) {
  const copy = getCommercialForecastCopy(useP6SelectorLanguage());
  const title = reason === "denied" ? copy.accessDenied : reason === "tenant" ? copy.organizationUnavailable : copy.sourceUnavailable;
  const description = reason === "denied" ? copy.accessDeniedDetail : reason === "tenant" ? copy.organizationUnavailableDetail : copy.sourceUnavailableDetail;
  return (
    <P6PageShell composition={{ header: <P6PageHeader title={copy.title} description={copy.description} /> }}>
      <div role="alert">
        <P6EmptyState title={title} description={description} action={
          <Link className="font-medium text-indigo-700 underline dark:text-indigo-300" href={`/${encodeURIComponent(orgId)}/dashboard`}>{copy.home}</Link>
        } />
      </div>
    </P6PageShell>
  );
}

export default function CommercialForecastPage({ orgId, opportunities, organizations, truncated, legacy, canExport }: {
  orgId: string;
  opportunities: ForecastOpportunity[];
  organizations: CommercialOrganizationMetric[];
  truncated: boolean;
  legacy: boolean;
  canExport: boolean;
}) {
  const language = useP6SelectorLanguage();
  const copy = getCommercialForecastCopy(language);
  const locale = language === "EN" ? "en" : "fr";
  const [context, updateContext] = useWorkspaceQuery(forecastContext);
  const section = forecastSections.find((candidate) => candidate === context.view) ?? "summary";
  const organizationNames = useMemo(() => new Map(organizations.map((row) => [row.id, row.legal_name])), [organizations]);
  const search = context.forecastSearch.trim().toLocaleLowerCase(locale);
  const visible = useMemo(() => search ? opportunities.filter((row) =>
    [row.code, row.title, row.third_party_id ? organizationNames.get(row.third_party_id) : undefined]
      .some((field) => field?.toLocaleLowerCase(locale).includes(search)),
  ) : opportunities, [locale, opportunities, organizationNames, search]);
  const all = useMemo(() => commercialForecast(opportunities, organizations), [opportunities, organizations]);
  const model = useMemo(() => visible === opportunities ? all : commercialForecast(visible, organizations), [all, opportunities, organizations, visible]);
  const { metrics, forecast } = model;
  const stageLabel = (value: string) => p6CommerceAnalysisStage(commercialStageLabel(value), language);
  const euro = (value: number | null) => formatP6Currency(value, { locale, fallback: copy.unknown });
  const day = (value: string | null) => formatP6Date(value, { locale, fallback: copy.unknown });
  const percent = (value: number | null) => formatP6Percent(value, { locale, precision: 1, fallback: copy.unknown });
  const number = (value: number) => formatP6Number(value, { locale });
  const monthLabel = (value: string) => formatP6Month(`${value}-01`, { locale, fallback: copy.unknown });
  const excluded = visible.filter((row) => (row.currency ?? "EUR") !== "EUR").length;
  const rows = model.rows.map((row) => ({
    ...row,
    organization: row.third_party_id ? organizationNames.get(row.third_party_id) ?? copy.organizationUnavailable : copy.unlinked,
    stageKey: commercialStageKey(row.stage),
  }));
  const issue = commerceAlertIssue(context.forecastIssue);
  const registerRows = issue ? commerceAlertRows(rows, organizationNames, issue) : rows;
  const alerts = [
    { key: "missingDate", title: copy.dateAlert, count: metrics.alerts.missingDate },
    { key: "missingProbability", title: copy.probabilityAlert, count: metrics.alerts.missingProbability },
    { key: "missingRevenue", title: copy.amountAlert, count: metrics.alerts.missingRevenue },
    { key: "missingClient", title: copy.organizationAlert, count: metrics.alerts.missingClient },
  ] as const;
  const opportunityHref = (id: string) => commerceForecastOpportunityHref(orgId, id, context.forecastSearch, issue);
  const incomplete = truncated || legacy;
  const stageOptions = [...new Set(registerRows.map((row) => row.stageKey))].map((value) => ({ value, label: stageLabel(value) }));
  const series = [
    { key: "gross", label: copy.gross, color: p6ChartSeries.primary },
    { key: "weighted", label: copy.weighted, color: p6ChartSeries.secondary },
  ];
  const hasMonthlyValues = forecast.some((row) => row.gross !== null || row.weighted !== null);
  const chartRows = forecast.map((row) => ({ ...row, month: monthLabel(row.month) }));
  const registerHref = `/${encodeURIComponent(orgId)}/commerce/workflow`;

  return (
    <P6PageShell composition={{
      header: <P6PageHeader title={copy.title} description={copy.description} helpAction={<PageHelp title={copy.title} content={copy.help} />}
        actions={<Link href={registerHref} className={goldenSecondaryButtonClassName}>{copy.openRegister}</Link>} />,
      kpis: <P6KpiGrid>
        <P6KpiCard icon={Target} label={copy.pipeline} value={euro(model.pipeline)} description={`${number(metrics.openCount)} ${copy.openCount}`} accent="indigo" />
        <P6KpiCard icon={TrendingUp} label={copy.weightedForecast} value={euro(model.weighted)} description={copy.weightedCalculation} tone="info" />
        <P6KpiCard icon={CalendarClock} label={copy.missingDates} value={number(metrics.alerts.missingDate)} description={copy.missingDatesDetail} tone={metrics.alerts.missingDate ? "warning" : "success"} />
        <P6KpiCard icon={BellRing} label={copy.missingProbabilities} value={number(metrics.alerts.missingProbability)} description={copy.missingProbabilitiesDetail} tone={metrics.alerts.missingProbability ? "warning" : "success"} />
      </P6KpiGrid>,
      scope: <P6FilterBar title={copy.scope} subtitle={copy.scopeDetail} search={context.forecastSearch}
        onSearch={(forecastSearch) => updateContext({ forecastSearch })} resultCount={rows.length}
        totalCount={all.rows.length} active={Boolean(search)} onReset={() => updateContext({ forecastSearch: "" })} />,
      selector: <P6WorkflowSelector description={copy.title} value={section} onChange={(view) => updateContext({ view })}
        items={[{ key: "summary", label: copy.summary }, { key: "analysis", label: copy.analysis }, { key: "alerts", label: copy.alerts }]} />,
    }}>
      <div data-p6-chart-theme data-p6-business-surface="commercial-forecast" className="space-y-4">
        <p className="text-xs text-slate-600 dark:text-slate-300">{copy.sources} {number(excluded)} {copy.excluded}</p>
        {legacy && <p role="status" className="text-xs text-slate-600 dark:text-slate-300">{copy.legacy}</p>}
        {(truncated || model.hasMissingAmounts) && <P6CoverageNotice title={copy.coverage} tone="warning">
          {truncated && <p>{copy.partialSource}</p>}
          {model.hasMissingAmounts && <p>{copy.partialMeasures}</p>}
        </P6CoverageNotice>}

        {section === "summary" && <P6DataTable contextKey="commercial-forecast" label={alerts.find(alert => alert.key === issue)?.title ?? copy.openOpportunities} rows={registerRows}
          toolbarActions={issue ? <P6Button onClick={() => updateContext({ forecastIssue: "" })}>{copy.clearIssue}</P6Button> : undefined}
          canExport={canExport} canCopy={canExport} exportConfig={{ fileName: copy.exportName }}
          emptyTitle={issue ? copy.noIssueRows : search ? copy.noMatches : copy.noOpportunities}
          emptyDescription={issue ? incomplete ? copy.partialSource : copy.noIssueRowsDetail : search ? copy.noMatchesDetail : copy.noOpportunitiesDetail}
          renderCard={(row) => {
            const href = opportunityHref(row.id);
            return <P6EntityCard title={row.title} reference={row.code} description={row.organization}
              actions={href ? <Link href={href} className={goldenSecondaryButtonClassName} prefetch={false}>{copy.openOpportunity}</Link> : undefined}
            badges={<P6OpportunityStageBadge stage={row.stageKey} label={stageLabel(row.stageKey)} />}>
            <P6PropertyGrid columns={2} items={[
              { label: copy.amount, value: euro(row.amount) },
              { label: copy.weighted, value: euro(row.weighted) },
              { label: copy.probability, value: percent(row.probability_percent) },
              { label: copy.targetDate, value: day(row.target_date) },
            ]} />
          </P6EntityCard>;}}
          columns={[
            { key: "code", label: copy.reference, value: (row) => row.code, filter: { kind: "text" } },
            { key: "title", label: copy.opportunity, value: (row) => row.title, filter: { kind: "text" }, render: (row) => {
              const href = opportunityHref(row.id);
              return href ? <Link href={href} className="font-medium text-indigo-700 hover:underline dark:text-indigo-300" prefetch={false}>{row.title}</Link> : row.title;
            } },
            { key: "organization", label: copy.organization, value: (row) => row.organization, filter: { kind: "organization" } },
            { key: "stage", label: copy.stage, value: (row) => row.stageKey, displayValue: (row) => stageLabel(row.stageKey), render: (row) => <P6OpportunityStageBadge stage={row.stageKey} label={stageLabel(row.stageKey)} />, filter: { kind: "status", options: stageOptions } },
            { key: "target_date", label: copy.targetDate, value: (row) => row.target_date, render: (row) => day(row.target_date), filter: { kind: "date" } },
            { key: "amount", label: copy.amount, value: (row) => row.amount, render: (row) => euro(row.amount), filter: { kind: "number" } },
            { key: "probability", label: copy.probability, value: (row) => row.probability_percent, render: (row) => percent(row.probability_percent), filter: { kind: "number" } },
            { key: "weighted", label: copy.weighted, value: (row) => row.weighted, render: (row) => euro(row.weighted), filter: { kind: "number" } },
          ]} />}

        {section === "analysis" && <P6ChartGrid>
          {hasMonthlyValues
            ? <ProjectChartPanel title={copy.chart} description={copy.chartDetail} canExport={canExport} canCopy={canExport}
                exportConfig={{ type: "bar", data: chartRows, nameKey: "month", series, unit: "€", columnLabels: { month: copy.month } }}>
                <ResponsiveContainer width="100%" height="100%" minWidth={1}>
                  <BarChart margin={p6ChartMargins} data={chartRows}>
                    <CartesianGrid {...p6ChartGrid} />
                    <P6ChartXAxis dataKey="month" />
                    <P6ChartYAxis width={86} />
                    <P6ChartTooltip />
                    <Legend />
                    {series.map(({ key, label, color }) => <Bar key={key} {...p6ChartMotion} dataKey={key} name={label} fill={color} />)}
                  </BarChart>
                </ResponsiveContainer>
              </ProjectChartPanel>
            : <P6EmptyState title={copy.noMonthly} description={copy.noMonthlyDetail} />}
        </P6ChartGrid>}

        {section === "alerts" && <div className="grid gap-4 xl:grid-cols-2">{alerts.map(({ key, title, count }) =>
          <P6BusinessAlert key={key} title={title} tone={count ? "warning" : incomplete ? "info" : "resolved"}
            observed={count ? (truncated ? copy.reportedIssueCount(number(count)) : copy.issueCount(number(count))) : incomplete ? copy.partialSource : copy.noIssueRows}
            source={copy.sources}
            recommendation={count ? copy.correctIssue : undefined}
            action={count ? <P6Button onClick={() => updateContext({ view: "summary", forecastIssue: key })}>{copy.showAffected}</P6Button> : undefined} />
        )}</div>}
      </div>
    </P6PageShell>
  );
}
