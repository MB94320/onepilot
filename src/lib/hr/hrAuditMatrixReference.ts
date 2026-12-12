import type { HrAuditQuestionId } from './hrAuditReference.ts';

type LocalizedPurpose = readonly [fr: string, en: string];

// Reading guide for the frozen reference. It does not alter the wording, scoring or version.
export const hrAuditControlPurpose = {
  'RH-A01': ['Repérer les zones sans pilote ou sans règle commune.', 'Identify work without a clear owner or common procedure.'],
  'RH-A02': ['Détecter un écart de ressources avant qu’il n’affecte l’activité.', 'Identify staffing gaps before they disrupt operations.'],
  'RH-A03': ['Éviter les tâches sans responsable et clarifier les compétences attendues.', 'Prevent unowned work and clarify expected skills.'],
  'RH-A04': ['Prioriser les risques RH et vérifier qu’une réponse est prévue.', 'Prioritize HR risks and check that each has a response.'],
  'RH-A05': ['Vérifier la nécessité et le financement d’une embauche avant ouverture.', 'Check the need and funding before opening a position.'],
  'RH-A06': ['Garantir une comparaison équitable et pertinente des candidats.', 'Ensure a fair, job-relevant comparison of candidates.'],
  'RH-A07': ['Pouvoir expliquer le parcours et la décision pour chaque candidature.', 'Explain the progress and outcome of each application.'],
  'RH-A08': ['Vérifier les aptitudes requises à partir d’éléments observables.', 'Verify required capabilities against observable evidence.'],
  'RH-A09': ['Identifier qui a décidé et sur quels éléments.', 'Identify who decided and on what evidence.'],
  'RH-A10': ['Éviter les écarts entre l’offre acceptée et l’arrivée effective.', 'Prevent discrepancies between the accepted offer and the employee’s start.'],
  'RH-A11': ['Disposer de la bonne version des obligations de chaque partie.', 'Keep the right version of each party’s obligations.'],
  'RH-A12': ['Calculer la capacité à partir du rythme contractuel réel.', 'Calculate capacity from the actual contractual work pattern.'],
  'RH-A13': ['Appliquer le changement à sa date d’effet et préserver l’historique.', 'Apply changes on their effective dates and preserve history.'],
  'RH-A14': ['Donner le temps nécessaire pour renouveler ou décider avant l’échéance.', 'Allow time to renew or decide ahead of deadlines.'],
  'RH-A15': ['Limiter l’accès aux informations personnelles à ceux qui en ont besoin.', 'Limit access to personal information to those who need it.'],
  'RH-A16': ['Assurer que la personne peut commencer dans de bonnes conditions.', 'Ensure the employee can start work with what they need.'],
  'RH-A17': ['Établir des jalons vérifiables pour conduire l’intégration.', 'Set verifiable milestones for onboarding.'],
  'RH-A18': ['Donner un point d’appui et vérifier la transmission des savoirs.', 'Provide a point of support and verify knowledge transfer.'],
  'RH-A19': ['Réduire les erreurs par une compréhension des règles métier et qualité.', 'Reduce mistakes by making business and quality rules clear.'],
  'RH-A20': ['Fonder la décision de période d’essai sur des éléments documentés.', 'Base the probation decision on documented observations.'],
  'RH-A21': ['Distinguer la capacité réellement disponible de la capacité théorique.', 'Distinguish actual availability from theoretical capacity.'],
  'RH-A22': ['Affecter une personne disponible et capable de répondre au besoin.', 'Assign a person who is available and able to meet the need.'],
  'RH-A23': ['Traiter les déséquilibres avant qu’ils ne dégradent le service ou l’équipe.', 'Address imbalances before they harm the team or service.'],
  'RH-A24': ['Prévoir une relève crédible pour les responsabilités critiques.', 'Arrange reliable cover for critical responsibilities.'],
  'RH-A25': ['Actualiser les besoins prévisionnels au rythme de l’activité.', 'Refresh forecast needs as activity changes.'],
  'RH-A26': ['Relier le temps réellement travaillé aux activités concernées.', 'Link time actually worked to the relevant activities.'],
  'RH-A27': ['Contrôler la séparation des validations et retrouver les corrections.', 'Check approval separation and trace corrections.'],
  'RH-A28': ['Anticiper l’effet des absences sur la disponibilité des équipes.', 'Anticipate how absences affect team availability.'],
  'RH-A29': ['Éviter des décisions fondées sur un solde inexact.', 'Prevent decisions based on an inaccurate leave balance.'],
  'RH-A30': ['Vérifier que les indicateurs entraînent des décisions de pilotage.', 'Check that indicators inform operational decisions.'],
  'RH-A31': ['Pouvoir comparer les compétences disponibles à un besoin défini.', 'Compare available skills with a specific requirement.'],
  'RH-A32': ['Distinguer les compétences déclarées de celles effectivement validées.', 'Distinguish self-reported from validated skills.'],
  'RH-A33': ['Éviter une affectation fondée sur une qualification expirée ou insuffisante.', 'Prevent assignments based on expired or insufficient qualifications.'],
  'RH-A34': ['Vérifier que le développement réduit l’écart constaté.', 'Verify that development work closes the observed gap.'],
  'RH-A35': ['Relier les objectifs de développement aux perspectives d’évolution.', 'Link development objectives to career opportunities.'],
  'RH-A36': ['Repérer la charge et les responsabilités à reprendre avant le départ.', 'Identify workload and responsibilities to hand over before departure.'],
  'RH-A37': ['Éviter de perdre une capacité essentielle lors d’un départ.', 'Prevent the loss of essential capability when an employee leaves.'],
  'RH-A38': ['Terminer les obligations de départ et fermer les accès au bon moment.', 'Complete exit obligations and remove access at the appropriate time.'],
  'RH-A39': ['Traiter la cause de l’écart et vérifier que l’action produit son effet.', 'Address the cause of the gap and verify that the action works.'],
  'RH-A40': ['Transformer les constats et risques récurrents en actions d’amélioration.', 'Turn findings and recurring risks into improvement actions.'],
} satisfies Record<HrAuditQuestionId, LocalizedPurpose>;

export const hrAuditMatrixColumns = [
  ['Thème', 'Theme'], ['Référence', 'Reference'], ['Question', 'Question'],
  ['Signification / objectif du contrôle', 'Purpose / control objective'],
  ['Attendus de conformité', 'Conformity criteria'], ['Type de preuve attendue', 'Expected evidence type'],
  ['Preuve objective constatée', 'Observed evidence'], ['Criticité', 'Criticality'], ['Pondération', 'Weight'],
  ['Réponse', 'Answer'], ['Score pondéré', 'Weighted score'], ['Constat', 'Finding'],
  ['Écart / Non-conformité', 'Gap / non-conformity'], ['Action corrective', 'Corrective action'],
  ['Responsable', 'Assignee'], ['Échéance', 'Due date'], ['Efficacité', 'Effectiveness'], ['Statut', 'Status'],
] as const;

import type { AuditAnswer } from '../projects/auditAssessment.ts';

export function hrAuditWeightedPoints(answer: AuditAnswer | '', weight: number): number | null {
  if (!Number.isFinite(weight) || weight <= 0 || !answer || answer === 'na') return null;
  return weight * ({ yes: 100, partial: 50, no: 0 }[answer]);
}
