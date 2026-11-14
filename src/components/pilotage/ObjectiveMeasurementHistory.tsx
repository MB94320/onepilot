'use client';

import {useQuery} from '@tanstack/react-query';
import type {GoldenColumn} from '@/components/golden/GoldenTable';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import {P6CoverageNotice} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatP6Date, formatP6Month, formatP6Number, formatP6Percent} from '@/lib/p6-ui/formatters';
import type {ObjectiveMeasurementHistory as History, ObjectiveMeasurementHistoryRow} from '@/lib/pilotage/objectiveMeasurementHistory';
import {requestPilotageAuthority} from '@/lib/pilotage/authorization';
import {objectiveMeasurementFinanceHref} from '@/lib/pilotage/objectiveMeasurementSources';
import Link from 'next/link';

const copy = {
  FR: {
    title: 'Historique des mesures',
    description: 'Dernières mesures datées de cet objectif, toutes périodes. La cible et l’unité correspondent aux informations conservées avec chaque relevé.',
    date: 'Date de mesure', observed: 'Valeur mesurée', target: 'Cible au relevé', confidence: 'Confiance', source: 'Source', period: 'Période source', unit: 'Unité', comment: 'Commentaire',
    emptyTitle: 'Aucune mesure datée', emptyDescription: 'Aucun relevé daté n’est enregistré pour cet objectif.',
    error: 'Impossible de charger les mesures datées. Réessayez.',
    auth: 'Reconnectez-vous pour lire les mesures datées.',
    denied: 'La lecture des mesures n’est pas autorisée dans ce périmètre.',
    missing: 'Cet objectif est introuvable dans le périmètre autorisé.',
    incomplete: 'Historique partiel',
    openSource: 'Consulter la période Finance',
    coverage: (shown: string, total: string | null) => total ? shown + ' relevés affichés sur ' + total + '.' : shown + ' relevés affichés. Total indisponible.',
    modules: {commerce: 'Commerce', projects: 'Projet', resources: 'RH', quality: 'Qualité', finance: 'Finance', documents: 'GED', pilotage: 'Pilotage'},
  },
  EN: {
    title: 'Measurement history',
    description: 'Latest dated measurements for this objective across all periods. Each entry shows the target and unit recorded at the time.',
    date: 'Measurement date', observed: 'Measured value', target: 'Recorded target', confidence: 'Confidence', source: 'Source', period: 'Source period', unit: 'Unit', comment: 'Comment',
    emptyTitle: 'No dated measurements', emptyDescription: 'No dated measurements have been recorded for this objective.',
    error: 'Dated measurements could not be loaded. Try again.',
    auth: 'Sign in again to read dated measurements.',
    denied: 'You do not have permission to read measurements in this scope.',
    missing: 'This objective could not be found in the permitted scope.',
    incomplete: 'Partial history',
    openSource: 'Open Finance period',
    coverage: (shown: string, total: string | null) => total ? shown + ' of ' + total + ' entries displayed.' : shown + ' entries displayed. Total unavailable.',
    modules: {commerce: 'Commerce', projects: 'Project', resources: 'HR', quality: 'Quality', finance: 'Finance', documents: 'Documents', pilotage: 'Executive management'},
  },
};

