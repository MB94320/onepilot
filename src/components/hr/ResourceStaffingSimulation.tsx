'use client';
import {useMemo,useState} from 'react';
import {P6Button,P6Drawer,P6EmptyState,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatP6Date,formatP6Metric,formatP6Number} from '@/lib/p6-ui/formatters';
import {staffingQuantityStep} from '@/lib/hr/resourceStaffing';
import {simulateResourceStaffing,staffingSimulationScope,type StaffingSimulationCandidate} from '@/lib/hr/resourceStaffingSimulation';
import {isEligibleEmployee,type ResourceAssignment,type ResourceSources} from '@/lib/projects/resourceWorkloadEngine';
import type {WorkforcePerson} from '@/lib/hr/resourceWorkforce';
import type {StaffingWorkHypothesis} from '@/lib/hr/staffingWorkDemand';
import {ResourceDataTable} from './ResourceDataTable';

type Candidate=StaffingSimulationCandidate&{staffing_need_title:string;full_name:string;employee_number:string};
const simulationCopy={
 fr:{
  open:'Simuler une affectation',title:'Simulation de charge',need:'Besoin Staffing',person:'Ressource',
  hours:'Heures supplémentaires à affecter',run:'Calculer l’hypothèse',clear:'Effacer l’hypothèse',
  choose:'Choisir…',empty:'Aucun besoin avec un reste vérifié sur cette période.',
  guidance:'Le calcul utilise les contrats, calendriers, absences et engagements autorisés sur les dates du besoin. Votre hypothèse est locale.',
  unavailable:'Capacité ou engagements insuffisamment documentés pour calculer cette hypothèse.',
  hoursIssue:'Saisissez un volume positif de deux décimales au plus, dans la limite du reste à couvrir.',
  workUnknown:'Les créneaux, la mobilité ou les trajets de cette intervention ne sont pas établis.',
  workBlocked:'La durée et les trajets de l’intervention ne tiennent pas dans le créneau autorisé.',
  workInvalid:'La durée ou les dates de cette intervention sont incohérentes.',
  workPartial:'Le volume restant ne permet pas de déterminer quelles interventions restent à affecter.',
  workSummary:(occurrences:string,travel:string)=>`${occurrences} intervention(s) · ${travel} min de trajet incluses dans la charge.`,
  hypothesisMode:'Simuler une intervention horaire',
  hypothesisTitle:'Hypothèses de l’intervention',
  hypothesisNote:'Les créneaux, la disponibilité et les trajets sont saisis pour cette simulation. Ils ne constituent pas une preuve de disponibilité.',
  hypothesisResult:'Hypothèse locale, sans affectation ni créneau confirmé.',
  hypothesisSiteUnavailable:'Le site de rattachement doit être visible pour simuler une intervention horaire.',
  site:'Site de l’intervention',currentSite:'Site de rattachement de la ressource',
  zone:'Fuseau du site',recurrence:'Récurrence',once:'Une date',daily:'Chaque jour du besoin',weekly:'Chaque semaine à partir du début du besoin',
  date:'Date de l’intervention',start:'Début du créneau',end:'Fin du créneau',duration:'Durée de l’intervention (min)',
  availableFrom:'Disponible à partir de',availableTo:'Disponible jusqu’à',
  inbound:'Aller supposé (min)',outbound:'Retour supposé (min)',
  hypothesisInvalid:'Vérifiez la date, le fuseau, les heures et les durées. Saisissez 0 uniquement pour un trajet supposé nul.',
  hypothesisBlocked:'L’intervention et les trajets ne tiennent pas dans le créneau et la disponibilité saisis.',
  hypothesisHours:'La durée totale des interventions dépasse le reste du besoin.',
  hypothesisOverload:(days:string)=>`La charge dépasse la capacité sur ${days} jour(s) de l’intervention.`,
  overload:'La charge simulée dépasse la capacité disponible de la ressource.',
  result:'Effet de l’hypothèse',measure:'Mesure',before:'Avant',after:'Après simulation',
  capacity:'Capacité nette',assigned:'Heures affectées',balance:'Solde de capacité',remaining:'Reste du besoin',
 },
 en:{
  open:'Simulate an assignment',title:'Workload simulation',need:'Staffing need',person:'Resource',
  hours:'Additional hours to assign',run:'Calculate scenario',clear:'Clear scenario',
  choose:'Select…',empty:'There is no need with verified outstanding hours in this period.',
  guidance:'The calculation uses authorized contracts, calendars, absences and commitments across the need dates. The scenario is local.',
  unavailable:'Capacity or commitments are insufficiently documented to calculate this scenario.',
  hoursIssue:'Enter positive hours with at most two decimal places, within the outstanding demand.',
  workUnknown:'The time windows, mobility or travel for this intervention could not be verified.',
  workBlocked:'The intervention and travel do not fit within the authorized time window.',
  workInvalid:'The intervention duration or dates are inconsistent.',
  workPartial:'The outstanding hours do not identify which interventions remain unassigned.',
  workSummary:(occurrences:string,travel:string)=>`${occurrences} intervention(s) · ${travel} min of travel included in the workload.`,
  hypothesisMode:'Simulate a timed intervention',
  hypothesisTitle:'Intervention assumptions',
  hypothesisNote:'The time window, availability and travel are entered for this simulation. They do not establish availability.',
  hypothesisResult:'Local scenario. No assignment or time window is confirmed.',
  hypothesisSiteUnavailable:'The resource’s work site must be visible to simulate a timed intervention.',
  site:'Intervention site',currentSite:'Resource’s assigned site',
  zone:'Site time zone',recurrence:'Recurrence',once:'Single date',daily:'Each day of the need',weekly:'Weekly from the start of the need',
  date:'Intervention date',start:'Window start',end:'Window end',duration:'Intervention duration (min)',
  availableFrom:'Available from',availableTo:'Available until',
  inbound:'Assumed outbound trip (min)',outbound:'Assumed return trip (min)',
  hypothesisInvalid:'Check the date, time zone, times and durations. Enter 0 only for a trip assumed to take no time.',
  hypothesisBlocked:'The intervention and travel do not fit within the entered window and availability.',
  hypothesisHours:'The total intervention duration exceeds the outstanding need.',
  hypothesisOverload:(days:string)=>`Workload exceeds capacity on ${days} intervention day(s).`,
  overload:'The simulated workload exceeds the available capacity of the resource.',
  result:'Scenario impact',measure:'Measure',before:'Before',after:'After simulation',
  capacity:'Net capacity',assigned:'Assigned hours',balance:'Capacity balance',remaining:'Remaining demand',
 },
} as const;

