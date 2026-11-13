'use client';
import {useState,type ReactNode} from 'react';
import {P6ChartCard,type P6ChartExportConfig} from '@/components/p6/P6ChartCard';
import {P6ChartReadout} from '@/components/p6/P6ChartComposition';
import {P6Button,P6Drawer} from '@/components/p6/P6Primitives';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {p6ChartExactValue} from '@/lib/p6-ui/chartPresentation';
import {p6CopyDataText} from '@/lib/p6-ui/copyData';
import {resourceChartSummary} from '@/lib/hr/resourceChartSummary';
import {resourceWorkloadPeriodLabel} from '@/lib/hr/resourceWorkloadChart';
import {useResourceCapabilities} from './ResourceCapabilities';
import {ResourceDataTable} from './ResourceDataTable';
import {GoldenFilterPanel} from '@/components/golden/GoldenPage';

/** Compact key figures shared by RH and its Project projection. Full data
 * stays in the detail table; no second workload calculation happens here. */
export function ResourceChartKeySummary({config,formatValue=p6ChartExactValue,keys=['capacity','actual','overload'],compact=false}:{config:P6ChartExportConfig;formatValue?:(value:unknown,unit?:string)=>string;keys?:readonly string[];compact?:boolean}){
 const summary=resourceChartSummary(config),items=summary.kind==='donut'?[]:summary.items.filter(series=>keys.includes(series.key));
 return <p className={compact?"grid grid-cols-2 gap-x-3 gap-y-2 px-4 pt-2 text-xs sm:grid-cols-3 lg:grid-cols-6":"flex flex-wrap gap-x-4 gap-y-1 px-4 pt-2 text-xs"}>{items.map(series=>{const point=series.key==='overload'?series.maximum:series.last,row=config.data.find(row=>row[config.nameKey]===point?.name),period=point?resourceWorkloadPeriodLabel(String(row?.from??''),String(row?.to??''),point.name):'';return <span key={series.key} className={compact?'min-w-0':undefined}>{compact?({capacity:'Capacité prévue',planned:'Planifié recensé',assigned:'Affecté',actual:'Réel approuvé',available:'Disponibilité',overload:'Surcharge individuelle'} as Record<string,string>)[series.key]??series.label:series.key==='capacity'?'Capacité prévue':series.key==='actual'?'Réel approuvé':series.key==='overload'?'Surcharge maximale connue':series.label} : <strong className={compact?"block font-medium":"font-medium"}>{formatValue(point?.value,series.unit??config.unit)}</strong>{point&&(compact?<span className="block text-slate-500 dark:text-slate-400">{period}</span>:<> · {series.key==='overload'?'pic':'dernier connu'}, {period}</>)}</span>;})}</p>;
}

/** Canonical Golden frame, not a second chart design/engine. Only bounded
 * presentation and the existing Resources export decision are domain-specific. */
