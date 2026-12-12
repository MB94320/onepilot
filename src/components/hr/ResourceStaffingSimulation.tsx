'use client';
import {useMemo,useState} from 'react';
import {P6Button,P6Drawer,P6EmptyState,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatP6Date,formatP6Metric,formatP6Number} from '@/lib/p6-ui/formatters';
import {staffingQuantityStep} from '@/lib/hr/resourceStaffing';
import {simulateResourceStaffing,staffingSimulationScope,type StaffingSimulationCandidate} from '@/lib/hr/resourceStaffingSimulation';
import {isEligibleEmployee,type ResourceAssignment,type ResourceSources} from '@/lib/projects/resourceWorkloadEngine';
import type {WorkforcePerson} from '@/lib/hr/resourceWorkforce';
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
 const [submitted,setSubmitted]=useState<string|null>(null);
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
  candidate:row.candidate,organizationId,person:row.person,period,hours:submitted,sources,assignments,
 }):null;
 const toHours=(value:number|null)=>formatP6Metric(value,{unit:'hours',locale,precision:2});
 const toDate=(value:string)=>formatP6Date(value,{locale});
 const dateWindow=row?`${toDate(row.scope.need.start_date)} → ${toDate(row.scope.need.end_date)}`:undefined;
 const figures=result?.status==='ready'?[
  {id:'capacity',label:copy.capacity,before:result.capacity,after:result.capacity},
  ...(['assigned','balance','remaining'] as const).map(key=>({id:key,label:copy[key],...result[key]})),
 ]:[];
 const clear=()=>{setHours('');setSubmitted(null);};
 const close=()=>{clear();setNeed('');setEmployee('');setOpen(false);};

 return <>
  <P6Button variant="ghost" onClick={()=>setOpen(true)}>{copy.open}</P6Button>
  {open&&<P6Drawer title={copy.title} subtitle={dateWindow} onClose={close}>
   {!needs.size?<P6EmptyState title={copy.empty}/>:<div className="space-y-4">
    <p className="text-sm">{copy.guidance}</p>
    <form className="space-y-3" onSubmit={event=>{event.preventDefault();if(row)setSubmitted(requestedHours);}}>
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
     <label className="block space-y-1 text-sm"><span>{copy.hours}</span>
      <input className={goldenInputClassName} type="number" step={staffingQuantityStep} min={staffingQuantityStep}
       max={row?row.scope.remaining/100:undefined} disabled={!row} readOnly={scheduled} required value={requestedHours}
       onChange={event=>{setHours(event.target.value);setSubmitted(null);}}/>
     </label>
     {row&&<p className="text-sm">{copy.remaining} · {toHours(row.scope.remaining/100)}</p>}
     <div className="flex flex-wrap gap-2">
      <P6Button type="submit" variant="primary" disabled={!row||!requestedHours}>{copy.run}</P6Button>
      <P6Button onClick={clear} disabled={!hours&&submitted===null}>{copy.clear}</P6Button>
     </div>
    </form>
    {result&&result.status!=='ready'&&<p role="alert" className="text-sm">{
     result.status==='hours'?copy.hoursIssue:result.status==='work-partial'?copy.workPartial:
      result.status==='work'?result.reason==='blocked'?copy.workBlocked:result.reason==='invalid'?copy.workInvalid:copy.workUnknown:
       copy.unavailable}</p>}
    {result?.status==='ready'&&<>
     {result.work&&<p className="text-sm">{copy.workSummary(
      formatP6Number(result.work.occurrences,{locale}),formatP6Number(result.work.travelMinutes,{locale}),
     )}</p>}
     {result.balance.after<0&&<P6SemanticBadge tone="warning" label={copy.overload}/>}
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
