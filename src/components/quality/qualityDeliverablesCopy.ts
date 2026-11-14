import type {PageHelpContent} from '../ui/PageHelp';
import type {QualityWorkflowKey} from '../../lib/projects/qualityNavigation';
import {projectStatusSemantic} from '../../lib/projects/projectSemantics.ts';

const fr={
 title:'Livrables',description:'Suivez les engagements, leur acceptation, leur ponctualité et leur conformité du premier coup.',
 create:'Créer un livrable',loading:'Chargement des livrables…',unavailable:'Données des livrables indisponibles',
 readError:'Le registre n’a pas pu être relu dans cette organisation. Réessayez pour vérifier le périmètre courant.',retry:'Réessayer',
 archiveError:'Archivage non confirmé. Rechargez le registre pour vérifier le statut et vos autorisations.',
 scope:'Périmètre Qualité',project:'Projet',allProjects:'Tous les projets',status:'Statut',allStatuses:'Tous les statuts',view:'Vue Qualité',
 views:{summary:'Synthèse',requirements:'Exigences',pilotage:'Registre',analyses:'Analyse par projet',matrix:'Matrice 4×4',actions:'Actions liées',charts:'Graphiques',alerts:'Alertes'} satisfies Record<QualityWorkflowKey,string>,
 items:'Éléments suivis',itemDetails:'Registres canoniques du périmètre',completed:'Production terminée',completedDetails:'Statuts constatés, pas une conformité industrielle présumée',
 overdue:'Échéances dépassées',critical:'Critiques',open:'Ouverts',unowned:'Responsables manquants',
 reference:'N° livrable',projectCode:'N° projet',projectName:'Intitulé projet',name:'Livrable',owner:'Responsable',unassigned:'Non affecté',ownerUnavailable:'Responsable lié indisponible',metricUnavailable:'Indisponible',
 planned:'Date planifiée',forecast:'Date replanifiée',actual:'Date réelle',accepted:'Date de décision client',ftrDate:'Date du premier passage conforme',
 firstPass:'Qualité au premier passage',pass:'Bon du premier coup',rework:'Reprise nécessaire',notAssessed:'Non évaluée',missing:'Non renseigné',unknown:'Valeur historique à requalifier',noProject:'Dossier transverse',
 empty:'Aucun livrable dans le périmètre courant',openRegister:'Ouvrir le registre',openProject:'Ouvrir le registre du projet',byProject:'Analyse du périmètre par projet',
 scopeDeliveries:'Livrables du périmètre',recordedDelivery:'Transmissions constatées',clientAcceptances:'Acceptations client enregistrées',clientRefusals:'Refus client enregistrés',
 overdueActions:'Actions du périmètre en retard',summaryNote:'Chaque contrôle reste distinct : une action terminée ne valide ni l’efficacité, ni l’exigence, ni l’acceptation client.',
 chartLoading:'Chargement des sources de mesure des livrables…',chartEmpty:'Aucune période de mesure disponible',
 charts:{planned:['Livrables prévus et livrés','Prévus','Livrés','Prévus au mois courant du planning ; livrés au mois réel, à la date de mesure UTC.'],
  otd:['OTD — livrés sur la période','OTD','','Livrés à temps / livrés dans le mois. Échéance de la dernière baseline validée applicable avant la livraison.'],
  oqd:['OQD — bons du premier coup','OQD','','Conformes au premier passage / livrés dans le mois. La décision client et le premier passage sont deux sources distinctes.'],
  delay:['DoD — profondeur du retard','DoD','','Jours ouvrés de retard selon la baseline applicable et le calendrier canonique du projet. Une donnée manquante rend la mesure indisponible.']},
 days:'j',alertTitle:'Alertes — Livrables',alertDescription:'Contrôlez les échéances, les blocages et les responsables manquants dans le périmètre.',
 alertSource:'Registre des livrables du périmètre',noAlerts:'Aucune alerte de livraison dans le périmètre courant',
 alertRecommendations:{critical:'Ouvrez les livrables bloqués et définissez un plan de reprise avec le responsable.',
  overdue:'Revoyez les échéances, confirmez le reste à faire et informez les parties prenantes.',
  unowned:'Désignez un responsable dans la fiche du livrable.'},
} as const;
type Translations<T>={readonly [K in keyof T]:T[K] extends string?string:Translations<T[K]>};
const en:Translations<typeof fr>={
 title:'Deliverables',description:'Track commitments, client acceptance, on-time delivery and first-pass quality.',
 create:'Create a deliverable',loading:'Loading deliverables…',unavailable:'Deliverable data unavailable',
 readError:'The register could not be read in this organization. Retry to check the current scope.',retry:'Retry',
 archiveError:'Could not confirm the archive. Reload the register to check its status and your permissions.',
 scope:'Quality scope',project:'Project',allProjects:'All projects',status:'Status',allStatuses:'All statuses',view:'Quality view',
 views:{summary:'Summary',requirements:'Requirements',pilotage:'Register',analyses:'Project analysis',matrix:'4×4 matrix',actions:'Linked actions',charts:'Charts',alerts:'Alerts'},
 items:'Records in scope',itemDetails:'Canonical records in the current scope',completed:'Production complete',completedDetails:'Recorded production statuses. Quality compliance requires separate evidence.',
 overdue:'Overdue deadlines',critical:'Critical',open:'Open',unowned:'Missing owners',
 reference:'Deliverable no.',projectCode:'Project no.',projectName:'Project name',name:'Deliverable',owner:'Owner',unassigned:'Unassigned',ownerUnavailable:'Linked owner unavailable',metricUnavailable:'Unavailable',
 planned:'Planned date',forecast:'Rescheduled date',actual:'Actual delivery date',accepted:'Client decision date',ftrDate:'First-pass assessment date',
 firstPass:'First-pass quality',pass:'Passed on the first attempt',rework:'Rework required',notAssessed:'Not assessed',missing:'Not provided',unknown:'Legacy status to review',noProject:'Cross-project record',
 empty:'No deliverables in the current scope',openRegister:'Open the register',openProject:'Open the project register',byProject:'Scope analysis by project',
 scopeDeliveries:'Deliverables in scope',recordedDelivery:'Recorded deliveries',clientAcceptances:'Recorded client acceptances',clientRefusals:'Recorded client refusals',
 overdueActions:'Overdue actions in scope',summaryNote:'Each check is separate. Completing an action does not establish effectiveness, compliance with a requirement or client acceptance.',
 chartLoading:'Loading deliverable measurement sources…',chartEmpty:'No measurement period available',
 charts:{planned:['Planned and delivered','Planned','Delivered','Planned records use the scheduled month. Actual deliveries use the recorded delivery month as of the UTC measurement date.'],
  otd:['OTD — on-time delivery','OTD','','On-time deliveries divided by deliveries in the month. Uses the last approved baseline that applied before delivery.'],
  oqd:['OQD — first-pass quality','OQD','','First-pass conforming deliveries divided by deliveries in the month. Client acceptance and first-pass checks come from separate sources.'],
  delay:['DoD — depth of delay','DoD','','Working days late, using the applicable baseline and the canonical project calendar. Missing inputs make the measure unavailable.']},
 days:'d',alertTitle:'Alerts — Deliverables',alertDescription:'Review deadlines, blocked deliveries and missing owners in the current scope.',
 alertSource:'Deliverables in the scoped register',noAlerts:'No delivery alerts in the current scope',
 alertRecommendations:{critical:'Open the blocked deliverables and agree a recovery plan with the owner.',
  overdue:'Review deadlines, confirm the remaining work and update stakeholders.',
  unowned:'Assign an owner from the deliverable record.'},
};
export function qualityDeliverablesCopy(english=false){return english?en:fr;}
export type QualityDeliverablesCopy=ReturnType<typeof qualityDeliverablesCopy>;

