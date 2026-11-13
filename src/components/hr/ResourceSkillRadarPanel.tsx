'use client';
import {useMemo} from 'react';
import {Bar,BarChart,CartesianGrid,PolarAngleAxis,PolarGrid,PolarRadiusAxis,Radar,ResponsiveContainer} from 'recharts';
import {P6RadarChart} from '@/components/p6/P6RadarChart';
import {P6ChartTooltip,P6ChartXAxis,P6ChartYAxis} from '@/components/p6/P6ChartFormatting';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {P6Button,P6EmptyState} from '@/components/p6/P6Primitives';
import {goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {p6ChartColors,p6ChartMotion} from '@/lib/p6-ui/chartStyle';
import {p6RadarComplete} from '@/lib/p6-ui/chartPresentation';
import {resourceSkillRadar,resourceSkillRadarDefaultSeries} from '@/lib/hr/resourceSkillRadar';
import type {ResourceSkillMatrixAssessment,ResourceSkillNeed,ResourceSkillNeedLink} from '@/lib/hr/resourceSkillMatrixPresentation';
import {ResourceChartCard} from './ResourceChartCard';
import {ResourceDataTable} from './ResourceDataTable';
import {useResourceCapabilities} from './ResourceCapabilities';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
type Skill={id:string;name?:string;code?:string|null;family?:string|null;category?:string|null};
const series=[{key:'declared',label:'Niveau déclaré',color:p6ChartColors.indigo},{key:'gap',label:'Écart moyen prouvé',color:p6ChartColors.rose},{key:'coverage',label:'Couverture prouvée (%)',color:p6ChartColors.emerald},{key:'current',label:'Niveau validé connu',color:p6ChartColors.emerald},{key:'target',label:'Cible renseignée',color:p6ChartColors.sky},{key:'required',label:'Exigence Staffing',color:p6ChartColors.amber},{key:'recorded',label:'Niveau enregistré (non certifié)',color:p6ChartColors.slate}] as const;
const axesPerPage=12;
const missingGroup='Non renseigné';

/** Same master and filters as the Skills workspace. This read projection does
 * not validate a person, infer a role profile, or create a coverage score. */
export function ResourceSkillRadarPanel({catalog,rows,needs,links,requirementsAvailable,population,onOpenSkill}:{catalog:Skill[];rows:ResourceSkillMatrixAssessment[];needs:ResourceSkillNeed[];links:ResourceSkillNeedLink[];requirementsAvailable:boolean;population:number;onOpenSkill?:(id:string)=>void}){
 const cap=useResourceCapabilities();
 const english=useP6SelectorLanguage()==='EN';
 const [scope,setScope]=useWorkspaceQuery({radar_dimension:'family',radar_chapter:'all',radar_project:'all',radar_series:'',radar_subchapter:'all',radar_page:'0',radar_detail:'0',radar_view:'radar',radar_axes:'complete'});
 const asOf=new Date().toISOString().slice(0,10);
 const {dimension,chapters,chapter,subchapters,subchapter,data}=useMemo(()=>{
  const dimension=scope.radar_dimension==='skill'?'skill':scope.radar_dimension==='category'?'category':'family';
  const groups=(values:string[])=>[...new Set(values)].sort((a,b)=>a.localeCompare(b,'fr'));
  const chapters=groups(catalog.map(skill=>skill.family||missingGroup));
  const chapter=chapters.includes(scope.radar_chapter)?scope.radar_chapter:dimension==='family'?'all':chapters[0]??'all';
  const inChapter=catalog.filter(skill=>chapter==='all'||(skill.family||missingGroup)===chapter);
  const subchapters=groups(inChapter.map(skill=>skill.category||missingGroup));
  const subchapter=subchapters.includes(scope.radar_subchapter)?scope.radar_subchapter:'all';
  const filtered=dimension==='skill'&&subchapter!=='all'?inChapter.filter(skill=>(skill.category||missingGroup)===subchapter):inChapter;
  const data=resourceSkillRadar({catalog:filtered,rows,needs,links:requirementsAvailable?links:[],projectId:requirementsAvailable?scope.radar_project:'all',dimension,asOf,includeCatalog:true,population});
  return {dimension,chapters,chapter,subchapters,subchapter,data};
 },[catalog,rows,needs,links,requirementsAvailable,population,scope.radar_project,scope.radar_chapter,scope.radar_subchapter,scope.radar_dimension,asOf]);
 const availableSeries=series.filter(item=>requirementsAvailable||!['required','gap','coverage'].includes(item.key));
 const requested=scope.radar_series.split(',');
 const matching=availableSeries.filter(item=>requested.includes(item.key));
 const levelKeys=['declared','current','target','required','recorded'] as const;
 const initialKey=resourceSkillRadarDefaultSeries(levelKeys.filter(key=>availableSeries.some(item=>item.key===key)),data);
 const selected=matching.some(item=>item.key==='coverage')?matching.filter(item=>item.key==='coverage'):matching.length?matching:availableSeries.filter(item=>item.key===initialKey);
 const domainMax=selected[0]?.key==='coverage'?100:4;
 const filteredAxes=scope.radar_axes==='complete'?data.filter(row=>selected.every(item=>typeof row[item.key]==='number')):data;
 const pageCount=Math.max(1,Math.ceil(filteredAxes.length/axesPerPage));
 const page=Math.min(Math.max(0,Number.parseInt(scope.radar_page,10)||0),pageCount-1);
 const plotData=filteredAxes.slice(page*axesPerPage,(page+1)*axesPerPage);
 const chartData=plotData.map(row=>({axis:row.axis,...Object.fromEntries(selected.map(item=>[item.key,row[item.key]])),'Observations canoniques':row.observations,'Niveaux déclarés':row.declaredCount,'Validations connues':row.currentCount,'Paires comparables':row.comparable,'Paires couvertes':row.covered,'Paires attendues (exigences connues)':row.expected,'Exigences inconnues':row.unknownRequirements}));
 const radarComplete=plotData.length>=3&&p6RadarComplete(plotData,selected.map(item=>item.key));
 const view=scope.radar_view==='bar'?'bar':'radar';
 const projects=[...new Set(needs.filter(n=>!['cancelled','closed','archived'].includes(n.staffing_status)).map(n=>n.project_id))];
 const controls=<div className="space-y-3 text-xs">
  <P6WorkflowSelector label="Visualisation des niveaux" value={view} onChange={radar_view=>setScope({radar_view,radar_axes:radar_view==="bar"?"all":"complete",radar_page:"0"})} items={[{key:'radar',label:'Radar'},{key:'bar',label:'Barres'}]}/>
  <div className="flex flex-wrap items-end gap-3">
   <label>Axes<select className={goldenDatasetSelectClassName+' ml-2'} value={dimension} onChange={e=>setScope({radar_dimension:e.target.value,radar_page:'0'})}><option value="family">Chapitres</option><option value="category">Sous-chapitres d’un chapitre</option><option value="skill">Compétences détaillées</option></select></label>
   <label>Axes affichés<select className={goldenDatasetSelectClassName+' ml-2 max-w-64'} value={scope.radar_axes} onChange={e=>setScope({radar_axes:e.target.value,radar_page:'0'})}><option value="all">Tous les axes du périmètre</option><option value="complete">Axes calculables pour les séries</option></select></label>
   <label>Chapitre<select className={goldenDatasetSelectClassName+' ml-2 max-w-64'} value={chapter} onChange={e=>setScope({radar_chapter:e.target.value,radar_subchapter:'all',radar_page:'0'})}>{dimension==='family'&&<option value="all">Tous les chapitres</option>}{chapters.map(c=><option key={c} value={c}>{c}</option>)}</select></label>
   {dimension==='skill'&&<label>Sous-chapitre<select className={goldenDatasetSelectClassName+' ml-2 max-w-64'} value={subchapter} onChange={e=>setScope({radar_subchapter:e.target.value,radar_page:'0'})}><option value="all">Tous les sous-chapitres</option>{subchapters.map(group=><option key={group} value={group}>{group}</option>)}</select></label>}
   <label>Exigences du projet<select disabled={!requirementsAvailable} className={goldenDatasetSelectClassName+' ml-2 max-w-64'} value={requirementsAvailable?scope.radar_project:'all'} onChange={e=>setScope({radar_project:e.target.value,radar_page:'0'})}><option value="all">Tous les besoins ouverts</option>{projects.map(id=><option key={id} value={id}>{needs.filter(n=>n.project_id===id).map(n=>n.title).join(' · ')}</option>)}</select></label>
  </div>
  <fieldset className="flex flex-wrap gap-3"><legend className="sr-only">Séries du radar</legend>{availableSeries.map(s=><label key={s.key} className="inline-flex items-center gap-1.5"><input type="checkbox" checked={selected.includes(s)} disabled={selected.length===1&&selected.includes(s)} onChange={()=>setScope({radar_series:(s.key==='coverage'?[s]:availableSeries.filter(item=>item.key!=='coverage'&&(item===s?!selected.includes(item):selected.includes(item)))).map(item=>item.key).join(','),radar_page:'0'})}/><span aria-hidden className="inline-block h-2 w-2 rounded-sm" style={{background:s.color}}/>{s.label}</label>)}</fieldset>
 </div>;
 return <div data-p6-chart-width="full" className="min-w-0 space-y-3">
  {!requirementsAvailable&&<p role="status" className="text-sm text-slate-600 dark:text-slate-300">Exigences Staffing indisponibles. Les niveaux déclarés, validés et cibles restent consultables.</p>}
  <ResourceChartCard title={view==="radar"?"Radar global des compétences":"Comparaison par barres des compétences"} description={'Organisation active · '+population+' ressource(s) dans le périmètre · niveaux N0–N4 et couverture des exigences connues, au '+asOf.split('-').reverse().join('/')+'.'} config={{type:view,nameKey:'axis',data:chartData,series:selected}} controls={<>{controls}<p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{plotData.length} axes sur {filteredAxes.length} affichables et {data.length} dans le périmètre. {!radarComplete&&<>Le radar exige au moins trois axes renseignés pour les séries sélectionnées. La vue Barres et la couverture des sources restent disponibles.</>}</p>{pageCount>1&&<div className="mt-2 flex items-center gap-2"><P6Button disabled={page===0} onClick={()=>setScope({radar_page:String(page-1)})}>Axes précédents</P6Button><span>Page {page+1} / {pageCount}</span><P6Button disabled={page+1>=pageCount} onClick={()=>setScope({radar_page:String(page+1)})}>Axes suivants</P6Button></div>}</>} pointLabel="axe(s)" collapsibleControls readoutActions={<P6Button onClick={()=>setScope({radar_detail:scope.radar_detail==='1'?'0':'1'})}>{scope.radar_detail==='1'?'Masquer':'Afficher'} la couverture des sources</P6Button>}>
   {!plotData.some(row=>selected.some(item=>typeof row[item.key]==='number'))?<P6EmptyState title="Aucun axe affichable dans ce périmètre" description="Ajustez les séries ou choisissez Barres pour consulter les valeurs partielles. Le détail des sources reste accessible."/>:view==='radar'&&!radarComplete?<P6EmptyState title="Radar non calculable" description="Sélectionnez au moins trois axes renseignés pour toutes les séries, ou choisissez Barres pour consulter les valeurs partielles."/>:<ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>{view==='radar'?<P6RadarChart data={plotData}><PolarGrid/><PolarAngleAxis dataKey="axis" tick={{fontSize:11,fill:'var(--p6-table-text)'}}/><PolarRadiusAxis domain={[0,domainMax]} tickCount={5} tick={{fontSize:10,fill:'var(--p6-table-text)'}}/>{selected.map(s=><Radar key={s.key} dataKey={s.key} name={s.label} stroke={s.color} fill={s.color} fillOpacity={0.12} {...p6ChartMotion}/>)}<P6ChartTooltip/></P6RadarChart>:<BarChart data={plotData} margin={{top:24,right:16,left:0,bottom:12}}><CartesianGrid vertical={false} stroke="var(--p6-table-border)"/><P6ChartXAxis dataKey="axis"/><P6ChartYAxis domain={[0,domainMax]} ticks={domainMax===100?[0,25,50,75,100]:[0,1,2,3,4]}/><P6ChartTooltip/>{selected.map(s=><Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} {...p6ChartMotion}/>)}</BarChart>}</ResponsiveContainer>}
  </ResourceChartCard>
  {scope.radar_detail==='1'&&<ResourceDataTable label="Couverture des sources du radar" rows={data} contextKey="rh-skill-radar-sources" canCopy={cap.canExport} canExport={cap.canExport} columns={[
   {key:'axis',label:'Axe',value:r=>r.axis,filter:{kind:'text'}},{key:'observations',label:'Observations canoniques',value:r=>r.observations},{key:'declaredCount',label:'Niveaux déclarés connus',value:r=>r.declaredCount},{key:'comparable',label:'Paires comparables',value:r=>r.comparable},{key:'covered',label:'Paires couvertes',value:r=>r.covered},{key:'expected',label:'Paires attendues (exigences connues)',value:r=>r.expected},{key:'coverage',label:'Couverture prouvée (%)',value:r=>r.coverage},{key:'currentCount',label:'Niveaux validés connus',value:r=>r.currentCount},{key:'recordedCount',label:'Niveaux enregistrés connus',value:r=>r.recordedCount},{key:'targetCount',label:'Cibles connues',value:r=>r.targetCount},{key:'requiredCount',label:'Compétences requises',value:r=>r.requiredCount},{key:'unvalidated',label:'Validation non exploitable',value:r=>r.unvalidated},{key:'conflicts',label:'Paires en conflit',value:r=>r.conflicts},{key:'unknownRequirements',label:'Exigences inconnues',value:r=>r.unknownRequirements},
  ]} actions={dimension==='skill'&&onOpenSkill?row=><P6Button onClick={()=>onOpenSkill(row.id)}>{english?'Open skill definition':'Ouvrir la fiche compétence'}</P6Button>:undefined} legend="Moyenne = somme des niveaux connus / nombre de niveaux connus de la série et de l’axe. Une paire associe une ressource du périmètre et une compétence dont l’exigence est connue. La couverture prouvée divise les paires couvertes par les paires attendues. La moyenne des écarts utilise seulement les paires comparables, et les validations sont examinées à l’échéance du besoin. Les absents, déclarés, expirés et conflits ne deviennent pas N0 ; les cibles ne sont pas des validations. La série optionnelle enregistrée conserve l’ancienne analyse descriptive et ne certifie aucune compétence."/>}
 </div>;
}
