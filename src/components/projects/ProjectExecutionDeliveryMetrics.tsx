'use client';

import {P6Button,P6CoverageNotice,P6EmptyState,P6KpiCard,P6KpiGroup,P6SectionCard} from '@/components/p6/P6Primitives';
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
  deliverables:'Livrables du périmètre',deliverablesDescription:'Livrables actifs du registre Projet dans le périmètre courant.',
  incomplete:'La lecture du registre des livrables est incomplète. Réessayez avant d’utiliser les indicateurs.',retry:'Réessayer',
  otd:'Ponctualité · OTD',oqd:'Qualité au premier passage · OQD',dod:'Profondeur de retard · DoD',
  otdDescription:'Livraisons à temps selon leur baseline validée applicable.',
  oqdDescription:'Livraisons conformes au premier passage.',
  assessed:(known:string,total:string)=>'Livraisons évaluées à la date de mesure : '+known+' sur '+total,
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
  deliverables:'Deliverables in scope',deliverablesDescription:'Active deliverables from the project register in the current scope.',
  incomplete:'The deliverable register could not be read in full. Retry before using these indicators.',retry:'Retry',
  otd:'On-time delivery · OTD',oqd:'First-pass quality · OQD',dod:'Depth of delay · DoD',
  otdDescription:'Deliveries on time against their applicable approved baseline.',
  oqdDescription:'Deliveries meeting requirements on the first pass.',
  assessed:(known:string,total:string)=>'Deliveries assessed by the measurement date: '+known+' of '+total,
  dodDescription:'Total working days late for baseline deadlines that have elapsed.',
  delivered:(count:string)=>'Recorded deliveries: '+count,
  due:(count:string)=>'Baseline deadlines in the calculation: '+count,
  day:'day',days:'days',
 },
} as const;

export function ProjectExecutionDeliveryMetrics({orgId,organizationId,projectId,deliverables,complete,onRetry,asOf}:{
 orgId:string;organizationId:string;projectId:string;deliverables:readonly Record<string,unknown>[];complete:boolean;onRetry:()=>void;asOf:string;
}){
 const english=useP6SelectorLanguage()==='EN';
 const text=copy[english?'EN':'FR'];
 const locale=english?'en':'fr';
 const inScope=deliverables.every(row=>row.organization_id===organizationId&&row.project_id===projectId);
 const hasRows=deliverables.some(row=>!row.archived_at);
 const canMeasure=complete&&inScope&&hasRows;
 const sources=useDeliveryMetricSources(orgId,canMeasure?deliverables:[],canMeasure);
 const pending=canMeasure&&sources.isFetching;
 let report:ReturnType<typeof deliveryMetricReport>|null=null;
 if(canMeasure){
  try{
   report=deliveryMetricReport(deliverables,{asOf,tenantId:organizationId,sources:sources.isSuccess&&!pending?sources.data.sources:[]});
  }catch{
   report=null;
  }
 }
 const metrics=report?.summary;
 const assessed=report?.references.filter(reference=>reference.firstPass.value!==null).length??0;
 const number=(value:number)=>formatP6Number(value,{locale});
 const percentage=(value:number|null)=>formatP6Percent(value,{locale,precision:1,fallback:text.unavailable});
 const unavailableReferences=report?.references.some(reference=>!reference.due||!reference.calendar);
 return <P6SectionCard title={text.title} description={text.cohort+' '+formatP6Date(asOf,{locale})}>
  {!complete?<P6CoverageNotice title={text.sourceUnavailable} tone="warning" action={<P6Button onClick={onRetry}>{text.retry}</P6Button>}>{text.incomplete}</P6CoverageNotice>
   :!hasRows?<P6EmptyState title={text.noRows}/>:!report||!metrics?<P6CoverageNotice title={text.sourceUnavailable} tone="warning">{text.invalid}</P6CoverageNotice>:<>
   {pending?<p className="text-sm" role="status">{text.loading}</p>:unavailableReferences&&<P6CoverageNotice title={text.sourceUnavailable} tone="warning">{text.partial}</P6CoverageNotice>}
   <P6KpiGroup>
    <P6KpiCard label={text.deliverables} value={number(report.references.length)} description={text.deliverablesDescription+' '+text.delivered(number(metrics.OTD.sourceCount))}/>
    <P6KpiCard label={text.otd} value={pending?text.loading:percentage(metrics.OTD.value)} description={text.otdDescription+' '+text.delivered(number(metrics.OTD.sourceCount))}/>
    <P6KpiCard label={text.oqd} value={percentage(metrics.OQD.value)} description={text.oqdDescription+' '+text.assessed(number(assessed),number(metrics.OQD.sourceCount))}/>
    <P6KpiCard label={text.dod} value={pending?text.loading:metrics.DoD.value===null?text.unavailable:number(metrics.DoD.value)+' '+(metrics.DoD.value===1?text.day:text.days)}
      description={text.dodDescription+(metrics.DoD.value===null?'':' '+text.due(number(metrics.DoD.sourceCount)))}/>
   </P6KpiGroup>
   <DeliveryMetricReferences references={report.references} rows={deliverables} pending={pending} error={sources.isError}/>
  </>}
 </P6SectionCard>;
}
