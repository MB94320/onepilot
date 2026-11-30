"use client";

import { TrendingUp } from 'lucide-react';
import { P6CoverageNotice, P6SectionCard } from '@/components/p6/P6Primitives';
import { formatP6Currency, formatP6Month } from '@/lib/p6-ui/formatters';
import type { ProductionWindow } from '@/lib/finance/financeProductionWindows';

const copy = {
  FR: {
    title: 'Production et coûts cumulés',
    period: (month: string) => 'Situation à fin ' + month,
    unavailable: 'Non calculable',
    missingReference: 'Choisissez un mois terminé. Les sources mensuelles ne permettent pas un calcul en cours de mois.',
    production: 'CA reconnu', costs: 'Coûts réels',
    labels: { MTD: 'MTD · Mois', YTD: 'YTD · Exercice', PTD: 'PTD · Projet' },
    coverage: (available: number, expected: number) => available + '/' + expected + ' périodes uniques relevées.',
    missing: 'Un montant, une période unique ou une devise homogène manque dans le périmètre.',
    selectProject: 'Sélectionnez un projet pour lire le cumul depuis son démarrage.',
    dates: 'Date de démarrage du projet indisponible ou horizon non couvert.',
    source: 'Périodes financières accessibles, coût total réel enregistré. Les cumuls conservent les filtres métier actifs.',
    ebitda: 'EBITDA non calculable',
    ebitdaDetail: 'Il faut des produits et charges d’exploitation réconciliés, dont les charges de structure et les régularisations, ainsi qu’une ventilation des amortissements et dépréciations. La marge projet reste disponible séparément.',
  },
  EN: {
    title: 'Cumulative production and costs',
    period: (month: string) => 'Position at the end of ' + month,
    unavailable: 'Not computable',
    missingReference: 'Choose an elapsed month. Monthly sources cannot support a partial-month calculation.',
    production: 'Recognised revenue', costs: 'Actual costs',
    labels: { MTD: 'MTD · Month', YTD: 'YTD · Year', PTD: 'PTD · Project' },
    coverage: (available: number, expected: number) => available + '/' + expected + ' unique periods found.',
    missing: 'An amount, unique period or consistent currency is missing in this scope.',
    selectProject: 'Select a project to see the total since its start.',
    dates: 'The project start date is unavailable or the time window is unsupported.',
    source: 'Accessible financial periods and recorded total actual cost. Calculations keep the active business filters.',
    ebitda: 'EBITDA not computable',
    ebitdaDetail: 'EBITDA requires reconciled operating revenue and expenses, including overhead and adjustments, with depreciation and amortisation identified. Project margin remains available separately.',
  },
} as const;

export function FinancePerformanceCoverage({ language, reference, windows }: {
  language: 'FR' | 'EN';
  reference: string | null;
  windows: readonly ProductionWindow[];
}) {
  const locale = language === 'EN' ? 'en' : 'fr';
  const labels = copy[language];
  const money = (amount: number | null, currency: string | null) =>
    currency ? formatP6Currency(amount, { locale, currency, precision: 2, fallback: labels.unavailable }) : labels.unavailable;
  return <P6SectionCard icon={TrendingUp} title={labels.title}
    description={reference ? labels.period(formatP6Month(reference + '-01', { locale })) : labels.missingReference}>
    {reference && <>
      <div className="grid gap-2 md:grid-cols-3">
        {windows.map(window => <section key={window.kind} className="min-w-0 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          <h3 className="mb-2 text-sm font-semibold">{labels.labels[window.kind]}</h3>
          <dl className="space-y-1 text-xs">
            <div className="flex flex-wrap justify-between gap-x-2"><dt>{labels.production}</dt><dd className="font-medium">{money(window.production, window.currency)}</dd></div>
            <div className="flex flex-wrap justify-between gap-x-2"><dt>{labels.costs}</dt><dd className="font-medium">{money(window.costs, window.currency)}</dd></div>
          </dl>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            {window.coverage === 'select_project' ? labels.selectProject :
              window.coverage === 'dates_unavailable' ? labels.dates : <>
                {window.expectedPeriods !== null && labels.coverage(window.periodCount, window.expectedPeriods)}{' '}
                {window.coverage === 'missing' && labels.missing}
              </>}
          </p>
        </section>)}
      </div>
      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{labels.source}</p>
    </>}
    <div className="mt-3"><P6CoverageNotice tone="info" title={labels.ebitda}>{labels.ebitdaDetail}</P6CoverageNotice></div>
  </P6SectionCard>;
}
