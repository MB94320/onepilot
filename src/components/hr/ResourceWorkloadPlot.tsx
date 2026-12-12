'use client';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {useId} from 'react';
import {Bar,Cell,CartesianGrid,ComposedChart,LabelList,Line,ReferenceLine,ResponsiveContainer,Tooltip} from 'recharts';
import {P6ChartXAxis,P6ChartYAxis} from '@/components/p6/P6ChartFormatting';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {P6Button} from '@/components/p6/P6Primitives';
import {resourceSeriesMark,resourceLocalizedWorkloadSeries,resourceWorkloadChartCopy,resourceWorkloadPeriodLabel,resourceWorkloadComparisonBands,resourceScenarioSeries,resourceVisibleComparisonBands,type ResourceWorkloadScenario,type ResourceWorkloadFocus,type ResourceChartShape,type ResourceWorkloadAxisScale} from '@/lib/hr/resourceWorkloadChart';

export type ResourceWorkloadPlotRow={name:string;from?:string;to?:string;capacity:number|null;observedCapacity:number|null;planned:number|null;assigned:number|null;actual:number|null;available:number|null;overload:number|null;forecastComparable?:boolean|number;assignmentComparable?:boolean|number};

/** Shared plot only: consumes already converted canonical measures. It never
 * calculates capacity, maps assignments to forecast, or selects another unit's
 * dataset. The caller owns scope, permissions, periods and the Golden frame.
 * Being a component also keeps the generic chart enhancer from adding a label
 * to every bar of this dense, combined analysis. */
