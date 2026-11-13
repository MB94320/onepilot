import type {DeliveryReference} from '@/lib/projects/deliveryBaseline';

/** Read context, not an export table. Immutable snapshots retain provenance. */
export function DeliveryMetricReferences({references,rows,pending,error}:{references:readonly DeliveryReference[];rows:readonly Record<string,unknown>[];pending?:boolean;error?:boolean}){
 const codes=new Map(rows.map(row=>[String(row.id),String(row.code??row.id)]));
 return <details className="rounded-xl border border-slate-200 p-4 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
  <summary className="cursor-pointer font-semibold">Références des mesures OTD / DoD</summary>
  <p className="mt-3">Dernière baseline validée applicable avant la livraison (ou la date de mesure). Une révision ultérieure ne modifie pas l’historique. Calendrier projet explicite requis pour le DoD.</p>
  {pending?<p role="status" className="mt-2">Chargement des baselines validées…</p>:error?<p role="status" className="mt-2">Sources non accessibles ou indisponibles : aucune conformité déduite.</p>:!references.length?<p className="mt-2">Pas de livrables dans ce périmètre.</p>:<ul className="mt-3 space-y-3">{references.map(reference=><li key={reference.deliverableId} className="border-t border-slate-200 pt-3 break-words dark:border-slate-700">
   <strong>{codes.get(reference.deliverableId)}</strong> · Réel : {reference.actual??'Non disponible'} · Mesure : {reference.measuredAt} (date UTC)
   <dl className="mt-1 grid gap-1 sm:grid-cols-2">
    <div><dt className="inline font-semibold">Baseline initiale : </dt><dd className="inline">{reference.original?`V${reference.original.version} · ${reference.original.deliverables.find(d=>d.id===reference.deliverableId)?.due??'échéance non disponible'}`:'Non disponible'}</dd></div>
    <div><dt className="inline font-semibold">Baseline applicable : </dt><dd className="inline">{reference.applicable?`V${reference.applicable.version} · ${reference.applicable.id}`:'Non disponible'}</dd></div>
    <div><dt className="inline font-semibold">Échéance utilisée : </dt><dd className="inline">{reference.due??'Non disponible'}</dd></div>
    <div><dt className="inline font-semibold">Effective depuis : </dt><dd className="inline">{reference.applicable?.effectiveAt??'Non disponible'}</dd></div>
    <div><dt className="inline font-semibold">Calendrier : </dt><dd className="inline">{reference.calendar?`${reference.calendar.id} · V${reference.calendar.version}`:'Non disponible'}</dd></div>
   </dl>{reference.reason&&<p className="mt-1">{reference.reason}</p>}
  </li>)}</ul>}
 </details>;
}
