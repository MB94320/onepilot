'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Clock3, Gauge, Users } from 'lucide-react';
import { goldenSecondaryButtonClassName } from '@/components/golden/GoldenPage';
import { P6DateInput } from '@/components/p6/P6DateInput';
import { P6Button, P6CoverageNotice, P6EmptyState, P6KpiGrid } from '@/components/p6/P6Primitives';
import { useP6SelectorLanguage } from '@/components/p6/p6SelectorLanguage';
import { useWorkspaceQuery } from '@/components/p6/useWorkspaceQuery';
import { resourceDecisionCopy } from '@/lib/hr/resourceDecisionCopy';
import { resourceDecisionPopulation, resourceDecisionStaffingHref, validResourceDecisionPeriod } from '@/lib/hr/resourceDecisionScope';
import { resourcePortfolioMetrics } from '@/lib/hr/resourcePortfolioMetrics';
import { loadResourceDecisionData } from '@/lib/hr/resourceStaffingData';
import { resourceWorkforceForNeed } from '@/lib/hr/resourceWorkforce';
import { formatP6Date, formatP6Percent } from '@/lib/p6-ui/formatters';
import { formatHrCapacityHours } from './HrCapacityCopy';
import { hrInputClassName } from './HrReferenceUi';
import { ResourceKpiCard } from './ResourceKpiCard';

const periodAliases = { from: 'synthesis.from', to: 'synthesis.to' };
const unavailableMeasurement = { capacity: null, assigned: null, actual: null, mobilisable: null, overload: null, eligible: false };

