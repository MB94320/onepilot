const fr = {
  title: "Analyses commerciales canoniques",
  funnel: "Volume du pipeline par étape", funnelHelp: "Opportunités ouvertes par étape actuelle, sur le périmètre filtré.",
  grossStage: "Montant brut par étape", weightedStage: "Montant pondéré par étape", open: "Ouvertes",
  stageAmountHelp: "Le total reste indisponible si une mesure nécessaire manque.",
  decisionDuration: "Délai moyen de décision", days: "jours", timedDecisions: "décisions datées",
  outcomes: "Issues commerciales", outcomesHelp: "Opportunités ouvertes et issues enregistrées dans le périmètre filtré.",
  trend: "Tendance de création", trendHelp: "Montants estimés actuels par mois de création ; pas des ventes réalisées.",
  trendPartial: "Les montants manquants sont exclus. Un mois sans montant renseigné reste sans valeur.",
  volumes: "Volumes créés par mois", volumesHelp: "Nombre d’opportunités non archivées du périmètre chargé.",
  opportunity: "Opportunité", opportunities: "Opportunités", decisions: "Décisions", createdAmount: "Valeur créée",
  month: "Mois de création", stage: "Étape", stageOrDecision: "Étape / décision",
  unavailable: "Non disponible", noMeasure: "Aucune mesure disponible", noObjects: "Aucun objet canonique exploitable dans ce périmètre.",
  conversion: "Conversion du périmètre", wins: "gagnées sur", cohort: "Ratio de cohorte, pas un historique de transitions.",
  margins: "Analyse des marges estimées", marginsEmpty: "Marge estimée non disponible",
  marginsHelp: "Un montant de vente positif et un coût estimé renseigné sont nécessaires. Aucun coût nul n’est supposé.",
  marginsNotice: "Ces estimations ne remplacent pas un chiffrage publié, ses seuils versionnés ou sa décision Gate.",
  sale: "Vente (EUR)", estimatedCost: "Coût estimé (EUR)", margin: "Marge (EUR)", marginRate: "Marge sur vente (%)",
  geography: "Répartition géographique du pipeline", noGeography: "Localisation indisponible",
  geographyHelp: "Renseignez le pays et la région de l’organisation liée. Aucune région n’est déduite d’un nom.",
  country: "Pays", region: "Région", noRegion: "Région non renseignée", pipeline: "Pipeline (EUR)",
  unlocated: "opportunités sans pays renseigné dans la source.",
  overdue: "Opportunités ouvertes · échéance cible dépassée", overdueEmpty: "Aucune échéance dépassée",
  overdueHelp: "Aucune opportunité ouverte datée n’a dépassé sa date cible.", targetDate: "Date cible",
  stages: {"Découverte":"Découverte", "Qualification":"Qualification", "Proposition":"Proposition", "Négociation":"Négociation", "Gagnée":"Gagnée", "Perdue":"Perdue", "Gagnées":"Gagnées", "Perdues":"Perdues", "Abandonnées":"Abandonnées", "À qualifier":"À qualifier"},
};

const en: Omit<typeof fr, "stages"> & {stages: Record<keyof typeof fr.stages,string>} = {
  title: "Canonical sales analytics",
  funnel: "Pipeline volume by stage", funnelHelp: "Open opportunities by current stage within the selected scope.",
  grossStage: "Gross value by stage", weightedStage: "Weighted value by stage", open: "Open",
  stageAmountHelp: "The total is unavailable when a required measurement is missing.",
  decisionDuration: "Average time to decision", days: "days", timedDecisions: "dated decisions",
  outcomes: "Sales outcomes", outcomesHelp: "Open opportunities and recorded outcomes in the selected scope.",
  trend: "Estimated value by creation month", trendHelp: "Current estimates by creation month. They do not represent completed sales.",
  trendPartial: "Missing estimates are excluded. Months without a recorded amount have no value.",
  volumes: "Opportunities by creation month", volumesHelp: "Number of non-archived opportunities in the loaded scope.",
  opportunity: "Opportunity", opportunities: "Opportunities", decisions: "Decisions", createdAmount: "Estimated value",
  month: "Creation month", stage: "Stage", stageOrDecision: "Stage or decision",
  unavailable: "Unavailable", noMeasure: "No measurements available", noObjects: "No usable canonical records in this scope.",
  conversion: "Conversion for this scope", wins: "won out of", cohort: "This cohort ratio does not track stage transitions.",
  margins: "Estimated margin analysis", marginsEmpty: "Estimated margin unavailable",
  marginsHelp: "A positive sale amount and a recorded cost estimate are required. Missing costs are not treated as zero.",
  marginsNotice: "These estimates do not replace a published cost estimate, its versioned thresholds or its Gate decision.",
  sale: "Sale (EUR)", estimatedCost: "Estimated cost (EUR)", margin: "Margin (EUR)", marginRate: "Margin on sales (%)",
  geography: "Pipeline by geography", noGeography: "Location unavailable",
  geographyHelp: "Record the linked organisation’s country and region. Regions are never inferred from a name.",
  country: "Country", region: "Region", noRegion: "Region not provided", pipeline: "Pipeline (EUR)",
  unlocated: "opportunities have no country recorded in the source.",
  overdue: "Open opportunities past their target date", overdueEmpty: "No overdue opportunities",
  overdueHelp: "No dated open opportunity is past its target date.", targetDate: "Target date",
  stages: {"Découverte":"Discovery", "Qualification":"Qualification", "Proposition":"Proposal", "Négociation":"Negotiation", "Gagnée":"Won", "Perdue":"Lost", "Gagnées":"Won", "Perdues":"Lost", "Abandonnées":"Abandoned", "À qualifier":"Unqualified"},
};

export function getP6CommerceAnalysisCopy(language: string): Readonly<typeof fr> {
  return language === 'EN' ? en : fr;
}

export function p6CommerceAnalysisStage(stage: string, language: string) {
  const {stages} = getP6CommerceAnalysisCopy(language);
  return Object.hasOwn(stages, stage) ? stages[stage as keyof typeof stages] : stage;
}
