import {createElement} from 'react';

type Language = 'FR' | 'EN';

const copy = {
  FR: {
    label: 'Réconciliation géographique',
    national: 'Total national',
    regional: 'Rattaché aux régions',
    unknown: 'Région non renseignée ou non reconnue',
    reconciled: 'Le total national est réconcilié avec les régions et les lignes sans région.',
    mismatch: 'La couverture régionale ne réconcilie pas encore le total national.',
    unavailable: 'Non disponible',
  },
  EN: {
    label: 'Geographic reconciliation',
    national: 'Country total',
    regional: 'Assigned to regions',
    unknown: 'Region not provided or unrecognised',
    reconciled: 'The country total reconciles with regions and records without a region.',
    mismatch: 'Regional coverage does not yet reconcile with the country total.',
    unavailable: 'Unavailable',
  },
} as const;

export function P6GeographyReconciliation({
  language,
  national,
  regional,
  unknown,
}: Readonly<{
  language: Language;
  national: number | null;
  regional: number;
  unknown: number;
}>) {
  const labels = copy[language];
  const reconciled = national !== null && national === regional + unknown;
  const number = new Intl.NumberFormat(language === 'EN' ? 'en-GB' : 'fr-FR');
  const items = [
    {key: 'national', label: labels.national, value: national === null ? labels.unavailable : number.format(national)},
    {key: 'regional', label: labels.regional, value: number.format(regional)},
    {key: 'unknown', label: labels.unknown, value: number.format(unknown)},
  ];
  return createElement(
    'section',
    {
      'data-p6-geography-reconciliation': '',
      'data-reconciled': reconciled ? 'true' : 'false',
      'aria-label': labels.label,
      className: 'rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-700 dark:bg-slate-900/40',
    },
    createElement('dl', {className: 'grid gap-2 text-xs sm:grid-cols-3'}, ...items.map(item =>
      createElement('div', {key: item.key, 'data-geography-total': item.key},
        createElement('dt', {className: 'text-slate-600 dark:text-slate-300'}, item.label),
        createElement('dd', {className: 'mt-0.5 text-sm font-semibold tabular-nums text-slate-950 dark:text-white'}, item.value),
      ),
    )),
    createElement('p', {
      className: `mt-2 text-[11px] ${reconciled ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`,
      role: 'status',
    }, reconciled ? labels.reconciled : labels.mismatch),
  );
}