export function ResourceDecisionSummary({ organizationReference, employeeIds }: {
  organizationReference: string;
  employeeIds: readonly string[];
}) {
  const language = useP6SelectorLanguage() === 'EN' ? 'EN' : 'FR';
  const copy = resourceDecisionCopy[language];
  const locale = language === 'EN' ? 'en' : 'fr';
  const defaults = useMemo(() => {
    const now = new Date();
    const from = now.toISOString().slice(0, 8) + '01';
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
    return { from, to: end.toISOString().slice(0, 10) };
  }, []);
  const [period, setPeriod] = useWorkspaceQuery(defaults, periodAliases);
  const valid = validResourceDecisionPeriod(period);
  const query = useQuery({
    queryKey: ['resource-decision-capacity', organizationReference, period.from, period.to],
    queryFn: () => loadResourceDecisionData(organizationReference, { from: period.from, to: period.to }),
    enabled: valid && employeeIds.length > 0,
  });
  const summary = useMemo(() => {
    const source = query.data;
    if (!source || !valid) return null;
    const people = new Map(source.resourcePeople.map(person => [person.id, person]));
    const population = resourceDecisionPopulation(employeeIds, source.employeeOverview);
    const measurements = population.map(({ id, overview }) => {
      const references = people.get(id);
      if (!overview || !references) return unavailableMeasurement;
      const person = { ...references, id, is_active: overview.is_active, employment_status: overview.employment_status };
      return resourceWorkforceForNeed(person, period.from, period.to, source.capacitySources, source.assignments, source.timeEntries) ?? unavailableMeasurement;
    });
    return {
      metrics: resourcePortfolioMetrics(measurements),
      unmeasuredPopulation: population.filter(({ id, overview }) => !overview || !people.has(id)).length,
    };
  }, [employeeIds, period.from, period.to, query.data, valid]);

  const prefix = '/' + encodeURIComponent(organizationReference) + '/rh';
  const capacityHref = resourceDecisionStaffingHref(organizationReference, 'employees', period, employeeIds);
  const alertsHref = resourceDecisionStaffingHref(organizationReference, 'alerts', period, employeeIds);
  const hours = (value: number | null) => formatHrCapacityHours(value, language);
  const metrics = summary?.metrics;
  const unmeasuredPopulation = summary?.unmeasuredPopulation ?? 0;
  const available = unmeasuredPopulation ? null : metrics?.available ?? null;

  return <section className="space-y-3" aria-label={copy.section}>
    <div className="flex flex-wrap items-end justify-between gap-3">
      <h2 className="text-base font-semibold">{copy.title}</h2>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs">{copy.from}<span className="w-40 max-w-full">
          <P6DateInput aria-label={copy.fromLabel} className={hrInputClassName} value={period.from} onValueChange={from => setPeriod({ from })} />
        </span></label>
        <label className="flex items-center gap-2 text-xs">{copy.to}<span className="w-40 max-w-full">
          <P6DateInput aria-label={copy.toLabel} className={hrInputClassName} value={period.to} onValueChange={to => setPeriod({ to })} />
        </span></label>
      </div>
    </div>
    {!valid && <P6CoverageNotice title={copy.invalidPeriod} tone="warning">{copy.invalidPeriodDetail}</P6CoverageNotice>}
    {valid && employeeIds.length === 0 && <P6EmptyState title={copy.empty} description={copy.emptyDetail} />}
    {valid && query.isLoading && <p role="status" className="text-sm">{copy.loading}</p>}
    {valid && query.isError && <P6CoverageNotice title={copy.unavailable} tone="danger"
      action={<P6Button onClick={() => void query.refetch()} loading={query.isFetching}>{copy.retry}</P6Button>}>
      {copy.unavailableDetail}
    </P6CoverageNotice>}
    {valid && employeeIds.length > 0 && query.isSuccess && metrics && <>
        <P6KpiGrid>
          <ResourceKpiCard icon={CalendarDays} meaning="context" available={metrics.capacity !== null}
            label={metrics.capacity === null && metrics.capacityRecorded !== null ? copy.capacityPartial : copy.capacity}
            value={hours(metrics.capacity ?? metrics.capacityRecorded)}
            description={copy.known(metrics.capacityCoverage, metrics.resources) + ' ' + copy.capacitySource} />
          <ResourceKpiCard icon={Users} meaning="context" available={metrics.assigned !== null}
            label={metrics.assigned === null && metrics.assignedRecorded !== null ? copy.assignedPartial : copy.assigned}
            value={hours(metrics.assigned ?? metrics.assignedRecorded)}
            description={copy.known(metrics.assignedCoverage, metrics.resources) + ' ' + copy.assignedSource} />
          <ResourceKpiCard icon={Clock3} meaning="context" available={metrics.actualRecorded !== null}
            label={copy.actual} value={hours(metrics.actualRecorded)}
            description={copy.known(metrics.actualCoverage, metrics.resources) + ' ' + copy.actualSource} />
          <ResourceKpiCard icon={Gauge} meaning={available !== null && available < 0 ? 'critical' : 'context'} available={available !== null}
            label={available === null && metrics.availableRecorded !== null ? copy.availablePartial : copy.available}
            value={hours(available ?? metrics.availableRecorded)}
            description={copy.known(metrics.availableCoverage, metrics.eligibleResources) + ' ' + copy.availableSource} />
        </P6KpiGrid>
        {unmeasuredPopulation > 0 && <P6CoverageNotice title={copy.coverage} tone="warning">
          {copy.absent(unmeasuredPopulation)}
        </P6CoverageNotice>}
        <p className="text-xs text-slate-600 dark:text-slate-300">
          {copy.overload} · {hours(metrics.overloadRecorded)} · {copy.known(metrics.overloadCoverage, metrics.resources)}
          {' '}{copy.occupation} · {formatP6Percent(metrics.occupation === null ? null : metrics.occupation * 100, { locale, precision: 1 })}
          {' '}{copy.occupationFormula} {formatP6Date(period.from, { locale })} → {formatP6Date(period.to, { locale })}
        </p>
    </>}
    {valid && capacityHref && alertsHref && <div className="flex flex-wrap gap-2">
      <Link href={capacityHref} className={goldenSecondaryButtonClassName}>{copy.capacityAction}</Link>
      <Link href={alertsHref} className={goldenSecondaryButtonClassName}>{copy.alertsAction}</Link>
      <Link href={prefix + '/charge?charge_view=needs'} className={goldenSecondaryButtonClassName}>{copy.needs}</Link>
      <Link href={prefix + '/charge?charge_view=skills'} className={goldenSecondaryButtonClassName}>{copy.skills}</Link>
      <Link href={prefix + '/onboarding?onboarding_view=alerts'} className={goldenSecondaryButtonClassName}>{copy.onboarding}</Link>
      <Link href={prefix + '/entretiens?tab=alerts'} className={goldenSecondaryButtonClassName}>{copy.interviews}</Link>
    </div>}
  </section>;
}
