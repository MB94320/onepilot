'use client';
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {Bar,BarChart,CartesianGrid,Cell,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {P6ChartCard,useP6ChartLayout} from '@/components/p6/P6ChartCard';
import {p6ChartAxis,p6ChartGrid,p6ChartTooltip,p6ChartMotion,p6ChartSeries} from '@/lib/p6-ui/chartStyle';
import {formatP6Percent} from '@/lib/p6-ui/formatters';
import type {auditThemeProjection} from '@/lib/projects/auditThemeProjection';
import {horizontalChartLayout} from '@/lib/p6-ui/chartLayout';
import {AuditConformityLegend} from './AuditConformityLegend';

type Theme=ReturnType<typeof auditThemeProjection>['themes'][number];
const color=(state:Theme['metrics']['state'])=>state==='conform'?p6ChartSeries.positive:state==='partial'?p6ChartSeries.attention:state==='blocked'||state==='nonconform'?p6ChartSeries.negative:p6ChartSeries.neutral;
/** The projection owns scores and states. Charts never infer compliance from a bar. */
export function AuditDomainCharts({themes,onThemeSelect}:{themes:Theme[];onThemeSelect:(themeId:string)=>void}){
 return <P6ChartGrid>{(['avv','delivery'] as const).map(domain=>{
  const selected=themes.filter(t=>t.audit_scope===domain);
  const data=selected.map(t=>({theme:t.name,score:t.metrics.score,statut:t.metrics.label,progression:formatP6Percent(t.metrics.completion,{precision:2}),questions:t.metrics.total,nc:t.metrics.majorNcs+t.metrics.minorNcs,actions:t.metrics.openActions}));
  const title=`Conformité ${domain==='avv'?'AVV':'Delivery'} par thème`;
  return <P6ChartCard key={domain} title={title} description="Score officiel de la version active. NA et évaluations incomplètes n’ont pas de barre de conformité. Ouvrir un thème conserve son contexte." legend={<AuditConformityLegend/>} contentSizing="intrinsic" contentClassName="h-auto overflow-x-auto" exportConfig={{type:'bar',data,nameKey:'theme',series:[{key:'score',label:'Conformité',color:p6ChartSeries.primary}],unit:'%'}}>
   <DomainChartBody themes={selected} onThemeSelect={onThemeSelect}/>
  </P6ChartCard>;
 })}</P6ChartGrid>;
}
function DomainChartBody({themes,onThemeSelect}:{themes:Theme[];onThemeSelect:(id:string)=>void}){
 const viewport=useP6ChartLayout(),layout=horizontalChartLayout(themes.length,viewport.availableHeight,viewport.expanded);
 const select=(id:string)=>{viewport.exitFullscreen();onThemeSelect(id);};
 const data=themes.map(t=>({theme:t.name,score:t.metrics.score,statut:t.metrics.label}));
 return <><div className="min-w-[560px]" style={{height:layout.height}}><ResponsiveContainer width="100%" height="100%"><BarChart data={data} layout="vertical" margin={{top:8,right:54,bottom:8,left:10}}><CartesianGrid {...p6ChartGrid}/><XAxis {...p6ChartAxis} allowDataOverflow interval={0} type="number" domain={[0,100]} ticks={[0,65,80,100]} unit=" %"/><YAxis {...p6ChartAxis} type="category" dataKey="theme" width={240} interval={0} tick={<ThemeTick themes={themes} onSelect={select}/>}/><Tooltip {...p6ChartTooltip} formatter={value=>typeof value==='number'?formatP6Percent(value,{precision:2}):'Non évalué'}/><ReferenceLine x={65} stroke={p6ChartSeries.attention} strokeDasharray="3 4"/><ReferenceLine x={80} stroke={p6ChartSeries.positive} strokeDasharray="3 4"/><Bar {...p6ChartMotion} dataKey="score" name="Conformité" radius={[0,4,4,0]} label={{position:'right',fill:'var(--p6-table-text)',fontSize:11,formatter:(value:unknown)=>typeof value==='number'?formatP6Percent(value,{precision:2}):''}}>{themes.map(t=><Cell key={t.id} fill={color(t.metrics.state)}/>)}</Bar></BarChart></ResponsiveContainer></div>
 </>;
}
function ThemeTick({x=0,y=0,payload,themes=[],onSelect}:{x?:number;y?:number;payload?:{value?:string};themes?:Theme[];onSelect?:(id:string)=>void}){
 const lines:string[]=[];let line='';
 for(const word of String(payload?.value??'').split(' ')){if((line+' '+word).trim().length>29&&line){lines.push(line);line=word;}else line=(line+' '+word).trim();}if(line)lines.push(line);
 const theme=themes.find(t=>t.name===payload?.value),open=()=>{if(theme)onSelect?.(theme.id);};
 return <g role="button" tabIndex={0} aria-label={`${payload?.value} · ${theme?.metrics.label??'Non évalué'}`} onClick={open} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}}} className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500"><title>{payload?.value} · {theme?.metrics.label} · {theme?.metrics.answered}/{theme?.metrics.total} traitées · {theme?.metrics.majorNcs??0} NC majeures · {theme?.metrics.openActions??0} actions ouvertes</title><text x={x-8} y={y-(lines.length-1)*7-4} textAnchor="end" fill="var(--p6-table-text)" fontSize={11}>{lines.map((value,index)=><tspan x={x-8} dy={index?13:0} key={index}>{value}</tspan>)}<tspan x={x-8} dy={12} fill={color(theme?.metrics.state??'not_assessed')} fontSize={10}>{theme?.metrics.label}</tspan></text></g>;
}
