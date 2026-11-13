const fr = {
  title: 'Capacité et engagements', section: 'Synthèse opérationnelle des ressources',
  from: 'Du', to: 'Au', fromLabel: 'Début de période de la synthèse', toLabel: 'Fin de période de la synthèse',
  invalidPeriod: 'Période invalide', invalidPeriodDetail: 'Sélectionnez une période de 367 jours maximum avec des dates valides.',
  loading: 'Chargement des sources opérationnelles…', unavailable: 'Sources opérationnelles indisponibles',
  unavailableDetail: 'Réessayez ou vérifiez votre accès aux sources Staffing.', retry: 'Réessayer',
  empty: 'Aucune ressource dans le périmètre', emptyDetail: 'Ajustez les filtres de la synthèse pour mesurer la capacité.',
  coverage: 'Couverture de la projection Staffing', absent: (count: number) => `${count} ressource(s) du périmètre sont absentes de la projection. Les totaux concernés sont partiels.`,
  known: (known: number, total: number) => `${known} / ${total} ressources avec une mesure.`,
  capacity: 'Capacité nette', capacityPartial: 'Capacité nette partielle', capacitySource: 'Contrats, calendriers et absences approuvées.',
  assigned: 'Charge affectée', assignedPartial: 'Charge affectée partielle', assignedSource: 'Engagements tous projets, distincts du plan et du réel.',
  actual: 'Réel approuvé recensé', actualSource: 'Heures approuvées enregistrées dans Temps.',
  available: 'Capacité mobilisable', availablePartial: 'Capacité mobilisable partielle', availableSource: 'Engagements déduits pour les ressources au statut mobilisable connu.',
  overload: 'Surcharge individuelle recensée', occupation: 'Occupation affectée', occupationFormula: 'Heures affectées / capacité nette sur le périmètre complet.',
  capacityAction: 'Ouvrir le registre de capacité', alertsAction: 'Arbitrer les alertes de charge', needs: 'Besoins non couverts',
  skills: 'Compétences et candidats', onboarding: 'Onboarding à traiter', interviews: 'Entretiens à traiter',
};

const en: typeof fr = {
  title: 'Capacity and commitments', section: 'Resource operations summary',
  from: 'From', to: 'To', fromLabel: 'Summary period start', toLabel: 'Summary period end',
  invalidPeriod: 'Invalid period', invalidPeriodDetail: 'Select a period of up to 367 days with valid dates.',
  loading: 'Loading operational sources…', unavailable: 'Operational sources unavailable',
  unavailableDetail: 'Try again or check your access to Staffing sources.', retry: 'Retry',
  empty: 'No resources in scope', emptyDetail: 'Adjust the summary filters to measure capacity.',
  coverage: 'Staffing projection coverage', absent: count => `${count} resource(s) in scope are missing from the projection. Affected totals are partial.`,
  known: (known, total) => `${known} / ${total} resources with a measurement.`,
  capacity: 'Net capacity', capacityPartial: 'Partial net capacity', capacitySource: 'Contracts, calendars and approved leave.',
  assigned: 'Assigned workload', assignedPartial: 'Partial assigned workload', assignedSource: 'Commitments across projects, separate from plan and actuals.',
  actual: 'Recorded approved actuals', actualSource: 'Approved hours recorded in Timesheets.',
  available: 'Available capacity', availablePartial: 'Partial available capacity', availableSource: 'Commitments deducted for resources with a known eligible status.',
  overload: 'Recorded individual overload', occupation: 'Assigned utilization', occupationFormula: 'Assigned hours / net capacity across the full scope.',
  capacityAction: 'Open the capacity register', alertsAction: 'Review workload alerts', needs: 'Unfilled needs',
  skills: 'Skills and candidates', onboarding: 'Onboarding to review', interviews: 'Interviews to review',
};

export const resourceDecisionCopy = { FR: fr, EN: en };
