import { formatP6Currency, formatP6Date, formatP6Number } from '../../lib/p6-ui/formatters.ts';
import type { CanonicalSubscription } from '../../lib/subscription/canonicalSubscription.ts';

const fr={
  title:'Mon abonnement',subtitle:'Conditions de la version souscrite par votre organisation.',
  plan:'Plan',version:(value:string)=>`Version ${value}`,status:'Statut',referencePrice:'Tarif de référence',cycle:'Périodicité',
  start:'Début',due:'Prochaine échéance',trial:'Essai',renewal:'Renouvellement',
  year:'an',month:'mois',unknown:'Non configuré',unknownState:'Statut non reconnu',unknownCycle:'Cycle non reconnu',
  until:(value:string)=>`Jusqu’au ${value}`,noTrial:'Aucun essai actif',scheduled:(value:string)=>`Résiliation programmée au ${value}`,scheduledUndated:'Résiliation en fin de période',renewalConfigured:'Selon échéance configurée',
  loading:'Chargement de l’abonnement…',unavailable:'Contrat indisponible',unavailableDetail:'Actualisez la lecture ou contactez votre administrateur.',retry:'Réessayer',
  none:'Aucun abonnement confirmé',noneDetail:'Aucun contrat en cours ne figure dans la source pour cette organisation.',
  included:'Ce qui est inclus',includedDetail:'Bénéfices, modules et limites de la version souscrite. Les droits individuels sont gérés séparément.',
  benefits:'Bénéfices principaux',noBenefits:'Bénéfices à configurer dans la version du plan.',modules:'Modules disponibles',noModules:'Aucun module n’est déclaré pour cette version.',
  quotas:'Quotas et limites',noQuotas:'Aucun quota complémentaire n’est déclaré. La limite de sièges est affichée dans Utilisation.',
  manage:'Gérer mon offre',manageDetail:'Comparez les offres et consultez les actions autorisées sur votre contrat.',
  billingAuthority:'Le changement de contrat nécessite un responsable de facturation habilité.',
  paymentUnavailable:'Paiement en ligne et factures non disponibles sur cet environnement. Les changements de contrat ne déclenchent aucun paiement.',
  help:{objective:'Consulter les conditions de votre abonnement et les offres proposées.',audience:['Membres de l’organisation et responsables habilités.'],whenToUse:['Vérifier la version, le cycle ou l’échéance du contrat.'],requiredInputs:['Organisation sélectionnée.'],whyItMatters:'La version souscrite conserve ses conditions.',howToRead:['Le tarif affiché provient du contrat et utilise son cycle. Les conditions des nouvelles offres figurent dans le catalogue.'],recommendedActions:['Ouvrez le catalogue pour comparer les offres. Consultez Utilisation pour la capacité technique.'],commonMistakes:['Un tarif du catalogue ne change pas un contrat existant.'],practicalExample:'Un contrat annuel peut conserver le prix de sa version souscrite alors que le catalogue présente une version plus récente.'},
  states:{trialing:'Essai',active:'Actif',past_due:'Impayé',suspended:'Suspendu',cancel_at_period_end:'Résiliation en fin de période',cancelled:'Résilié',expired:'Expiré'},
  cycles:{monthly:'Mensuel',annual:'Annuel',manual:'Manuel'},
};
const en:typeof fr={
  title:'My subscription',subtitle:'Terms of the version subscribed to by your organization.',
  plan:'Plan',version:value=>`Version ${value}`,status:'Status',referencePrice:'Reference price',cycle:'Billing cycle',
  start:'Start date',due:'Next due date',trial:'Trial',renewal:'Renewal',
  year:'year',month:'month',unknown:'Not configured',unknownState:'Unknown status',unknownCycle:'Unknown billing cycle',
  until:value=>`Until ${value}`,noTrial:'No active trial',scheduled:value=>`Cancellation scheduled for ${value}`,scheduledUndated:'Cancellation at period end',renewalConfigured:'According to the configured due date',
  loading:'Loading subscription…',unavailable:'Subscription unavailable',unavailableDetail:'Refresh the data or contact your administrator.',retry:'Retry',
  none:'No confirmed subscription',noneDetail:'The source has no current subscription for this organization.',
  included:'What is included',includedDetail:'Benefits, modules and limits of the subscribed version. Individual permissions are managed separately.',
  benefits:'Main benefits',noBenefits:'The plan version has no configured benefits.',modules:'Available modules',noModules:'This version lists no modules.',
  quotas:'Quotas and limits',noQuotas:'There are no additional quotas. Seat capacity is shown in Usage.',
  manage:'Manage my plan',manageDetail:'Compare plans and review the actions you can take on your contract.',
  billingAuthority:'An authorized billing manager is required to change the contract.',
  paymentUnavailable:'Online payments and invoices are unavailable in this environment. Contract changes do not trigger a payment.',
  help:{objective:'Review your subscription terms and the plans on offer.',audience:['Organization members and authorized managers.'],whenToUse:['Check the contract version, cycle or due date.'],requiredInputs:['A selected organization.'],whyItMatters:'The subscribed version retains its agreed terms.',howToRead:['The displayed price comes from the contract and uses its billing cycle. The catalogue lists the terms for new offers.'],recommendedActions:['Open the catalogue to compare plans. See Usage for technical capacity.'],commonMistakes:['A catalogue price does not change an existing contract.'],practicalExample:'An annual contract can retain its subscribed price while the catalogue offers a more recent version.'},
  states:{trialing:'Trial',active:'Active',past_due:'Past due',suspended:'Suspended',cancel_at_period_end:'Cancellation at period end',cancelled:'Cancelled',expired:'Expired'},
  cycles:{monthly:'Monthly',annual:'Annual',manual:'Manual'},
};
const tones={trialing:'info',active:'success',past_due:'danger',suspended:'warning',cancel_at_period_end:'warning',cancelled:'neutral',expired:'danger'} as const;

