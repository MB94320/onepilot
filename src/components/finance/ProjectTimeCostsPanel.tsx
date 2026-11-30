'use client';

import Link from 'next/link';
import {useQuery} from '@tanstack/react-query';
import {CircleDollarSign} from 'lucide-react';
import {GoldenBlock, goldenInputClassName, goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6Button, P6CoverageNotice, P6KpiCard, P6KpiGrid} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {formatP6Currency, formatP6Month, formatP6Number} from '@/lib/p6-ui/formatters';
import {defaultProjectTimeCostMonth, projectTimeCostHours, projectTimeCostMonth, projectTimeCostProjection, projectTimeCostStates, readProjectTimeCostBuckets} from '@/lib/finance/projectTimeCosts';
import {createClient} from '@/lib/supabase/client';

type Consumer = 'finance' | 'pilotage';
type ProjectionRpc = (name: 'p6one_project_time_cost_projection', parameters: {
  p_organization_id: string; p_project_id: string | null; p_month: string; p_consumer: Consumer;
}) => PromiseLike<{data: unknown; error: unknown}>;
const defaults = {time_cost_month: '', time_cost_status: ''};

const translations = {
  FR: {
    title: 'Coûts de temps projet', month: 'Mois de valorisation des temps', loading: 'Lecture des coûts de temps…',
    unavailable: 'Non disponible', empty: 'Aucune ligne', incomplete: 'Valorisation incomplète', retry: 'Relire les coûts de temps',
    source: 'Source RH, date d’activité. Somme des heures déclarées × taux chargé du contrat conservé au pointage, par devise.',
    portfolio: 'Projets autorisés', project: 'Projet demandé', total: 'Projection du coût de temps',
    projectionRule: 'Imputations confirmées et en attente. Les lignes à corriger sont exclues de la projection du projet.',
    submitted: 'En attente de validation', approved: 'Confirmés sur le projet', rejected: 'À corriger ou à réaffecter',
    accounting: 'Le réalisé comptable, le budget, les coûts supports et la prévision à terminaison restent issus du registre Finance. Leur rapprochement avec les coûts de temps doit être établi avant tout cumul.',
    detail: 'Filtrer par ressource dans Temps et activités', status: 'Statut des pointages', allStatuses: 'Tous les statuts', approvedHours: 'Heures approuvées',
  },
  EN: {
    title: 'Project time costs', month: 'Time valuation month', loading: 'Reading time costs…',
    unavailable: 'Unavailable', empty: 'No entries', incomplete: 'Incomplete valuation', retry: 'Reload time costs',
    source: 'HR source, activity date. Sum of declared hours × the stored loaded contract rate, by currency.',
    portfolio: 'Authorised projects', project: 'Selected project', total: 'Projected time cost',
    projectionRule: 'Confirmed and pending allocations. Entries requiring correction are excluded from the project projection.',
    submitted: 'Pending validation', approved: 'Confirmed on the project', rejected: 'Requires correction or reassignment',
    accounting: 'Accounting actuals, budgets, overheads and estimates at completion come from the Finance register. Reconcile them with time costs before combining amounts.',
    detail: 'Filter by resource in Time and activities', status: 'Time entry status', allStatuses: 'All statuses', approvedHours: 'Approved hours',
  },
};

