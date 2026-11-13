"use client";
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {useMemo,type ReactNode} from 'react';
import Link from 'next/link';
import {commercialForecast} from '@/lib/business/commercialForecast';
import {useWorkspaceQuery} from './useWorkspaceQuery';
import {p6ChartAxis,p6ChartGrid,p6ChartTooltip,p6ChartMargins,p6ChartMotion,p6ChartSeries} from '@/lib/p6-ui/chartStyle';
import {BellRing,Gauge,Target,TrendingUp} from 'lucide-react';
import {Bar,BarChart,CartesianGrid,ComposedChart,Legend,Line,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {commercialStageLabel,type CommercialOpportunityMetric,type CommercialOrganizationMetric} from '@/lib/business/commerceMetrics';
import {P6CoverageNotice,P6EmptyState,P6FilterBar,P6KpiCard,P6KpiGrid,P6PageShell,P6PageHeader,P6CardGrid,P6EntityCard,P6SemanticBadge} from './P6Primitives';
import {P6WorkflowSelector} from './P6LocalSectionSelect';
import {P6DataTable} from './P6DataTable';
import {P6CommerceAnalysis} from './P6CommerceAnalysis';
import {ProjectChartPanel} from '@/components/projects/ProjectChartPanel';
import {formatP6Currency,formatP6Percent,formatP6Month,formatP6Number} from '@/lib/p6-ui/formatters';
import {getP6CommerceCockpitCopy} from '@/lib/p6-ui/commerceCockpitCopy';
import {getP6CommerceAnalysisCopy,p6CommerceAnalysisStage} from '@/lib/p6-ui/commerceAnalysisCopy';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
const cockpitContext={view:'summary',search:''};

export function P6CommerceCockpitUnavailable({reason,orgId,header}:{reason:'denied'|'organization'|'source';orgId:string;header?:ReactNode}) {
 const copy=getP6CommerceCockpitCopy(useP6SelectorLanguage());
 const title=reason==='denied'?copy.accessDenied:reason==='organization'?copy.organizationUnavailable:copy.sourceUnavailable;
 const description=reason==='denied'?copy.accessDeniedDetail:reason==='organization'?copy.organizationUnavailableDetail:copy.sourceUnavailableDetail;
 return <P6PageShell composition={{header:header??<P6PageHeader title={copy.title}/>}}><div role="alert">
  <P6EmptyState title={title} description={description} action={<Link href={`/${encodeURIComponent(orgId)}/dashboard`} className="font-medium text-indigo-700 underline dark:text-indigo-300">{copy.home}</Link>}/>
 </div></P6PageShell>;
}

export function P6CommerceCockpit({header,opportunities,organizations,truncated,historical,organizationLabel,canExport}:{header:ReactNode;historical:boolean;opportunities:CommercialOpportunityMetric[];organizations:CommercialOrganizationMetric[];truncated:boolean;organizationLabel:string;canExport:boolean}) {
 const language=useP6SelectorLanguage();
 const locale=language==='EN'?'en':'fr';
 const copy=getP6CommerceCockpitCopy(language);
 const number=(value:number)=>formatP6Number(value,{locale});
 const euro=(value:number|null)=>formatP6Currency(value,{locale,fallback:copy.unavailable});
 const percentage=(value:number|null)=>formatP6Percent(value,{locale,precision:1,fallback:copy.unavailable});
 const [context,updateContext]=useWorkspaceQuery(cockpitContext);
 const tab=['summary','analysis','alerts'].includes(context.view)?context.view:'summary';
 const search=context.search,setSearch=(search:string)=>updateContext({search}),setTab=(view:string)=>updateContext({view});
 const visible=useMemo(()=>opportunities.filter(row=>(row.currency??'EUR')==='EUR'&&row.title.toLocaleLowerCase(locale).includes(search.trim().toLocaleLowerCase(locale))),[opportunities,search,locale]);
 const model=useMemo(()=>commercialForecast(visible,organizations),[visible,organizations]);
 const {metrics}=model;
 const analyticsCopy=getP6CommerceAnalysisCopy(language);
 const measuredRows=model.rows.filter(row=>row.amount!==null);
 const measuredStages=new Set(measuredRows.map(row=>commercialStageLabel(row.stage)));
 const measuredOrganizations=new Set(measuredRows.map(row=>row.third_party_id??'unassigned'));
 const organizationNames=new Map(organizations.map(row=>[row.id,row.legal_name]));
 const chartData=metrics.stages.map(({stage,amount})=>({stage:p6CommerceAnalysisStage(stage,language),amount:measuredStages.has(stage)?amount:null}));
 const monthlyRows=model.forecast.map(row=>({...row,month:formatP6Month(row.month,{locale})}));
 const paretoRows=metrics.pareto.map(row=>({...row,
  name:row.id==='unassigned'?copy.unlinkedOrganization:organizationNames.get(row.id)??copy.unknownOrganization,
  amount:measuredOrganizations.has(row.id)?row.amount:null,
  cumulativePercent:measuredOrganizations.has(row.id)?row.cumulativePercent:null,
 }));
 const money=(value:unknown)=>typeof value==='number'?euro(value):copy.unavailable;
 const percent=(value:unknown)=>typeof value==='number'?percentage(value):copy.unavailable;
 const alerts=Object.values(metrics.alerts).reduce((sum,count)=>sum+count,0);
 return <P6PageShell composition={{header,
  kpis:<P6KpiGrid>
   <P6KpiCard label={copy.openPipeline} value={euro(model.pipeline)} description={`${number(metrics.openCount)} ${copy.openOpportunities} · ${copy.openAmount}`} accent="indigo" icon={Target}/>
   <P6KpiCard label={copy.weightedPipeline} value={euro(model.weighted)} description={copy.weightedAmount} tone="info" icon={TrendingUp}/>
   <P6KpiCard label={copy.winRate} value={percentage(metrics.winRate)} description={`${number(metrics.won)} ${copy.won} / ${number(metrics.won+metrics.lost)} ${copy.decisions}`} tone="info" icon={Gauge}/>
   <P6KpiCard label={copy.issues} value={number(alerts)} description={copy.missingFields} tone={alerts?'warning':'success'} icon={BellRing}/>
  </P6KpiGrid>,
  scope:<P6FilterBar subtitle={copy.filterHint} resultCount={visible.length} totalCount={opportunities.filter(row=>(row.currency??'EUR')==='EUR').length} active={Boolean(search.trim())} onReset={()=>setSearch('')} search={search} onSearch={setSearch}/>,
  selector:<P6WorkflowSelector description={copy.selectorHint} value={tab} onChange={setTab} items={[{key:'summary',label:copy.summary},{key:'analysis',label:copy.analysis},{key:'alerts',label:copy.alerts}]}/>,
 }}><div data-p6-chart-theme data-p6-business-surface="commerce-cockpit" className="space-y-4">
  <p className="text-xs text-slate-600 dark:text-slate-300">{copy.sources} {number(opportunities.filter(r=>(r.currency??'EUR')!=='EUR').length)} {copy.excluded} {copy.appliesToAll}</p>
  {historical&&<p role="status" className="text-xs text-slate-500 dark:text-slate-400">{copy.historical}</p>}
  {(truncated||model.hasMissingAmounts)&&<P6CoverageNotice title={copy.coverageTitle} tone="warning">
    {truncated&&<p>{copy.partialDetails}</p>}
    {model.hasMissingAmounts&&<p>{copy.partialMeasures}</p>}
  </P6CoverageNotice>}
  {tab==='summary'&&<P6ChartGrid>
   <ProjectChartPanel title={copy.pipelineByStage} description={copy.pipelineByStageHelp} canExport={canExport} canCopy={canExport}
     exportConfig={{type:'bar',data:chartData,nameKey:'stage',series:[{key:'amount',label:copy.pipeline,color:p6ChartSeries.primary}],unit:' €',columnLabels:{stage:analyticsCopy.stage}}}>
     {chartData.some(row=>row.amount!==null)?<ResponsiveContainer width="100%" height="100%" minWidth={1}>
       <BarChart margin={p6ChartMargins} data={chartData}>
         <CartesianGrid {...p6ChartGrid}/><XAxis {...p6ChartAxis} dataKey="stage"/><YAxis {...p6ChartAxis} width={86} tickFormatter={money}/>
         <Tooltip {...p6ChartTooltip} formatter={(value,name)=>[money(value),name]}/><Legend/>
         <Bar {...p6ChartMotion} dataKey="amount" name={`${copy.pipeline} (EUR)`} fill={p6ChartSeries.primary}/>
       </BarChart>
     </ResponsiveContainer>:<P6EmptyState title={copy.emptyPipeline} description={copy.emptyPipelineDetail}/>}
   </ProjectChartPanel>
   <ProjectChartPanel title={copy.forecast} description={copy.forecastHelp} canExport={canExport} canCopy={canExport}
     exportConfig={{type:'bar',data:monthlyRows,nameKey:'month',series:[{key:'gross',label:copy.gross,color:p6ChartSeries.primary},{key:'weighted',label:copy.weighted,color:p6ChartSeries.secondary}],unit:' €',columnLabels:{month:copy.targetMonth}}}>
     {monthlyRows.some(row=>row.gross!==null||row.weighted!==null)?<ResponsiveContainer width="100%" height="100%" minWidth={1}>
       <BarChart margin={p6ChartMargins} data={monthlyRows}>
         <CartesianGrid {...p6ChartGrid}/><XAxis {...p6ChartAxis} dataKey="month"/><YAxis {...p6ChartAxis} width={86} tickFormatter={money}/>
         <Tooltip {...p6ChartTooltip} formatter={(value,name)=>[money(value),name]}/><Legend/>
         <Bar {...p6ChartMotion} dataKey="gross" name={`${copy.gross} (EUR)`} fill={p6ChartSeries.primary}/>
         <Bar {...p6ChartMotion} dataKey="weighted" name={`${copy.weighted} (EUR)`} fill={p6ChartSeries.secondary}/>
       </BarChart>
     </ResponsiveContainer>:<P6EmptyState title={copy.emptyForecast} description={copy.emptyForecastDetail}/>}
   </ProjectChartPanel>
  </P6ChartGrid>}
  {tab==='analysis'&&<div className="space-y-4">
   <P6CommerceAnalysis metrics={metrics} canExport={canExport} partialSource={truncated}
     scopeLabel={`${organizationLabel} · ${number(metrics.openCount)} ${copy.openOpportunities}${search.trim()?` · ${copy.search} : ${search.trim()}`:""}${truncated?` · ${copy.partial}`:""}`}/>
   <P6ChartGrid><ProjectChartPanel title={copy.pareto} description={copy.paretoHelp} canExport={canExport} canCopy={canExport}
     exportConfig={{type:'bar',data:paretoRows.map(({name,amount,cumulativePercent})=>({name,amount,cumulativePercent})),nameKey:'name',series:[{key:'amount',label:copy.pipeline,color:p6ChartSeries.primary,unit:' €'},{key:'cumulativePercent',label:copy.cumulative,color:p6ChartSeries.secondary,unit:' %'}],columnLabels:{name:copy.organisation}}}>
     {model.pipeline!==null&&paretoRows.length?<ResponsiveContainer width="100%" height="100%" minWidth={1}>
       <ComposedChart margin={p6ChartMargins} data={paretoRows}>
         <CartesianGrid {...p6ChartGrid}/><XAxis {...p6ChartAxis} dataKey="name"/>
         <YAxis {...p6ChartAxis} width={86} yAxisId="amount" tickFormatter={money}/>
         <YAxis {...p6ChartAxis} width={52} yAxisId="percent" orientation="right" domain={[0,100]} tickFormatter={percent}/>
         <Tooltip {...p6ChartTooltip} formatter={(value,name,item)=>[item.dataKey==='cumulativePercent'?percent(value):money(value),name]}/><Legend/>
         <Bar {...p6ChartMotion} yAxisId="amount" dataKey="amount" name={`${copy.pipeline} (EUR)`} fill={p6ChartSeries.primary}/>
         <Line {...p6ChartMotion} yAxisId="percent" dataKey="cumulativePercent" name={copy.cumulative} stroke={p6ChartSeries.secondary}/>
       </ComposedChart>
     </ResponsiveContainer>:<P6EmptyState title={copy.emptyPareto} description={copy.emptyParetoDetail}/>}
   </ProjectChartPanel></P6ChartGrid>
   <P6DataTable label={copy.byOrganisation} rows={paretoRows} canExport={canExport} canCopy={canExport} contextKey="commerce-cockpit-organizations"
     exportConfig={{fileName:'p6one-pipeline-organisations'}} columns={[
       {key:'name',label:copy.organisation,value:r=>r.name,filter:{kind:'text'}},
       {key:'count',label:analyticsCopy.opportunities,value:r=>r.count,filter:{kind:'number'}},
       {key:'amount',label:analyticsCopy.pipeline,value:r=>r.amount,render:r=>euro(r.amount),filter:{kind:'number'}},
       {key:'cumulative',label:copy.cumulative,value:r=>r.cumulativePercent,render:r=>percentage(r.cumulativePercent),filter:{kind:'number'}},
     ]}/>
   <P6EmptyState title={copy.noCycle} description={copy.noCycleHelp}/>
  </div>}
  {tab==='alerts'&&<P6CardGrid>{([
    [copy.missingDate,metrics.alerts.missingDate,copy.missingDateHelp],
    [copy.missingOrganisation,metrics.alerts.missingClient,copy.missingOrganisationHelp],
    [copy.missingAmount,metrics.alerts.missingRevenue,copy.missingAmountHelp],
    [copy.missingProbability,metrics.alerts.missingProbability,copy.missingProbabilityHelp],
  ] as const).map(([label,count,description])=><P6EntityCard key={label} title={label} description={description} badges={<P6SemanticBadge label={number(count)} tone={count?'warning':'neutral'}/>}/>)}</P6CardGrid>}
 </div></P6PageShell>;
}