export const deliverableFormEn={
 edit:'Edit deliverable',scope:'The record keeps its project and reference. Changes are saved without revising the approved baseline.',
 links:'WBS and milestone links',task:'Source WBS task',milestone:'Linked milestone',noMilestone:'No linked milestone',
 linkScope:'Select existing references from this project.',referenceLocked:'References are assigned once and cannot be edited.',
 historicalQuality:'Legacy quality status',historicalLabel:'Historical value',qualityLocked:'Historical status. Check the current internal approval in delivery controls.',
 workflowLocked:'Use delivery controls to record approval, delivery and the client decision with their evidence.',
 ownersUnavailable:'Owner references unavailable.',linksUnavailable:'WBS and milestone references unavailable.',historicalOwner:'Historical owner',
 fields:{code:'Reference',name:'Deliverable',description:'Description',owner_name:'Owner',status:'Status',deliverable_type:'Deliverable type',quality_status:'Legacy quality status',
  planned_date:'Planned date',replanned_date:'Rescheduled date',actual_delivery_date:'Actual delivery date',accepted_date:'Client decision date',
  acceptance_criteria:'Acceptance criteria',acceptance_decision:'Client decision',acceptance_comment:'Decision comments',approver_name:'Decision maker',evidence_url:'Evidence reference',rejection_reason:'Reason for refusal'},
 sections:{identity:'Identification',qualification:'Status and qualification',responsibility:'Responsibilities',planning:'Planning and workload',evaluation:'Assessment and treatment',
  acceptance:'Controls and acceptance',links:'Links and dependencies',business:'Business information',evidence:'Evidence and comments'},
 types:{document:'Document',report:'Report',software:'Software',hardware:'Hardware',service:'Service',other:'Other'},
} as const;

