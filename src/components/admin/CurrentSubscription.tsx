"use client";

import { P6OverflowList } from '@/components/p6/P6OverflowList';
import { P6CoverageNotice, P6EmptyState, P6SectionCard } from '@/components/p6/P6Primitives';
import { P6BusinessBadge, P6SemanticBadge } from '@/components/p6/P6BusinessBadge';
import { domainLabel } from '@/lib/p6-ui/domainLabels';
import { formatP6Number, p6MeasuredNumber } from '@/lib/p6-ui/formatters';
import type { AdminRow } from '@/lib/server/admin/readModel';
import { adminSubscriptionEntitlementCoverage, adminSubscriptionEntitlementSource } from '@/lib/admin/subscriptionEntitlementCoverage';
import { customManualLicencePlanKind } from '@/lib/subscription/manualDemoLicence';
import { currentSubscriptionDate, currentSubscriptionGuarantee, currentSubscriptionLicense, currentSubscriptionManualWindow, currentSubscriptionPrice } from '@/lib/admin/currentSubscription';

const subscriptionCopy = {
 FR: {
  title:'Mon abonnement', description:'Conditions réellement souscrites. Aucun paiement ou prorata simulé. Un module inclus nécessite toujours des permissions et un périmètre autorisés.',
  empty:'Aucun contrat courant dans le périmètre', emptyDetail:'Vérifiez le périmètre et la disponibilité de la source des abonnements.',
  customPlan:{offered:'Licence offerte sur mesure',pilot:'Licence pilote sur mesure',partner:'Licence partenaire sur mesure'},
  manualTitle:'Licence manuelle', starts:'Début de validité (UTC)', ends:'Fin de validité (UTC, exclue)',
  contract:'Tarification contractuelle', historical:'Ancien tarif souscrit / version précédente. Tarif distinct du catalogue courant.',
  taxIncluded:'TTC', taxExcluded:'HT · par licence utilisateur', version:'Version', cycle:'Cycle', annual:'Annuel', monthly:'Mensuel', manual:'Manuel',
  trial:'Essai', days:'jours', day:'jour', seats:'Licences utilisateurs', purchased:'Licences souscrites', used:'Utilisées', reserved:'Réservées', available:'Disponibles',
  missing:'Non renseigné', missingContract:'Contrat non renseigné', limit:'Limite technique', limitDetail:'Ce plafond est distinct de la quantité achetée.',
  renewal:'Renouvellement', guarantee:'Garantie', guaranteedUntil:'Tarif garanti jusqu’au', transition:'Garantie échue. Vérifiez les conditions contractuelles.',
  noGuarantee:'Aucune garantie tarifaire renseignée pour cette version.', benefits:'Bénéfices de l’offre', modules:'Modules de l’offre',
  coverage:'Couverture des droits du plan', aligned:'Les modules du plan correspondent au registre canonique des entitlements.',
  unavailable:'Le rapprochement avec le registre canonique du tenant est indisponible dans ce périmètre.',
  drift:'Les modules affichés et le registre canonique diffèrent.', missingCoverage:'Absents du registre canonique', unexpectedCoverage:'Présents uniquement dans le registre canonique',
  ai:'Consommation IA', aiUnavailable:'Aucune mesure d’allocation ou de consommation disponible.',
 },
 EN: {
  title:'My subscription', description:'Review your subscribed terms and licence usage. Each included module requires its own permissions and scope.',
  empty:'No current contract in scope', emptyDetail:'Check the selected scope and the availability of the subscription source.',
  customPlan:{offered:'Custom complimentary licence',pilot:'Custom pilot licence',partner:'Custom partner licence'},
  manualTitle:'Manual licence', starts:'Valid from (UTC)', ends:'Valid until (UTC, exclusive)',
  contract:'Contract pricing', historical:'Previously subscribed rate or version. The current catalogue has separate pricing.',
  taxIncluded:'Tax included', taxExcluded:'Excluding tax · per user licence', version:'Version', cycle:'Billing cycle', annual:'Annual', monthly:'Monthly', manual:'Manual',
  trial:'Trial', days:'days', day:'day', seats:'User licences', purchased:'Purchased licences', used:'Used', reserved:'Reserved', available:'Available',
  missing:'Not provided', missingContract:'Contract not recorded', limit:'Technical limit', limitDetail:'The limit is separate from the purchased quantity.',
  renewal:'Renewal', guarantee:'Guarantee', guaranteedUntil:'Rate guaranteed until', transition:'The guarantee period has ended. Check the contract terms.',
  noGuarantee:'No price guarantee recorded for this version.', benefits:'Plan benefits', modules:'Plan modules',
  coverage:'Plan entitlement coverage', aligned:'Plan modules match the canonical entitlement registry.',
  unavailable:'Reconciliation with the canonical tenant registry is unavailable in this scope.',
  drift:'Displayed modules differ from the canonical registry.', missingCoverage:'Missing from canonical registry', unexpectedCoverage:'Only in canonical registry',
  ai:'AI usage', aiUnavailable:'No allocation or usage measures available.',
 },
} as const;

