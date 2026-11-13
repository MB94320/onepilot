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
import {resourceWorkloadSeries} from '@/lib/hr/resourceWorkloadChart';
import {resourceWorkloadUnitLabels,type ResourceWorkloadUnit} from '@/lib/hr/resourceWorkloadUnits';
import type {ProjectWorkloadChartProjection} from '@/lib/projects/projectWorkloadChartProjection';
import {p6CopyDataText} from '@/lib/p6-ui/copyData';
import {projectResourceSourceState} from '@/lib/projects/projectResourceSourceState';

/** Same Golden frame and workload plot as RH. Only this project's approved
 * aggregate projection is accepted; no browser-side contract/cost data. */
export function ProjectResourceWorkloadChart({projection,canExport=false,source:sourceState}:{projection?:ProjectWorkloadChartProjection|null;canExport?:boolean;source?:ReturnType<typeof projectResourceSourceState>}){
 const [context,setContext]=useWorkspaceQuery({unit:'hours',hidden:'',focus:'deltas',scenario:'both',approved:'0'},{unit:'project_workload_unit',hidden:'project_workload_hidden',focus:'project_workload_focus',scenario:'project_workload_scenario',approved:'project_workload_approved'});
 const [detail,setDetail]=useState(false);
 const unit:ResourceWorkloadUnit=context.unit==='days'?'days':context.unit==='fte'?'fte':'hours';
 const series=resourceWorkloadSeries.map(row=>({...row}));
 const hidden=context.hidden.split(',').filter(key=>series.some(row=>row.key===key));
 const source=projection?.units[unit]??[];
 const rows=source.map(row=>({name:formatP6Date(row.from)+' → '+formatP6Date(row.to),from:row.from,to:row.to,capacity:row.capacity,observedCapacity:row.observedCapacity,planned:row.planned,assigned:row.assigned,actual:row.actual,available:row.available,overload:row.overload,forecastComparable:row.forecastComparable?1:0,'Ressources calculables':row.comparablePopulation,'Ressources du périmètre':row.population,'Total capacité complet':row.totalCapacity,'Total affecté complet':row.totalAssigned,'Affecté hors comparaison (h)':row.excludedAssignedHours}));
 const columns=[{key:'name',label:'Période',value:(row:typeof rows[number])=>row.name,filter:{kind:'text' as const}},...series.map(item=>({key:item.key,label:item.label+' ('+resourceWorkloadUnitLabels[unit]+')',value:(row:typeof rows[number])=>row[item.key],render:(row:typeof rows[number])=>formatValue(row[item.key]),filter:{kind:'number' as const}}))];
 const formatValue=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?new Intl.NumberFormat('fr-FR',{maximumFractionDigits:3}).format(value)+' '+(unit==='fte'?'ETP':unit==='days'?'j.h':'h'):'Mesure non disponible';
 const notes=[...new Set(source.flatMap(row=>row.conversionReasons))];
 const today=projection?.measurementDate??'';
 const controls=<div className="space-y-2">
  {source.some(row=>row.excludedPopulation>0)&&<p role="status" className="text-xs font-medium text-amber-800 dark:text-amber-200">Comparaison partielle : {[...new Set(source.map(row=>row.comparablePopulation+'/'+row.population))].join(' · ')} ressources calculables, identiques dans les trois unités. Totaux complets dans le détail.</p>}
  <div className="flex flex-wrap items-center justify-between gap-3">
   <p className="text-xs">{projection?formatP6Date(projection.startDate)+' → '+formatP6Date(projection.endDate):'Horizon WBS non disponible'} · par mois</p>

  </div>
  {context.focus==='deltas'&&<p className="text-xs text-slate-600 dark:text-slate-300">Hachures : écart charge/capacité du périmètre affiché. La disponibilité tient aussi compte des autres engagements.</p>}
  {notes.length>0&&<p role="status" className="text-xs text-amber-800 dark:text-amber-200">{notes.join(' ')} Les séries sont conservées ; aucune conversion globale de remplacement.</p>}
 </div>;
 const state=sourceState??projectResourceSourceState({selected:true,loading:false,failed:false,available:!!projection});
 if(state.status!=='ready')return <P6SectionCard title="Capacité, charges et disponibilité du projet" description="Mesures canoniques Ressources, filtrées au projet."><div role="status"><P6EmptyState title={state.title} description={state.description}/></div></P6SectionCard>;
 return <><P6ChartCard title="Capacité, charges et disponibilité du projet" description={(source.some(row=>row.excludedPopulation>0)?'Comparaison partielle sur ressources calculables · ':'')+'Planifié, affecté et réel approuvé distincts · disponibilité après tous engagements.'} exportConfig={{type:'line',data:rows,nameKey:'name',unit:resourceWorkloadUnitLabels[unit],series}} legend={<GoldenFilterPanel defaultOpen title="Réglages du graphique" summary={resourceWorkloadUnitLabels[unit]} embedded><div className="space-y-3"><ResourceWorkloadViewControls scenario={context.scenario==='forecast'?'forecast':context.scenario==='actual'?'actual':'both'} focus={context.focus==='deltas'?'deltas':'loads'} unit={unit} onScenario={scenario=>setContext({scenario})} onFocus={focus=>setContext({focus})} onUnit={unit=>setContext({unit})}/></div><p className="mb-2 text-xs">Population du projet · conversion individuelle datée avant agrégation selon les contrats et calendriers applicables.</p>{controls}</GoldenFilterPanel>} canCopy={canExport&&rows.length>0} canExport={canExport} copyData={canExport?p6CopyDataText(rows,columns):undefined} readoutContent={<div data-p6-surface-legend className="space-y-2 border-t border-slate-200 px-4 py-2 text-xs dark:border-slate-700"><ResourceChartKeySummary config={{type:'line',data:rows,nameKey:'name',unit:resourceWorkloadUnitLabels[unit],series}} formatValue={formatValue} keys={['capacity','planned','assigned','actual','available','overload']} compact/><p>Plan et réel recensés ne prouvent pas une couverture complète. Une absence de Temps reste inconnue ; les ETP de périodes différentes ne s’additionnent pas.</p><P6Button onClick={()=>setDetail(true)} disabled={!rows.length}>Données et couverture ({rows.length})</P6Button></div>}>
  <ResourceWorkloadPlot rows={rows} periodScale="month" focus={context.focus==='deltas'?'deltas':'loads'} scenario={context.scenario==='forecast'?'forecast':context.scenario==='actual'?'actual':'both'} showApproved={context.approved==='1'} hidden={hidden} todayIndex={source.findIndex(row=>row.from<=today&&row.to>=today)} formatValue={formatValue} onToggleSeries={key=>key==='actual'?setContext({approved:context.approved==='1'?'0':'1'}):setContext({hidden:hidden.includes(key)?hidden.filter(item=>item!==key).join(','):[...hidden,key].join(',')})}/>
 </P6ChartCard>{detail&&<P6Drawer title="Charge du projet · données et couverture" onClose={()=>setDetail(false)} size="xl" expandable><P6DataTable label="Mesures canoniques du projet" rows={rows.map((row,index)=>({...row,id:String(index)}))} columns={columns} initialDensity="compact" canCopy={canExport} canExport={canExport} copyMode="data"/><P6DataTable label="Couverture des sources" rows={source.map(row=>({id:row.month,period:formatP6Date(row.from)+' → '+formatP6Date(row.to),comparable:row.comparablePopulation+'/'+row.population,totalCapacity:row.totalCapacity,totalAssigned:row.totalAssigned,excludedHours:row.excludedAssignedHours,planned:row.planCoverage+'/'+row.population,actual:row.actualCoverage+'/'+row.population,reason:[...row.conversionReasons,...row.planningReasons].join(' ')||'Sources recensées ci-dessus.'}))} columns={[{key:'period',label:'Période',value:r=>r.period},{key:'comparable',label:'Ressources calculables',value:r=>r.comparable},{key:'totalCapacity',label:'Total capacité complet',value:r=>r.totalCapacity},{key:'totalAssigned',label:'Total affecté complet',value:r=>r.totalAssigned},{key:'excludedHours',label:'Affecté hors comparaison (h)',value:r=>r.excludedHours},{key:'planned',label:'Avec plan daté',value:r=>r.planned},{key:'actual',label:'Avec Temps approuvé',value:r=>r.actual},{key:'reason',label:'Limites',value:r=>r.reason}]} initialDensity="compact" canCopy={canExport} canExport={canExport} copyMode="data"/></P6Drawer>}</>;
}