export function ObjectiveMeasurementHistory({orgId, objectiveId, projectId, sourceProjectId, financePeriods, canNavigateFinance, canExport, canCopy}: {
  orgId: string;
  objectiveId: string;
  projectId?: string;
  sourceProjectId?: string;
  financePeriods: readonly unknown[];
  canNavigateFinance: boolean;
  canExport: boolean;
  canCopy: boolean;
}) {
  const language = useP6SelectorLanguage() === 'EN' ? 'EN' : 'FR';
  const locale = language === 'EN' ? 'en' : 'fr';
  const labels = copy[language];
  const history = useQuery({
    queryKey: ['pilotage-objective-measurements', orgId, objectiveId, projectId],
    queryFn: async ({signal}) => {
      const query = projectId ? '?' + new URLSearchParams({pilotage_project: projectId}) : '';
      const response = await fetch('/api/organizations/' + encodeURIComponent(orgId) + '/pilotage/objectives/' +
        encodeURIComponent(objectiveId) + '/measurements' + query, {cache: 'no-store', credentials: 'same-origin', signal});
      if (!response.ok) throw Error(String(response.status));
      return await response.json() as History;
    },
    retry: false,
    gcTime: 0,
  });
  const number = (value: number | null) => formatP6Number(value, {locale, precision: 4, fallback: '—'});
  const columns: GoldenColumn<ObjectiveMeasurementHistoryRow>[] = [
    {key: 'date', label: labels.date, value: row => row.date, displayValue: row => formatP6Date(row.date, {locale})},
    {key: 'observed', label: labels.observed, value: row => row.observed, displayValue: row => number(row.observed)},
    {key: 'target', label: labels.target, value: row => row.target, displayValue: row => number(row.target)},
    {key: 'unit', label: labels.unit, value: row => row.unit},
    {key: 'confidence', label: labels.confidence, value: row => row.confidence, displayValue: row => formatP6Percent(row.confidence, {locale, precision: 2, fallback: '—'})},
    {key: 'source', label: labels.source, value: row => row.source ? labels.modules[row.source] : null,
      render: row => {
        const label = row.source ? labels.modules[row.source] : null;
        const href = objectiveMeasurementFinanceHref(orgId, sourceProjectId, row, financePeriods, canNavigateFinance);
        return href ? <Link href={href} prefetch={false} className="font-semibold text-indigo-700 underline dark:text-indigo-300"
          aria-label={`${labels.openSource} · ${row.sourcePeriod ?? ''}`}>{label}</Link> : label;
      }},
    {key: 'period', label: labels.period, value: row => row.sourcePeriod, displayValue: row => row.sourcePeriod ? formatP6Month(row.sourcePeriod + '-01', {locale}) : '—'},
    {key: 'comment', label: labels.comment, value: row => row.comment, sortable: false},
  ];
  const status = history.error?.message;
  const error = status === '401' ? labels.auth : status === '403' ? labels.denied : status === '404' ? labels.missing : status ? labels.error : undefined;
  const data = error || history.isFetching ? undefined : history.data;
  const requireCurrentHistory = async () => {
    const result = await history.refetch();
    if (result.isError || !result.data?.complete || result.data !== data) throw Error(labels.error);
  };
  const authorizeExport = async () => {
    await requireCurrentHistory();
    await requestPilotageAuthority(orgId, 'objectives', 'export').catch(() => { throw Error(labels.denied); });
  };
  return <section aria-label={labels.title} className="mt-5 space-y-3">
    <h3 className="text-sm font-semibold">{labels.title}</h3>
    <p className="text-xs text-slate-600 dark:text-slate-300">{labels.description}</p>
    {data && !data.complete && <P6CoverageNotice title={labels.incomplete} tone="warning">
      {labels.coverage(formatP6Number(data.items.length, {locale}), data.total === null ? null : formatP6Number(data.total, {locale}))}
    </P6CoverageNotice>}
    <P6ExportPolicyProvider value={{allowed: canExport, authorize: authorizeExport, copy: {allowed: canCopy, authorize: requireCurrentHistory}}}>
      <P6DataTable label={labels.title} rows={data?.items ?? []} columns={columns}
        loading={history.isFetching} error={error} onRetry={() => void history.refetch()}
        emptyTitle={labels.emptyTitle} emptyDescription={labels.emptyDescription}
        canExport={canExport && Boolean(data?.complete)} canCopy={canCopy && Boolean(data?.complete)}
        initialDensity="compact" minWidthClassName="min-w-[750px]" />
    </P6ExportPolicyProvider>
  </section>;
}
