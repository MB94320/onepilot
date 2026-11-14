'use client';

import {P6CoverageNotice,P6EmptyState,P6KpiCard,P6KpiGroup,P6SectionCard} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatP6Date,formatP6Number,formatP6Percent} from '@/lib/p6-ui/formatters';
import {deliveryMetricReport} from '@/lib/projects/deliveryMetricSeries';
import {useDeliveryMetricSources} from './useDeliveryMetricSources';
import {DeliveryMetricReferences} from './DeliveryMetricReferences';

const copy={
 FR:{
  title:'Exécution des livraisons',cohort:'Livrables du périmètre Projet au',loading:'Lecture des baselines validées…',
  sourceUnavailable:'Sources d’exécution indisponibles',invalid:'Les données reçues ne permettent pas de calculer les mesures d’exécution.',
  unavailable:'Non mesuré',noRows:'Aucun livrable actif dans le périmètre',
  partial:'Les références de baseline ou de calendrier sont incomplètes. La qualité au premier passage repose sur les observations des livrables.',
  recorded:'Livraisons enregistrées',recordedDescription:'Livraisons effectives observées dans le périmètre à la date affichée.',
  otd:'Ponctualité · OTD',oqd:'Qualité au premier passage · OQD',dod:'Profondeur de retard · DoD',
  otdDescription:'Livraisons à temps selon leur baseline validée applicable.',
  oqdDescription:'Livraisons conformes au premier passage.',
  dodDescription:'Jours ouvrés cumulés sur les échéances de référence atteintes.',
  delivered:(count:string)=>'Livraisons enregistrées : '+count,
  due:(count:string)=>'Échéances de référence prises en compte : '+count,
  day:'jour',days:'jours',
 },
 EN:{
  title:'Delivery performance',cohort:'Project deliverables in scope as of',loading:'Reading approved baselines…',
  sourceUnavailable:'Delivery sources unavailable',invalid:'The received data cannot be used to calculate delivery metrics.',
  unavailable:'Not measured',noRows:'No active deliverables in scope',
  partial:'Baseline or calendar references are incomplete. First-pass quality uses recorded deliverable observations.',
  recorded:'Recorded deliveries',recordedDescription:'Actual deliveries observed in scope as of the displayed date.',
  otd:'On-time delivery · OTD',oqd:'First-pass quality · OQD',dod:'Depth of delay · DoD',
  otdDescription:'Deliveries on time against their applicable approved baseline.',
  oqdDescription:'Deliveries meeting requirements on the first pass.',
  dodDescription:'Total working days late for baseline deadlines that have elapsed.',
  delivered:(count:string)=>'Recorded deliveries: '+count,
  due:(count:string)=>'Baseline deadlines in the calculation: '+count,
  day:'day',days:'days',
 },
} as const;

export function ProjectExecutionDeliveryMetrics({orgId,organizationId,deliverables,asOf}:{
 orgId:string;organizationId:string;deliverables:readonly Record<string,unknown>[];asOf:string;
}){
 const english=useP6SelectorLanguage()==='EN';
 const text=copy[english?'EN':'FR'];
 const locale=english?'en':'fr';
 const sources=useDeliveryMetricSources(orgId,deliverables,true);
 const hasRows=deliverables.some(row=>!row.archived_at);
 const pending=hasRows&&sources.isFetching;
 let report:ReturnType<typeof deliveryMetricReport>|null=null;
 if(hasRows){
  try{
   report=deliveryMetricReport(deliverables,{asOf,tenantId:organizationId,sources:sources.isSuccess&&!pending?sources.data.sources:[]});
  }catch{
   report=null;
  }
 }
 const metrics=report?.summary;
 const number=(value:number)=>formatP6Number(value,{locale});
 const percentage=(value:number|null)=>formatP6Percent(value,{locale,precision:1,fallback:text.unavailable});
 const unavailableReferences=report?.references.some(reference=>!reference.due||!reference.calendar);
 return <P6SectionCard title={text.title} description={text.cohort+' '+formatP6Date(asOf,{locale})}>
  {!hasRows?<P6EmptyState title={text.noRows}/>:!metrics?<P6CoverageNotice title={text.sourceUnavailable} tone="warning">{text.invalid}</P6CoverageNotice>:<>
   {pending?<p className="text-sm" role="status">{text.loading}</p>:unavailableReferences&&<P6CoverageNotice title={text.sourceUnavailable} tone="warning">{text.partial}</P6CoverageNotice>}
   <P6KpiGroup>
    <P6KpiCard label={text.recorded} value={number(metrics.OTD.sourceCount)} description={text.recordedDescription}/>
    <P6KpiCard label={text.otd} value={pending?text.loading:percentage(metrics.OTD.value)} description={text.otdDescription+' '+text.delivered(number(metrics.OTD.sourceCount))}/>
    <P6KpiCard label={text.oqd} value={percentage(metrics.OQD.value)} description={text.oqdDescription+' '+text.delivered(number(metrics.OQD.sourceCount))}/>
    <P6KpiCard label={text.dod} value={pending?text.loading:metrics.DoD.value===null?text.unavailable:number(metrics.DoD.value)+' '+(metrics.DoD.value===1?text.day:text.days)}
      description={text.dodDescription+(metrics.DoD.value===null?'':' '+text.due(number(metrics.DoD.sourceCount)))}/>
   </P6KpiGroup>
   {report&&<DeliveryMetricReferences references={report.references} rows={deliverables} pending={pending} error={sources.isError}/>}
  </>}
 </P6SectionCard>;
}
