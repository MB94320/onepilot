"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { financePeriodSourceHref } from "@/lib/business/financePeriods";
import { periodCostCurve, type ProjectPeriod } from "@/lib/business/projectCostCurve";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer } from "recharts";
import { p6ChartColors, p6ChartGrid, p6ChartMargins } from "@/lib/p6-ui/chartStyle";
import { P6ChartXAxis, P6ChartYAxis, P6ChartTooltip } from "@/components/p6/P6ChartFormatting";
import { useP6Tenant } from "@/components/p6/P6TenantContext";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { P6Accordion, P6EmptyState, P6Loading, P6SectionCard } from "@/components/p6/P6Primitives";
import { ProjectChartPanel } from "./ProjectChartPanel";

export default function ProjectCostSCurve({
  orgId,
  projectIds,
  excludedProjects,
  canExport,
}: {
  orgId: string;
  projectIds: readonly string[];
  excludedProjects: number;
  canExport: boolean;
}) {
  const tenant = useP6Tenant();
  const activeTenant = tenant.active;
  const contextPending = tenant.loading || tenant.switching;
  const contextMatches = !contextPending && !tenant.error && activeTenant && (activeTenant.id === orgId || activeTenant.slug === orgId);
  const tenantId = contextMatches ? activeTenant.id : undefined;
  const locale = useP6SelectorLanguage() === "EN" ? "en" : "fr";
  const t = (fr: string, en: string) => locale === "en" ? en : fr;
  const title = t("Courbe en S des coûts", "Cost S-curve");
  const description = t(
    "Cumul en EUR des périodes Finance du périmètre filtré. Le réel couvre les périodes déjà commencées.",
    "Cumulative EUR amounts from Finance periods in the filtered scope. Actuals cover periods that have already started.",
  );
  const ids = [...new Set(projectIds)].sort();
  const canRead = Boolean(tenantId) && tenant.allowedModules.includes("projects") && tenant.allowedModules.includes("finance");
  const query = useQuery({
    queryKey: ["p6-project-cost-curve", tenantId, ids],
    enabled: canRead && ids.length > 0,
    queryFn: async ({ signal }) => {
      const { data, error, count } = await createClient().from("project_financial_periods")
        .select("id,project_id,period_start,period_end,planned_value,actual_cost,forecast_cost_amount", { count: "exact" })
        .eq("organization_id", tenantId!)
        .in("project_id", ids)
        .is("archived_at", null)
        .order("period_start")
        .order("project_id")
        .limit(501)
        .abortSignal(signal);
      if (error) throw new Error("PROJECT_PERIOD_READ_FAILED");
      if (count !== null && count > 500) throw new Error("PROJECT_PERIOD_SCOPE_LIMIT");
      if (count === null || count !== (data?.length ?? 0)) throw new Error("PROJECT_PERIOD_READ_INCOMPLETE");
      const periods = (data ?? []) as (ProjectPeriod & { id: string })[];
      return { points: periodCostCurve(periods), sourcePeriods: ids.length === 1 ? periods : [] };
    },
  });
  const note = excludedProjects > 0 && (
    <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
      {t(
        `Projets hors courbe EUR (autre devise ou devise non renseignée) : ${excludedProjects}.`,
        `Projects outside the EUR curve (different or unspecified currency): ${excludedProjects}.`,
      )}
    </p>
  );
  if (contextPending) return <P6SectionCard title={title} description={description}>
    <P6Loading label={t("Vérification du périmètre…", "Checking the organization scope…")} rows={2} />
  </P6SectionCard>;
  if (!canRead || !ids.length || query.isPending || query.isError || !query.data?.points.length) {
    const emptyTitle = !contextMatches ? t("Périmètre d’organisation indisponible", "Organization scope unavailable")
      : !canRead ? t("Accès Finance requis", "Finance access required")
      : !ids.length ? t("Aucun projet en EUR", "No EUR project")
      : query.isError ? t("Courbe indisponible", "Chart unavailable")
      : t("Aucune période financière visible", "No visible Finance periods");
    const emptyDescription = query.error?.message === "PROJECT_PERIOD_SCOPE_LIMIT"
      ? t("Sélectionnez moins de projets pour lire la courbe complète.", "Select fewer projects to read the full curve.")
      : query.error?.message === "PROJECT_PERIOD_READ_INCOMPLETE"
        ? t("La lecture des périodes est incomplète.", "The Finance period read is incomplete.")
        : undefined;
    return <P6SectionCard title={title} description={description}>
      {note}
      {canRead && ids.length > 0 && query.isPending
        ? <P6Loading label={t("Chargement des périodes financières…", "Loading Finance periods…")} rows={2} />
        : <P6EmptyState title={emptyTitle} description={emptyDescription} />}
    </P6SectionCard>;
  }
  const monthFormatter = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", { month: "short", year: "numeric", timeZone: "UTC" });
  const compactAmounts = new Intl.NumberFormat(locale === "en" ? "en-GB" : "fr-FR", { notation: "compact", maximumFractionDigits: 1 });
  const data = query.data.points.map(point => ({
    ...point,
    month: monthFormatter.format(new Date(`${point.month}-01T00:00:00Z`)),
  }));
  const sourceLinks = query.data.sourcePeriods.flatMap(period => {
    const href = financePeriodSourceHref(orgId, "marges", period.project_id, period.id, period.period_start);
    return href ? [{ href, id: period.id, month: monthFormatter.format(new Date(`${period.period_start}T00:00:00Z`)) }] : [];
  });
  const series = [
    { key: "planned", label: t("Planifié", "Planned"), color: p6ChartColors.indigo },
    { key: "actual", label: t("Réel", "Actual"), color: p6ChartColors.emerald },
    { key: "forecast", label: t("Prévisionnel", "Forecast"), color: p6ChartColors.amber },
  ];
  return <div className="space-y-3">
    {note}
    <ProjectChartPanel title={title} description={description} canExport={canExport} exportConfig={{
      type: "line", data, nameKey: "month", unit: " €",
      columnLabels: { month: t("Mois", "Month") },
      series,
    }}>
      <ResponsiveContainer width="100%" height="100%" minWidth={1}>
        <LineChart data={data} margin={p6ChartMargins}>
          <CartesianGrid {...p6ChartGrid} />
          <P6ChartXAxis dataKey="month" />
          <P6ChartYAxis width={64} domain={[0, "auto"]} tickFormatter={value => compactAmounts.format(value) + " €"} />
          <P6ChartTooltip />
          <Legend verticalAlign="top" />
          {series.map(({ key, label, color }) => (
            <Line key={key} type="linear" dataKey={key} name={label} stroke={color}
              strokeDasharray={key === "forecast" ? "5 3" : undefined} strokeWidth={2} connectNulls={false} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </ProjectChartPanel>
    {sourceLinks.length > 0 && <P6Accordion title={t("Périodes sources dans Finance", "Source periods in Finance")}>
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        {sourceLinks.map(source => <li key={source.id}>
          <Link href={source.href} prefetch={false} className="text-indigo-700 underline underline-offset-4 dark:text-indigo-300">
            {t(`Valorisation · ${source.month}`, `Valuation · ${source.month}`)}
          </Link>
        </li>)}
      </ul>
    </P6Accordion>}
  </div>;
}
