'use client';
import {useQuery} from '@tanstack/react-query';
import {useId,useRef,useState} from 'react';
import {AlertTriangle,CalendarClock,Clock3,Users} from 'lucide-react';
import {ResourceKpiCard} from '@/components/hr/ResourceKpiCard';
import {Bar,BarChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {GoldenFilterPanel} from '@/components/golden/GoldenPage';
import {P6ChartCard} from '@/components/p6/P6ChartCard';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import {P6FullscreenSurface} from '@/components/p6/P6FullscreenSurface';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6ViewSwitcher} from '@/components/p6/P6ViewSwitcher';
import {P6Button,P6CoverageNotice,P6KpiGrid,P6SectionCard} from '@/components/p6/P6Primitives';
import DataExportMenu from '@/components/ui/DataExportMenu';
import ProjectVisualActions from './ProjectVisualActions';
import {p6CopyDataText} from '@/lib/p6-ui/copyData';
import {exportDeniedMessage} from '@/lib/p6-ui/exportAuthorization';
import {formatP6Date,formatP6Number} from '@/lib/p6-ui/formatters';
import {readProjectStaffingWorkload,readStaffingCapacityTotals,staffingCapacityPeriod} from '@/lib/projects/staffingCapacityTotals';
import {staffingWorkspaceViews,type StaffingWorkspaceView} from '@/lib/projects/staffingWorkspaceNavigation';