export function CurrentSubscription({rows,licenses,guarantees,canonicalEntitlements,canonicalPlanVersionId,language}:{
 rows:AdminRow[];licenses:AdminRow[];guarantees:AdminRow[];canonicalEntitlements:readonly string[]|null;
 canonicalPlanVersionId:string|null;language:'FR'|'EN';
}) {
 const copy=subscriptionCopy[language];
 const locale=language==='EN'?'en':'fr';
 const date=(value:unknown)=>currentSubscriptionDate(value,locale,copy.missing);
 const number=(value:unknown)=>formatP6Number(p6MeasuredNumber(value),{locale,fallback:copy.missing});
 return <P6SectionCard title={copy.title} description={copy.description}>
  {!rows.length?<P6EmptyState title={copy.empty} description={copy.emptyDetail}/>:<div className="grid min-w-0 gap-3 md:grid-cols-2">{rows.map(row=>{
   const cycle=row.billing_cycle==='annual'?'annual':row.billing_cycle==='monthly'?'monthly':'manual';
   const amount=row[cycle==='annual'?'price_annual':'price_monthly'];
   const version=p6MeasuredNumber(row.plan_version??row.version);
   const trialDays=p6MeasuredNumber(row.trial_days);
   const benefits=Array.isArray(row.benefits)?row.benefits.filter((label):label is string=>typeof label==='string'&&!!label.trim()):[];
   const coverage=adminSubscriptionEntitlementCoverage(row.entitlements,adminSubscriptionEntitlementSource(row.plan_version_id,canonicalPlanVersionId,canonicalEntitlements));
   const license=currentSubscriptionLicense(row,licenses);
   const manualWindow=currentSubscriptionManualWindow(row,locale,copy.missing);
   const customPlan=customManualLicencePlanKind(row.plan_code);
   const planName=customPlan ? copy.customPlan[customPlan] : String(row.plan_name??copy.missing);
   const guarantee=currentSubscriptionGuarantee(row,guarantees);
   const seats=[
    {key:'purchased',label:copy.purchased,value:row.plan_code==='solo'?1:license?.licensed_seats},
    {key:'used',label:copy.used,value:license?.used_seats},
    {key:'reserved',label:copy.reserved,value:license?.reserved_seats},
    {key:'available',label:copy.available,value:license?.available_seats},
   ] as const;
   const guaranteeDate=date(guarantee?.promotion_guaranteed_until);
   const guaranteeText=guarantee?.transition_required===true?copy.transition
    :guarantee&&guaranteeDate!==copy.missing?copy.guaranteedUntil+' '+guaranteeDate:copy.noGuarantee;

   return <article key={row.id} className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
    <div>
     <h3 className="break-words font-semibold">{planName} · {String(row.organization??copy.missing)}</h3>
     <p className="text-xl font-bold">{manualWindow?copy.manualTitle:currentSubscriptionPrice(amount,row.currency,cycle,locale)??copy.contract}</p>
     {manualWindow?null:version!==null&&version<=2?<p className="text-xs font-semibold text-amber-800 dark:text-amber-200">{copy.historical}</p>
      :<p className="text-xs">{row.plan_code==='solo'?copy.taxIncluded:copy.taxExcluded}</p>}
    </div>
    <p className="text-xs">{copy.version} {number(version)} · {copy.cycle} · {copy[cycle]} · {copy.trial} · {trialDays===null?copy.missing:number(trialDays)+' '+(trialDays===1?copy.day:copy.days)}</p>
    <dl className="grid grid-cols-2 gap-2 text-xs" aria-label={copy.seats}>{seats.map(seat=>{
     const measure=p6MeasuredNumber(seat.value);
     return <div key={seat.key}><dt className="mb-1 font-medium">{seat.label}</dt><dd>
      {measure!==null&&measure<0?<P6SemanticBadge label={number(measure)} tone='danger'/>:
       <P6BusinessBadge concept={seat.key} label={seat.label} value={measure===null?null:number(measure)} missingLabel={seat.key==='purchased'?copy.missingContract:copy.missing}/>}
     </dd></div>;
    })}</dl>
    <p className="text-xs text-slate-600 dark:text-slate-300">{copy.limit} · {number(row.included_seats)}. {copy.limitDetail}</p>
    {manualWindow?<dl className="grid grid-cols-2 gap-2 text-xs">
     <div><dt className="font-medium">{copy.starts}</dt><dd>{manualWindow.startsAt}</dd></div>
     <div><dt className="font-medium">{copy.ends}</dt><dd>{manualWindow.endsAt}</dd></div>
    </dl>:<p className="text-xs">{copy.renewal} · {date(row.renews_at)}</p>}
    <p className="text-xs">{copy.guarantee} · {guaranteeText}</p>
    <div className="flex flex-wrap items-center gap-2 text-xs"><span>{copy.benefits}</span><P6OverflowList title={copy.benefits} items={benefits.map(label=>({id:label,label}))}/></div>
    <div className="flex flex-wrap items-center gap-2 text-xs"><span>{copy.modules}</span><P6OverflowList title={copy.modules} items={coverage.planModules.map(key=>({id:key,label:domainLabel(key.slice(7),locale)}))}/></div>
    <P6CoverageNotice title={copy.coverage} tone={coverage.state==='drift'?'warning':'info'}>
     <p>{copy[coverage.state]}</p>
     {coverage.state==='drift'&&<div className="mt-2 grid gap-2 sm:grid-cols-2">
      <div>{copy.missingCoverage} <P6OverflowList title={copy.missingCoverage} items={coverage.missingFromCanonical.map(key=>({id:key,label:domainLabel(key.slice(7),locale)}))}/></div>
      <div>{copy.unexpectedCoverage} <P6OverflowList title={copy.unexpectedCoverage} items={coverage.unexpectedInCanonical.map(key=>({id:key,label:domainLabel(key.slice(7),locale)}))}/></div>
     </div>}
    </P6CoverageNotice>
    {row.plan_code!=='solo'&&<section aria-label={copy.ai} className="rounded-lg border border-slate-200 p-2 dark:border-slate-700">
     <h4 className="text-xs font-semibold">{copy.ai}</h4><p className="text-xs">{copy.aiUnavailable}</p>
    </section>}
   </article>;
  })}</div>}
 </P6SectionCard>;
}