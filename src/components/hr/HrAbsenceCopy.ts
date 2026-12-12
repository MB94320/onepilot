import type { LanguageCode } from '@/config/translations';
import {formatP6Date,formatP6DateTime,formatP6Number,p6MeasuredNumber} from '../../lib/p6-ui/formatters.ts';

const fr = {
  requestSelection: { unavailable:'Demande d’absence indisponible', detail:'Cette demande n’est pas accessible dans le périmètre actuel.', back:'Revenir au registre' },
  privateType: 'Absence', governedActor: 'Acteur habilité',
  loading: 'Chargement des absences…', unavailable: 'Données indisponibles.', retry: 'Réessayer', projectCapacity: 'Absences déduites de la capacité du projet DEMO', notProvided: 'Non renseigné',
  loadOrganizationError: 'Organisation inaccessible.', loadDataError: 'Les demandes ou leurs références ne sont pas accessibles. Réessayez ou vérifiez votre périmètre.',
  header: { title: 'Absences & disponibilité', subtitle: 'Demandes opérationnelles, décisions indépendantes et impact sur la capacité canonique', primary: 'Nouvelle demande', writeRequired: 'L’autorisation d’écriture Ressources est requise.' },
  help: {
    title: 'Gérer les absences',
    description: 'Consultez les demandes, leurs décisions et les soldes renseignés. Staffing reçoit l’impact sur la capacité, sans les motifs ni les pièces privés.',
    steps: [
      ['Filtrer', 'Ouvrez le périmètre et choisissez la ressource, le statut ou la période. Réinitialisez les filtres si une demande attendue n’apparaît pas.'],
      ['Préparer une demande', 'Avec le droit d’écriture, ouvrez Nouvelle demande, choisissez le type et renseignez les dates. Enregistrer le brouillon conserve la préparation. Envoyer à validation lance le circuit. Si le type exige un justificatif, sélectionnez une référence de document autorisée avant l’envoi. Le brouillon peut être enregistré en attendant.'],
      ['Traiter une demande', 'Dans Validations, ouvrez le menu de la ligne. Les actions dépendent de l’état de la demande et de votre habilitation. Une décision requiert un motif. Ouvrez la ligne pour consulter Historique de la demande. Annuler dans le formulaire ferme la saisie avec confirmation si elle a changé. Annuler la demande depuis le menu enregistre une décision distincte.'],
      ['Lire les KPI et les graphiques', 'Demandes compte le périmètre sélectionné. À décider regroupe les demandes soumises ou en attente RH. Approuvées compte les décisions finales datées. Analyses synthétise les demandes par statut.'],
      ['Lire les soldes', 'Recherchez une ressource, un matricule ou un type. La période inclut les soldes qui la chevauchent. La copie et l’export autorisés reprennent les lignes filtrées. Le disponible correspond à l’ouverture, au report, aux acquis et aux ajustements, après déduction des demandes approuvées et en attente. Le calcul exige les six quantités renseignées.'],
    ],
    recommendations: ['Exemple : filtrez sur une ressource et le mois courant, puis comparez la demande approuvée à son type avant de vérifier l’impact dans Staffing.', 'Si la demande a changé entre l’ouverture et la décision, rechargez sa fiche et vérifiez son statut avant de reprendre.'],
  },
  status: { draft: 'Brouillon', submitted: 'Soumise', manager_approved: 'Validée manager · RH en attente', approved: 'Approuvée', rejected: 'Refusée', cancelled: 'Annulée' },
  actions: { menu: 'Actions', managerApprove: 'Valider manager', managerDecision: 'Validation manager', approve: 'Approuver', finalApproval: 'Approbation finale', reject: 'Refuser', motivatedRejection: 'Refus motivé', cancel: 'Annuler la demande', cancellation: 'Annulation de la demande', reopen: 'Reprendre', preparation: 'Retour en préparation', archive: 'Archivage', restore: 'Réactivation' },
  decision: { description: 'Renseignez le motif de votre décision. Les validations requises restent applicables.', submit: 'Confirmer la décision', disabled: 'Renseignez le motif de la décision.', reason: 'Motif', reasonAria: 'Motif de décision absence', retryError: 'La décision n’est pas confirmée. Relisez la demande enregistrée avant de réessayer.', verify:'Vérifier la demande enregistrée', checking:'Vérification de la demande…', observed:'La demande relue présente l’état attendu. L’auteur de la décision n’a pas pu être confirmé.', saved:'La décision est enregistrée et vérifiée.', rejectionReason:'Motif du refus', rejectedAt:'Date du refus', stale:'La demande ou vos droits ont changé. Fermez cette décision et rechargez la demande.' },
  kpis: { requests: 'Demandes', requestsDescription: 'Périmètre filtré, hors archives sauf sélection.', pending: 'À décider', pendingDescription: 'Soumission et validation manager ne valent pas approbation finale.', approved: 'Approuvées', approvedDescription: 'Approbation serveur enregistrée ; seules les absences réductrices affectent la capacité.', drafts: 'Brouillons', draftsDescription: 'Demandes du périmètre encore en préparation.' },
  filters: { status: 'Statut', statusAria: 'Statut des absences', allExceptArchived: 'Tous hors archives', archived: 'Archivées', resource: 'Ressource', resourceAria: 'Ressource des absences', allResources: 'Toutes', from: 'Du', fromAria: 'Période Absences début', to: 'Au', toAria: 'Période Absences fin' },
  selector: { label: 'Espace Absences', requests: 'Demandes', approvals: 'Validations', analytics: 'Analyses', balances: 'Soldes renseignés' },
  requestsTable: { approvalsLabel: 'Validations des absences', registerLabel: 'Registre des absences', legend: 'Contrat daté et calendrier explicite ; aucune règle France, semaine ou acquisition légale supposée. Les soldes absents ne valent pas zéro.', person: 'Ressource', type: 'Type', status: 'Statut', from: 'Début', to: 'Fin', amount: 'Quantité', unit: 'Unité', manager: 'Responsable', calendar: 'Calendrier' },
  balancesTable: { label: 'Soldes explicitement renseignés', legend: 'Sources canoniques existantes uniquement ; aucune acquisition annuelle inventée. Cette vue ne constitue pas un moteur légal de congés.', person: 'Ressource', type: 'Type', periodFrom: 'Début période', periodTo: 'Fin période', opening: 'Ouverture', accrued: 'Acquis renseigné', consumed: 'Approuvé', pending: 'En attente', available: 'Disponible', unit: 'Unité', adjustment: 'Ajustement renseigné', annual: 'Droit annuel renseigné', carried: 'Report renseigné', calculated: 'Date de calcul source' },
  balanceScope:{title:'Périmètre des soldes',search:'Rechercher un solde',placeholder:'Ressource, matricule ou type…',invalidPeriod:'Période de soldes invalide',invalidDetail:'Choisissez des dates valides, avec un début antérieur ou égal à la fin.',empty:'Aucun solde renseigné dans ce périmètre',count:'Soldes du périmètre',countDetail:'Soldes canoniques correspondant à la recherche, à la ressource et à la période sélectionnées.',employees:'Ressources couvertes',employeesDetail:'Ressources distinctes liées aux soldes du périmètre.',types:'Types couverts',typesDetail:'Types d’absence distincts liés aux soldes.',pending:'Soldes avec demandes en attente',pendingDetail:'Lignes dont la quantité en attente enregistrée est positive.'},
  analytics: { status: 'Répartition par statut', type: 'Répartition par type', site: 'Répartition par site', department: 'Répartition par service', description: 'Nombre de demandes dans le périmètre filtré, sans mélange d’heures et de jours.', series: 'Demandes' },
  form: {
    titleNew: 'Nouvelle demande d’absence', titleEdit: 'Demande d’absence', description: 'Choisissez la ressource, le type d’absence et sa période. La quantité suit le contrat et le calendrier applicables.', readOnly: 'Demande en lecture seule. Toute décision utilise le circuit serveur ; une demande refusée doit d’abord être remise en préparation.',
    resourcePeriod: 'Ressource et période', resource: 'Ressource', resourceAria: 'Ressource de l’absence', select: 'Sélectionner', type: 'Type', typeAria: 'Type d’absence', from: 'Début', fromAria: 'Début de l’absence', to: 'Fin', toAria: 'Fin de l’absence', startPeriod: 'Période de début', startPeriodAria: 'Période de début de l’absence', endPeriod: 'Période de fin', endPeriodAria: 'Période de fin de l’absence', fullDay: 'Journée entière', morning: 'Matin', afternoon: 'Après-midi', manager: 'Responsable', managerAria: 'Responsable de l’absence', balance: 'Solde canonique', balanceAria: 'Solde de l’absence', noBalance: 'Non renseigné · aucune acquisition supposée', historicalBalance: 'Solde historique hors période', balanceOutside: 'Le solde choisi ne couvre plus cette période.',
    calculating: 'Calcul de la période…', unavailable: 'Mesure non disponible', calculated: 'calendrier et contrat daté renseignés', requestContext: 'Contexte de la demande', reason: 'Motif', reasonAria: 'Motif de l’absence', comment: 'Commentaire', commentAria: 'Commentaire de l’absence', documentReference: 'Référence document autorisé', documentReferenceAria: 'Référence document de l’absence', documentName: 'Intitulé du document', documentNameAria: 'Intitulé document de l’absence', managerValidation: 'Validation manager', finalApproval: 'Approbation finale', recorded: 'enregistrée', notRecorded: 'non enregistrée',
    send: 'Envoyer à validation', saveDraft: 'Enregistrer le brouillon', history: 'Historique de la demande', historyLegend: '30 dernières opérations de la demande, selon vos droits de consultation.', date: 'Date (UTC)', action: 'Action', actor: 'Acteur', before: 'État avant', after: 'État après', historyUnavailable: 'Historique non accessible dans votre périmètre.',
    documentRequired: 'Ajoutez la référence du document autorisé pour envoyer la demande. Le brouillon peut être enregistré.', chooseResourceType: 'Choisissez une ressource et un type d’absence.', validPeriod: 'Renseignez une période valide.', calculatingAmount: 'Calcul de la quantité en cours.', positiveAmount: 'La quantité doit être calculable et positive selon le contrat et le calendrier.', invalidCanonicalAmount: 'Renseignez une ressource, un type et une période disposant d’un calcul canonique positif.', saveRetry: 'La sauvegarde n’est pas confirmée. Rechargez la demande avant de réessayer.'
  },
  audit: { created: 'Création', updated: 'Modification', submitted: 'Soumission', manager_approve: 'Validation manager', hr_approve: 'Approbation finale', reject: 'Refus', cancel: 'Annulation', archive: 'Archivage', restore: 'Réactivation', reopen: 'Retour en préparation' },
  units: { hour: 'Heures', day: 'Jours', half_day: 'Demi-journées', unknown: 'Unité non renseignée', hoursInline: 'heures', daysInline: 'jours' },
} as const;

