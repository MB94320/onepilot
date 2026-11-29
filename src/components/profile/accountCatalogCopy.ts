export const accountCatalogQueryDefaults = { 'account.catalogue': '', 'account.catalogue.cycle': '', 'account.view': '' };

export function accountCatalogCycle(values: readonly string[]): 'monthly' | 'annual' {
  return values.length === 1 && values[0] === 'annual' ? 'annual' : 'monthly';
}

export function accountCatalogState(input: {hasData: boolean; loading: boolean; error: boolean; count: number}) {
  if (input.error) return 'unavailable';
  if (input.loading) return 'loading';
  if (!input.hasData) return 'unavailable';
  return input.count > 0 ? 'ready' : 'empty';
}

export function accountCatalogAnnualOffer(monthly: number | null, annual: number | null) {
  return monthly !== null && annual !== null && Number.isFinite(monthly) && Number.isFinite(annual)
    && monthly > 0 && annual > 0 && Math.round(monthly * 100) * 10 === Math.round(annual * 100);
}

export function accountCataloguePrice(plan: {price_monthly:number|null;price_annual:number|null;currency:string}, cycle:'monthly'|'annual') {
  return {amount:cycle==='annual'?plan.price_annual:plan.price_monthly,currency:plan.currency,cycle};
}

const fr = {
  title: 'Offres P6ONE', open: 'Voir les offres',
  description: 'Comparez les offres proposées. Votre abonnement conserve les conditions souscrites.',
  loading: 'Chargement des offres…', unavailable: 'Le catalogue des offres est indisponible.',
  unavailableDetail: 'Réessayez de charger le catalogue. Vous pouvez toujours consulter les conditions de votre abonnement.',
  referenceTitle: 'Parcours prévus',
  referenceDetail: 'Le catalogue actif est indisponible sur cet environnement. Les changements d’offre sont suspendus.',
  taxIncluded: 'TTC',
  activeProjects: (limit:number) => 'Jusqu’à ' + limit + ' projets actifs',
  startGuide: 'Un parcours guidé de l’opportunité au bilan financier.',
  soloModules: 'Des modules à choisir selon vos droits. Aucun projet requis pour le CRM, les RH ou la Qualité.',
  retry: 'Réessayer', empty: 'Aucune offre disponible',
  emptyDetail: 'Le catalogue ne propose aucune offre pour le moment. Contactez votre administrateur pour connaître les options disponibles.',
  cycle: 'Périodicité des offres', monthly: 'Mensuel', annual: 'Annuel', perMonth: 'mois', perYear: 'an',
  annualOffer: '12 mois pour le prix de 10 · 2 mois offerts',
  current: 'Offre actuelle', featured: 'Recommandée', unknown: 'Non configuré', quote: 'Sur devis',
  fallback: 'Conditions à confirmer avec votre administrateur.', contract: 'Modalités selon contrat',
  trial: 'Jours d’essai', noTrial: 'Sans essai', technicalLimit: 'Limite technique',
  benefits: 'Bénéfices', noBenefits: 'Les bénéfices de cette offre ne sont pas renseignés.',
  modules: 'Modules', noModules: 'Aucun module déclaré.', limits: 'Limites principales',
  choose: (name: string) => 'Choisir ' + name,
  selection: 'Offre sélectionnée', currentTerms:'Contrat actuel', proposedTerms:'Offre choisie',
  version:(value:string)=>`Version ${value}`,
  bespoke: 'L’équipe commerciale doit confirmer le périmètre et le tarif de l’offre Enterprise.',
};

const en: typeof fr = {
  title: 'P6ONE plans', open: 'View plans',
  description: 'Compare the plans on offer. Your subscription retains the terms you agreed to.',
  loading: 'Loading plans…', unavailable: 'The plan catalogue is unavailable.',
  unavailableDetail: 'Try loading the catalogue again. You can still view your subscription terms.',
  referenceTitle: 'Planned workflows',
  referenceDetail: 'The active catalogue is unavailable in this environment. Plan changes are paused.',
  taxIncluded: 'Tax included',
  activeProjects: limit => 'Up to ' + limit + ' active projects',
  startGuide: 'A guided workflow from opportunity to financial review.',
  soloModules: 'Choose modules according to your permissions. CRM, HR and Quality can be used without a project.',
  retry: 'Retry', empty: 'No plans available',
  emptyDetail: 'The catalogue has no plans on offer at the moment. Contact your administrator to review your options.',
  cycle: 'Billing cycle', monthly: 'Monthly', annual: 'Annual', perMonth: 'month', perYear: 'year',
  annualOffer: '12 months for the price of 10 · 2 months free',
  current: 'Current plan', featured: 'Recommended', unknown: 'Not configured', quote: 'On request',
  fallback: 'Confirm terms with your administrator.', contract: 'Terms subject to contract',
  trial: 'Trial days', noTrial: 'No trial', technicalLimit: 'Technical limit',
  benefits: 'Benefits', noBenefits: 'No benefits are listed for this plan.',
  modules: 'Modules', noModules: 'No modules listed.', limits: 'Main limits',
  choose: (name: string) => 'Choose ' + name,
  selection: 'Selected plan', currentTerms:'Current contract', proposedTerms:'Selected offer',
  version:value=>`Version ${value}`,
  bespoke: 'The Sales team will confirm the scope and price of the Enterprise plan.',
};

export const getAccountCatalogCopy = (language: string) => language === 'EN' ? en : fr;