export function ProjectTimeCostsPanel({organizationId, orgId, projectId, projectLabel, year, consumer, canOpenTime, financeMonth, onFinanceMonthChange}: {
  organizationId: string;
  orgId: string;
  projectId: string | null;
  projectLabel?: string;
  year: string | null;
  consumer: Consumer;
  financeMonth?: string;
  onFinanceMonthChange?: (month: string) => void;
  canOpenTime: boolean;
}) {
  const language = useP6SelectorLanguage() === 'EN' ? 'EN' : 'FR';
  const locale = language === 'EN' ? 'en' : 'fr';
  const copy = translations[language];
  const [scope, setScope] = useWorkspaceQuery(defaults);
  const currentMonth = new Date().toISOString().slice(0, 7);
  const requestedMonth = projectTimeCostMonth(financeMonth ?? scope.time_cost_month);
  const month = requestedMonth && (!year || requestedMonth.startsWith(`${year}-`))
    ? requestedMonth : defaultProjectTimeCostMonth(year, currentMonth);
  const projection = useQuery({
    queryKey: ['project-time-cost-projection', organizationId, projectId, month, consumer],
    queryFn: async () => {
      const client = createClient();
      const rpc = client.rpc.bind(client) as unknown as ProjectionRpc;
      const {data, error} = await rpc('p6one_project_time_cost_projection', {
        p_organization_id: organizationId, p_project_id: projectId, p_month: `${month}-01`, p_consumer: consumer,
      });
      if (error) throw new Error('PROJECT_TIME_COST_SOURCE_UNAVAILABLE');
      return readProjectTimeCostBuckets(data);
    },
    staleTime: 0,
    retry: false,
  });
  const monthLabel = formatP6Month(`${month}-01`, {locale});
  const categories = projection.isSuccess ? projection.data : [];
  const selectedStatus = projectTimeCostStates.find(state => state === scope.time_cost_status);
  const displayedStates = selectedStatus ? [selectedStatus] : projectTimeCostStates;
  const total = projectTimeCostProjection(categories);
  const approvedHours = projectTimeCostHours(categories, 'approved');
  const renderMoney = (rows: readonly {amount: number | null; currency: string | null}[]) => rows.length === 0
    ? copy.empty
    : rows.map(({amount, currency}) => amount === null || currency === null
      ? `${currency ? `${currency} · ` : ''}${copy.unavailable}`
      : formatP6Currency(amount, {currency, locale, precision: 2, fallback: copy.unavailable})).join(' · ');
  const timeHref = canOpenTime ? `/${encodeURIComponent(orgId)}/rh/temps-activites?${new URLSearchParams({
    ...(projectId ? {project: `project:${projectId}`, timeProjectDetail: `summary-project:${projectId}`} : {}),
    period: `month:${month}`,
  })}` : null;

  return <GoldenBlock icon={CircleDollarSign} title={copy.title} semantic="finance"
    subtitle={`${projectLabel ?? (projectId ? copy.project : copy.portfolio)} · ${monthLabel}`}
    right={<div className="flex flex-wrap gap-2"><label className="grid gap-1 text-xs">{copy.month}<input type="month" className={goldenInputClassName}
      value={month} min={year ? `${year}-01` : '1900-01'} max={year ? `${year}-12` : '9999-12'}
      onChange={event => {
        const nextMonth = projectTimeCostMonth(event.target.value);
        if (nextMonth && onFinanceMonthChange) onFinanceMonthChange(nextMonth);
        else if (nextMonth) setScope({time_cost_month: nextMonth});
      }}/></label>
      {consumer === 'finance' && <label className="grid gap-1 text-xs">{copy.status}
        <select className={goldenInputClassName} value={selectedStatus ?? ''} onChange={event=>setScope({time_cost_status:event.target.value})}>
          <option value="">{copy.allStatuses}</option>
          {projectTimeCostStates.map(state=><option key={state} value={state}>{copy[state]}</option>)}
        </select>
      </label>}
    </div>}>
    {projection.isPending ? <p role="status" className="text-sm">{copy.loading}</p> : projection.isError
      ? <P6CoverageNotice title={copy.unavailable} tone="warning" action={<P6Button onClick={() => void projection.refetch()}>{copy.retry}</P6Button>}>{copy.source}</P6CoverageNotice>
      : <>
        <P6KpiGrid>{displayedStates.map(state => <P6KpiCard key={state} label={copy[state]}
          value={renderMoney(categories.filter(row => row.state === state))}
          description={state === 'approved' && approvedHours !== null
            ? copy.approvedHours + ' · ' + formatP6Number(approvedHours, {locale}) + ' h' : undefined}
          tone={state === 'submitted' ? 'warning' : state === 'approved' ? 'success' : 'neutral'}/>)}
          {!selectedStatus && <P6KpiCard label={copy.total} value={total.incomplete ? copy.incomplete : renderMoney(total.amounts)}
            description={copy.projectionRule} tone="info"/>}
        </P6KpiGrid>
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">{copy.source} {copy.accounting}</p>
        {timeHref && <Link className={`${goldenSecondaryButtonClassName} mt-3`} href={timeHref} prefetch={false}>{copy.detail}</Link>}
      </>}
  </GoldenBlock>;
}