const en = {
  requestSelection: { unavailable:'Absence request unavailable', detail:'This request is unavailable in the current scope.', back:'Back to the register' },
  privateType: 'Absence', governedActor: 'Authorized actor',
  loading: 'Loading absences…', unavailable: 'Data unavailable.', retry: 'Try again', projectCapacity: 'Absences deducted from demo project capacity', notProvided: 'Not provided',
  loadOrganizationError: 'Organization unavailable.', loadDataError: 'Requests or their references are unavailable. Try again or check your scope.',
  header: { title: 'Absences & availability', subtitle: 'Operational requests, independent decisions, and impact on canonical capacity', primary: 'New request', writeRequired: 'Resources write permission is required.' },
  help: {
    title: 'Manage absences', description: 'Review requests, decisions, and reported balances. Staffing receives the capacity impact without private reasons or documents.',
    steps: [
      ['Filter', 'Open the scope and select a resource, status, or period. Reset filters if an expected request is missing.'],
      ['Prepare a request', 'With write permission, open New request, select the type, and enter the dates. Save draft keeps the preparation. Send for approval starts the workflow. If the type requires evidence, select an authorized document reference before sending. The draft can be saved in the meantime.'],
      ['Process a request', 'In Approvals, open the row menu. Actions depend on the request status and your permissions. A decision requires a reason. Open the row to review Request history. Cancel in the form closes it with confirmation when it has changed. Cancel request from the menu records a separate decision.'],
      ['Read KPIs and charts', 'Requests counts the selected scope. To decide groups submitted requests and those awaiting HR. Approved counts dated final decisions. Analytics summarizes requests by status.'],
      ['Read balances', 'Search by resource, employee number or absence type. The period includes overlapping balances. Authorized copy and export use the filtered rows. Available balance includes opening balance, carry-over, accrual and adjustments, after deduction of approved and pending requests. The calculation requires all six quantities.'],
    ],
    recommendations: ['Example: filter by a resource and the current month, compare the approved request with its type, then check the impact in Staffing.', 'If the request changed between opening and decision, reload its record and check its status before continuing.'],
  },
  status: { draft: 'Draft', submitted: 'Submitted', manager_approved: 'Manager approved · awaiting HR', approved: 'Approved', rejected: 'Rejected', cancelled: 'Cancelled' },
  actions: { menu: 'Actions', managerApprove: 'Manager approval', managerDecision: 'Manager decision', approve: 'Approve', finalApproval: 'Final approval', reject: 'Reject', motivatedRejection: 'Reasoned rejection', cancel: 'Cancel request', cancellation: 'Request cancellation', reopen: 'Reopen', preparation: 'Return to preparation', archive: 'Archive', restore: 'Restore' },
  decision: { description: 'Enter the reason for your decision. Required approvals still apply.', submit: 'Confirm decision', disabled: 'Enter the decision reason.', reason: 'Reason', reasonAria: 'Absence decision reason', retryError: 'The decision was not confirmed. Check the stored request before trying again.', verify:'Verify the stored request', checking:'Checking the request…', observed:'The stored request has the expected status. The decision author could not be confirmed.', saved:'The decision is saved and verified.', rejectionReason:'Reason for rejection', rejectedAt:'Rejection date', stale:'The request or your permissions changed. Close this decision and reload the request.' },
  kpis: { requests: 'Requests', requestsDescription: 'Filtered scope, excluding archives unless selected.', pending: 'To decide', pendingDescription: 'Submission and manager approval do not constitute final approval.', approved: 'Approved', approvedDescription: 'Server approval recorded; only capacity-reducing absences affect capacity.', drafts: 'Drafts', draftsDescription: 'Requests still being prepared in the current scope.' },
  filters: { status: 'Status', statusAria: 'Absence status', allExceptArchived: 'All except archived', archived: 'Archived', resource: 'Resource', resourceAria: 'Absence resource', allResources: 'All', from: 'From', fromAria: 'Absence period start', to: 'To', toAria: 'Absence period end' },
  selector: { label: 'Absence workspace', requests: 'Requests', approvals: 'Approvals', analytics: 'Analytics', balances: 'Reported balances' },
  requestsTable: { approvalsLabel: 'Absence approvals', registerLabel: 'Absence register', legend: 'Dated contract and explicit calendar; no France, week, or statutory accrual rule is assumed. Missing balances are not zero.', person: 'Resource', type: 'Type', status: 'Status', from: 'Start', to: 'End', amount: 'Amount', unit: 'Unit', manager: 'Manager', calendar: 'Calendar' },
  balancesTable: { label: 'Explicitly reported balances', legend: 'Existing canonical sources only; no annual accrual is invented. This view is not a statutory leave engine.', person: 'Resource', type: 'Type', periodFrom: 'Period start', periodTo: 'Period end', opening: 'Opening', accrued: 'Reported accrued', consumed: 'Approved', pending: 'Pending', available: 'Available', unit: 'Unit', adjustment: 'Reported adjustment', annual: 'Reported annual entitlement', carried: 'Reported carry-over', calculated: 'Source calculation date' },
  balanceScope:{title:'Balance scope',search:'Search balances',placeholder:'Resource, employee number or type…',invalidPeriod:'Invalid balance period',invalidDetail:'Choose valid dates with the start on or before the end.',empty:'No reported balances in this scope',count:'Balances in scope',countDetail:'Canonical balances matching the selected search, resource and period.',employees:'Covered resources',employeesDetail:'Distinct resources linked to balances in scope.',types:'Covered types',typesDetail:'Distinct absence types linked to the balances.',pending:'Balances with pending requests',pendingDetail:'Rows with a positive recorded pending amount.'},
  analytics: { status: 'Breakdown by status', type: 'Breakdown by type', site: 'Breakdown by site', department: 'Breakdown by department', description: 'Number of requests in the filtered scope, without mixing hours and days.', series: 'Requests' },
  form: {
    titleNew: 'New absence request', titleEdit: 'Absence request', description: 'Select the resource, absence type, and period. The amount follows the applicable contract and calendar.', readOnly: 'Read-only request. Every decision uses the server workflow; a rejected request must first be returned to preparation.',
    resourcePeriod: 'Resource and period', resource: 'Resource', resourceAria: 'Absence resource', select: 'Select', type: 'Type', typeAria: 'Absence type', from: 'Start', fromAria: 'Absence start', to: 'End', toAria: 'Absence end', startPeriod: 'Start period', startPeriodAria: 'Absence start period', endPeriod: 'End period', endPeriodAria: 'Absence end period', fullDay: 'Full day', morning: 'Morning', afternoon: 'Afternoon', manager: 'Manager', managerAria: 'Absence manager', balance: 'Canonical balance', balanceAria: 'Absence balance', noBalance: 'Not provided · no accrual assumed', historicalBalance: 'Historical balance outside period', balanceOutside: 'The selected balance no longer covers this period.',
    calculating: 'Calculating period…', unavailable: 'Measure unavailable', calculated: 'dated calendar and contract provided', requestContext: 'Request context', reason: 'Reason', reasonAria: 'Absence reason', comment: 'Comment', commentAria: 'Absence comment', documentReference: 'Authorized document reference', documentReferenceAria: 'Absence document reference', documentName: 'Document title', documentNameAria: 'Absence document title', managerValidation: 'Manager approval', finalApproval: 'Final approval', recorded: 'recorded', notRecorded: 'not recorded',
    send: 'Send for approval', saveDraft: 'Save draft', history: 'Request history', historyLegend: 'Last 30 request operations, according to your read permissions.', date: 'Date (UTC)', action: 'Action', actor: 'Actor', before: 'Previous status', after: 'New status', historyUnavailable: 'History is unavailable in your scope.',
    documentRequired: 'Add the authorized document reference to send the request. The draft can still be saved.', chooseResourceType: 'Select a resource and an absence type.', validPeriod: 'Enter a valid period.', calculatingAmount: 'Calculating amount.', positiveAmount: 'The amount must be calculable and positive according to the contract and calendar.', invalidCanonicalAmount: 'Enter a resource, type, and period with a positive canonical calculation.', saveRetry: 'The save was not confirmed. Reload the request before trying again.'
  },
  audit: { created: 'Created', updated: 'Updated', submitted: 'Submitted', manager_approve: 'Manager approval', hr_approve: 'Final approval', reject: 'Rejection', cancel: 'Cancellation', archive: 'Archive', restore: 'Restore', reopen: 'Return to preparation' },
  units: { hour: 'Hours', day: 'Days', half_day: 'Half-days', unknown: 'Unit not provided', hoursInline: 'hours', daysInline: 'days' },
};

