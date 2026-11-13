import {createElement} from 'react';
import {formatP6Metric,formatP6Number,type P6MetricFormat} from '../../lib/p6-ui/formatters.ts';

type Language = 'FR' | 'EN';
type Measure=Readonly<{value:number|null;knownValue?:number;count:number}>;

const copy = {
  FR: {
    label: 'Réconciliation géographique',
    national: 'Total national',
    regional: 'Rattaché aux régions',
    unknown: 'Région non renseignée ou non reconnue',
    coverage: 'Couverture des lignes',
    regionalRate: 'Taux de régionalisation',
    empty: 'Aucune ligne',
    reconciled: 'La valeur nationale est réconciliée avec les valeurs régionalisées et non régionalisées.',
    partial: 'La couverture des lignes est réconciliée ; la valeur reste partielle car certaines mesures sont absentes.',
    mismatch: 'La couverture régionale ne réconcilie pas encore le total national.',
    knownSubtotal: 'Sous-total renseigné',
    unavailable: 'Non disponible',
  },
  EN: {
    label: 'Geographic reconciliation',
    national: 'Country total',
    regional: 'Assigned to regions',
    unknown: 'Region not provided or unrecognised',
    coverage: 'Record coverage',
    regionalRate: 'Regional coverage rate',
    empty: 'No records',
    reconciled: 'The country value reconciles with assigned and unassigned regional values.',
    partial: 'Record coverage reconciles; the value remains partial because some measurements are missing.',
    mismatch: 'Regional coverage does not yet reconcile with the country total.',
    knownSubtotal: 'Recorded subtotal',
    unavailable: 'Unavailable',
  },
} as const;

export function P6GeographyReconciliation({
  language,
  national,
  regional,
  unknown,
  metricFormat,
}: Readonly<{
  language: Language;
  national: Measure | null;
  regional: Measure | null;
  unknown: Measure | null;
  metricFormat:P6MetricFormat;
}>) {
  const labels = copy[language];
  const locale=language==='EN'?'en':'fr';
  const countReconciled=national!==null&&national.count===(regional?.count??0)+(unknown?.count??0);
  // Empty groups contribute zero to the identity. A present group with an
  // unknown amount still prevents value reconciliation.
  const measured=[national?.value,regional===null?0:regional.value,unknown===null?0:unknown.value];
  const valuesComplete=measured.every(value=>typeof value==='number'&&Number.isFinite(value));
  const valueReconciled=valuesComplete&&Math.abs((national?.value??0)-(regional?.value??0)-(unknown?.value??0))<1e-8;
  const reconciled=countReconciled&&valueReconciled;
  const partial=countReconciled&&!valuesComplete;
  const regionalRate=national&&national.count>0
    ? new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:1}).format((regional?.count??0)/national.count)
    : labels.unavailable;
  const formatMeasure=(measure:Measure|null)=>{
   if(!measure)return labels.unavailable;
   if(measure.value!==null&&Number.isFinite(measure.value))return formatP6Metric(measure.value,{...metricFormat,locale});
   return Number.isFinite(measure.knownValue)?`${labels.knownSubtotal}: ${formatP6Metric(measure.knownValue as number,{...metricFormat,locale})}`:labels.unavailable;
  };
  const items = [
    {key: 'national', label: labels.national, value: formatMeasure(national),count:national?.count??null},
    {key: 'regional', label: labels.regional, value: regional?formatMeasure(regional):labels.empty,count:regional?.count??0},
    {key: 'unknown', label: labels.unknown, value: unknown?formatMeasure(unknown):labels.empty,count:unknown?.count??0},
  ];
  return createElement(
    'section',
    {
      'data-p6-geography-reconciliation': '',
      'data-reconciled': reconciled ? 'true' : partial ? 'partial' : 'false',
      'aria-label': labels.label,
      className: 'rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-700 dark:bg-slate-900/40',
    },
    createElement('dl', {className: 'grid gap-2 text-xs sm:grid-cols-3'}, ...items.map(item =>
      createElement('div', {key: item.key, 'data-geography-total': item.key},
        createElement('dt', {className: 'text-slate-600 dark:text-slate-300'}, item.label),
        createElement('dd', {className: 'mt-0.5 text-sm font-semibold tabular-nums text-slate-950 dark:text-white'}, item.value),
        createElement('dd', {className: 'mt-0.5 text-[11px] text-slate-600 dark:text-slate-300'}, `${labels.coverage}: ${item.count===null?labels.unavailable:formatP6Number(item.count,{locale})}`),
      ),
    )),
    createElement('p', {className: 'mt-2 text-xs font-medium'}, labels.regionalRate + ' · ' + regionalRate),
    createElement('p', {
      className: `mt-2 text-[11px] ${reconciled ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`,
      role: 'status',
    }, reconciled ? labels.reconciled : partial ? labels.partial : labels.mismatch),
  );
}
