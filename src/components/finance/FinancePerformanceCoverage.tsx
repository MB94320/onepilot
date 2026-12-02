"use client";

import { ChevronDown, TrendingUp } from 'lucide-react';
import { P6SemanticBadge } from '@/components/p6/P6SemanticBadge';
import { P6CoverageNotice, P6SectionCard } from '@/components/p6/P6Primitives';
import { formatP6Currency, formatP6Month, formatP6Percent } from '@/lib/p6-ui/formatters';
import type { ProductionWindow } from '@/lib/finance/financeProductionWindows';

const copy = {
  FR: {
    title: 'Production et coûts cumulés',
    period: (month: string) => 'Situation à fin ' + month,
    unavailable: 'Non calculable',
    missingReference: 'Choisissez un mois terminé. Les sources mensuelles ne permettent pas un calcul en cours de mois.',
    production: 'CA reconnu', costs: 'Coûts réels', margin: 'Marge projet', marginRate: 'Taux de marge',
    complete: 'Périodes couvertes', partial: 'Couverture incomplète', projectRequired: 'Projet requis',
    costDetail: 'Ventilation enregistrée', purchases: 'Achats imputés', expenses: 'Frais imputés',
    budget: 'Budget de référence à l’arrêté', consumption: 'Budget consommé depuis le début du projet',
    budgetRemaining: 'Budget restant à l’arrêté', budgetOverrun: 'Dépassement du budget à l’arrêté',
    budgetDetail: 'Le budget reprend une seule valeur par projet au mois d’arrêté. Renseignez le budget de référence de chaque projet pour compléter la couverture.',
    billingBasis: 'Factures et règlements sont suivis selon leurs dates propres dans Facturation et Trésorerie.',
    labels: { MTD: 'MTD · Mois', YTD: 'YTD · Année civile', PTD: 'PTD · Projet' },
    definitions: {
      MTD: 'Month To Date · Du début du mois à la date d’arrêté.',
      YTD: 'Year To Date · Du début de l’année civile à la date d’arrêté.',
      PTD: 'Project To Date · Du démarrage du projet à la date d’arrêté.',
    },
    priorYear: 'Comparaison N/N-1',
    priorYearScope: 'Même ensemble de projets, même devise et même nombre de périodes couvertes.',
    currentYearTitle: 'N',
    previousYearTitle: 'N-1',
    coverage: (available: number, expected: number) => available + '/' + expected + ' périodes uniques relevées.',
    missing: 'Un montant, une période unique ou une devise homogène manque dans le périmètre.',
    selectProject: 'Sélectionnez un projet pour lire le cumul depuis son démarrage.',
    dates: 'Date de démarrage du projet indisponible ou horizon non couvert.',
    source: 'Périodes financières accessibles, coût total réel enregistré. Les cumuls conservent les filtres métier actifs.',
    ebitda: 'EBITDA non calculable',
    ebitdaDetail: 'Le registre couvre les périodes de projet accessibles. Il manque un rapprochement organisationnel des produits et des charges, incluant la structure et les régularisations FNP/CCA. Les amortissements et dépréciations doivent être identifiés.',
    coverageDetail: 'Détail des sources projet',
    coverageHelp: 'Chaque cellule compte les périodes projet uniques avec un montant renseigné, zéro compris. Les achats et les frais détaillent les coûts réels.',
    absentPeriods: 'Périodes absentes',
    duplicatePeriods: 'Périodes en doublon',
    missingCurrency: 'Devises manquantes',
    mixedCurrencies: 'Devises différentes',
  },
  EN: {
    title: 'Cumulative production and costs',
    period: (month: string) => 'Position at the end of ' + month,
    unavailable: 'Not computable',
    missingReference: 'Choose an elapsed month. Monthly sources cannot support a partial-month calculation.',
    production: 'Recognised revenue', costs: 'Actual costs', margin: 'Project margin', marginRate: 'Margin rate',
    complete: 'Periods covered', partial: 'Incomplete coverage', projectRequired: 'Project required',
    costDetail: 'Recorded breakdown', purchases: 'Allocated purchases', expenses: 'Allocated expenses',
    budget: 'Baseline budget at the reporting date', consumption: 'Budget used since project start',
    budgetRemaining: 'Budget remaining at the reporting date', budgetOverrun: 'Budget overrun at the reporting date',
    budgetDetail: 'The budget uses one value per project for the reporting month. Enter a baseline budget for each project to complete coverage.',
    billingBasis: 'Billing and cash management track invoices and payments on their own dates.',
    labels: { MTD: 'MTD · Month', YTD: 'YTD · Calendar year', PTD: 'PTD · Project' },
    definitions: {
      MTD: 'Month To Date · From the start of the month to the reporting date.',
      YTD: 'Year To Date · From the start of the calendar year to the reporting date.',
      PTD: 'Project To Date · From project start to the reporting date.',
    },
    priorYear: 'Current and prior year comparison',
    priorYearScope: 'Same projects, currency and number of covered periods.',
    currentYearTitle: 'Current year',
    previousYearTitle: 'Prior year',
    coverage: (available: number, expected: number) => available + '/' + expected + ' unique periods found.',
    missing: 'An amount, unique period or consistent currency is missing in this scope.',
    selectProject: 'Select a project to see the total since its start.',
    dates: 'The project start date is unavailable or the time window is unsupported.',
    source: 'Accessible financial periods and recorded total actual cost. Calculations keep the active business filters.',
    ebitda: 'EBITDA not computable',
    ebitdaDetail: 'The register covers accessible project periods. Organisation-wide revenue and operating expenses still need reconciliation, including overhead, accruals (FNP) and prepayments (CCA). Depreciation and amortisation must be identified.',
    coverageDetail: 'Project source coverage',
    coverageHelp: 'Each cell counts unique project periods with a recorded amount, including zero. Purchases and expenses are a breakdown of actual costs.',
    absentPeriods: 'Missing periods',
    duplicatePeriods: 'Duplicate periods',
    missingCurrency: 'Missing currencies',
    mixedCurrencies: 'Mixed currencies',
  },
} as const;

