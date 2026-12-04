import type {SubscriptionState} from './foundation.ts';
import {p6ChartCategoryColor} from '../p6-ui/chartPresentation.ts';
import type {BusinessTone} from '../business/semantics.ts';

/** Presentation only: never an authorization, billing or state-transition source. */
const states:Record<SubscriptionState,{label:string;semantic:string;tone:BusinessTone}>={
 trialing:{label:'Essai',semantic:'planned',tone:'info'},active:{label:'Actif',semantic:'active',tone:'success'},
 past_due:{label:'Impayé',semantic:'blocked',tone:'danger'},suspended:{label:'Suspendu',semantic:'on_hold',tone:'warning'},
 cancel_at_period_end:{label:'Résiliation en fin de période',semantic:'pending',tone:'warning'},
 cancelled:{label:'Résilié',semantic:'cancelled',tone:'neutral'},expired:{label:'Expiré',semantic:'blocked',tone:'danger'},
};
const englishStates:Record<SubscriptionState,string>={
 trialing:'Trial',active:'Active',past_due:'Past due',suspended:'Suspended',
 cancel_at_period_end:'Cancels at period end',cancelled:'Cancelled',expired:'Expired',
};
export function subscriptionStatePresentation(value:string,locale:'fr'|'en'='fr'){
 const entry=Object.hasOwn(states,value)?states[value as SubscriptionState]:null;
 const label=entry?(locale==='en'?englishStates[value as SubscriptionState]:entry.label):(locale==='en'?'Unknown status':'Statut non reconnu');
 return {label,tone:entry?.tone??'neutral',color:p6ChartCategoryColor('status',entry?.semantic??'unknown')};
}
export function subscriptionCycleLabel(value:string,locale:'fr'|'en'='fr'){
 const cycles=locale==='en'?{monthly:'Monthly',annual:'Annual',manual:'Manual'}:{monthly:'Mensuel',annual:'Annuel',manual:'Manuel'};
 return Object.hasOwn(cycles,value)?cycles[value as keyof typeof cycles]:locale==='en'?'Unknown billing cycle':'Cycle non reconnu';
}