export type HrAbsenceCopy = typeof fr | typeof en;

export function getHrAbsenceCopy(language: LanguageCode): HrAbsenceCopy {
  return language === 'EN' ? en : fr;
}

export function hrAbsenceDate(value:unknown,language:LanguageCode,withTime=false) {
  const date=typeof value==='string'?value:null;
  const format=withTime?formatP6DateTime:formatP6Date;
  return format(date,{locale:language==='EN'?'en':'fr',timeZone:'UTC',fallback:getHrAbsenceCopy(language).notProvided});
}

export function hrAbsenceAmount(value:unknown,language:LanguageCode) {
  return formatP6Number(p6MeasuredNumber(value),{locale:language==='EN'?'en':'fr',precision:2,fallback:getHrAbsenceCopy(language).notProvided});
}

export function selectedHrAbsence<Row extends {id:string}>(rows:readonly Row[],values:readonly string[]) {
  if(values.length!==1||!values[0])return null;
  const matches=rows.filter(row=>row.id===values[0]);
  return matches.length===1?matches[0]:null;
}

export function hrAbsenceText(value: unknown, language: LanguageCode) {
  return value === null || value === undefined || value === '' ? getHrAbsenceCopy(language).notProvided : String(value);
}

export function hrAbsenceStatusLabel(value: unknown, language: LanguageCode) {
  const key = typeof value === 'string' ? value : '';
  const labels = getHrAbsenceCopy(language).status as Readonly<Record<string, string>>;
  return labels[key] ?? hrAbsenceText(value, language);
}

