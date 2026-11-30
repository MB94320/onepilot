'use client';
import {ChevronDown} from 'lucide-react';
import {Cell,Pie,PieChart,ResponsiveContainer,Tooltip} from 'recharts';
import {p6ChartMotion,p6ChartTooltip} from '@/lib/p6-ui/chartStyle';
import {p6ChartExactValue,p6DonutPresentation} from '@/lib/p6-ui/chartPresentation';
import type {P6ChartExportConfig} from './P6ChartCard';
import {getP6AnalyticsCopy} from '@/lib/p6-ui/analyticsCopy';
import {useP6SelectorLanguage} from './p6SelectorLanguage';

export function P6DonutPlot({config}:{config:P6ChartExportConfig}){
 const language=useP6SelectorLanguage();
 const copy=getP6AnalyticsCopy(language);
 const series=config.series[0];
 const model=p6DonutPresentation(config.data,config.nameKey,series?.key??'',language);
 if(!model.complete||model.total===null||model.total<=0)return <p role="status" className="flex h-full items-center justify-center text-center text-sm text-slate-500 dark:text-slate-400">{!model.complete?copy.distributionUnavailable:copy.noPositiveValues}</p>;
 return <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}><PieChart margin={{top:4,right:4,bottom:4,left:4}} accessibilityLayer><Pie {...p6ChartMotion} data={model.items} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius="48%" outerRadius="92%" paddingAngle={2}>{model.items.map((item,index)=><Cell key={`${item.name}-${index}`} fill={item.color}/>)}</Pie><Tooltip {...p6ChartTooltip} formatter={value=>p6ChartExactValue(value,series?.unit??config.unit,language)}/></PieChart></ResponsiveContainer>;
}

/** Exact values stay available to keyboard users and chart capture when details are collapsed. */
export function P6ChartReadout({config}:{config:P6ChartExportConfig}){
 const language=useP6SelectorLanguage();
 const copy=getP6AnalyticsCopy(language);
 const donut=config.type==='donut';
 const model=donut?p6DonutPresentation(config.data,config.nameKey,config.series[0]?.key??'',language):null;
 return <details data-p6-surface-legend className="group mt-auto border-t border-slate-200 dark:border-slate-700">
  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-2 text-xs font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-indigo-500 dark:text-slate-200 [&::-webkit-details-marker]:hidden">
   <span className="group-open:hidden">{copy.showData}</span>
   <span className="hidden group-open:inline">{copy.hideData}</span>
   <ChevronDown aria-hidden className="size-4 shrink-0 motion-safe:transition-transform group-open:rotate-180"/>
  </summary>
  <div data-p6-chart-readout className="px-4 pb-3">
  <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">{donut?copy.distribution:copy.exact}{model?.total!=null?` · ${copy.total} ${p6ChartExactValue(model.total,config.unit,language)}`:''}</p>
  <dl className="grid min-w-0 grid-cols-1 gap-x-5 gap-y-2 text-xs sm:grid-cols-2">{config.data.map((row,index)=>{
   const item=model?.items[index];
   return <div key={`${String(row[config.nameKey])}-${index}`} className="min-w-0 break-words"><dt className="flex items-start gap-2 font-medium text-slate-700 dark:text-slate-200">{item&&<span aria-hidden className="mt-1 h-2.5 w-2.5 shrink-0 rounded-sm" style={{background:item.value===null?'#64748b':item.color}}/>}<span>{String(row[config.nameKey]??copy.missing)}</span></dt><dd className="mt-0.5 text-slate-600 dark:text-slate-300">{config.series.map(series=><span key={series.key} className="mr-3 inline-block">{!donut&&<><span aria-hidden className="mr-1 inline-block h-2 w-2 rounded-sm" style={{background:typeof row[series.key]==='number'&&Number.isFinite(row[series.key])?series.color:'#64748b'}}/>{series.label} : </>}{p6ChartExactValue(row[series.key],series.unit??config.unit,language)}</span>)}{item?.percentage!=null&&<span>· {p6ChartExactValue(Math.round(item.percentage*10)/10,'%',language)}</span>}</dd></div>;
  })}</dl>
  </div>
 </details>;
}
