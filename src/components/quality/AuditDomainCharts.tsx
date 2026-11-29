'use client';
import {P6ChartGrid} from '@/components/p6/P6ChartGrid';
import {Bar,BarChart,CartesianGrid,Cell,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {P6ChartCard,useP6ChartLayout} from '@/components/p6/P6ChartCard';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {p6ChartAxis,p6ChartGrid,p6ChartTooltip,p6ChartMotion,p6ChartSeries} from '@/lib/p6-ui/chartStyle';
import {formatP6Percent} from '@/lib/p6-ui/formatters';
import {auditArrowThemeLabel,auditProjectionStateLabel} from '@/lib/projects/auditArrowPresentation';
import type {auditThemeProjection} from '@/lib/projects/auditThemeProjection';
import {horizontalChartLayout} from '@/lib/p6-ui/chartLayout';
import {AuditConformityLegend} from './AuditConformityLegend';

type Theme=ReturnType<typeof auditThemeProjection>['themes'][number];
type Locale='fr'|'en';
const color=(state:Theme['metrics']['state'])=>state==='conform'?p6ChartSeries.positive:state==='partial'?p6ChartSeries.attention:state==='blocked'||state==='nonconform'?p6ChartSeries.negative:p6ChartSeries.neutral;
const labels={
 fr:{presales:'Conformité AVV par thème',delivery:'Conformité Delivery par thème',description:'Score officiel de la version active. Les thèmes non applicables et les évaluations incomplètes n’ont pas de barre de conformité. Ouvrir un thème conserve son contexte.',missing:'Non évalué',answered:'traitées',major:'NC majeures',open:'actions ouvertes',columns:{theme:'Thème',score:'Conformité (%)',status:'Évaluation',progress:'Progression (%)',questions:'Questions',nc:'Non-conformités',actions:'Actions ouvertes'}},
 en:{presales:'Presales compliance by theme',delivery:'Delivery compliance by theme',description:'Official score for the active version. Incomplete assessments and themes marked not applicable have no compliance bar. Open a theme to view its assessment.',missing:'Not assessed',answered:'answered',major:'major non-conformities',open:'open actions',columns:{theme:'Theme',score:'Compliance (%)',status:'Assessment',progress:'Progress (%)',questions:'Questions',nc:'Non-conformities',actions:'Open actions'}},
};
const themeLabel=(t:Theme,locale:Locale)=>auditArrowThemeLabel(t.arrowKey,locale,t.name,locale==='fr');

/** The projection owns scores and states, including unavailable results. */
export function AuditDomainCharts({themes,onThemeSelect}:{themes:Theme[];onThemeSelect:(themeId:string)=>void}){
 const locale=useP6SelectorLanguage()==='EN'?'en':'fr';
 const copy=labels[locale];
 return <P6ChartGrid>{(['avv','delivery'] as const).map(domain=>{
  const selected=themes.filter(t=>t.audit_scope===domain);
  const data=selected.map(t=>({
   theme:themeLabel(t,locale),score:t.metrics.score,status:auditProjectionStateLabel(t.metrics,locale),
   progress:t.metrics.completion,questions:t.metrics.total,nc:t.metrics.majorNcs+t.metrics.minorNcs,actions:t.metrics.openActions,
  }));
  return <P6ChartCard key={domain} title={domain==='avv'?copy.presales:copy.delivery} description={copy.description}
   legend={<AuditConformityLegend/>} contentSizing="intrinsic" contentClassName="h-auto overflow-x-auto"
   exportConfig={{type:'bar',data,nameKey:'theme',series:[{key:'score',label:copy.columns.score,color:p6ChartSeries.primary}],columnLabels:copy.columns,unit:'%'}}>
   <DomainChartBody themes={selected} locale={locale} onThemeSelect={onThemeSelect}/>
  </P6ChartCard>;
 })}</P6ChartGrid>;
}

function DomainChartBody({themes,locale,onThemeSelect}:{themes:Theme[];locale:Locale;onThemeSelect:(id:string)=>void}){
 const viewport=useP6ChartLayout();
 const layout=horizontalChartLayout(themes.length,viewport.availableHeight,viewport.expanded);
 const select=(id:string)=>{viewport.exitFullscreen();onThemeSelect(id);};
 const data=themes.map(t=>({id:t.id,score:t.metrics.score}));
 const byId=new Map(themes.map(theme=>[theme.id,theme]));
 const copy=labels[locale];
 return <div className="min-w-[560px]" style={{height:layout.height}}>
  <ResponsiveContainer width="100%" height="100%"><BarChart data={data} layout="vertical" margin={{top:8,right:54,bottom:8,left:10}}>
   <CartesianGrid {...p6ChartGrid}/>
   <XAxis {...p6ChartAxis} allowDataOverflow interval={0} type="number" domain={[0,100]} ticks={[0,65,80,100]} unit=" %"/>
   <YAxis {...p6ChartAxis} type="category" dataKey="id" width={240} interval={0} tick={<ThemeTick themes={byId} locale={locale} onSelect={select}/>}/>
   <Tooltip {...p6ChartTooltip} labelFormatter={value=>{const theme=byId.get(String(value));return theme?themeLabel(theme,locale):'';}}
    formatter={value=>typeof value==='number'?formatP6Percent(value,{locale,precision:2}):copy.missing}/>
   <ReferenceLine x={65} stroke={p6ChartSeries.attention} strokeDasharray="3 4"/>
   <ReferenceLine x={80} stroke={p6ChartSeries.positive} strokeDasharray="3 4"/>
   <Bar {...p6ChartMotion} dataKey="score" name={copy.columns.score} radius={[0,4,4,0]} label={{position:'right',fill:'var(--p6-table-text)',fontSize:11,formatter:(value:unknown)=>typeof value==='number'?formatP6Percent(value,{locale,precision:2}):''}}>
    {themes.map(t=><Cell key={t.id} fill={color(t.metrics.state)}/>)}
   </Bar>
  </BarChart></ResponsiveContainer>
 </div>;
}

function ThemeTick({x=0,y=0,payload,themes,locale,onSelect}:{x?:number;y?:number;payload?:{value?:string};themes:ReadonlyMap<string,Theme>;locale:Locale;onSelect:(id:string)=>void}){
 const theme=payload?.value?themes.get(payload.value):undefined;
 if(!theme)return null;
 const name=themeLabel(theme,locale),state=auditProjectionStateLabel(theme.metrics,locale),copy=labels[locale];
 const lines:string[]=[];
 let line='';
 for(const word of name.split(' ')){
  if((line+' '+word).trim().length>29&&line){lines.push(line);line=word;}
  else line=(line+' '+word).trim();
 }
 if(line)lines.push(line);
 const open=()=>onSelect(theme.id);
 return <g role="button" tabIndex={0} aria-label={name+' · '+state} onClick={open}
  onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}}}
  className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500">
  <title>{name} · {state} · {theme.metrics.answered}/{theme.metrics.total} {copy.answered} · {theme.metrics.majorNcs} {copy.major} · {theme.metrics.openActions} {copy.open}</title>
  <text x={x-8} y={y-(lines.length-1)*7-4} textAnchor="end" fill="var(--p6-table-text)" fontSize={11}>
   {lines.map((value,index)=><tspan x={x-8} dy={index?13:0} key={index}>{value}</tspan>)}
   <tspan x={x-8} dy={12} fill={color(theme.metrics.state)} fontSize={10}>{state}</tspan>
  </text>
 </g>;
}