export function hrAbsenceUnitLabel(value: unknown, language: LanguageCode) {
  const key = typeof value === 'string' ? value : '';
  const units = getHrAbsenceCopy(language).units as Readonly<Record<string, string>>;
  return units[key] ?? units.unknown;
}

export function hrAbsenceTypeLabel(value: unknown, language: LanguageCode) {
  if (value === null || value === undefined || value === '') return getHrAbsenceCopy(language).notProvided;
  const raw = String(value);
  const key = raw.trim().toLowerCase().replace(/[ _-]+/g, ' ');
  const labels = language === 'EN'
    ? { 'annual leave': 'Annual leave', 'paid leave': 'Paid leave', 'sick leave': 'Sick leave', training: 'Training', 'unpaid leave': 'Unpaid leave', 'exceptional leave': 'Exceptional leave', 'maternity leave': 'Maternity leave', 'paternity leave': 'Paternity leave', 'compensatory leave': 'Compensatory leave', recovery: 'Compensatory leave', other: 'Other', marriage: 'Marriage', birth: 'Birth', bereavement: 'Bereavement / family', rtt: 'RTT / JRTT' }
    : { 'annual leave': 'Congés payés', 'paid leave': 'Congés payés', 'sick leave': 'Maladie', training: 'Formation', 'unpaid leave': 'Sans solde', 'exceptional leave': 'Congé exceptionnel', 'maternity leave': 'Congé maternité', 'paternity leave': 'Congé paternité', 'compensatory leave': 'Récupération', recovery: 'Récupération', other: 'Autre', marriage: 'Mariage', birth: 'Naissance', bereavement: 'Décès / familial', rtt: 'RTT / JRTT' };
  return (labels as Readonly<Record<string, string>>)[key] ?? raw;
}

