'use client';
import {useMemo} from 'react';
import Link from 'next/link';
import {Bar,BarChart,CartesianGrid,PolarAngleAxis,PolarGrid,PolarRadiusAxis,Radar,ResponsiveContainer} from 'recharts';
import {P6RadarChart} from '@/components/p6/P6RadarChart';
import {P6ChartTooltip,P6ChartXAxis,P6ChartYAxis} from '@/components/p6/P6ChartFormatting';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {P6Button,P6CoverageNotice,P6EmptyState} from '@/components/p6/P6Primitives';
import {GoldenFilterPanel,goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
import {P6ChartCard,type P6ChartExportConfig} from '@/components/p6/P6ChartCard';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {p6ChartColors,p6ChartMotion} from '@/lib/p6-ui/chartStyle';
import {p6RadarComplete} from '@/lib/p6-ui/chartPresentation';
import {resourceSkillRadar,resourceSkillRadarDefaultComparison,resourceSkillRadarDefaultSeries,resourceSkillRadarDrillDown,resourceSkillRadarProjectScope,resourceSkillRadarView,type ResourceSkillRadarDimension} from '@/lib/hr/resourceSkillRadar';
import {formatP6Date,formatP6Number} from '@/lib/p6-ui/formatters';
import {p6CopyDataText} from '@/lib/p6-ui/copyData';
import {p6ChartExactValue} from '@/lib/p6-ui/chartPresentation';
import type {ResourceSkillMatrixAssessment,ResourceSkillNeed,ResourceSkillNeedLink} from '@/lib/hr/resourceSkillMatrixPresentation';
import {ResourceDataTable} from './ResourceDataTable';
import {useResourceCapabilities} from './ResourceCapabilities';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {staffingNeedHref} from '@/lib/hr/staffingRecordNavigation';
import {resourceSkillRadarCopy} from './resourceSkillRadarCopy';
type Skill={id:string;name?:string;code?:string|null;family?:string|null;category?:string|null};
const series=[{key:'declared',color:p6ChartColors.indigo},{key:'gap',color:p6ChartColors.rose},{key:'coverage',color:p6ChartColors.emerald},{key:'current',color:p6ChartColors.emerald},{key:'target',color:p6ChartColors.sky},{key:'required',color:p6ChartColors.amber},{key:'recorded',color:p6ChartColors.slate},{key:'initial',color:'var(--p6-table-text)'}] as const;
const axesPerPage=12;
const missingGroup='Non renseigné';

/** Same master and filters as the Skills workspace. This read projection does
 * not validate a person, infer a role profile, or create a coverage score. */
export function ResourceSkillRadarPanel({catalog,rows,needs,links,requirementsAvailable,population,onOpenSkill}:{catalog:Skill[];rows:ResourceSkillMatrixAssessment[];needs:ResourceSkillNeed[];links:ResourceSkillNeedLink[];requirementsAvailable:boolean;population:number;onOpenSkill?:(id:string)=>void}){
 const cap=useResourceCapabilities();
 const tenant=useP6Tenant();
 const english=useP6SelectorLanguage()==='EN';
 const copy=resourceSkillRadarCopy(english),locale=english?'en':'fr';
 const number=(value:number)=>formatP6Number(value,{locale});
 const labelGroup=(value:string)=>value===missingGroup?copy.missingGroup:value;
 const [scope,setScope]=useWorkspaceQuery({radar_dimension:'family',radar_chapter:'all',radar_project:'all',radar_series:'',radar_subchapter:'all',radar_page:'0',radar_detail:'0',radar_view:'auto',radar_axes:'complete'});
 const asOf=new Date().toISOString().slice(0,10);
 const {dimension,chapters,chapter,subchapters,subchapter,data,projects,projectAvailable}=useMemo(()=>{
  const {projects,available:projectAvailable}=resourceSkillRadarProjectScope(scope.radar_project,needs,requirementsAvailable);
  const dimension:ResourceSkillRadarDimension=scope.radar_dimension==='skill'?'skill':scope.radar_dimension==='category'?'category':'family';
  const groups=(values:string[])=>[...new Set(values)].sort((a,b)=>a.localeCompare(b,'fr'));
  const chapters=groups(catalog.map(skill=>skill.family||missingGroup));
  const chapter=chapters.includes(scope.radar_chapter)?scope.radar_chapter:dimension==='family'?'all':chapters[0]??'all';
  const inChapter=catalog.filter(skill=>chapter==='all'||(skill.family||missingGroup)===chapter);
  const subchapters=groups(inChapter.map(skill=>skill.category||missingGroup));
  const subchapter=subchapters.includes(scope.radar_subchapter)?scope.radar_subchapter:'all';
  const filtered=dimension==='skill'&&subchapter!=='all'?inChapter.filter(skill=>(skill.category||missingGroup)===subchapter):inChapter;
  const data=projectAvailable?resourceSkillRadar({catalog:filtered,rows,needs,links:requirementsAvailable?links:[],projectId:scope.radar_project,dimension,asOf,includeCatalog:true,population}):[];
  return {dimension,chapters,chapter,subchapters,subchapter,data,projects,projectAvailable};
 },[catalog,rows,needs,links,requirementsAvailable,population,scope.radar_project,scope.radar_chapter,scope.radar_subchapter,scope.radar_dimension,asOf]);
 const availableSeries=series.filter(item=>requirementsAvailable||!['required','gap','coverage'].includes(item.key)).map(item=>({...item,label:copy.series[item.key],...(item.key==='coverage'?{unit:'%'}:{})}));
 const requested=scope.radar_series.split(',');
 const matching=availableSeries.filter(item=>requested.includes(item.key));
 const levelKeys=['declared','current','target','required','recorded','initial'] as const;
 const initialKey=resourceSkillRadarDefaultSeries(levelKeys.filter(key=>availableSeries.some(item=>item.key===key)),data);
 const verifiedComparison=resourceSkillRadarDefaultComparison('current',['declared','initial','target'],data);
 const compareRequirement=requirementsAvailable&&scope.radar_project!=='all'
  &&data.some(row=>row.current!==null&&row.required!==null);
 const selected=matching.some(item=>item.key==='coverage')?matching.filter(item=>item.key==='coverage')
  :matching.length?matching:availableSeries.filter(item=>compareRequirement?item.key==='current'||item.key==='required':verifiedComparison?verifiedComparison.some(key=>key===item.key):item.key===initialKey);
 const domainMax=selected[0]?.key==='coverage'?100:4;
 const filteredAxes=scope.radar_axes==='complete'?data.filter(row=>selected.every(item=>typeof row[item.key]==='number')):data;
 const pageCount=Math.max(1,Math.ceil(filteredAxes.length/axesPerPage));
 const page=Math.min(Math.max(0,Number.parseInt(scope.radar_page,10)||0),pageCount-1);
 const plotData=filteredAxes.slice(page*axesPerPage,(page+1)*axesPerPage).map(row=>({...row,axis:labelGroup(row.axis)}));
 const chartData=plotData.map(row=>({axis:row.axis,...Object.fromEntries(selected.map(item=>[item.key,row[item.key]])),observations:row.observations,initialCount:row.initialCount,declaredCount:row.declaredCount,currentCount:row.currentCount,comparable:row.comparable,covered:row.covered,expected:row.expected,unknownRequirements:row.unknownRequirements}));
 const radarComplete=plotData.length>=3&&p6RadarComplete(plotData,selected.map(item=>item.key));
 const view=resourceSkillRadarView(scope.radar_view,scope.radar_project,radarComplete);
 const hasValues=(rows:typeof data)=>rows.some(row=>selected.some(item=>typeof row[item.key]==='number'));
 const showBars=()=>setScope({radar_view:'bar',radar_axes:'all',radar_page:'0'});
 const title=view==='radar'?copy.radarTitle:copy.barsTitle;
 const description=copy.description(number(population),formatP6Date(asOf,{locale}));
 const columnLabels:Record<string,string>={axis:copy.axis,...copy.columns,...Object.fromEntries(selected.map(item=>[item.key,`${item.label}${item.unit?' (%)':''}`]))};
 const config:P6ChartExportConfig={type:view,nameKey:'axis',data:chartData,series:selected,unit:domainMax===100?'%':undefined,columnLabels};
 const canCopy=cap.canExport&&chartData.length>0;
 const chartKeys=Object.keys(chartData[0]??{});
 const copyData=canCopy?p6CopyDataText(chartData,chartKeys.map(key=>({label:columnLabels[key],value:row=>p6ChartExactValue((row as Record<string,string|number|null>)[key],undefined,english?'EN':'FR')}))):undefined;
 const controls=<div className="space-y-3 text-xs">
  <P6WorkflowSelector label={copy.visualization} value={view} onChange={radar_view=>setScope({radar_view,radar_axes:radar_view==="bar"?"all":"complete",radar_page:"0"})} items={[{key:'radar',label:copy.radar},{key:'bar',label:copy.bars}]}/>
  <div className="flex flex-wrap items-end gap-3">
   <label>{copy.axes}<select className={goldenDatasetSelectClassName+' ml-2'} value={dimension} onChange={e=>setScope({radar_dimension:e.target.value,radar_page:'0'})}><option value="family">{copy.chapters}</option><option value="category">{copy.categories}</option><option value="skill">{copy.skills}</option></select></label>
   <label>{copy.visibleAxes}<select className={goldenDatasetSelectClassName+' ml-2 max-w-64'} value={scope.radar_axes} onChange={e=>setScope({radar_axes:e.target.value,radar_page:'0'})}><option value="all">{copy.allAxes}</option><option value="complete">{copy.completeAxes}</option></select></label>
   <label>{copy.chapter}<select className={goldenDatasetSelectClassName+' ml-2 max-w-64'} value={chapter} onChange={e=>setScope({radar_chapter:e.target.value,radar_subchapter:'all',radar_page:'0'})}>{(dimension==='family'||chapters.length===0)&&<option value="all">{copy.allChapters}</option>}{chapters.map(c=><option key={c} value={c}>{labelGroup(c)}</option>)}</select></label>
   {dimension==='skill'&&<label>{copy.subcategory}<select className={goldenDatasetSelectClassName+' ml-2 max-w-64'} value={subchapter} onChange={e=>setScope({radar_subchapter:e.target.value,radar_page:'0'})}><option value="all">{copy.allCategories}</option>{subchapters.map(group=><option key={group} value={group}>{labelGroup(group)}</option>)}</select></label>}
   <label>{copy.project}<select disabled={!requirementsAvailable} className={goldenDatasetSelectClassName+' ml-2 max-w-64'} value={scope.radar_project} onChange={e=>setScope({radar_project:e.target.value,radar_page:'0'})}><option value="all">{copy.allNeeds}</option>{!projectAvailable&&<option value={scope.radar_project}>{copy.scopeUnavailable}</option>}{projects.map(id=><option key={id} value={id}>{needs.filter(n=>n.project_id===id&&!['cancelled','closed','archived'].includes(n.staffing_status)).map(n=>n.title).join(' · ')}</option>)}</select></label>
  </div>
  <fieldset className="flex flex-wrap gap-3"><legend className="sr-only">{copy.seriesLegend}</legend>{availableSeries.map(s=><label key={s.key} className="inline-flex items-center gap-1.5"><input type="checkbox" checked={selected.includes(s)} disabled={selected.length===1&&selected.includes(s)} onChange={()=>setScope({radar_series:(s.key==='coverage'?[s]:availableSeries.filter(item=>item.key!=='coverage'&&(item===s?!selected.includes(item):selected.includes(item)))).map(item=>item.key).join(','),radar_page:'0'})}/><span aria-hidden className="inline-block h-2 w-2 rounded-sm" style={{background:s.color}}/>{s.label}{s.unit&&` (${s.unit})`}</label>)}</fieldset>
 </div>;
 const openAxis=(axis:string)=>{const next=resourceSkillRadarDrillDown(dimension,axis,chapter);if(next)setScope(next);};
 const selectAxis=dimension==='skill'?onOpenSkill:openAxis;
 const comparisonLevels=['current','required','gap'] as const;
 const levelColumns=([...comparisonLevels,'initial','declared','recorded','target'] as const).filter(key=>
  requirementsAvailable||key!=='required'&&key!=='gap',
 ).map(key=>({
  key,label:copy.series[key],value:(row:(typeof data)[number])=>row[key],
  render:(row:(typeof data)[number])=>p6ChartExactValue(row[key],undefined,english?'EN':'FR'),
 }));
 const staffingTenant=tenant.active;
 const staffingLinks=projectAvailable&&scope.radar_project!=='all'&&staffingTenant&&!tenant.loading&&!tenant.switching&&!tenant.error&&tenant.allowedModules.includes('projects')
  ?needs.flatMap(need=>{
   if(need.project_id!==scope.radar_project||['closed','cancelled','archived'].includes(need.staffing_status))return [];
   const href=staffingNeedHref(staffingTenant.slug||staffingTenant.id,need,'needs',new URLSearchParams());
   return href?[{id:need.id,title:need.title,href}]:[];
  }):[];
 const sourceColumns=(Object.keys(copy.columns) as (keyof typeof copy.columns)[]).map(key=>({key,label:copy.columns[key],value:(row:(typeof data)[number])=>row[key]}));
 return <div data-p6-chart-width="full" className="min-w-0 space-y-3">
  {!projectAvailable&&<P6CoverageNotice title={copy.scopeUnavailable} tone="warning" action={<P6Button onClick={()=>setScope({radar_project:'all',radar_page:'0'})}>{copy.resetProject}</P6Button>}>{copy.scopeDescription}</P6CoverageNotice>}
  {!requirementsAvailable&&<p role="status" className="text-sm text-slate-600 dark:text-slate-300">{copy.requirementsUnavailable}</p>}
  <P6ChartCard title={title} description={description} exportConfig={config} width="full" canCopy={canCopy} canExport={cap.canExport} copyData={copyData} legend={<>
   {plotData.length>0&&<ul aria-label={copy.seriesLegend} className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
    {selected.map(item=><li key={item.key} className="inline-flex items-center gap-1.5">
     <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-sm" style={{background:item.color}}/>{item.label}{item.unit&&` (${item.unit})`}
    </li>)}
   </ul>}
   <GoldenFilterPanel title={copy.visualization} embedded responsiveInline={false}>
   {controls}<p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{copy.range(number(plotData.length),number(filteredAxes.length),number(data.length))} {projectAvailable&&view==='radar'&&!radarComplete&&copy.radarIncomplete}</p>
   {pageCount>1&&<div className="mt-2 flex flex-wrap items-center gap-2"><P6Button disabled={page===0} onClick={()=>setScope({radar_page:String(page-1)})}>{copy.previous}</P6Button><span>{copy.page(number(page+1),number(pageCount))}</span><P6Button disabled={page+1>=pageCount} onClick={()=>setScope({radar_page:String(page+1)})}>{copy.next}</P6Button></div>}
   </GoldenFilterPanel>
  </>}>
   {view==='radar'&&!radarComplete&&hasValues(data)?<P6EmptyState title={copy.radarUnavailableTitle} description={copy.radarIncomplete} action={<P6Button onClick={showBars}>{copy.barsTitle}</P6Button>}/>:!hasValues(plotData)?<P6EmptyState title={copy.emptyTitle} description={copy.emptyDetail}/>:<ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>{view==='radar'?<P6RadarChart data={plotData}><PolarGrid/><PolarAngleAxis dataKey="axis" tick={{fontSize:11,fill:'var(--p6-table-text)'}}/><PolarRadiusAxis domain={[0,domainMax]} tickCount={5} tick={{fontSize:10,fill:'var(--p6-table-text)'}}/>{selected.map(s=><Radar key={s.key} dataKey={s.key} name={s.label} stroke={s.color} fill={s.color} fillOpacity={0.12} {...p6ChartMotion}/>)}<P6ChartTooltip/></P6RadarChart>:<BarChart data={plotData} margin={{top:24,right:16,left:0,bottom:12}}><CartesianGrid vertical={false} stroke="var(--p6-table-border)"/><P6ChartXAxis dataKey="axis"/><P6ChartYAxis domain={[0,domainMax]} ticks={domainMax===100?[0,25,50,75,100]:[0,1,2,3,4]}/><P6ChartTooltip/>{selected.map(s=><Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} {...p6ChartMotion}/>)}</BarChart>}</ResponsiveContainer>}
  </P6ChartCard>
  {staffingLinks.length>0&&<details className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
   <summary className="cursor-pointer font-medium">{english?'Open staffing needs':'Besoins de staffing ouverts'}</summary>
   <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2">{staffingLinks.map(need=><li key={need.id}>
    <Link href={need.href} prefetch={false} className="text-indigo-700 underline underline-offset-4 dark:text-indigo-300">{need.title}</Link>
   </li>)}</ul>
  </details>}
  {projectAvailable&&<P6Button aria-expanded={scope.radar_detail==='1'} onClick={()=>setScope({radar_detail:scope.radar_detail==='1'?'0':'1'})}>{scope.radar_detail==='1'?copy.hideSources:copy.showSources}</P6Button>}
  {projectAvailable&&scope.radar_detail==='1'&&<ResourceDataTable key={`${dimension}:${chapter}:${subchapter}`} label={copy.sources} rows={data} contextKey={`rh-skill-radar-sources-${dimension}`} onSelect={selectAxis?row=>selectAxis(row.id):undefined} canCopy={cap.canExport} canExport={cap.canExport} columns={[
   {key:'axis',label:copy.axis,value:r=>labelGroup(r.axis),filter:{kind:'text'}},...levelColumns,...sourceColumns,
  ]} actions={dimension==='skill'&&onOpenSkill?row=><P6Button onClick={()=>onOpenSkill(row.id)}>{copy.openSkill}</P6Button>:dimension!=='skill'?row=><P6Button onClick={()=>openAxis(row.id)}>{dimension==='family'?copy.chapterDown:copy.categoryDown}</P6Button>:undefined} legend={copy.method}/>}
 </div>;
}
