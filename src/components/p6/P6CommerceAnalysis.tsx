'use client';
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import type {ReactNode} from 'react';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {Bar,BarChart,CartesianGrid,Legend,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {commerceCoverageMeasure,commerceMetrics} from '@/lib/business/commerceMetrics';
import {p6ChartAxis,p6ChartGrid,p6ChartMargins,p6ChartMotion,p6ChartTooltip,p6ChartSeries} from '@/lib/p6-ui/chartStyle';
import {ProjectChartPanel} from '@/components/projects/ProjectChartPanel';
import {P6DataTable} from './P6DataTable';
import {P6EmptyState} from './P6Primitives';
import {P6CommerceChoropleth} from './P6CommerceChoropleth';
import {getP6CommerceAnalysisCopy,p6CommerceAnalysisStage} from '@/lib/p6-ui/commerceAnalysisCopy';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {formatP6Currency,formatP6Date,formatP6Percent,formatP6Month,formatP6Number} from '@/lib/p6-ui/formatters';
import {commerceMapTableContext,commerceOpportunityHref,commerceMapPartyHref,type CommerceCockpitReturnContext} from '@/lib/business/commerceContinuity';
import {commerceMapAssignment,commerceOpportunitiesInMapScope} from '@/lib/business/commerceGeography';
import {goldenDatasetSelectClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {useWorkspaceQuery} from './useWorkspaceQuery';
import {getP6GeographyCopy} from '@/lib/p6-ui/geographyCopy';
import {p6CountryLabel,p6RegionResolver,resolveP6Country} from '@/lib/p6-ui/worldGeography';
type Metrics=ReturnType<typeof commerceMetrics>;
const mapContext={geoMetric:'pipeline',geoAssignment:''};
function AnalysisChart({title,description,data,nameKey,valueKey,label,unit,canExport}:{title:string;description:string;data:Record<string,string|number|null>[];nameKey:string;valueKey:string;label:string;unit:'currency'|'count';canExport:boolean}){
 const language=useP6SelectorLanguage(),locale=language==='EN'?'en':'fr',copy=getP6CommerceAnalysisCopy(language);
 const display=(value:unknown)=>typeof value==='number' ? (unit==='currency'?formatP6Currency(value,{locale}):formatP6Number(value,{locale})) : copy.unavailable;
 const axisLabel=nameKey==='month'?copy.month:copy.stageOrDecision;
 const hasMeasuredValue=data.some(row=>typeof row[valueKey]==='number');
 const chartData=data.map(row=>({[nameKey]:nameKey==='month'?formatP6Month(row[nameKey],{locale}):row[nameKey],[valueKey]:row[valueKey]}));
 return <ProjectChartPanel title={title} description={description} canExport={canExport} canCopy={canExport}
   exportConfig={{type:'bar',data:chartData,nameKey,series:[{key:valueKey,label,color:p6ChartSeries.primary}],unit:unit==='currency'?' €':undefined,columnLabels:{[nameKey]:axisLabel}}}>
   {hasMeasuredValue?<ResponsiveContainer width="100%" height="100%" minWidth={1}>
    <BarChart data={chartData} margin={{...p6ChartMargins,bottom:24}}>
      <CartesianGrid {...p6ChartGrid}/>
      <XAxis {...p6ChartAxis} height={60} dataKey={nameKey} label={{value:axisLabel,position:'insideBottom',offset:0,fill:'var(--p6-table-text)',fontSize:11}}/>
      <YAxis {...p6ChartAxis} width={86} domain={[0,'auto']} allowDecimals={unit==='currency'} tickFormatter={display}/>
      <Tooltip {...p6ChartTooltip} formatter={(value,name)=>[display(value),name]}/>
      <Legend verticalAlign="top" height={28}/>
      <Bar {...p6ChartMotion} dataKey={valueKey} name={unit==='currency'?`${label} (EUR)`:label} fill={p6ChartSeries.primary}/>
    </BarChart>
   </ResponsiveContainer>:<P6EmptyState title={copy.noMeasure} description={copy.noObjects}/>}
 </ProjectChartPanel>;
}
/** Current-state cohort analytics, never fabricated stage history, billing or published Gate economics. */
export function P6CommerceCharts({metrics,canExport,leading,partialSource=false}:{metrics:Metrics;canExport:boolean;leading?:ReactNode;partialSource?:boolean}){
 const language=useP6SelectorLanguage(),copy=getP6CommerceAnalysisCopy(language);
 const stage=(value:string)=>p6CommerceAnalysisStage(value,language);
 return <P6ChartGrid>{leading}
  <AnalysisChart title={copy.funnel} description={copy.funnelHelp} data={metrics.stages.map(row=>({stage:stage(row.stage),volume:commerceCoverageMeasure(row.volume,partialSource)}))} nameKey="stage" valueKey="volume" label={copy.opportunities} unit="count" canExport={canExport}/>
  <AnalysisChart title={copy.grossStage} description={copy.stageAmountHelp} data={metrics.stages.map(row=>({stage:stage(row.stage),amount:commerceCoverageMeasure(row.amount,partialSource)}))} nameKey="stage" valueKey="amount" label={copy.grossStage} unit="currency" canExport={canExport}/>
  <AnalysisChart title={copy.weightedStage} description={copy.stageAmountHelp} data={metrics.stages.map(row=>({stage:stage(row.stage),amount:commerceCoverageMeasure(row.weighted,partialSource)}))} nameKey="stage" valueKey="amount" label={copy.weightedStage} unit="currency" canExport={canExport}/>
  <AnalysisChart title={copy.outcomes} description={copy.outcomesHelp} data={[...metrics.closedAmounts,{stage:copy.open,volume:metrics.openCount}].map(row=>({stage:stage(row.stage),volume:commerceCoverageMeasure(row.volume,partialSource)}))} nameKey="stage" valueKey="volume" label={copy.decisions} unit="count" canExport={canExport}/>
  <AnalysisChart title={copy.trend} description={metrics.trend.some(row=>row.measured<row.volume)?copy.trendHelp+' '+copy.trendPartial:copy.trendHelp} data={metrics.trend} nameKey="month" valueKey="amount" label={copy.createdAmount} unit="currency" canExport={canExport}/>
  <AnalysisChart title={copy.volumes} description={copy.volumesHelp} data={metrics.trend} nameKey="month" valueKey="volume" label={copy.opportunities} unit="count" canExport={canExport}/>
 </P6ChartGrid>;
}

export function P6CommerceAnalysis({metrics,orgId,returnContext,scopeLabel,periodLabel,partialSource=false,canExport}:{metrics:Metrics;orgId:string;returnContext:CommerceCockpitReturnContext;scopeLabel?:string;periodLabel?:string;partialSource?:boolean;canExport:boolean}){
 const language=useP6SelectorLanguage(),locale=language==='EN'?'en':'fr',copy=getP6CommerceAnalysisCopy(language);
 const geographyCopy=getP6GeographyCopy(language);
 const [{geoMetric,geoAssignment},updateMapContext]=useWorkspaceQuery(mapContext);
 const searchParams=useSearchParams();
 const byVolume=geoMetric==='opportunities';
 const amount=(value:number|null|undefined)=>formatP6Currency(value,{locale,fallback:geographyCopy.unavailable});
 return <section aria-label={copy.geography} className="space-y-4">
  <P6CommerceChoropleth measures={metrics.geography} scopeLabel={scopeLabel} periodLabel={periodLabel} unlocated={metrics.unlocated} partialSource={partialSource} canExport={canExport}
    renderSelection={(scope,boundaries)=>{
     if(scope.level!=='country'&&scope.level!=='region')return null;
     const country=resolveP6Country(scope.alpha3);
     const area=scope.level==='region'?scope.regionName:country?p6CountryLabel(country,language):scope.alpha3;
     const canFilterAssignment=scope.level==='country'&&boundaries.length>0;
     const assignment=canFilterAssignment?commerceMapAssignment(geoAssignment):'';
     const resolveRegion=p6RegionResolver(scope.alpha3,boundaries);
     const regionNames=new Map(boundaries.map(({code,name})=>[code,name]));
     const rows=commerceOpportunitiesInMapScope(metrics.locatedOpportunities,scope,boundaries,assignment).map(row=>({
      ...row,regionLabel:boundaries.length
       ?regionNames.get(resolveRegion(row.region)??'')??(row.region?geographyCopy.regionUnrecognised:geographyCopy.regionMissing)
       :geographyCopy.regionNotVerified,
     }));
     const context={
      ...returnContext,view:'analysis',geoCountry:scope.alpha3,geoContinent:scope.continent,
      geoRegion:scope.level==='region'?scope.regionCode:'',geoMetric,geoAssignment,
      geoCountrySearch:searchParams.get('geoCountrySearch'),geoCountrySort:searchParams.get('geoCountrySort'),
      geoTable:commerceMapTableContext(searchParams).toString(),
     };
     return <P6DataTable
       toolbarActions={canFilterAssignment&&<label className="flex flex-wrap items-center gap-2 text-xs font-semibold">
         <span>{geographyCopy.regionalAssignment}</span>
         <select className={goldenDatasetSelectClassName} value={assignment} onChange={event=>updateMapContext({geoAssignment:commerceMapAssignment(event.target.value)})}>
           <option value="">{geographyCopy.allAssignments}</option>
           <option value="assigned">{geographyCopy.assignedToRegion}</option>
           <option value="unassigned">{geographyCopy.unassignedToRegion}</option>
         </select>
       </label>}
       label={geographyCopy.opportunitiesInArea+' · '+area} rows={rows} canExport={canExport} canCopy={canExport}
       contextKey="commerce-map-opportunities" pageSize={10} heightMode="content" minWidthClassName="min-w-[360px]" exportConfig={{fileName:'p6one-map-opportunities'}}
       emptyTitle={geographyCopy.noOpportunitiesInArea} emptyDescription={geographyCopy.geographicAssignments} columns={[
        {key:'title',label:copy.opportunity,value:row=>row.title,render:row=>{
         const href=commerceOpportunityHref(orgId,row.id,context);
         return href?<Link prefetch={false} href={href} className={goldenSecondaryButtonClassName}>{row.title}</Link>:row.title;
        },filter:{kind:'text'}},
        {key:'source',label:geographyCopy.locationSource,value:row=>row.organization.name,render:row=>{
         const href=commerceMapPartyHref(orgId,row.organization.id,context);
         return href?<Link prefetch={false} href={href} className={goldenSecondaryButtonClassName}>{row.organization.name}</Link>:row.organization.name;
        },filter:{kind:'text'}},
        {key:'region',label:geographyCopy.region,value:row=>row.regionLabel,filter:{kind:'text'}},
        byVolume
         ?{key:'contribution',label:geographyCopy.opportunityVolume,value:()=>1,displayValue:()=>formatP6Number(1,{locale}),filter:{kind:'number'}}
         :{key:'amount',label:copy.pipeline,value:row=>row.amount,render:row=>amount(row.amount),filter:{kind:'number'}},
       ]}/>;
    }}/>

 </section>;
}

export function P6CommerceSummaryDetails({orgId,metrics,canExport,returnContext,partialSource=false}:{orgId:string;metrics:Metrics;canExport:boolean;returnContext?:CommerceCockpitReturnContext;partialSource?:boolean}){
 const language=useP6SelectorLanguage(),locale=language==='EN'?'en':'fr',copy=getP6CommerceAnalysisCopy(language);
 const conversion=formatP6Percent(partialSource?null:metrics.conversionRate,{locale,precision:1,fallback:copy.unavailable});
 const stage=(value:string)=>p6CommerceAnalysisStage(value,language);
 const duration=partialSource?null:metrics.decisionDuration;
 const number=(value:number)=>formatP6Number(value,{locale});
 const title=(row:{id:string;title:string})=>{const href=commerceOpportunityHref(orgId,row.id,returnContext);return href?<Link className={goldenSecondaryButtonClassName} href={href}>{row.title}</Link>:row.title;};
 return <section aria-label={copy.margins} className="space-y-4">
  <p role="status" className="text-sm">{copy.conversion} : {conversion} · {number(metrics.won)} {copy.wins} {number(metrics.totalCount)}. {copy.cohort}</p>
  <p className="text-sm">{copy.decisionDuration} : {duration?`${formatP6Number(duration.days,{locale,precision:1})} ${copy.days} · ${number(duration.count)} ${copy.timedDecisions}`:copy.unavailable}</p>
  <P6DataTable label={copy.margins} rows={metrics.margins} canExport={canExport} canCopy={canExport} contextKey="commerce-cockpit-margins" exportConfig={{fileName:'p6one-marges-estimees'}} emptyTitle={copy.marginsEmpty} emptyDescription={copy.marginsHelp} columns={[{key:'title',label:copy.opportunity,value:r=>r.title,render:title,filter:{kind:'text'}},{key:'stage',label:copy.stage,value:r=>stage(r.stage),filter:{kind:'text'}},{key:'sale',label:copy.sale,value:r=>r.sale,render:r=>formatP6Currency(r.sale,{locale})},{key:'cost',label:copy.estimatedCost,value:r=>r.cost,render:r=>formatP6Currency(r.cost,{locale})},{key:'margin',label:copy.margin,value:r=>r.margin,render:r=>formatP6Currency(r.margin,{locale})},{key:'percent',label:copy.marginRate,value:r=>r.marginPercent,render:r=>formatP6Percent(r.marginPercent,{locale,precision:1}),filter:{kind:'number'}}]}/>
  <p className="text-xs text-slate-600 dark:text-slate-300">{copy.marginsNotice}</p>
 </section>;
}

export function P6CommerceOverdue({orgId,metrics,canExport,returnContext}:{orgId:string;metrics:Metrics;canExport:boolean;returnContext?:CommerceCockpitReturnContext}){
 const language=useP6SelectorLanguage(),locale=language==='EN'?'en':'fr',copy=getP6CommerceAnalysisCopy(language);
 const title=(row:{id:string;title:string})=>{const href=commerceOpportunityHref(orgId,row.id,returnContext);return href?<Link className={goldenSecondaryButtonClassName} href={href}>{row.title}</Link>:row.title;};
 return <section aria-label={copy.overdue}>
  <P6DataTable label={copy.overdue} rows={metrics.overdue} canExport={canExport} canCopy={canExport} contextKey="commerce-cockpit-overdue" exportConfig={{fileName:'p6one-opportunites-echeance'}} emptyTitle={copy.overdueEmpty} emptyDescription={copy.overdueHelp} columns={[{key:'title',label:copy.opportunity,value:r=>r.title,render:title,filter:{kind:'text'}},{key:'date',label:copy.targetDate,value:r=>r.date,render:r=>formatP6Date(r.date,{locale}),filter:{kind:'date'}}]}/>
 </section>;
}
