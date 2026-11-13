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
export function subscriptionStatePresentation(value:string){
 const entry=Object.hasOwn(states,value)?states[value as SubscriptionState]:null;
 return {label:entry?.label??'Statut non reconnu',tone:entry?.tone??'neutral',color:p6ChartCategoryColor('status',entry?.semantic??'unknown')};
}
export function subscriptionCycleLabel(value:string){
 return ({monthly:'Mensuel',annual:'Annuel',manual:'Manuel'} as Record<string,string>)[value]??'Cycle non reconnu';
}