export const getAccountSubscriptionSummaryCopy=(language:string)=>language==='EN'?en:fr;

export function accountSubscriptionSummary(subscription:CanonicalSubscription,language:string) {
  const copy=getAccountSubscriptionSummaryCopy(language),locale=language==='EN'?'en':'fr';
  const billingCycle=subscription.billingCycle;
  const annual=billingCycle==='annual';
  const referencePrice=annual?subscription.priceAnnual:subscription.priceMonthly;
  const amount=formatP6Currency(referencePrice,{currency:subscription.currency||'EUR',locale,precision:2,fallback:copy.unknown});
  const formattedDate=(value:string|null)=>formatP6Date(value,{locale,fallback:copy.unknown});
  const status=subscription.status as keyof typeof tones;
  const statusKnown=Object.hasOwn(tones,status);
  const nextDue=formattedDate(subscription.currentPeriodEnd);
  const trialEnd=formattedDate(subscription.trialEnd);
  return {
    plan:subscription.planName||copy.unknown,
    version:subscription.planVersion===null?null:copy.version(formatP6Number(subscription.planVersion,{locale})),
    status:{label:statusKnown?copy.states[status]:copy.unknownState,tone:statusKnown?tones[status]:'neutral' as const,semanticValue:statusKnown?status:'unknown'},
    referencePrice:amount===copy.unknown?amount:`${amount} / ${annual?copy.year:copy.month}`,
    cycle:billingCycle?(Object.hasOwn(copy.cycles,billingCycle)?copy.cycles[billingCycle as keyof typeof copy.cycles]:copy.unknownCycle):copy.unknown,
    start:formattedDate(subscription.currentPeriodStart||subscription.activatedAt),due:nextDue,
    trial:subscription.trialEnd?(trialEnd===copy.unknown?trialEnd:copy.until(trialEnd)):copy.noTrial,
    renewal:status==='cancel_at_period_end'?(nextDue===copy.unknown?copy.scheduledUndated:copy.scheduled(nextDue)):status==='active'?copy.renewalConfigured:copy.unknown,
  };
}
