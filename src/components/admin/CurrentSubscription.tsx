"use client";
import { P6BusinessBadge } from '@/components/p6/P6BusinessBadge';
import { P6OverflowList } from '@/components/p6/P6OverflowList';
import { domainLabel } from '@/lib/p6-ui/domainLabels';
import { priceLabel } from '@/lib/subscription/foundation';
import type { AdminRow } from '@/lib/server/admin/readModel';
import {adminSubscriptionEntitlementCoverage,adminSubscriptionEntitlementSource} from '@/lib/admin/subscriptionEntitlementCoverage';
/** Only the already tenant-bounded read-model. Never derive purchased licences from included_seats. */
export function CurrentSubscription({rows,licenses,guarantees,canonicalEntitlements,canonicalPlanVersionId,language}:{rows:AdminRow[];licenses:AdminRow[];guarantees:AdminRow[];canonicalEntitlements:readonly string[]|null;canonicalPlanVersionId:string|null;language:'FR'|'EN'}){
 const coverageCopy=language==='EN'?{
  label:'Plan entitlement coverage',aligned:'Plan modules match the canonical entitlement registry.',
  unavailable:'Coverage unavailable: the tenant canonical registry cannot be reconciled in this scope.',
  drift:'Coverage mismatch: plan display and canonical entitlement registry differ.',missing:'Missing from canonical registry',unexpected:'Only in canonical registry',
 }:{
  label:'Couverture des entitlements du plan',aligned:'Les modules du plan correspondent au registre canonique des entitlements.',
  unavailable:'Couverture indisponible : le registre canonique du tenant ne peut pas être rapproché dans ce périmètre.',
  drift:'Écart de couverture : la présentation du plan et le registre canonique des entitlements diffèrent.',missing:'Absents du registre canonique',unexpected:'Présents uniquement dans le registre canonique',
 };
 return <section aria-label="Mon abonnement" className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 dark:border-indigo-800 dark:bg-indigo-950/20">
  <h2 className="text-lg font-bold">Mon abonnement</h2>
  <p className="text-xs text-slate-600 dark:text-slate-300">Conditions réellement souscrites. Aucun paiement ou prorata simulé. Un module inclus nécessite toujours des permissions et un périmètre autorisés.</p>
  <div className="grid gap-3 md:grid-cols-2">{rows.map(row=>{
   const cycle=row.billing_cycle==='annual'?'annual':row.billing_cycle==='monthly'?'monthly':'manual';
   const price=row[cycle==='annual'?'price_annual':'price_monthly'];
   const version=Number(row.plan_version??row.version);
   const benefits=Array.isArray(row.benefits)?row.benefits.map(String):[];
   const coverage=adminSubscriptionEntitlementCoverage(row.entitlements,adminSubscriptionEntitlementSource(row.plan_version_id,canonicalPlanVersionId,canonicalEntitlements));
   const modules=coverage.planModules;
   const license=licenses.find(l=>l.subscription_id===row.id||l.organization_id===row.organization_id);
   const quantity=row.plan_code==='solo'?1:license?.licensed_seats;
   const guarantee=guarantees.find(g=>g.subscription_id===row.id);
   return <article key={row.id} className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
    <h3 className="font-semibold">{String(row.plan_name)} · {String(row.organization)}</h3>
    <p className="text-xl font-bold">{typeof price==='number'&&cycle!=='manual'?priceLabel(price,cycle):'Tarification contractuelle'}</p>
    {version<=2?<p className="text-xs font-semibold text-amber-800 dark:text-amber-200">Ancien tarif souscrit / version précédente. Ce n’est pas le tarif standard actuel.</p>:<p className="text-xs">{row.plan_code==='solo'?'TTC':'HT · par licence utilisateur'}</p>}
    <p className="text-xs">Version {version} · Cycle : {cycle==='annual'?'Annuel':cycle==='monthly'?'Mensuel':'Manuel'} · Essai : {String(row.trial_days??15)} jours</p>
    <dl className="grid grid-cols-2 gap-2 text-xs" aria-label="Licences utilisateurs">
     <div><dt>Licences souscrites</dt><dd><P6BusinessBadge concept="purchased" missingLabel="Contrat non renseigné" value={quantity==null?null:String(quantity)}/></dd></div>
     <div><dt>Utilisées</dt><dd><P6BusinessBadge concept="used" value={license?.used_seats==null?null:String(license.used_seats)}/></dd></div>
     <div><dt>Réservées</dt><dd><P6BusinessBadge concept="reserved" value={license?.reserved_seats==null?null:String(license.reserved_seats)}/></dd></div>
     <div><dt>Disponibles</dt><dd><P6BusinessBadge concept="available" value={license?.available_seats==null?null:String(license.available_seats)}/></dd></div>
    </dl>
    <p className="text-xs text-slate-600 dark:text-slate-300">Limite technique : {String(row.included_seats??'Non disponible')}. Ce plafond n’est pas une quantité de licences achetées.</p>
    <p className="text-xs">Renouvellement : {row.renews_at?new Date(String(row.renews_at)).toLocaleDateString('fr-FR'):'Non renseigné'}</p>
    <p className="text-xs">Garantie : {guarantee?`tarif conservé jusqu’au ${new Date(String(guarantee.promotion_guaranteed_until)).toLocaleDateString('fr-FR',{timeZone:'UTC'})}`:'Conditions de la version souscrite conservées ; aucune promotion attribuée.'}</p>
    <div className="text-xs">Bénéfices : <P6OverflowList title="Bénéfices de l’offre" items={benefits.map(label=>({id:label,label}))}/></div>
    <div className="text-xs">Modules : <P6OverflowList title="Modules de l’offre" items={modules.map(key=>({id:key,label:domainLabel(key.slice(7))}))}/></div>
    <section aria-label={coverageCopy.label} className={`rounded-lg border p-2 text-xs ${coverage.state==='drift'?'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100':'border-slate-200 dark:border-slate-700'}`}>
     <p className="font-semibold">{coverage.state==='aligned'?coverageCopy.aligned:coverage.state==='drift'?coverageCopy.drift:coverageCopy.unavailable}</p>
     {coverage.state==='drift'&&<div className="mt-2 grid gap-2 sm:grid-cols-2">
      <div>{coverageCopy.missing} : <P6OverflowList title={coverageCopy.missing} items={coverage.missingFromCanonical.map(key=>({id:key,label:domainLabel(key.slice(7),language==='EN'?'en':'fr')}))}/></div>
      <div>{coverageCopy.unexpected} : <P6OverflowList title={coverageCopy.unexpected} items={coverage.unexpectedInCanonical.map(key=>({id:key,label:domainLabel(key.slice(7),language==='EN'?'en':'fr')}))}/></div>
     </div>}
    </section>
    {row.plan_code!=='solo'&&<section aria-label="Consommation IA" className="rounded-lg border border-slate-200 p-2 dark:border-slate-700"><h4 className="text-xs font-semibold">Consommation IA</h4><p className="text-xs">Non disponible — capacités prévues LOT11, aucun appel fournisseur activé. Allocation, utilisation et renouvellement seront affichés à partir du registre serveur réel.</p></section>}
   </article>;
  })}</div>
 </section>;
}
