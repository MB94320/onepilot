import {formatP6Currency,formatP6Percent,formatP6Number} from './formatters.ts';

/** Theme-aware shared Recharts presentation; does not alter data or formulas. */
export const p6ChartAxis={stroke:'var(--p6-table-border)',tick:{fill:'var(--p6-table-text)',fontSize:11},tickLine:false} as const;
export const p6ChartGrid={stroke:'var(--p6-table-border)',strokeDasharray:'3 3',vertical:false} as const;
export const p6ChartTooltip = {
  contentStyle: {
    background: 'var(--p6-table-background)',
    border: '1px solid var(--p6-table-border)',
    borderRadius: 8,
    color: 'var(--p6-table-text)',
    maxWidth: 'min(19rem, calc(100vw - 3rem))',
    overflowWrap: 'anywhere',
    whiteSpace: 'normal',
  },
  labelStyle: {color: 'var(--p6-table-text)'},
  itemStyle: {color: 'var(--p6-table-text)'},
  cursor: {fill: 'var(--p6-table-row-hover)'},
} as const;
export const p6ChartMargins={top:12,right:16,bottom:12,left:12} as const;
/** Stable resize/fullscreen and reduced-motion baseline: never animate quantitative geometry. */
export const p6ChartMotion={isAnimationActive:false} as const;
export const p6ChartSeries={primary:'#4f46e5',secondary:'#0ea5e9',positive:'#10b981',attention:'#f59e0b',negative:'#f43f5e',neutral:'#64748b'} as const;
export const p6ChartColors={indigo:p6ChartSeries.primary,sky:p6ChartSeries.secondary,emerald:p6ChartSeries.positive,amber:p6ChartSeries.attention,rose:p6ChartSeries.negative,slate:p6ChartSeries.neutral} as const;
/** SVG counterparts of semantic badges: shared, subtle and theme-aware. */
export const p6DiagramTones={positive:'fill-emerald-100 dark:fill-emerald-950',attention:'fill-amber-100 dark:fill-amber-950',negative:'fill-rose-100 dark:fill-rose-950',neutral:'fill-slate-100 dark:fill-slate-800'} as const;
/** Stable metric identities, shared by Commerce, Project and future modules. */
export const p6ChartMetrics={count:p6ChartSeries.primary,pipeline:p6ChartSeries.primary,forecast:p6ChartSeries.secondary,planned:p6ChartSeries.primary,actual:p6ChartSeries.secondary,capacity:p6ChartSeries.positive,cost:p6ChartSeries.negative,revenue:p6ChartSeries.positive,margin:p6ChartSeries.primary,otd:p6ChartSeries.positive,satisfaction:p6ChartSeries.secondary,risk:p6ChartSeries.negative} as const;
export function p6MoneyAxis(value:number){return new Intl.NumberFormat('fr-FR',{notation:'compact',maximumFractionDigits:1}).format(value)+' €';}
export function p6PercentAxis(value:number){return new Intl.NumberFormat('fr-FR',{maximumFractionDigits:0}).format(value)+' %';}
export function p6CountAxis(value:number){return formatP6Number(value)+' opportunités';}
/** Tooltip formatting preserves missing values instead of coercing them to zero. */
export function p6ChartValue(value:unknown,unit:'€'|'%'|'opportunités'){
  if(typeof value!=='number'||!Number.isFinite(value))return 'Non renseigné';
  return unit==='€'?formatP6Currency(value):unit==='%'?formatP6Percent(value,{precision:1}):p6CountAxis(value);
}
