'use client';
import type {OpportunityHistoryEvent} from '@/lib/business/opportunityEdit';
import {commercialStageLabel} from '@/lib/business/commerceMetrics';
import {formatP6DateTime} from '@/lib/p6-ui/formatters';
import {semanticEntry} from '@/lib/business/taxonomies';
import {P6Accordion,P6PropertyGrid} from './P6Primitives';

export function P6OpportunityHistory({events}:{events:readonly OpportunityHistoryEvent[]}){
 return <P6Accordion title="Historique de l’opportunité">
  <p className="text-xs">Événements audités du lot chargé, du plus récent au plus ancien. Aucune activité n’est reconstituée ; la projection exclut les coûts et les données de compte privées.</p>
  {events.length?<ol className="space-y-3">{events.map(event=><li key={event.id}>
   <P6PropertyGrid columns={2} items={[
    {label:'Événement',value:event.action_key==='UPDATE_OPPORTUNITY_V2'?'Modification de l’opportunité':event.action_key==='CREATE_OPPORTUNITY'?'Création de l’opportunité':'Modification du dossier'},
    {label:'Date',value:formatP6DateTime(event.occurred_at)},
    {label:'Acteur · identifiant canonique',value:event.actor_id??'Non disponible'},
    {label:'Motif',value:event.reason??'Non capturé dans cet événement'},
    ...(event.before_stage&&event.after_stage&&event.before_stage!==event.after_stage?[{label:'Étape',value:`${commercialStageLabel(event.before_stage)} → ${commercialStageLabel(event.after_stage)}`}]:[]),
    ...(event.before_status&&event.after_status&&event.before_status!==event.after_status?[{label:'Statut',value:`${semanticEntry(event.before_status)?.label??event.before_status} → ${semanticEntry(event.after_status)?.label??event.after_status}`}]:[]),
   ]}/>
  </li>)}</ol>:<p className="text-sm">Aucun événement disponible dans le lot chargé.</p>}
 </P6Accordion>;
}
