import {currentCommercialOffers} from '../subscription/catalogueSelection.ts';
import type {CommercialCatalogue} from '../subscription/commercial.ts';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const adminSubscriptionWorkspaceDefaults={admin_subscription:'',admin_compare:'',admin_plan:''};

export type AdminSubscriptionComparison={state:'none'|'available'|'unavailable';planId:string|null};

/** Resolve a comparison only against the exact current LIVE catalogue version.
 * Names, plan codes, prepared prices and historical replacements never infer a
 * match for a tenant contract. */
export function adminCataloguePlanSelection(
 requested:unknown,
 catalogue:CommercialCatalogue|null,
 catalogueState:'PREPARED'|'LIVE'|'UNAVAILABLE',
):AdminSubscriptionComparison {
 const planId=typeof requested==='string'&&uuid.test(requested)?requested.toLowerCase():null;
 if(!planId)return {state:requested?'unavailable':'none',planId:null};
 if(!catalogue||catalogueState!=='LIVE')return {state:'unavailable',planId};
 try {
  return currentCommercialOffers(catalogue.plans,catalogueState).some(plan=>plan.id===planId)
   ?{state:'available',planId}:{state:'unavailable',planId};
 } catch {return {state:'unavailable',planId};}
}

export function adminSubscriptionComparison(
 subscription:Readonly<Record<string,unknown>>|null,
 catalogue:CommercialCatalogue|null,
 catalogueState:'PREPARED'|'LIVE'|'UNAVAILABLE',
) {
 return adminCataloguePlanSelection(subscription?.plan_version_id,catalogue,catalogueState);
}

export const adminSubscriptionComparisonCopy={
 FR:{
  compare:'Comparer les offres',closeComparison:'Fermer la comparaison',details:'Détail du contrat',
  unavailable:'Contrat indisponible',unavailableDescription:'Ce contrat ne figure pas dans le lot autorisé actuellement chargé.',back:'Retour aux abonnements',
  compareExact:'Comparer cette version exacte',selectedExact:'Version souscrite sélectionnée',
  planUnavailable:'Version non comparable',planUnavailableDescription:'La version exacte du contrat ne figure pas parmi les offres courantes du catalogue LIVE. Aucune autre version n’est substituée.',
 },
 EN:{
  compare:'Compare plans',closeComparison:'Close comparison',details:'Contract details',
  unavailable:'Contract unavailable',unavailableDescription:'This contract is not present in the currently loaded authorised results.',back:'Back to subscriptions',
  compareExact:'Compare this exact version',selectedExact:'Subscribed version selected',
  planUnavailable:'Version unavailable for comparison',planUnavailableDescription:'The exact contract version is not among the current offers in the LIVE catalogue. No other version is substituted.',
 },
} as const;