const statusesEn:Record<string,string>={
 delivered:'Delivered',accepted:'Accepted',late:'Late',mitigating:'In treatment',draft:'Draft',planned:'Planned',
 open:'Open',todo:'Open',active:'Active',actif:'Active',in_progress:'In progress',pending:'Pending',review:'Under review',
 on_hold:'On hold',completed:'Completed',done:'Completed',closed:'Closed',approved:'Approved',validated:'Approved',
 blocked:'Blocked',archived:'Archived',inactive:'Inactive',unknown:'Unknown',unassessed:'Not assessed',
 cancelled:'Cancelled',rejected:'Rejected',at_risk:'At risk',obsolete:'Obsolete',sent_to_client:'Delivered to the client',
};
export function qualityDeliverableStatusKey(value:unknown){
 const key=typeof value==='string'?value.trim().toLowerCase().replaceAll(' ','_'):'';
 return key==='_unspecified'?'':key;
}
export function qualityDeliverableStatusLabel(value:unknown,english=false){
 const key=qualityDeliverableStatusKey(value);
 if(!english)return projectStatusSemantic(key).label;
 if(!key)return en.missing;
 return Object.hasOwn(statusesEn,key)?statusesEn[key]:en.unknown;
}
export function qualityDeliverableStatusMatches(value:unknown,filter:string){
 if(!filter)return true;
 const key=qualityDeliverableStatusKey(value);
 return (key||'_unspecified')===filter||qualityDeliverableStatusLabel(key)===filter||qualityDeliverableStatusLabel(key,true)===filter;
}
const helpFr:PageHelpContent={
 objective:'Suivre les engagements, la preuve de remise et les décisions client sur les livrables du périmètre.',
 audience:['Équipes Projet et Qualité autorisées.'],whenToUse:['Avant la remise et lors des revues de projet ou de qualité.'],
 requiredInputs:['Projet et tâche WBS, libellé, date planifiée et critères d’acceptation.'],
 whyItMatters:'Production, transmission, contrôle interne et décision client sont des étapes distinctes.',
 howToRead:['Le registre et ses cartes partagent le même périmètre. Utilisez les filtres Projet, Statut et Recherche, puis ouvrez la fiche exacte.',
  'La synthèse distingue les remises constatées, les acceptations datées et les refus. Le statut de production ne confirme pas la conformité.'],
 howToFill:['Créez un livrable avec une tâche source, une date et des critères. Les références de tâche, jalon et responsable doivent être accessibles.',
  'Dans les contrôles du livrable, configurez la politique, complétez les revues, constatez la transmission puis enregistrez la décision reçue avec sa preuve.'],
 howToAnalyze:['OTD : livraisons ponctuelles / livraisons de la période. OQD : livraisons conformes au premier passage / livraisons de la période.',
  'DoD : retard en jours ouvrés, calculé sur le calendrier et la baseline approuvés applicables. Les mesures incomplètes restent indisponibles.',
  'L’analyse par projet et les alertes suivent les filtres. Les exports utilisent les droits en vigueur.'],
 recommendedActions:['Vérifiez la référence de preuve, le décideur et les réserves avant de conclure. Relancez la lecture si une source est indisponible.',
  'Vérifiez les échéances, les livrables bloqués et les responsables manquants dans Alertes.'],
 commonMistakes:['Déduire une décision client de la date de remise ou modifier une décision historisée dans le formulaire général.'],
 practicalExample:'Ouvrez un livrable enregistré comme livré. Vérifiez sa date, ses critères et ses contrôles, puis consultez la décision client et sa preuve.',
};
const helpEn:PageHelpContent={
 objective:'Track commitments, evidence of delivery and client decisions for the deliverables in scope.',
 audience:['Authorised Project and Quality teams.'],whenToUse:['Before delivery and during project or quality reviews.'],
 requiredInputs:['Project and WBS task, title, planned date and acceptance criteria.'],
 whyItMatters:'Production, delivery, internal approval and client decision are separate stages.',
 howToRead:['The register and cards share the same scope. Filter by project, status or search, then open the exact record.',
  'Summary distinguishes recorded deliveries, dated acceptances and refusals. Production status alone does not establish conformity.'],
 howToFill:['Create a deliverable with a source task, a date and criteria. Task, milestone and owner references must be accessible.',
  'In delivery controls, configure the policy, complete reviews, record delivery, then record the decision received with evidence.'],
 howToAnalyze:['OTD is on-time deliveries divided by all deliveries in the period. OQD is first-pass conforming deliverables divided by all deliveries in the period.',
  'DoD uses the applicable approved baseline and working calendar. Missing inputs make a measure unavailable.',
  'Project analysis and alerts use the current filters. Exports require the applicable permission.'],
 recommendedActions:['Check the evidence reference, decision maker and reservations before drawing a conclusion. Retry if a source is unavailable.',
  'Use Alerts to review deadlines, blocked deliverables and missing owners.'],
 commonMistakes:['Inferring a client decision from a delivery date or editing an audited decision through the general form.'],
 practicalExample:'Open a delivered record. Check its date, criteria and controls, then read the client decision and evidence.',
};
export function qualityDeliverablesHelp(english=false){return english?helpEn:helpFr;}
