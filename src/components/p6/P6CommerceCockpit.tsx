"use client";
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {useMemo,useTransition,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {commercialForecast} from '@/lib/business/commercialForecast';
import {commerceCockpitContext,commerceCockpitPeriodMatches,commerceOpportunityHref} from '@/lib/business/commerceContinuity';
import {useWorkspaceQuery} from './useWorkspaceQuery';
import {P6DateInput} from './P6DateInput';
import {normalizeSearch} from '@/lib/p6-ui/search';
import {p6ChartAxis,p6ChartGrid,p6ChartTooltip,p6ChartMargins,p6ChartMotion,p6ChartSeries} from '@/lib/p6-ui/chartStyle';
import {BellRing,Gauge,Target,TrendingUp} from 'lucide-react';
import {Bar,BarChart,CartesianGrid,ComposedChart,Legend,Line,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {commercialStageLabel,type CommercialOpportunityMetric,type CommercialOrganizationMetric} from '@/lib/business/commerceMetrics';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6Button,P6CoverageNotice,P6EmptyState,P6FilterBar,P6KpiCard,P6KpiGrid,P6PageShell,P6PageHeader} from './P6Primitives';
import {P6WorkflowSelector} from './P6LocalSectionSelect';
import {P6DataTable} from './P6DataTable';
import {P6CommerceAnalysis,P6CommerceCharts,P6CommerceOverdue,P6CommerceSummaryDetails} from './P6CommerceAnalysis';
import {P6BusinessAlert} from './P6BusinessAlert';
import {ProjectChartPanel} from '@/components/projects/ProjectChartPanel';
import {formatP6Currency,formatP6Date,formatP6Percent,formatP6Month,formatP6Number} from '@/lib/p6-ui/formatters';
import {getP6CommerceCockpitCopy} from '@/lib/p6-ui/commerceCockpitCopy';
import {getP6CommerceAnalysisCopy,p6CommerceAnalysisStage} from '@/lib/p6-ui/commerceAnalysisCopy';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {commerceAlertIssue,commerceAlertRows} from '@/components/commerce/commerceAlertScope';
const cockpitContext={view:'summary',search:'',issue:'',from:'',through:''};

export function P6CommerceCockpitUnavailable({reason,orgId,header}:{reason:'denied'|'organization'|'source';orgId:string;header?:ReactNode}) {
 const copy=getP6CommerceCockpitCopy(useP6SelectorLanguage());
 const router=useRouter();
 const [retrying,retry]=useTransition();
 const title=reason==='denied'?copy.accessDenied:reason==='organization'?copy.organizationUnavailable:copy.sourceUnavailable;
 const description=reason==='denied'?copy.accessDeniedDetail:reason==='organization'?copy.organizationUnavailableDetail:copy.sourceUnavailableDetail;
 return <P6PageShell composition={{header:header??<P6PageHeader title={copy.title}/>}}><div role="alert">
  <P6EmptyState title={title} description={description} action={<div className="flex flex-wrap justify-center gap-2">{reason==='source'&&<P6Button loading={retrying} onClick={()=>retry(()=>router.refresh())}>{copy.retrySource}</P6Button>}<Link href={`/${encodeURIComponent(orgId)}/dashboard`} className={goldenSecondaryButtonClassName}>{copy.home}</Link></div>}/>
 </div></P6PageShell>;
}

export function P6CommerceCockpit({header,orgId,opportunities,organizations,truncated,historical,organizationLabel,canExport}:{header:ReactNode;orgId:string;historical:boolean;opportunities:CommercialOpportunityMetric[];organizations:CommercialOrganizationMetric[];truncated:boolean;organizationLabel:string;canExport:boolean}) {
 const language=useP6SelectorLanguage();
 const locale=language==='EN'?'en':'fr';
 const copy=getP6CommerceCockpitCopy(language);
 const number=(value:number)=>formatP6Number(value,{locale});
 const euro=(value:number|null)=>formatP6Currency(value,{locale,fallback:copy.unavailable});
 const percentage=(value:number|null)=>formatP6Percent(value,{locale,precision:1,fallback:copy.unavailable});
 const [context,updateContext]=useWorkspaceQuery(cockpitContext);
 const tab=['summary','charts','analysis','alerts'].includes(context.view)?context.view:'summary';
 const search=context.search,setSearch=(search:string)=>updateContext({search}),setTab=(view:string)=>updateContext({view});
 const {from,through}=commerceCockpitContext(context);
 const periodActive=Boolean(from||through);
 const invalidPeriod=Boolean(from&&through&&from>through);
 const periodLabel=[from,through].map(day=>formatP6Date(day,{locale,fallback:'—'})).join(' – ');
 const returnContext={view:tab,search,issue:context.issue,from,through};
 const organizationNames=useMemo(()=>new Map(organizations.map(row=>[row.id,row.legal_name])),[organizations]);
 const visible=useMemo(()=>{const query=normalizeSearch(search);return opportunities.filter(row=>{
  if((row.currency??'EUR')!=='EUR'||!commerceCockpitPeriodMatches(row.created_at,from,through))return false;
  if(!query)return true;
  const organization=row.third_party_id?organizationNames.get(row.third_party_id)??'':'';
  return [row.title,p6CommerceAnalysisStage(commercialStageLabel(row.stage),language),organization].some(value=>normalizeSearch(value).includes(query));
 });},[opportunities,search,from,through,language,organizationNames]);
 const model=useMemo(()=>commercialForecast(visible,organizations),[visible,organizations]);
 const {metrics}=model;
 const analyticsCopy=getP6CommerceAnalysisCopy(language);
 const measuredRows=model.rows.filter(row=>row.amount!==null);
 const measuredStages=new Set(measuredRows.map(row=>commercialStageLabel(row.stage)));
 const measuredOrganizations=new Set(measuredRows.map(row=>row.third_party_id??'unassigned'));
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
 const issue=commerceAlertIssue(context.issue);
 const issueRows=commerceAlertRows(model.rows,organizationNames,issue);
 const opportunityTitle=(row:{id:string;title:string})=>{const href=commerceOpportunityHref(orgId,row.id,returnContext);return href?<Link className="font-medium text-indigo-700 underline dark:text-indigo-300" href={href}>{row.title}</Link>:row.title;};
 const alertDefinitions=([
  {key:'missingDate',title:copy.missingDate,count:metrics.alerts.missingDate,recommendation:copy.missingDateHelp,actionLabel:copy.reviewMissingDates},
  {key:'missingClient',title:copy.missingOrganisation,count:metrics.alerts.missingClient,recommendation:copy.missingOrganisationHelp,actionLabel:copy.reviewAlert},
  {key:'missingRevenue',title:copy.missingAmount,count:metrics.alerts.missingRevenue,recommendation:copy.missingAmountHelp,actionLabel:copy.reviewAlert},
  {key:'missingProbability',title:copy.missingProbability,count:metrics.alerts.missingProbability,recommendation:copy.missingProbabilityHelp,actionLabel:copy.reviewAlert},
 ] as const);
 return <P6PageShell composition={{header,
  kpis:<P6KpiGrid>
   <P6KpiCard label={copy.openPipeline} value={euro(invalidPeriod?null:model.pipeline)} description={`${number(metrics.openCount)} ${copy.openOpportunities} · ${copy.openAmount}`} accent="indigo" icon={Target}/>
   <P6KpiCard label={copy.weightedPipeline} value={euro(invalidPeriod?null:model.weighted)} description={copy.weightedAmount} tone="info" icon={TrendingUp}/>
   <P6KpiCard label={copy.winRate} value={percentage(metrics.winRate)} description={`${number(metrics.won)} ${copy.won} / ${number(metrics.won+metrics.lost)} ${copy.decisions}`} tone="info" icon={Gauge}/>
   <P6KpiCard label={copy.issues} value={invalidPeriod?copy.unavailable:number(alerts)} description={copy.missingFields} tone={alerts?'warning':'success'} icon={BellRing}/>
  </P6KpiGrid>,
  scope:<P6FilterBar subtitle={copy.filterHint} resultCount={visible.length} totalCount={opportunities.filter(row=>(row.currency??'EUR')==='EUR').length} active={Boolean(search.trim()||periodActive)} onReset={()=>updateContext({search:'',from:'',through:'',issue:''})} search={search} onSearch={setSearch}>
   <label className="block text-xs font-medium">{copy.createdFrom}<P6DateInput aria-label={copy.createdFrom} value={from} max={through||undefined} onValueChange={from=>updateContext({from})}/></label>
   <label className="block text-xs font-medium">{copy.createdThrough}<P6DateInput aria-label={copy.createdThrough} value={through} min={from||undefined} onValueChange={through=>updateContext({through})}/></label>
  </P6FilterBar>,
  selector:<P6WorkflowSelector description={copy.selectorHint} value={tab} onChange={setTab} items={[{key:'summary',label:copy.summary},{key:'charts',label:copy.charts},{key:'analysis',label:copy.analysis},{key:'alerts',label:copy.alerts}]}/>,
 }}><div data-p6-chart-theme data-p6-business-surface="commerce-cockpit" className="space-y-4">
  <p className="text-xs text-slate-600 dark:text-slate-300">{copy.sources} {number(opportunities.filter(r=>(r.currency??'EUR')!=='EUR').length)} {copy.excluded} {copy.appliesToAll}{periodActive&&<> · {copy.creationPeriod} {periodLabel}</>}</p>
  {invalidPeriod&&<P6CoverageNotice title={copy.invalidPeriod} tone="warning">{copy.invalidPeriodDetail}</P6CoverageNotice>}
  {historical&&<p role="status" className="text-xs text-slate-500 dark:text-slate-400">{copy.historical}</p>}
  {(truncated||model.hasMissingAmounts)&&<P6CoverageNotice title={copy.coverageTitle} tone="warning">
    {truncated&&<p>{copy.partialDetails}</p>}
    {model.hasMissingAmounts&&<p>{copy.partialMeasures}</p>}
  </P6CoverageNotice>}
  {!invalidPeriod&&tab==='summary'&&<div className="space-y-4"><P6DataTable label={copy.summaryRegister} rows={model.rows} canExport={canExport} canCopy={canExport} contextKey="commerce-cockpit-summary" exportConfig={{fileName:'p6one-opportunites-ouvertes'}} emptyTitle={copy.emptyPipeline} emptyDescription={copy.emptyPipelineDetail} columns={[
   {key:'title',label:copy.opportunity,value:r=>r.title,render:opportunityTitle,filter:{kind:'text'}},
   {key:'stage',label:copy.stage,value:r=>p6CommerceAnalysisStage(commercialStageLabel(r.stage),language),filter:{kind:'text'}},
   {key:'amount',label:copy.amount,value:r=>r.amount,render:r=>euro(r.amount),filter:{kind:'number'}},
   {key:'probability',label:copy.probability,value:r=>r.probability_percent,render:r=>percentage(r.probability_percent),filter:{kind:'number'}},
   {key:'weighted',label:copy.weighted,value:r=>r.weighted,render:r=>euro(r.weighted),filter:{kind:'number'}},
   {key:'targetDate',label:copy.targetDate,value:r=>r.target_date,render:r=>formatP6Date(r.target_date,{locale,fallback:copy.unavailable}),filter:{kind:'date'}},
  ]}/><P6CommerceSummaryDetails orgId={orgId} metrics={metrics} canExport={canExport} returnContext={returnContext}/><P6DataTable label={copy.byOrganisation} rows={paretoRows} canExport={canExport} canCopy={canExport} contextKey="commerce-cockpit-organizations" exportConfig={{fileName:'p6one-pipeline-organisations'}} columns={[
   {key:'name',label:copy.organisation,value:r=>r.name,filter:{kind:'text'}},
   {key:'count',label:analyticsCopy.opportunities,value:r=>r.count,filter:{kind:'number'}},
   {key:'amount',label:analyticsCopy.pipeline,value:r=>r.amount,render:r=>euro(r.amount),filter:{kind:'number'}},
   {key:'cumulative',label:copy.cumulative,value:r=>r.cumulativePercent,render:r=>percentage(r.cumulativePercent),filter:{kind:'number'}},
  ]}/><P6EmptyState title={copy.noCycle} description={copy.noCycleHelp}/></div>}
  {!invalidPeriod&&tab==='charts'&&<div className="space-y-4"><P6ChartGrid>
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
   </P6ChartGrid>
   <P6CommerceCharts metrics={metrics} canExport={canExport} leading={<ProjectChartPanel title={copy.pareto} description={copy.paretoHelp} canExport={canExport} canCopy={canExport}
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
   </ProjectChartPanel>}/>
  </div>}
  {!invalidPeriod&&tab==='analysis'&&<div className="space-y-4">
   <P6CommerceAnalysis metrics={metrics} orgId={orgId} returnContext={returnContext} canExport={canExport} partialSource={truncated} periodLabel={periodActive?copy.creationPeriod+' '+periodLabel:undefined}
     scopeLabel={`${organizationLabel} · ${number(metrics.openCount)} ${copy.openOpportunities}${search.trim()?` · ${copy.search} : ${search.trim()}`:""}${truncated?` · ${copy.partial}`:""}`}/>
  </div>}
  {!invalidPeriod&&tab==='alerts'&&<div className="space-y-4"><div className="grid gap-4 xl:grid-cols-2">{alertDefinitions.map(alert=>{
   const incomplete=truncated||historical;
   return <P6BusinessAlert key={alert.key} tone={alert.count?'warning':incomplete?'info':'resolved'} title={alert.title}
    observed={alert.count?`${truncated?`${copy.atLeast} `:''}${number(alert.count)} ${copy.openOpportunities}${truncated?` · ${copy.returnedScope}`:''}`:incomplete?copy.alertNoneReturned:copy.alertNoneObserved}
    cause={alert.count?copy.alertCause:undefined} impact={alert.count?copy.alertImpact:undefined} source={truncated?copy.alertPartialSource:copy.alertSource}
    recommendation={alert.count?alert.recommendation:undefined}
    action={alert.count?<P6Button variant="secondary" aria-controls="commerce-alert-register" aria-pressed={issue===alert.key} onClick={()=>updateContext({issue:issue===alert.key?'':alert.key})}>{issue===alert.key?copy.clearAlert:alert.actionLabel}</P6Button>:undefined}/>;
  })}</div>
   <div className="flex justify-end"><P6Button variant="ghost" disabled={!issue} onClick={()=>updateContext({issue:''})}>{copy.clearAlert}</P6Button></div>
   <div id="commerce-alert-register"><P6DataTable label={issue?alertDefinitions.find(alert=>alert.key===issue)?.title??copy.alerts:copy.alertRegister} rows={issueRows} canExport={canExport} canCopy={canExport} contextKey="commerce-cockpit-alerts" exportConfig={{fileName:issue==='missingDate'?copy.missingDateExportFile:copy.alertExportFile}} emptyTitle={copy.noAlerts} emptyDescription={truncated||historical?copy.alertNoneReturned:copy.noAlertsDetail} columns={[
    {key:'title',label:copy.opportunity,value:r=>r.title,render:opportunityTitle,filter:{kind:'text'}},
    {key:'stage',label:copy.stage,value:r=>p6CommerceAnalysisStage(commercialStageLabel(r.stage),language),filter:{kind:'text'}},
    {key:'amount',label:copy.amount,value:r=>r.amount,render:r=>euro(r.amount),filter:{kind:'number'}},
    {key:'probability',label:copy.probability,value:r=>r.probability_percent,render:r=>percentage(r.probability_percent),filter:{kind:'number'}},
    {key:'targetDate',label:copy.targetDate,value:r=>r.target_date,render:r=>formatP6Date(r.target_date,{locale,fallback:copy.unavailable}),filter:{kind:'date'}},
   ]}/></div>
   <P6CommerceOverdue orgId={orgId} metrics={metrics} canExport={canExport} returnContext={returnContext}/>
  </div>}
 </div></P6PageShell>;
}