const sourceAmountKeys = ['production', 'costs', 'purchases', 'expenses'] as const;

export function FinancePerformanceCoverage({ language, reference, windows }: {
  language: 'FR' | 'EN';
  reference: string | null;
  windows: readonly ProductionWindow[];
}) {
  const locale = language === 'EN' ? 'en' : 'fr';
  const labels = copy[language];
  const money = (amount: number | null, currency: string | null) =>
    currency ? formatP6Currency(amount, { locale, currency, precision: 2, fallback: labels.unavailable }) : labels.unavailable;
  const percentage = (amount: number | null) => formatP6Percent(amount, { locale, precision: 1, fallback: labels.unavailable });
  return <P6SectionCard icon={TrendingUp} title={labels.title}
    description={reference ? labels.period(formatP6Month(reference + '-01', { locale })) : labels.missingReference}>
    {reference && <>
      <div className="grid gap-2 md:grid-cols-3">
        {windows.map(window => {
          const budgetDifference = window.kind === 'PTD' && window.referenceBudget !== null && window.costs !== null
            ? window.referenceBudget - window.costs : null;
          return <section key={window.kind} className="min-w-0 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{labels.labels[window.kind]}</h3>
              <P6SemanticBadge
                tone={window.coverage === 'complete' ? 'success' : window.coverage === 'select_project' ? 'neutral' : 'warning'}
                label={window.coverage === 'complete' ? labels.complete : window.coverage === 'select_project' ? labels.projectRequired : labels.partial}
              />
            </div>
            <p className="mb-2 text-xs text-slate-600 dark:text-slate-300">{labels.definitions[window.kind]}</p>
            {window.coverage !== 'select_project' && <dl className="space-y-1 text-xs">
              <div className="flex flex-wrap justify-between gap-x-2"><dt>{labels.production}</dt><dd className="font-medium">{money(window.production, window.currency)}</dd></div>
              <div className="flex flex-wrap justify-between gap-x-2"><dt>{labels.costs}</dt><dd className="font-medium">{money(window.costs, window.currency)}</dd></div>
              <div className="flex flex-wrap justify-between gap-x-2"><dt>{labels.margin}</dt><dd className="font-medium">{money(window.margin, window.currency)}</dd></div>
              <div className="flex flex-wrap justify-between gap-x-2"><dt>{labels.marginRate}</dt><dd className="font-medium">{percentage(window.marginRate)}</dd></div>
            </dl>}
            {window.coverage !== 'select_project' && <details className="group mt-2 border-t border-slate-200 pt-2 dark:border-slate-700">
              <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-semibold">
                <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />{labels.costDetail}
              </summary>
              <dl className="mt-2 space-y-1 text-xs">
                <div className="flex flex-wrap justify-between gap-x-2"><dt>{labels.purchases}</dt><dd className="font-medium tabular-nums">{money(window.purchases, window.currency)}</dd></div>
                <div className="flex flex-wrap justify-between gap-x-2"><dt>{labels.expenses}</dt><dd className="font-medium tabular-nums">{money(window.expenses, window.currency)}</dd></div>
              </dl>
            </details>}
            {window.kind === 'PTD' && window.coverage !== 'select_project' && <dl className="mt-2 space-y-1 border-t border-slate-200 pt-2 text-xs dark:border-slate-700">
              <div className="flex flex-wrap justify-between gap-x-2"><dt>{labels.budget}</dt><dd className="font-medium tabular-nums">{money(window.referenceBudget, window.currency)}</dd></div>
              <div className="flex flex-wrap justify-between gap-x-2"><dt>{labels.consumption}</dt><dd className="font-medium tabular-nums">{percentage(window.budgetConsumptionRate)}</dd></div>
              {budgetDifference !== null && <div className="flex flex-wrap justify-between gap-x-2">
                <dt>{budgetDifference < 0 ? labels.budgetOverrun : labels.budgetRemaining}</dt>
                <dd className="font-medium tabular-nums">
                  {budgetDifference < 0
                    ? <P6SemanticBadge tone="danger" label={money(-budgetDifference, window.currency)} />
                    : money(budgetDifference, window.currency)}
                </dd>
              </div>}
            </dl>}
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
              {window.coverage === 'select_project' ? labels.selectProject :
                window.coverage === 'dates_unavailable' ? labels.dates : <>
                  {window.expectedPeriods !== null && labels.coverage(window.periodCount, window.expectedPeriods)}{' '}
                  {window.coverage === 'missing' && labels.missing}
                </>}
            </p>
            {window.previousYear && <details className="group mt-2 border-t border-slate-200 pt-2 dark:border-slate-700">
              <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-semibold">
                <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />{labels.priorYear}
              </summary>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {labels.priorYearScope}
              </p>
              <table className="mt-2 w-full text-xs">
                <thead><tr>
                  <th></th>
                  <th scope="col" className="text-right">{labels.currentYearTitle} · {reference.slice(0, 4)}</th>
                  <th scope="col" className="text-right">{labels.previousYearTitle} · {window.previousYear.reference.slice(0, 4)}</th>
                </tr></thead>
                <tbody>
                  {([
                    [labels.production, money(window.production, window.currency), money(window.previousYear.production, window.currency)],
                    [labels.costs, money(window.costs, window.currency), money(window.previousYear.costs, window.currency)],
                    [labels.margin, money(window.margin, window.currency), money(window.previousYear.margin, window.currency)],
                    [labels.marginRate, percentage(window.marginRate), percentage(window.previousYear.marginRate)],
                  ] as const).map(([label, current, previous]) => <tr key={label}>
                    <th scope="row" className="py-1 text-left font-normal">{label}</th>
                    <td className="py-1 text-right tabular-nums">{current}</td>
                    <td className="py-1 text-right tabular-nums">{previous}</td>
                  </tr>)}
                </tbody>
              </table>
            </details>}
          </section>;
        })}
      </div>
      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{labels.source} {labels.billingBasis}</p>
      {windows.some(window => window.kind === 'PTD' && window.coverage !== 'select_project' && window.referenceBudget === null)
        && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{labels.budgetDetail}</p>}
    </>}
    <div className="mt-3"><P6CoverageNotice tone="info" title={labels.ebitda}>
      <p>{labels.ebitdaDetail}</p>
      {windows.some(window => window.sourceCoverage) && <details className="group mt-2">
        <summary className="flex cursor-pointer list-none items-center gap-1 rounded text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600">
          <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />{labels.coverageDetail}
        </summary>
        <p className="mt-2 text-xs">{labels.coverageHelp}</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {windows.map(window => {
            const coverage = window.sourceCoverage;
            if (!coverage || window.expectedPeriods === null) return null;
            const gaps = [
              coverage.absentPeriods ? labels.absentPeriods + ' · ' + coverage.absentPeriods : null,
              coverage.duplicatePeriods ? labels.duplicatePeriods + ' · ' + coverage.duplicatePeriods : null,
              coverage.missingCurrency ? labels.missingCurrency + ' · ' + coverage.missingCurrency : null,
              coverage.mixedCurrencies ? labels.mixedCurrencies : null,
            ].filter(Boolean).join(' / ');
            return <div key={window.kind} className="min-w-0">
              <p className="font-semibold">{labels.labels[window.kind]}</p>
              <dl className="space-y-0.5">
                {sourceAmountKeys.map(key => <div key={key} className="flex justify-between gap-2">
                  <dt>{labels[key]}</dt><dd className="tabular-nums">{coverage.amounts[key]}/{window.expectedPeriods}</dd>
                </div>)}
              </dl>
              {gaps && <p className="mt-1 text-slate-600 dark:text-slate-300">{gaps}</p>}
            </div>;
          })}
        </div>
      </details>}
    </P6CoverageNotice></div>
  </P6SectionCard>;
}
