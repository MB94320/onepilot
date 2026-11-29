'use client';
import {useState} from 'react';
import {P6ChartCard} from '@/components/p6/P6ChartCard';
import {P6Button,P6Drawer,P6EmptyState,P6SectionCard} from '@/components/p6/P6Primitives';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {GoldenFilterPanel} from '@/components/golden/GoldenPage';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {ResourceWorkloadViewControls} from '@/components/hr/ResourceWorkloadViewControls';
import {ResourceWorkloadPlot} from '@/components/hr/ResourceWorkloadPlot';
import {ResourceChartKeySummary} from '@/components/hr/ResourceChartCard';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {resourceLocalizedWorkloadSeries,resourceWorkloadChartCopy} from '@/lib/hr/resourceWorkloadChart';
import type {ResourceWorkloadUnit} from '@/lib/hr/resourceWorkloadUnits';
import type {ProjectWorkloadChartProjection} from '@/lib/projects/projectWorkloadChartProjection';
import {p6CopyDataText} from '@/lib/p6-ui/copyData';
import {projectResourceSourceState} from '@/lib/projects/projectResourceSourceState';

/** Same Golden frame and workload plot as RH. Only this project's approved
 * aggregate projection is accepted; no browser-side contract/cost data. */
export function ProjectResourceWorkloadChart({projection,canExport=false,source:sourceState}:{projection?:ProjectWorkloadChartProjection|null;canExport?:boolean;source?:ReturnType<typeof projectResourceSourceState>}){
 const [context,setContext]=useWorkspaceQuery({unit:'hours',hidden:'',focus:'deltas',scenario:'both',approved:'0'},{unit:'project_workload_unit',hidden:'project_workload_hidden',focus:'project_workload_focus',scenario:'project_workload_scenario',approved:'project_workload_approved'});
 const [detail,setDetail]=useState(false);
 const english=useP6SelectorLanguage()==='EN',locale=english?'en':'fr',copy=resourceWorkloadChartCopy(english);
 const text=(fr:string,en:string)=>english?en:fr;
 const title=text('Capacité, charges et disponibilité du projet','Project capacity, workload and availability');
 const unit:ResourceWorkloadUnit=context.unit==='days'?'days':context.unit==='fte'?'fte':'hours';
 const series=resourceLocalizedWorkloadSeries(english),unitLabel=copy.unitLabels[unit];
 const exportLabels={
  ...Object.fromEntries(series.map(item=>[item.key,item.label+' ('+unitLabel+')'])),
  'Ressources calculables':copy.known,
  'Ressources du périmètre':copy.population,
  'Total capacité complet':copy.totalCapacity+' ('+unitLabel+')',
  'Total affecté complet':copy.totalAssigned+' ('+unitLabel+')',
  'Affecté hors comparaison (h)':copy.excluded,
 };
 const hidden=context.hidden.split(',').filter(key=>series.some(row=>row.key===key));
 const source=projection?.units[unit]??[];
 const rows=source.map(row=>({name:formatP6Date(row.from,{locale})+' → '+formatP6Date(row.to,{locale}),from:row.from,to:row.to,capacity:row.capacity,observedCapacity:row.observedCapacity,planned:row.planned,assigned:row.assigned,actual:row.actual,available:row.available,overload:row.overload,forecastComparable:row.forecastComparable?1:0,'Ressources calculables':row.comparablePopulation,'Ressources du périmètre':row.population,'Total capacité complet':row.totalCapacity,'Total affecté complet':row.totalAssigned,'Affecté hors comparaison (h)':row.excludedAssignedHours}));
 const periodCell=(period:string)=><span className="block min-w-[7rem] max-w-[12rem] whitespace-normal leading-snug">{period}</span>;
 const columns=[{key:'name',label:copy.period,value:(row:typeof rows[number])=>row.name,render:(row:typeof rows[number])=>periodCell(row.name),filter:{kind:'text' as const}},...series.map(item=>({key:item.key,label:item.label+' ('+unitLabel+')',value:(row:typeof rows[number])=>row[item.key],render:(row:typeof rows[number])=>formatValue(row[item.key]),filter:{kind:'number' as const}}))];
 const formatMeasure=(value:unknown,displayUnit:ResourceWorkloadUnit)=>typeof value==='number'&&Number.isFinite(value)?new Intl.NumberFormat(english?'en-GB':'fr-FR',{maximumFractionDigits:3}).format(value)+' '+copy.unitShort[displayUnit]:copy.unavailable;
 const formatValue=(value:unknown)=>formatMeasure(value,unit);
 const conversionNotes=[...new Set(source.flatMap(row=>row.conversionReasons))];
 const partialCoverage=source.some(row=>row.excludedPopulation>0);
 const populationRatios=[...new Set(source.map(row=>row.comparablePopulation+'/'+row.population))].join(' · ');
 const sourceLimits=(row:typeof source[number])=>{
  const reasons=[...row.conversionReasons,...row.planningReasons];
  if(!english&&reasons.length) return reasons.join(' ');
  const limits=[
   row.conversionReasons.length>0?text('Capacité ou conversion incomplète pour certaines ressources.','Capacity or conversion is incomplete for some resources.'):null,
   row.planningReasons.length>0?text('Données de planification incomplètes.','Planning data is incomplete.'):null,
  ].filter(Boolean).join(' ');
  return limits||text('Sources recensées ci-dessus.','Recorded source coverage is shown above.');
 };
 const today=projection?.measurementDate??'';
 const controls=<div className="space-y-2">
  {partialCoverage&&<p role="status" className="text-xs font-medium text-amber-800 dark:text-amber-200">{text(`Comparaison partielle : ${populationRatios} ressources calculables dans les trois unités. Totaux complets dans le détail.`,`Partial comparison: ${populationRatios} measurable resources in all three units. See details for full totals.`)}</p>}
  <div className="flex flex-wrap items-center justify-between gap-3">
   <p className="text-xs">{projection?formatP6Date(projection.startDate,{locale})+' → '+formatP6Date(projection.endDate,{locale}):text('Horizon WBS non disponible','WBS horizon unavailable')} · {text('par mois','monthly')}</p>

  </div>
  {context.focus==='deltas'&&<p className="text-xs text-slate-600 dark:text-slate-300">{copy.explainDelta}</p>}
  {conversionNotes.length>0&&<p role="status" className="text-xs text-amber-800 dark:text-amber-200">{text(conversionNotes.join(' '),'Capacity or conversion is unavailable for some resources. See details for coverage by period.')}</p>}
 </div>;
 const state=sourceState??projectResourceSourceState({selected:true,loading:false,failed:false,available:!!projection},english);
 if(state.status!=='ready')return <P6SectionCard title={title} description={text('Mesures canoniques Ressources, filtrées au projet.','Canonical resource measures for this project.')}><div role="status"><P6EmptyState title={state.title} description={state.description}/></div></P6SectionCard>;
 return <><P6ChartCard title={title} description={(partialCoverage?text('Comparaison partielle sur ressources calculables · ','Partial comparison of measurable resources · '):'')+text('Planifié, affecté et réel approuvé distincts · disponibilité après tous engagements.','Planned, assigned and approved hours are shown separately. Availability includes all commitments.')} exportConfig={{type:'line',data:rows,nameKey:'name',unit:unitLabel,series,columnLabels:exportLabels}} legend={<GoldenFilterPanel defaultOpen title={text('Réglages du graphique','Chart settings')} summary={unitLabel} embedded><div className="space-y-3"><ResourceWorkloadViewControls scenario={context.scenario==='forecast'?'forecast':context.scenario==='actual'?'actual':'both'} focus={context.focus==='deltas'?'deltas':'loads'} unit={unit} onScenario={scenario=>setContext({scenario})} onFocus={focus=>setContext({focus})} onUnit={unit=>setContext({unit})}/></div><p className="mb-2 text-xs">{text('Conversion par ressource et période, selon les contrats et calendriers applicables, avant agrégation.','Conversions use each resource’s contract and calendar for the period before aggregation.')}</p>{controls}</GoldenFilterPanel>} canCopy={canExport&&rows.length>0} canExport={canExport} copyData={canExport?p6CopyDataText(rows,columns):undefined} readoutContent={<div data-p6-surface-legend className="space-y-2 border-t border-slate-200 px-4 py-2 text-xs dark:border-slate-700"><ResourceChartKeySummary config={{type:'line',data:rows,nameKey:'name',unit:unitLabel,series}} formatValue={formatValue} keys={['capacity','planned','assigned','actual','available','overload']} compact/><p>{text('La couverture du plan et du temps approuvé peut être partielle. Le temps non renseigné reste inconnu. Les ETP ne se cumulent pas entre périodes.','Plan and approved time coverage may be partial. Unrecorded time is unknown. FTE values cannot be added across periods.')}</p><P6Button onClick={()=>setDetail(true)} disabled={!rows.length}>{text('Données et couverture','Data and coverage')} ({rows.length})</P6Button></div>}>
  <ResourceWorkloadPlot rows={rows} periodScale="month" focus={context.focus==='deltas'?'deltas':'loads'} scenario={context.scenario==='forecast'?'forecast':context.scenario==='actual'?'actual':'both'} showApproved={context.approved==='1'} hidden={hidden} todayIndex={source.findIndex(row=>row.from<=today&&row.to>=today)} formatValue={formatValue} onToggleSeries={key=>key==='actual'?setContext({approved:context.approved==='1'?'0':'1'}):setContext({hidden:hidden.includes(key)?hidden.filter(item=>item!==key).join(','):[...hidden,key].join(',')})}/>
 </P6ChartCard>{detail&&<P6Drawer title={text('Charge du projet · données et couverture','Project workload · data and coverage')} onClose={()=>setDetail(false)} size="xl" expandable><P6DataTable label={text('Mesures canoniques du projet','Canonical project measures')} rows={rows.map((row,index)=>({...row,id:String(index)}))} columns={columns} initialDensity="compact" canCopy={canExport} canExport={canExport} copyMode="data"/><P6DataTable label={text('Couverture des sources','Source coverage')} rows={source.map(row=>({id:row.month,period:formatP6Date(row.from,{locale})+' → '+formatP6Date(row.to,{locale}),comparable:row.comparablePopulation+'/'+row.population,totalCapacity:row.totalCapacity,totalAssigned:row.totalAssigned,excludedHours:row.excludedAssignedHours,planned:row.planCoverage+'/'+row.population,actual:row.actualCoverage+'/'+row.population,reason:sourceLimits(row)}))} columns={[{key:'period',label:copy.period,value:r=>r.period,render:r=>periodCell(r.period)},{key:'comparable',label:text('Ressources calculables','Measurable resources'),value:r=>r.comparable},{key:'totalCapacity',label:text('Total capacité complet','Full capacity total'),value:r=>r.totalCapacity,displayValue:r=>formatValue(r.totalCapacity)},{key:'totalAssigned',label:text('Total affecté complet','Full assigned total'),value:r=>r.totalAssigned,displayValue:r=>formatValue(r.totalAssigned)},{key:'excludedHours',label:text('Affecté hors comparaison (h)','Assigned outside comparison (h)'),value:r=>r.excludedHours,displayValue:r=>formatMeasure(r.excludedHours,'hours')},{key:'planned',label:text('Avec plan daté','With dated plan'),value:r=>r.planned},{key:'actual',label:text('Avec Temps approuvé','With approved time'),value:r=>r.actual},{key:'reason',label:text('Limites','Limitations'),value:r=>r.reason}]} initialDensity="compact" canCopy={canExport} canExport={canExport} copyMode="data"/></P6Drawer>}</>;
}