export function ResourceStaffingSimulation({candidates,organizationId,people,period,sources,assignments,needsByReference}:{
 candidates:readonly Candidate[];
 organizationId:string;
 people:readonly WorkforcePerson[];
 period:{from:string;to:string};
 sources:ResourceSources;
 assignments:readonly ResourceAssignment[];
 needsByReference:ReadonlyMap<string,string>;
}){
 const locale=useP6SelectorLanguage()==='EN'?'en':'fr';
 const copy=simulationCopy[locale];
 const [open,setOpen]=useState(false);
 const [needId,setNeed]=useState('');
 const [employeeId,setEmployee]=useState('');
 const [hours,setHours]=useState('');
 const [submitted,setSubmitted]=useState<{hours:string;hypothesis?:StaffingWorkHypothesis}|null>(null);
 const [hypothetical,setHypothetical]=useState(false);
 const [recurrence,setRecurrence]=useState('once');
 const [localDate,setLocalDate]=useState<string|null>(null);
 const eligible=useMemo(()=>{
  if(!open)return [];
  const visiblePeople=new Map(people.map(person=>[person.id,person]));
  return candidates.flatMap(candidate=>{
   const scope=staffingSimulationScope(candidate,organizationId,period);
   const person=visiblePeople.get(candidate.employee_id);
   return scope&&person&&isEligibleEmployee(person)?[{candidate,scope,person}]:[];
  });
 },[open,candidates,organizationId,people,period]);

 const needs=new Map(eligible.map(row=>[row.scope.need.id,needsByReference.get(row.scope.need.id)??row.candidate.staffing_need_title]));
 const resources=eligible.filter(row=>row.scope.need.id===needId);
 const selected=resources.filter(row=>row.person.id===employeeId);
 const row=selected.length===1?selected[0]:null;
 const scheduled=!!row?.scope.need.work;
 const requestedHours=scheduled&&row?String(row.scope.remaining/100):hours;
 const result=row&&submitted!==null?simulateResourceStaffing({
  candidate:row.candidate,organizationId,person:row.person,period,...submitted,sources,assignments,
 }):null;
 const toHours=(value:number|null)=>formatP6Metric(value,{unit:'hours',locale,precision:2});
 const toDate=(value:string)=>formatP6Date(value,{locale});
 const dateWindow=row?`${toDate(row.scope.need.start_date)} → ${toDate(row.scope.need.end_date)}`:undefined;
 const figures=result?.status==='ready'?[
  {id:'capacity',label:copy.capacity,before:result.capacity,after:result.capacity},
  ...(['assigned','balance','remaining'] as const).map(key=>({id:key,label:copy[key],...result[key]})),
 ]:[];
 const clear=()=>{setHours('');setSubmitted(null);setHypothetical(false);setRecurrence('once');setLocalDate(null);};
 const isHypothesis=hypothetical&&!scheduled&&Boolean(row?.person.site_id);
 const localField=(name:keyof StaffingWorkHypothesis,label:string,kind:'time'|'number')=>
  <label className="space-y-1 text-sm"><span>{label}</span>
   <input className={goldenInputClassName} name={name} type={kind} min={kind==='number'?(name==='duration'?1:0):undefined}
    max={kind==='number'?1440:undefined} step={kind==='number'?1:60} required/>
  </label>;
 const close=()=>{clear();setNeed('');setEmployee('');setOpen(false);};

 return <>
  <P6Button variant="ghost" onClick={()=>setOpen(true)}>{copy.open}</P6Button>
  {open&&<P6Drawer title={copy.title} subtitle={dateWindow} onClose={close}>
   {!needs.size?<P6EmptyState title={copy.empty}/>:<div className="space-y-4">
    <p className="text-sm">{copy.guidance}</p>
    <form className="space-y-3" onSubmit={event=>{
     event.preventDefault();
     if(!row)return;
     if(!isHypothesis){setSubmitted({hours:requestedHours});return;}
     const data=new FormData(event.currentTarget);
     const value=(field:keyof StaffingWorkHypothesis)=>String(data.get(field)??'');
     setSubmitted({hours:'',hypothesis:{siteId:value('siteId'),timeZone:value('timeZone'),recurrence:value('recurrence'),date:value('date'),
      start:value('start'),end:value('end'),duration:value('duration'),availableFrom:value('availableFrom'),availableTo:value('availableTo'),
      inbound:value('inbound'),outbound:value('outbound')}});
    }}>
     <div className="grid gap-3 sm:grid-cols-2">
      <label className="space-y-1 text-sm"><span>{copy.need}</span>
       <select className={goldenInputClassName} required value={needId}
        onChange={event=>{setNeed(event.target.value);setEmployee('');clear();}}>
        <option value="">{copy.choose}</option>
        {[...needs].map(([value,label])=><option key={value} value={value}>{label}</option>)}
       </select>
      </label>
      <label className="space-y-1 text-sm"><span>{copy.person}</span>
       <select className={goldenInputClassName} required disabled={!resources.length} value={employeeId}
        onChange={event=>{setEmployee(event.target.value);clear();}}>
        <option value="">{copy.choose}</option>
        {resources.map(option=><option key={option.person.id} value={option.person.id}>{[option.candidate.employee_number,option.candidate.full_name].filter(Boolean).join(' · ')}</option>)}
       </select>
      </label>
     </div>
     {row&&!scheduled&&<label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={isHypothesis} disabled={!row.person.site_id}
       aria-describedby={!row.person.site_id?'staffing-hypothesis-site':undefined}
       onChange={event=>{setHypothetical(event.target.checked);setSubmitted(null);}}/>{copy.hypothesisMode}
     </label>}
     {row&&!scheduled&&!row.person.site_id&&<p id="staffing-hypothesis-site" className="text-sm">{copy.hypothesisSiteUnavailable}</p>}
     {isHypothesis&&row?.person.site_id?<fieldset className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700"
      onChange={()=>setSubmitted(null)}>
      <legend className="px-1 text-sm font-medium">{copy.hypothesisTitle}</legend>
      <p className="text-sm">{copy.hypothesisNote}</p>
      <div className="grid gap-3 sm:grid-cols-2">
       <label className="space-y-1 text-sm"><span>{copy.site}</span>
        <select className={goldenInputClassName} name="siteId" defaultValue="" required>
         <option value="">{copy.choose}</option><option value={row.person.site_id}>{copy.currentSite}</option>
        </select>
       </label>
       <label className="space-y-1 text-sm"><span>{copy.zone}</span>
        <input className={goldenInputClassName} name="timeZone" placeholder="Europe/Paris" maxLength={70} required/>
       </label>
       <label className="space-y-1 text-sm"><span>{copy.recurrence}</span>
        <select className={goldenInputClassName} name="recurrence" value={recurrence} onChange={event=>setRecurrence(event.target.value)}>
         <option value="once">{copy.once}</option><option value="daily">{copy.daily}</option><option value="weekly">{copy.weekly}</option>
        </select>
       </label>
       {recurrence==='once'&&<label className="space-y-1 text-sm"><span>{copy.date}</span>
        <P6DateInput name="date" aria-label={copy.date} min={row.scope.need.start_date} max={row.scope.need.end_date}
         value={localDate??row.scope.need.start_date} onValueChange={value=>{setLocalDate(value);setSubmitted(null);}} required/>
       </label>}
       {localField('start',copy.start,'time')}{localField('end',copy.end,'time')}
       {localField('availableFrom',copy.availableFrom,'time')}{localField('availableTo',copy.availableTo,'time')}
       {localField('duration',copy.duration,'number')}
       {localField('inbound',copy.inbound,'number')}{localField('outbound',copy.outbound,'number')}
      </div>
     </fieldset>:<label className="block space-y-1 text-sm"><span>{copy.hours}</span>
      <input className={goldenInputClassName} type="number" step={staffingQuantityStep} min={staffingQuantityStep}
       max={row?row.scope.remaining/100:undefined} disabled={!row} readOnly={scheduled} required value={requestedHours}
       onChange={event=>{setHours(event.target.value);setSubmitted(null);}}/>
     </label>}
     {row&&<p className="text-sm">{copy.remaining} · {toHours(row.scope.remaining/100)}</p>}
     <div className="flex flex-wrap gap-2">
      <P6Button type="submit" variant="primary" disabled={!row||(!isHypothesis&&!requestedHours)}>{copy.run}</P6Button>
      <P6Button onClick={clear} disabled={!hours&&!hypothetical&&submitted===null}>{copy.clear}</P6Button>
     </div>
    </form>
    {result&&result.status!=='ready'&&<p role="alert" className="text-sm">{
     result.status==='hours'?(submitted?.hypothesis?copy.hypothesisHours:copy.hoursIssue):
      result.status==='hypothesis'?(result.reason==='blocked'?copy.hypothesisBlocked:copy.hypothesisInvalid):
      result.status==='work-partial'?copy.workPartial:
      result.status==='work'?result.reason==='blocked'?copy.workBlocked:result.reason==='invalid'?copy.workInvalid:copy.workUnknown:
       copy.unavailable}</p>}
    {result?.status==='ready'&&<>
     {result.work?.hypothetical&&<p className="text-sm font-medium">{copy.hypothesisResult}</p>}
     {result.work&&<p className="text-sm">{copy.workSummary(
      formatP6Number(result.work.occurrences,{locale}),formatP6Number(result.work.travelMinutes,{locale}),
     )}</p>}
     {result.work?.overloadedDays?<P6SemanticBadge tone="warning"
      label={copy.hypothesisOverload(formatP6Number(result.work.overloadedDays,{locale}))}/>:
      result.balance.after<0&&<P6SemanticBadge tone="warning" label={copy.overload}/>}
     <ResourceDataTable label={copy.result} rows={figures} columns={[
      {key:'label',label:copy.measure,value:figure=>figure.label},
      {key:'before',label:copy.before,value:figure=>figure.before,render:figure=>toHours(figure.before)},
      {key:'after',label:copy.after,value:figure=>figure.after,render:figure=>toHours(figure.after)},
     ]}/>
    </>}
   </div>}
  </P6Drawer>}
 </>;
}