export function hrAbsenceDecisionError(message: string, language: LanguageCode) {
  if (language === 'EN') {
    if (message === 'RH_ABSENCE_CANCEL_AUTHORITY_REQUIRED') return 'Cancelling another resource’s request or an already approved request requires Resources approval authority.';
    if (/CONCURRENT/.test(message)) return 'The request changed. Reload it before continuing the decision.';
    if (/AUTHORITY|DENIED/.test(message)) return 'This decision requires an authorized independent authority.';
    if (/MANAGER_EVIDENCE/.test(message)) return 'Manager approval must be recorded before final approval.';
    if (/CANCEL_BEFORE/.test(message)) return 'Explicitly cancel the active request before archiving it.';
    return 'The decision was not confirmed. Check the step and required evidence, then try again.';
  }
  if (message === 'RH_ABSENCE_CANCEL_AUTHORITY_REQUIRED') return 'L’annulation d’une demande pour une autre ressource ou d’une demande déjà approuvée requiert l’autorisation d’approbation Ressources.';
  if (/CONCURRENT/.test(message)) return 'La demande a changé. Rechargez-la avant de reprendre la décision.';
  if (/AUTHORITY|DENIED/.test(message)) return 'Cette décision nécessite une autorité indépendante habilitée.';
  if (/MANAGER_EVIDENCE/.test(message)) return 'La validation manager doit être enregistrée avant l’approbation finale.';
  if (/CANCEL_BEFORE/.test(message)) return 'Annulez explicitement la demande active avant de l’archiver.';
  return 'La décision n’est pas confirmée. Vérifiez l’étape et les pièces nécessaires, puis réessayez.';
}

