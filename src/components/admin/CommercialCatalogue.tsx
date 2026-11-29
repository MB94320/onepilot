"use client";
import { PlanVisualRegistry } from '@/lib/business/semantics';
import { P6BusinessBadge } from '@/components/p6/P6BusinessBadge';
import { useState } from 'react';
import { UserRound, Users, Building2, ShieldCheck } from 'lucide-react';
import { P6DataTable } from '@/components/p6/P6DataTable';
import { P6BillingCycleToggle } from '@/components/p6/P6BillingCycleToggle';
import { P6OverflowList } from '@/components/p6/P6OverflowList';
import { P6Button, P6Drawer } from '@/components/p6/P6Primitives';
import { aiTier, featureCell, type CommercialCatalogue as Catalogue, type CommercialPlan } from '@/lib/subscription/commercial';
import { currentCommercialOffers } from '@/lib/subscription/catalogueSelection';
import { activeProjectLimit, hasIncludedAi, priceLabel, planCodes } from '@/lib/subscription/foundation';

const positioning={start:{icon:UserRound,target:'Étudiants et particuliers',summary:'Du premier projet au bilan financier avec un parcours guidé.'},solo:{icon:UserRound,target:'Individuel · activité, études ou projet',summary:'Structurez votre activité ou votre projet académique avec autonomie.'},pro:{icon:Users,target:'PME · consultants et équipes',summary:'Centralisez vos projets, clients et ressources dans un même environnement.'},'business-360':{icon:Building2,target:'Organisations structurées',summary:'Pilotez les équipes et les performances avec gouvernance et workflows transversaux.'},enterprise:{icon:ShieldCheck,target:'Besoins et contrats spécifiques',summary:'Personnalisation, gouvernance étendue et accompagnement selon contrat.'}};
export function CommercialCatalogue({catalogue,state,selectedPlanId,selectedPlanLabel}:{catalogue:Catalogue;state:'PREPARED'|'LIVE';selectedPlanId?:string|null;selectedPlanLabel?:string}){
 const [cycle,setCycle]=useState<'monthly'|'annual'>('monthly');
 const [detail,setDetail]=useState<CommercialPlan|null>(null);
 const applicable=currentCommercialOffers(catalogue.plans,state);
 const offers=planCodes.map(code=>applicable.find(p=>p.plan_code===code)).filter((p):p is CommercialPlan=>Boolean(p));
 const rows=catalogue.features.map(f=>({id:f.feature_key,category:f.category,label:f.fr_label,description:f.description,...Object.fromEntries(offers.map(p=>[p.plan_code,featureCell(p,f).label]))}));
 return <section aria-label="Catalogue commercial comparatif" className="space-y-4">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Une offre adaptée à votre façon de travailler</h2><p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{state==='PREPARED'?'Catalogue préparé — activation LOT5 soumise au GO Founder. Ce ne sont pas les tarifs appliqués aux abonnements existants.':'Catalogue versionné — votre abonnement conserve ses conditions souscrites.'}</p></div><P6BillingCycleToggle value={cycle} onChange={setCycle}/></div>
  <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">{offers.map(plan=>{const style={...positioning[plan.plan_code],...PlanVisualRegistry[plan.plan_code]};const Icon=style.icon;const standard=catalogue.plans.find(p=>p.plan_code===plan.plan_code&&p.pricing.price_kind==='STANDARD_FUTURE');const price=cycle==='monthly'?plan.price_monthly:plan.price_annual;const future=cycle==='monthly'?standard?.price_monthly:standard?.price_annual;const selected=plan.id===selectedPlanId;
   return <article key={plan.id} data-plan-card={plan.plan_code} data-selected-plan={selected?'true':undefined} aria-current={selected?'true':undefined} className={`flex min-w-0 flex-col gap-3 rounded-2xl border-2 p-5 ${style.accent} ${style.surface} ${selected?'ring-4 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-950':''}`}>
    <div className="flex items-center justify-between gap-2"><Icon size={20} aria-hidden/>{selected&&selectedPlanLabel?<span className="rounded-md bg-indigo-700 px-2 py-1 text-xs font-bold text-white">{selectedPlanLabel}</span>:plan.recommended?<span className="whitespace-nowrap rounded-md bg-indigo-700 px-2 py-1 text-xs font-bold text-white">Recommandé</span>:<span className="text-xs">{plan.plan_code==='business-360'?'Vision 360°':plan.plan_code==='enterprise'?'Sur mesure':'Autonomie'}</span>}</div>
    <div><h3 className="text-xl font-bold">{plan.plan_name}</h3><p className="text-xs text-slate-600 dark:text-slate-300">{style.target}</p></div>
    <div><p className="text-2xl font-bold tracking-tight">{priceLabel(price,cycle)}</p>{!plan.quote_only&&<><p className="text-xs font-semibold">{plan.pricing.tax_basis}{plan.pricing.pricing_unit==='USER_LICENSE'?' · par utilisateur':''} · <P6BusinessBadge concept="launch"/></p><p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Tarif standard futur : {priceLabel(future??null,cycle)} {plan.pricing.tax_basis}{plan.pricing.pricing_unit==='USER_LICENSE'?' · par utilisateur':''}</p><p className="mt-2 text-xs"><P6BusinessBadge concept="guarantee"/> 12 mois pour les clients éligibles.</p></>}</div>
    <p className="text-sm">{style.summary}</p>
    <div className="text-xs"><P6OverflowList title={`Bénéfices — ${plan.plan_name}`} items={plan.benefits.map((label,index)=>({id:String(index),label}))}/></div>
    {activeProjectLimit(plan.plan_code) !== null && <p className="text-xs font-semibold">{activeProjectLimit(plan.plan_code)} projets actifs maximum</p>}
    {hasIncludedAi(plan.plan_code)&&<p className="text-xs font-semibold">IA : {aiTier(plan)}</p>}
    {plan.plan_code==='solo'&&catalogue.education_offer&&<div className="rounded-lg border border-sky-200 p-2 text-xs dark:border-sky-800"><p className="font-semibold">Tarif Education : {priceLabel(catalogue.education_offer.price_cents/100,'monthly')}* TTC</p><p>*Sous réserve d’éligibilité.</p></div>}
    <div className="mt-auto pt-2"><P6Button onClick={()=>setDetail(plan)}>{plan.quote_only?'Voir les modalités contractuelles':'Découvrir les capacités'}</P6Button></div>
   </article>;
  })}</div>
  <p className="text-xs text-slate-600 dark:text-slate-300">Annuel : 12 mois pour le prix de 10 mensualités. Conditions et éligibilité au lancement à finaliser. Aucun paiement ni prorata simulé. Education : tarif de travail configurable, sous réserve de vérification et d’activation commerciale. IA prévue pour LOT11 ; aucune exécution IA disponible.</p>
  <P6DataTable label="Comparatif des offres et capacités" rows={rows} pageSize={40} exportConfig={{fileName:'p6one-catalogue-commercial'}} columns={[
   {key:'category',label:'Catégorie',value:r=>r.category,filter:{kind:'text'},sticky:true},
   {key:'label',label:'Capacité',value:r=>r.label,filter:{kind:'text'}},
   {key:'description',label:'Description',value:r=>r.description,filter:{kind:'text'},secondary:true},
   ...offers.map(p=>({key:p.plan_code,label:p.plan_name,cellClassName:PlanVisualRegistry[p.plan_code].column,headerClassName:PlanVisualRegistry[p.plan_code].column,value:(r:typeof rows[number])=>String(r[p.plan_code as keyof typeof r]??''),filter:{kind:'text' as const}})),
  ]}/>
  {detail&&<P6Drawer title={`${detail.plan_name} — capacités et conditions`} onClose={()=>setDetail(null)}><div className="space-y-4"><p className="text-sm">{detail.pricing.conditions_label}</p><p className="text-sm">{(!hasIncludedAi(detail.plan_code))?'1 licence utilisateur individuelle':'Licences utilisateurs facturées selon la quantité contractuelle'} · essai {detail.trial_days} jours{hasIncludedAi(detail.plan_code)?` · IA ${aiTier(detail)}`:''}</p><p className="text-xs">Limite technique de la version : {detail.included_seats}. Ce plafond ne représente pas des licences gratuites. Les modules inclus n’accordent pas de rôle, de permission ou de périmètre supplémentaire.</p><ul className="space-y-2">{catalogue.features.filter(f=>featureCell(detail,f).allocated).map(f=><li key={f.feature_key} className="rounded-lg border border-slate-200 p-2 text-sm dark:border-slate-700"><span className="font-medium">{f.fr_label}</span> — {featureCell(detail,f).label}<p className="text-xs text-slate-600 dark:text-slate-300">{f.description} {f.scope_note}</p></li>)}</ul><p className="text-xs">Aucun checkout, agent, SLA ou intégration externe n’est simulé. Pour Enterprise, les options font l’objet d’un contrat distinct.</p></div></P6Drawer>}
 </section>;
}
