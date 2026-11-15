'use client';

import type {DeliveryMetricReference} from '@/lib/projects/deliveryMetricSeries';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatP6Date,formatP6Number} from '@/lib/p6-ui/formatters';

const referenceCopy={
 FR:{
  title:'Références des mesures OTD / OQD / DoD',definition:'Dernière baseline validée applicable avant la livraison ou la date de mesure. Les révisions ultérieures ne modifient pas l’historique. Le DoD exige un calendrier projet. L’OQD utilise l’évaluation du premier passage disponible à la date de mesure. Un résultat historique explicite reste pris en compte si sa date est absente.',
  firstPass:'Évaluation du premier passage',assessmentDate:'Date de l’évaluation',
  firstPassState:{passed:'Conforme',rework:'Reprise nécessaire',unassessed:'Non évalué',afterMeasurement:'Évaluation postérieure à la mesure',invalidAssessmentDate:'Date d’évaluation non vérifiable',notDelivered:'Livraison non constatée à la date de mesure'},
  pending:'Chargement des baselines validées…',error:'Les baselines ne sont pas accessibles ou la source est indisponible.',
  empty:'Pas de livrables dans ce périmètre.',actual:'Réel',measurement:'Mesure (UTC)',unavailable:'Non disponible',original:'Baseline initiale',
  applicable:'Baseline applicable',due:'Échéance utilisée',effective:'Effective depuis',calendar:'Calendrier',version:'Version',
  noBaseline:'Baseline validée non disponible ou non accessible.',ambiguous:'Ordre approbation / événement non démontrable à la précision de date disponible.',
  noDue:'Échéance de baseline applicable non disponible.',noCalendar:'Calendrier canonique du projet non raccordé.',
 },
 EN:{
  title:'OTD / OQD / DoD source references',definition:'Uses the latest approved baseline applicable before delivery or the measurement date. Later revisions do not change history. DoD requires a project calendar. OQD uses first-pass assessments available on the measurement date. An explicit historical result still counts if its date is missing.',
  firstPass:'First-pass assessment',assessmentDate:'Assessment date',
  firstPassState:{passed:'Passed',rework:'Rework required',unassessed:'Not assessed',afterMeasurement:'Assessment after the measurement date',invalidAssessmentDate:'Assessment date could not be verified',notDelivered:'No delivery recorded by the measurement date'},
  pending:'Reading approved baselines…',error:'Baselines are inaccessible or the source is unavailable.',
  empty:'No deliverables in this scope.',actual:'Actual date',measurement:'Measurement date (UTC)',unavailable:'Unavailable',original:'Original baseline',
  applicable:'Applicable baseline',due:'Baseline deadline used',effective:'Effective since',calendar:'Calendar',version:'Version',
  noBaseline:'The approved baseline is unavailable or inaccessible.',ambiguous:'The recorded dates do not establish whether approval preceded the event.',
  noDue:'The applicable baseline deadline is unavailable.',noCalendar:'The canonical project calendar is not linked.',
 },
} as const;

const referenceReasonKeys:Record<string,'noBaseline'|'ambiguous'|'noDue'|'noCalendar'>={
 [referenceCopy.FR.noBaseline]:'noBaseline',[referenceCopy.FR.ambiguous]:'ambiguous',
 [referenceCopy.FR.noDue]:'noDue',[referenceCopy.FR.noCalendar]:'noCalendar',
};

/** Read context with provenance from immutable snapshots. */
export function DeliveryMetricReferences({references,rows,pending,error}:{references:readonly DeliveryMetricReference[];rows:readonly Record<string,unknown>[];pending?:boolean;error?:boolean}){
 const locale=useP6SelectorLanguage()==='EN'?'en':'fr';
 const copy=referenceCopy[locale==='en'?'EN':'FR'];
 const codes=new Map(rows.map(row=>[String(row.id),String(row.code??row.id)]));
 const day=(value:string|null)=>formatP6Date(value,{locale,fallback:copy.unavailable});
 const version=(value:number)=>copy.version+' '+formatP6Number(value,{locale});
 return <details className="rounded-xl border border-slate-200 p-4 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
  <summary className="cursor-pointer font-semibold">{copy.title}</summary>
  <p className="mt-3">{copy.definition}</p>
  {pending?<p role="status" className="mt-2">{copy.pending}</p>:error&&<p role="status" className="mt-2">{copy.error}</p>}
  {!references.length?<p className="mt-2">{copy.empty}</p>:<ul className="mt-3 space-y-3">{references.map(reference=><li key={reference.deliverableId} className="border-t border-slate-200 pt-3 break-words dark:border-slate-700">
   <strong>{codes.get(reference.deliverableId)}</strong> · {copy.actual} {day(reference.actual)} · {copy.measurement} {day(reference.measuredAt)}
   <dl className="mt-1 grid gap-1 sm:grid-cols-2">
    <div><dt className="inline font-semibold">{copy.firstPass} </dt><dd className="inline">{copy.firstPassState[reference.firstPass.state]}</dd></div>
    <div><dt className="inline font-semibold">{copy.assessmentDate} </dt><dd className="inline">{day(reference.firstPass.assessmentDate)}</dd></div>
    {!pending&&!error&&<>
    <div><dt className="inline font-semibold">{copy.original} </dt><dd className="inline">{reference.original?version(reference.original.version)+' · '+day(reference.original.deliverables.find(d=>d.id===reference.deliverableId)?.due??null):copy.unavailable}</dd></div>
    <div><dt className="inline font-semibold">{copy.applicable} </dt><dd className="inline">{reference.applicable?version(reference.applicable.version)+' · '+reference.applicable.id:copy.unavailable}</dd></div>
    <div><dt className="inline font-semibold">{copy.due} </dt><dd className="inline">{day(reference.due)}</dd></div>
    <div><dt className="inline font-semibold">{copy.effective} </dt><dd className="inline">{day(reference.applicable?.effectiveAt.slice(0,10)??null)}</dd></div>
    <div><dt className="inline font-semibold">{copy.calendar} </dt><dd className="inline">{reference.calendar?reference.calendar.id+' · '+version(reference.calendar.version):copy.unavailable}</dd></div>
    </>}
   </dl>{!pending&&!error&&reference.reason&&<p className="mt-1">{copy[referenceReasonKeys[reference.reason]]??copy.unavailable}</p>}
  </li>)}</ul>}
 </details>;
}