export function ResourceChartCard({title,description,config:sourceConfig,children,controls,primaryControls,readoutActions,compactSummary=false,summaryValueFormat=p6ChartExactValue,pointLabel='période(s)',collapsibleControls=false,detailFields=[],expanded,onExpandedChange}:{title:string;description:string;config:P6ChartExportConfig;children:ReactNode;controls?:ReactNode;primaryControls?:ReactNode;readoutActions?:ReactNode;compactSummary?:boolean;summaryValueFormat?:(value:unknown,unit?:string)=>string;pointLabel?:string;collapsibleControls?:boolean;detailFields?:readonly string[];expanded?:boolean;onExpandedChange?:(expanded:boolean)=>void}){
 const cap=useResourceCapabilities(),[detail,setDetail]=useState(false);
 const config={...sourceConfig,data:sourceConfig.data.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key,typeof value==='number'&&!Number.isFinite(value)?null:value])))};
 const summary=resourceChartSummary(config);
 const framedConfig={...config,series:config.series.map(series=>({...series,label:series.label+((series.unit??config.unit)?' ('+(series.unit??config.unit)?.trim()+')':'')}))};
 const columns=[{key:config.nameKey,label:'Libellé',value:(row:Record<string,string|number|null>)=>row[config.nameKey]},...config.series.map(series=>({key:series.key,label:series.label+((series.unit??config.unit)?' ('+(series.unit??config.unit)?.trim()+')':''),value:(row:Record<string,string|number|null>)=>row[series.key],render:(row:Record<string,string|number|null>)=>summaryValueFormat(row[series.key],series.unit??config.unit)}))];
 columns.push(...detailFields.map(key=>({key,label:key,value:(row:Record<string,string|number|null>)=>row[key],render:(row:Record<string,string|number|null>)=>row[key]===null?'Non disponible':p6ChartExactValue(row[key])})));
 const rows=config.data.map((row,index)=>({...row,id:'point-'+index}));
 const coverage=config.data.flatMap(row=>typeof row['Ressources calculables']==='number'&&typeof row['Ressources du périmètre']==='number'?[{known:row['Ressources calculables'],population:row['Ressources du périmètre']}]:[]);
 const span=(values:number[])=>{const low=Math.min(...values),high=Math.max(...values);return low===high?String(low):low+'–'+high;};
 const coverageText=coverage.length?`Ressources calculables : ${[...new Set(coverage.map(row=>row.known+'/'+row.population))].join(' · ')} (${span(coverage.map(row=>row.population-row.known))} exclue(s) selon la période)` : '';
 const bounds=config.data.length&&typeof config.data[0].from==='string'&&typeof config.data.at(-1)?.to==='string'?`${formatP6Date(config.data[0].from)} — ${formatP6Date(String(config.data.at(-1)?.to))}`:'';

 const summaryContent=<>
  {config.data.length*config.series.length<=12&&summaryValueFormat===p6ChartExactValue?<P6ChartReadout config={config}/>:<div className="px-4 py-1 text-xs">
   {summary.kind==='donut'?<><p className="mb-2 font-semibold">{summary.complete?`Répartition · total ${p6ChartExactValue(summary.total,config.series[0]?.unit??config.unit)}`:'Répartition non calculable : données manquantes.'}</p><dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">{summary.items.map(item=><div key={item.name} className="flex min-w-0 items-start justify-between gap-3"><dt className="min-w-0 break-words"><span aria-hidden className="mr-1 inline-block h-2 w-2 rounded-sm" style={{background:item.color}}/>{item.name}</dt><dd className="shrink-0">{p6ChartExactValue(item.value,config.series[0]?.unit??config.unit)}{item.percentage===null?'':` · ${new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1}).format(item.percentage)} %`}</dd></div>)}</dl>{summary.omitted>0&&<p className="mt-2 text-slate-500">{summary.omitted} autres catégories dans le détail.</p>}</>:<><dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 lg:grid-cols-3 xl:grid-cols-6">{summary.items.map(series=><div key={series.key} className="min-w-0"><dt className="font-medium"><span aria-hidden className="mr-1 inline-block h-2 w-2 rounded-sm" style={{background:series.color}}/>{series.label}</dt><dd className="mt-0.5 text-slate-600 dark:text-slate-300">{!series.known?'Mesure non disponible':series.minimum?.value===series.maximum?.value?<span title={series.last?.name}>{summaryValueFormat(series.last?.value,series.unit??config.unit)}{series.known>1?' · constante':''}</span>:<><span title={series.minimum?.name}>Min. {summaryValueFormat(series.minimum?.value,series.unit??config.unit)}</span> · <span title={series.maximum?.name}>Max. {summaryValueFormat(series.maximum?.value,series.unit??config.unit)}</span> · <span title={series.last?.name}>Dernier {summaryValueFormat(series.last?.value,series.unit??config.unit)}</span></>}{series.missing>0&&<> · {series.missing}/{summary.points} non renseignées</>}</dd></div>)}</dl></>}
  </div>}
 </>;
 const readout=<div data-p6-surface-legend className="border-t border-slate-200 dark:border-slate-700">
  {compactSummary?<><ResourceChartKeySummary compact config={config} formatValue={summaryValueFormat} keys={compactSummary?['capacity','planned','assigned','actual','available','overload']:undefined}/><details className="px-4 py-1 text-xs"><summary className="cursor-pointer text-slate-600 dark:text-slate-300">Minima, maxima et couverture des {config.series.length} séries</summary>{summaryContent}</details></>:summaryContent}
  <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2 text-xs"><span className="text-slate-500 dark:text-slate-400">{compactSummary?[bounds,`${config.data.length} ${pointLabel}`,coverageText].filter(Boolean).join(' · '):<>{config.data.length} {pointLabel} · valeurs sources conservées dans le détail.</>}</span><div className="flex flex-wrap items-center gap-2">{readoutActions}<P6Button variant="secondary" onClick={()=>setDetail(true)}>Données détaillées ({config.data.length})</P6Button></div></div>
 </div>;
 const controlSummary=primaryControls?config.unit:[config.unit,config.data[0]?.from??config.data[0]?.[config.nameKey],config.data.length>1?config.data.at(-1)?.to??config.data.at(-1)?.[config.nameKey]:null].filter(Boolean).join(' · ');
 return <><P6ChartCard expanded={expanded} onExpandedChange={onExpandedChange} title={title} description={description} exportConfig={framedConfig} legend={controls?<GoldenFilterPanel title="Réglages du graphique" summary={controlSummary} embedded defaultOpen={Boolean(primaryControls)} responsiveInline={!compactSummary&&!collapsibleControls}><div className="space-y-3">{primaryControls}{controls}</div></GoldenFilterPanel>:primaryControls} canCopy={cap.canExport&&config.data.length>0} canExport={cap.canExport} copyData={cap.canExport?p6CopyDataText(config.data,columns):undefined} readoutContent={readout}>{children}</P6ChartCard>
  {detail&&<P6Drawer title={title+' · données'} subtitle={description} onClose={()=>setDetail(false)} size="xl" expandable><ResourceDataTable label="Valeurs exactes de la visualisation" rows={rows} columns={columns} contextKey="rh-chart-detail"/></P6Drawer>}
 </>;
}
export function GovernedResourceChartCard({exportConfig,...props}:{title:string;description:string;exportConfig:P6ChartExportConfig;children:ReactNode}){
 return <ResourceChartCard {...props} config={exportConfig}/>;
}