export function ProjectStaffingCapacityTotals({organizationId,projectId,initialStart,initialEnd,english,showPeriodChart=false,absenceOnly=false,showStaffingKpis=false,projectWorkloadOnly=false,onPeriodChange,scopedDisplay}:{
 organizationId:string;projectId:string;initialStart:string;initialEnd:string;english:boolean;showPeriodChart?:boolean;absenceOnly?:boolean;showStaffingKpis?:boolean ;onPeriodChange?:(start:string,end:string)=>void;
 projectWorkloadOnly?:boolean;
 scopedDisplay?:{view:StaffingWorkspaceView;onChange:(view:StaffingWorkspaceView)=>void};
}){
 const text=(fr:string,en:string)=>english?en:fr;
 const [draft,setDraft]=useState({start:initialStart,end:initialEnd});
 const [period,setPeriod]=useState(draft);
 const valid=staffingCapacityPeriod(draft.start,draft.end);
 const periodValid=staffingCapacityPeriod(period.start,period.end);
 const locale=english?'en':'fr';
 const dateId=useId();
 const surfaceRef=useRef<HTMLElement>(null);
 async function loadCapacity(signal:AbortSignal){
  const search=new URLSearchParams({view:'capacity-totals',from:period.start,to:period.end});
  const response=await fetch('/api/organizations/'+encodeURIComponent(organizationId)+'/projects/'+encodeURIComponent(projectId)+'/staffing?'+search,{
   cache:'no-store',credentials:'same-origin',signal,
  });
  if(!response.ok)throw Error(response.status===403?'denied':'unavailable');
  return await response.json() as unknown;
 }
 const query=useQuery({
  queryKey:['project-staffing-capacity-totals',organizationId,projectId,period.start,period.end,absenceOnly,projectWorkloadOnly],
  enabled:periodValid,retry:false,
  queryFn:async({signal})=>{
   const data=await loadCapacity(signal);
   const totals=projectWorkloadOnly?null:readStaffingCapacityTotals(data,period.start,period.end);
   if(totals)return {kind:'full' as const,totals};
   const scoped=!absenceOnly?readProjectStaffingWorkload(data,period.start,period.end):null;
   if(scoped)return {kind:'scoped' as const,totals:scoped};
   throw Error('unavailable');
  },
 });
 const labels={
  contractualHours:text('Capacité contractuelle','Contractual capacity'),
  absenceHours:text('Absences déduites','Absence deduction'),
  netHours:text('Capacité nette','Net capacity'),
  assignedHours:text('Charge affectée','Assigned workload'),
  availableHours:text('Charge restant disponible','Remaining availability'),
  undercoverageHours:text('Besoin non couvert','Unfilled demand'),
 };
 const data=query.isError||(projectWorkloadOnly&&query.isFetching)?undefined:query.data;
 const scoped=data?.kind==='scoped'?data.totals:null;
 const totals=!projectWorkloadOnly&&data?.kind==='full'?data.totals:undefined;
 const observed=totals?.status==='empty'?undefined:totals;
 const numericHours=(hours:number|null|undefined)=>typeof hours==='number'?formatP6Number(hours,{locale})+' h':null;
 const keys=absenceOnly?(['absenceHours'] as const):(Object.keys(labels) as (keyof typeof labels)[]);
 const measures=keys.map(key=>({name:labels[key],hours:totals?.[key]??null}));
 const scopedRows=scoped?(['assignedHours','undercoverageHours'] as const).map(key=>({
  id:key,measure:labels[key],hours:scoped[key],from:scoped.periodStart,to:scoped.periodEnd,
 })):[];
 type ScopedRow=(typeof scopedRows)[number];
 const scopedColumns=[
  {key:'measure',label:text('Mesure','Measure'),value:(row:ScopedRow)=>row.measure},
  {key:'hours',label:text('Heures','Hours'),value:(row:ScopedRow)=>row.hours??text('Indisponible','Unavailable')},
  {key:'from',label:text('Du','From'),value:(row:ScopedRow)=>row.from},
  {key:'to',label:text('Au','To'),value:(row:ScopedRow)=>row.to},
 ];
 const scopedLabel=text('Staffing du projet','Project staffing');
 const scopedFile=`staffing-${projectId}-${period.start}-${period.end}`;
 async function authorizeScopedRead(signal?:AbortSignal){
  if(signal?.aborted||!scoped||!periodValid||query.isFetching)throw Error(exportDeniedMessage);
  const timeout=AbortSignal.timeout(12_000);
  const value=await loadCapacity(signal?AbortSignal.any([signal,timeout]):timeout).catch(()=>null);
  const verified=readProjectStaffingWorkload(value,period.start,period.end);
  // The shared tools serialize the rendered snapshot. Permit it only if the
  // current exact-period API response independently confirms the same content.
  if(signal?.aborted||!verified||verified.status!==scoped.status||verified.assignedHours!==scoped.assignedHours
   ||verified.undercoverageHours!==scoped.undercoverageHours)throw Error(exportDeniedMessage);
 }
 return <P6SectionCard title={absenceOnly?text('Absences déduites sur la période','Absence deductions for the period'):text('Capacité Staffing sur la période','Staffing capacity for the period')}>
  <GoldenFilterPanel embedded defaultOpen title={text('Période Staffing','Staffing period')}
   summary={periodValid?formatP6Date(period.start,{locale})+' → '+formatP6Date(period.end,{locale}):undefined}>
   <form onSubmit={event=>{
    event.preventDefault();
    if(!valid)return;
    setPeriod(draft);
    onPeriodChange?.(draft.start,draft.end);
   }}>
    <div className="flex flex-wrap items-end gap-3">
     <div className="flex flex-col gap-1">
      <label htmlFor={dateId+'-from'}>{text('Du','From')}</label>
      <P6DateInput id={dateId+'-from'} value={draft.start} onValueChange={start=>setDraft(current=>({...current,start}))} locale={locale}/>
     </div>
     <div className="flex flex-col gap-1">
      <label htmlFor={dateId+'-to'}>{text('Au','To')}</label>
      <P6DateInput id={dateId+'-to'} value={draft.end} onValueChange={end=>setDraft(current=>({...current,end}))} locale={locale}/>
     </div>
     <P6Button type="submit" disabled={!valid}>{text('Appliquer','Apply')}</P6Button>
    </div>
    {!valid&&<p className="mt-2 text-sm">{text('Saisissez une période valide de 93 jours maximum.','Enter a valid period of at most 93 days.')}</p>}
   </form>
  </GoldenFilterPanel>
  {query.isFetching&&<p role="status" className="mt-2">{text('Lecture des mesures…','Reading capacity metrics…')}</p>}
  {query.isError&&<P6CoverageNotice tone="warning" title={query.error.message==='denied'?text('Accès restreint','Access restricted'):text('Source indisponible','Source unavailable')}>
   {query.error.message==='denied'?text('Lecture réservée aux acteurs habilités du projet en AAL2.','Read access requires AAL2 and project permission.')
    :text('Les mesures ne sont pas accessibles pour cette période.','Capacity metrics are unavailable for this period.')}
  </P6CoverageNotice>}
  {scoped&&<P6ExportPolicyProvider value={{allowed:!query.isFetching,authorize:authorizeScopedRead,
   copy:{allowed:!query.isFetching,authorize:authorizeScopedRead}}}>
   <P6FullscreenSurface surfaceRef={surfaceRef} aria-label={scopedLabel} className="space-y-3 rounded-xl bg-white dark:bg-slate-950">
    <header className="flex flex-wrap items-center justify-between gap-2">
     <span className="text-sm font-semibold">{formatP6Date(scoped.periodStart,{locale})} · {formatP6Date(scoped.periodEnd,{locale})}</span>
     {scopedDisplay&&<P6ViewSwitcher items={staffingWorkspaceViews} value={scopedDisplay.view} onChange={scopedDisplay.onChange}/>}
     <ProjectVisualActions targetRef={surfaceRef} label={scopedLabel} fileName={scopedFile}
      copyScope={`${organizationId}/${projectId}/${period.start}/${period.end}`} copyData={p6CopyDataText(scopedRows,scopedColumns)}
      authorizeExpand={authorizeScopedRead} betweenActions={
       <DataExportMenu data={scopedRows} columns={scopedColumns} fileName={scopedFile} sheetName={scopedLabel}/>}/>
    </header>
    {scopedDisplay?.view==='table'?<P6DataTable label={scopedLabel} rows={scopedRows} columns={scopedColumns}
     canCopy={false} canExport={false} heightMode="content"/>:<P6KpiGrid>
    <ResourceKpiCard icon={Users} label={labels.assignedHours} value={numericHours(scoped.assignedHours)}
      description={text('Affectations de ce projet sur la période.','Assignments to this project during the period.')}/>
    <ResourceKpiCard icon={AlertTriangle} label={labels.undercoverageHours} value={numericHours(scoped.undercoverageHours)}
      description={text('Besoins de ce projet restant sans couverture.','Unfilled demand on this project.')}/>
    </P6KpiGrid>}
   </P6FullscreenSurface>
  </P6ExportPolicyProvider>}
  {showStaffingKpis&&!scoped&&<P6KpiGrid>
    <ResourceKpiCard icon={CalendarClock} label={labels.netHours} value={numericHours(observed?.netHours)}
      description={text('Capacité contractuelle moins les absences approuvées.','Contractual capacity less approved absences.')}/>
    <ResourceKpiCard icon={Users} label={labels.assignedHours} value={numericHours(observed?.assignedHours)}
      description={text('Charge des affectations dans le périmètre.','Assignment workload in the selected scope.')}/>
    <ResourceKpiCard icon={Clock3} label={labels.availableHours} value={numericHours(observed?.availableHours)}
      description={text('Capacité nette restant disponible après affectation.','Net capacity remaining after assignments.')}/>
    <ResourceKpiCard icon={AlertTriangle} label={labels.undercoverageHours} value={numericHours(observed?.undercoverageHours)}
      description={text('Demande de Staffing restant sans couverture.','Staffing demand still unfilled.')}/>
  </P6KpiGrid>}
  {totals&&<div className="mt-4 space-y-2">
    <p role="status">{totals.status==='complete'?text('Sources complètes','Complete sources'):totals.status==='empty'
     ?text('Aucune ressource affectée sur cette période','No assigned resources for this period'):text('Certaines mesures ne sont pas calculables','Some metrics could not be calculated')}</p>
    {totals.status!=='empty'&&<dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
     {keys.map(key=><div key={key}><dt>{labels[key]}</dt>
      <dd className="font-semibold">{numericHours(totals[key])??text('Indisponible','Unavailable')}</dd></div>)}
    </dl>}
    {showStaffingKpis&&totals.status==='complete'&&totals.undercoverageHours!==null&&totals.undercoverageHours>0&&
      <P6CoverageNotice tone="warning" title={text('Sous-couverture du besoin','Unfilled staffing demand')}>
        {text('Le besoin reste partiellement non couvert sur cette période.','Staffing demand remains partly unfilled in this period.')}
      </P6CoverageNotice>}
    {showStaffingKpis&&totals.status==='complete'&&totals.availableHours!==null&&totals.availableHours<0&&
      <P6CoverageNotice tone="warning" title={text('Surcharge des ressources','Resource overload')}>
        {text('La charge affectée dépasse la capacité nette sur cette période.','Assigned workload exceeds net capacity in this period.')}
      </P6CoverageNotice>}
    {showPeriodChart&&totals.status==='complete'&&<P6ChartCard
      title={text('Mesures Staffing de la période','Staffing metrics for the period')}
      description={text('Mesures distinctes calculées sur la période sélectionnée.','Separate metrics calculated for the selected period.')}
      exportConfig={{type:'bar',data:measures,nameKey:'name',unit:'h',series:[{key:'hours',label:text('Heures','Hours'),color:'var(--color-indigo-500)'}]}}
      canCopy={false} canExport={false} readoutContent={<></>}>
      <ResponsiveContainer>
        <BarChart data={measures} layout="vertical">
          <CartesianGrid horizontal={false} strokeDasharray="4 4"/>
          <XAxis type="number" unit=" h"/>
          <YAxis type="category" dataKey="name" width={108} tick={{fontSize:11,fill:'var(--p6-table-text)'}}/>
          <Tooltip formatter={hours=>[String(hours)+' h',text('Heures','Hours')]}/>
          <Bar dataKey="hours" fill="var(--color-indigo-500)" isAnimationActive={false}/>
        </BarChart>
      </ResponsiveContainer>
    </P6ChartCard>}
  </div>}
  </P6SectionCard>;
}