export function hrAbsenceSaveError(message: string, language: LanguageCode) {
  if (message === 'RH_ABSENCE_CROSS_YEAR_SPLIT_REQUIRED') return language === 'EN' ? 'Create one absence request for each calendar year.' : 'Créez une demande d’absence par année civile.';
  if (language === 'EN') {
    if (/CONCURRENT/.test(message)) return 'The request changed after it was opened. Reopen it before saving.';
    if (/CALENDAR|CONTRACT|PATTERN|DISTRIBUTION/.test(message)) return 'The required dated contract, calendar, or work pattern is missing or ambiguous. The amount cannot be assumed.';
    if (/DUPLICATE/.test(message)) return 'An identical request is already active. Open the existing request.';
    if (/DENIED/.test(message)) return 'Your permission or the resource scope does not allow this operation.';
    if (/DOCUMENT/.test(message)) return 'An authorized document reference is required for this absence type.';
    return 'The request was not saved. Check the dates, period, and references, then try again.';
  }
  if (/CONCURRENT/.test(message)) return 'La demande a changé depuis son ouverture. Rouvrez-la avant de sauvegarder.';
  if (/CALENDAR|CONTRACT|PATTERN|DISTRIBUTION/.test(message)) return 'Le contrat daté, le calendrier ou la répartition horaire nécessaires ne sont pas renseignés ou sont ambigus. La quantité ne peut pas être supposée.';
  if (/DUPLICATE/.test(message)) return 'Une demande identique est déjà active. Ouvrez la demande existante.';
  if (/DENIED/.test(message)) return 'Votre autorisation ou le périmètre de la ressource ne permet pas cette opération.';
  if (/DOCUMENT/.test(message)) return 'Une référence de document autorisé est requise pour ce type d’absence.';
  return 'La demande n’a pas été enregistrée. Vérifiez les dates, la période et les références, puis réessayez.';
}