export function ResourceWorkloadPlot({rows,shape='combined',hidden=[],focus='loads',scenario='both',showApproved=false,todayIndex=-1,periodScale,formatValue,onToggleSeries}:{rows:ResourceWorkloadPlotRow[];shape?:ResourceChartShape;hidden?:readonly string[];focus?:ResourceWorkloadFocus;scenario?:ResourceWorkloadScenario;showApproved?:boolean;todayIndex?:number;periodScale?:ResourceWorkloadAxisScale;formatValue:(value:unknown)=>string;onToggleSeries?:(key:string)=>void}){
 const english=useP6SelectorLanguage()==='EN',locale=english?'en':'fr';
 const copy=resourceWorkloadChartCopy(english),seriesList=resourceLocalizedWorkloadSeries(english);
 const id=useId().replaceAll(':',''),number=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?value:null;
 const bands=resourceVisibleComparisonBands(focus,scenario,hidden);
 const hasBands=bands.forecast||bands.actual;
 const lastActual=rows.findLastIndex(row=>number(row.actual)!==null);
 const data=rows.map((row,index)=>({...row,actualLabel:index===lastActual?row.actual:null,...resourceWorkloadComparisonBands(row)}));
 const activeSeries=seriesList.filter(series=>resourceScenarioSeries(scenario,series.key,showApproved));
 const hasVisibleMeasures=data.some(row=>
  activeSeries.some(series=>!hidden.includes(series.key)&&number(row[series.key])!==null)||
  (bands.forecast&&row.forecastDeltaBand!==null)||(bands.actual&&row.actualDeltaBand!==null));
 const numericLabel=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?new Intl.NumberFormat(english?'en-GB':'fr-FR',{maximumFractionDigits:2}).format(value):'';
 return <div data-p6-workload-scenario={scenario} data-p6-workload-focus={focus} data-p6-workload-shape={shape} className="flex h-full min-h-0 min-w-0 flex-col"><div className="min-h-0 min-w-0 flex-1 overflow-hidden" data-p6-workload-plot>{hasVisibleMeasures?<ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
  <ComposedChart data={data} margin={{top:28,right:24,bottom:12,left:8}}>
   <defs>
    <pattern id={id+'-available'} width="7" height="7" patternUnits="userSpaceOnUse"><path d="M-1 1L1-1M0 7L7 0M6 8L8 6" stroke="#0284c7" strokeWidth="1" opacity="0.35"/></pattern>
    <pattern id={id+'-overload'} width="7" height="7" patternUnits="userSpaceOnUse"><path d="M-1 1L1-1M0 7L7 0M6 8L8 6" stroke="#e11d48" strokeWidth="1" opacity="0.45"/></pattern>
   </defs>
   <CartesianGrid stroke="var(--p6-table-border)" vertical={false}/>
   <P6ChartXAxis dataKey="name" tickFormatter={name=>{const row=rows.find(row=>row.name===name);return resourceWorkloadPeriodLabel(row?.from??'',row?.to??'',String(name),periodScale,locale);}} tick={{fill:'var(--p6-table-text)',fontSize:11}}/>
   <P6ChartYAxis domain={[(minimum:number)=>minimum<0?minimum*1.12:0,(maximum:number)=>maximum>0?maximum*1.12:1]} tick={{fill:'var(--p6-table-text)',fontSize:11}} tickFormatter={numericLabel}/>
   <Tooltip content={({active,payload,label})=>!active||!payload?.length?null:<div className="max-w-sm rounded-lg border p-3 text-xs shadow-lg" style={{background:'var(--p6-table-background)',color:'var(--p6-table-text)',borderColor:'var(--p6-table-border)'}}><p className="mb-2 font-semibold">{(()=>{const row=rows.find(row=>row.name===label);return row?.from&&row?.to?formatP6Date(row.from,{locale})+' → '+formatP6Date(row.to,{locale}):String(label??'');})()}</p>{payload.filter(item=>item.value!==null&&item.value!==undefined).map(item=>{const band=String(item.dataKey).endsWith('DeltaBand'),value=item.value,over=Array.isArray(value)&&Number(value[1])>Number(value[0])&&Boolean((item.payload as Record<string,unknown>)[String(item.dataKey)==='forecastDeltaBand'?'forecastOverloaded':'actualOverloaded']),color=band?(over?'#e11d48':'#0284c7'):String(item.color??'#64748b');return <div key={String(item.dataKey)} className="flex items-center gap-2 py-0.5"><span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{background:band?`repeating-linear-gradient(135deg,transparent,transparent 2px,${color} 2px,${color} 3px)`:color,border:band?`1px solid ${color}`:undefined}}/><span>{String(item.name)} : <strong>{Array.isArray(value)&&value.length===2?formatValue(Math.abs(Number(value[1])-Number(value[0]))):formatValue(value)}</strong></span></div>;})}{payload[0]?.payload?.['Ressources du périmètre']!==undefined&&<p className="mt-2 border-t pt-2 opacity-80">{copy.tooltipCoverage(String(payload[0].payload['Ressources calculables']),String(payload[0].payload['Ressources du périmètre']))}</p>}</div>}/>

   {hasBands&&<><P6ChartXAxis xAxisId="delta" dataKey="name" hide/>{bands.forecast&&<Bar xAxisId="delta" dataKey="forecastDeltaBand" name={copy.forecastDelta} maxBarSize={72} isAnimationActive={false}>{data.map((row,index)=><Cell key={index} fill={`url(#${id}-${row.forecastOverloaded?'overload':'available'})`} stroke={row.forecastOverloaded?'#e11d48':'#0284c7'} strokeOpacity={0.25}/>)}</Bar>}{bands.actual&&<Bar xAxisId="delta" dataKey="actualDeltaBand" name={copy.assignedDelta} maxBarSize={72} isAnimationActive={false}>{data.map((row,index)=><Cell key={index} fill={`url(#${id}-${row.actualOverloaded?'overload':'available'})`} stroke={row.actualOverloaded?'#e11d48':'#0284c7'} strokeOpacity={0.25}/>)}</Bar>}</>}
   {todayIndex>=0&&rows[todayIndex]&&<ReferenceLine x={rows[todayIndex].name} stroke="#e11d48" strokeDasharray="5 4" label={{value:copy.today,position:'insideTopRight',fill:'var(--p6-table-text)',fontSize:10}}/>}
   {activeSeries.map(series=>resourceSeriesMark(shape,series.key)==='bar'
    ?<Bar key={series.key} isAnimationActive={false} dataKey={series.key} name={series.label} fill={series.color} hide={series.key==='actual'?!showApproved:hidden.includes(series.key)} maxBarSize={32}>{series.key==='actual'&&<LabelList dataKey="actualLabel" position="top" fontSize={11} fill="var(--p6-table-text)" formatter={numericLabel}/>}</Bar>
    :<Line key={series.key} type="linear" dataKey={series.key} name={series.label} stroke={series.color} strokeWidth={series.key==='capacity'?3.5:series.key==='actual'?2.5:2} strokeDasharray={series.key==='capacity'?'5 3':undefined} dot={rows.length<=31?{r:2}:false} activeDot={{r:5}} hide={series.key==='actual'?!showApproved:hidden.includes(series.key)} isAnimationActive={false} connectNulls={false}>
      {series.key==='actual'&&<LabelList dataKey="actualLabel" position="top" fontSize={11} fill="var(--p6-table-text)" formatter={numericLabel}/>}
     </Line>)}
  </ComposedChart>
 </ResponsiveContainer>:<p role="status" className="flex h-full items-center justify-center px-4 text-center text-sm text-slate-600 dark:text-slate-300">{copy.noVisibleMeasures}</p>}</div><div role="group" aria-label={copy.legend} className="flex shrink-0 flex-wrap justify-center gap-x-2 gap-y-1 pt-2">{seriesList.filter(series=>resourceScenarioSeries(scenario,series.key,true)).map(series=><P6Button key={series.key} variant="ghost" style={{minHeight:24,padding:'2px 6px',fontSize:11}} aria-pressed={series.key==='actual'?showApproved:!hidden.includes(series.key)} aria-label={series.label} onClick={()=>onToggleSeries?.(series.key)} disabled={!onToggleSeries}><span aria-hidden className="h-2 w-2 shrink-0 rounded-sm" style={{background:series.color,opacity:(series.key==='actual'?!showApproved:hidden.includes(series.key))?0.25:1}}/><span className={(series.key==='actual'?!showApproved:hidden.includes(series.key))?'line-through opacity-60':''}>{copy.seriesShort[series.key]}</span></P6Button>)}{hasBands&&<><span className="inline-flex items-center gap-1 text-xs"><span aria-hidden className="h-3 w-5 border border-sky-600" style={{background:'repeating-linear-gradient(135deg,transparent,transparent 3px,#0284c7 3px,#0284c7 4px)'}}/>{copy.underload}</span><span className="inline-flex items-center gap-1 text-xs"><span aria-hidden className="h-3 w-5 border border-rose-600" style={{background:'repeating-linear-gradient(135deg,transparent,transparent 3px,#e11d48 3px,#e11d48 4px)'}}/>{copy.overload}</span></>}</div></div>;
}
