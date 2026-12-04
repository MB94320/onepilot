import {formatP6DateTime} from '../p6-ui/formatters.ts';
import {subscriptionCycleLabel,subscriptionStatePresentation} from '../subscription/presentation.ts';
import {currentCommercialOffers} from '../subscription/catalogueSelection.ts';
import type {CommercialCatalogue} from '../subscription/commercial.ts';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const adminSubscriptionWorkspaceDefaults={admin_subscription:'',admin_compare:'',admin_plan:''};

export type AdminSubscriptionComparison={state:'none'|'available'|'unavailable';planId:string|null};
type CatalogueState='PREPARED'|'LIVE'|'UNAVAILABLE';

export function adminSubscriptionSelection<T extends {id:string}>(rows:readonly T[],selected:readonly string[]):T|null {
 if(selected.length!==1||!uuid.test(selected[0]))return null;
 const matches=rows.filter(row=>row.id===selected[0].toLowerCase());
 return matches.length===1?matches[0]:null;
}

export function adminSubscriptionPaginationSearch(search:Pick<URLSearchParams,'toString'>):URLSearchParams {
 const next=new URLSearchParams(search.toString());
 if(next.has('admin_subscription')&&next.has('admin_plan')) {
  next.delete('admin_compare');
  next.delete('admin_plan');
 }
 next.delete('admin_subscription');
 next.delete('table.admin-subscriptions.page');
 return next;
}

/** Resolve a comparison only against the exact current LIVE catalogue version.
 * Names, plan codes, prepared prices and historical replacements never infer a
 * match for a tenant contract. */
export function adminCataloguePlanSelection(
 requested:unknown,
 catalogue:CommercialCatalogue|null,
 catalogueState:CatalogueState,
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
 catalogueState:CatalogueState,
) {
 return adminCataloguePlanSelection(subscription?.plan_version_id,catalogue,catalogueState);
}

export function adminRequestedSubscriptionComparison(
 plans:readonly string[],
 catalogue:CommercialCatalogue|null,
 catalogueState:CatalogueState,
 origin:AdminSubscriptionComparison|null,
):AdminSubscriptionComparison {
 if(plans.length===0)return {state:'none',planId:null};
 if(plans.length!==1)return {state:'unavailable',planId:null};
 const request=adminCataloguePlanSelection(plans[0],catalogue,catalogueState);
 if(request.state!=='available'||origin===null)return request;
 return origin.state==='available'&&origin.planId===request.planId?request:{state:'unavailable',planId:null};
}

export const adminSubscriptionComparisonCopy={
 FR:{
  plan:'Plan actuel',version:'Version',cycle:'Cycle',state:'État',start:'Début (UTC)',end:'Échéance (UTC)',unknown:'Non renseigné',empty:'Aucun abonnement dans ce périmètre',
  compare:'Comparer les offres',closeComparison:'Fermer la comparaison',returnToContract:'Revenir au contrat',details:'Détail du contrat',
  unavailable:'Contrat indisponible',unavailableDescription:'Ce contrat ne figure pas dans le lot autorisé actuellement chargé.',back:'Retour aux abonnements',
  compareExact:'Comparer cette version exacte',selectedExact:'Version souscrite sélectionnée',
  planUnavailable:'Version non comparable',planUnavailableDescription:'La version exacte du contrat ne figure pas parmi les offres courantes du catalogue LIVE. Aucune autre version n’est substituée.',
 },
 EN:{
  plan:'Current plan',version:'Version',cycle:'Billing cycle',state:'Status',start:'Start (UTC)',end:'Expiry (UTC)',unknown:'Not provided',empty:'No subscriptions in this scope',
  compare:'Compare plans',closeComparison:'Close comparison',returnToContract:'Back to contract',details:'Contract details',
  unavailable:'Contract unavailable',unavailableDescription:'This contract is not present in the currently loaded authorised results.',back:'Back to subscriptions',
  compareExact:'Compare this exact version',selectedExact:'Subscribed version selected',
  planUnavailable:'Version unavailable for comparison',planUnavailableDescription:'The exact contract version is not among the current offers in the LIVE catalogue. No other version is substituted.',
 },
} as const;

export function adminSubscriptionStatus(value:unknown,language:keyof typeof adminSubscriptionComparisonCopy){
 const status=subscriptionStatePresentation(String(value??''),language==='EN'?'en':'fr');
 return {...status,label:value==null||value===''?adminSubscriptionComparisonCopy[language].unknown:status.label};
}

export function adminSubscriptionValue(key:string,value:unknown,language:keyof typeof adminSubscriptionComparisonCopy){
 const locale=language==='EN'?'en':'fr';
 const fallback=adminSubscriptionComparisonCopy[language].unknown;
 if(value==null||value==='')return fallback;
 if(key==='billing_cycle')return subscriptionCycleLabel(String(value),locale);
 if(key==='status')return adminSubscriptionStatus(value,language).label;
 if(key==='starts_at'||key==='ends_at')return formatP6DateTime(typeof value==='string'?value:null,{locale,timeZone:'UTC',fallback});
 return typeof value==='string'||typeof value==='number'?value:fallback;
}
