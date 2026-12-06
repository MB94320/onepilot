import {operationalStatusEntry} from '../business/taxonomies.ts';
import type {PageHelpContent} from '@/components/ui/PageHelp';

const fr = {
  title:"Besoins de staffing", description:"Fonction, période, volume et compétences nécessaires pour couvrir chaque besoin.",
  create:"Nouveau besoin", register:"Registre des besoins", write:"L’autorisation d’écriture Ressources est requise.",
  loading:"Chargement des références de staffing.", unavailable:"Les besoins ou leurs références sont indisponibles. Ajustez le périmètre ou réessayez.",
  canonicalUnavailable:"Les exigences canoniques sont indisponibles. Le besoin reste consultable.",
  requirementsCoverage:"Couverture des compétences requises", openRequirementSkill:"Voir les critères de la compétence",
  skillScope:"Besoin lié à la compétence", clearSkillScope:"Retirer le filtre compétence", skillScopeUnavailable:"Compétence indisponible", skillScopeUnavailableDetail:"La compétence demandée n’est pas accessible dans le catalogue canonique actif.", noSkillNeeds:"Aucun besoin accessible ne référence cette compétence canonique.",
  skillScopeIncomplete:"Besoins liés indisponibles", skillScopeIncompleteDetail:"Les liens canoniques ne sont pas disponibles. Le nombre de besoins liés ne peut pas être établi.", openSkill:"Revenir à la fiche compétence", returnProjectSkill:"Revenir à la compétence du projet",
  skillReturnUnavailable:"Retour à la compétence indisponible", skillReturnUnavailableDetail:"Le périmètre d’origine n’a pas pu être confirmé. Vous pouvez conserver ou retirer le filtre actuel.",
  recordUnavailable:"Besoin de staffing indisponible", recordUnavailableDetail:"La fiche demandée est indisponible dans le périmètre actuel.", back:"Revenir au registre",
  name:"Besoin", project:"Projet", projectUnavailable:"Projet non accessible", role:"Fonction requise", missing:"Non renseignée",
  from:"Début", to:"Fin", hours:"Demandé (h)", status:"Statut", priority:"Priorité", requirements:"Exigences",
  historical:"Référence historique", level:"Niveau requis", emptyRequirements:"Aucune exigence renseignée", unknown:"Non renseigné",
  skillUnavailable:"Compétence liée non accessible", unclassified:"Non classé", needProject:"Renseignez le nom du besoin et le projet.",
  invalidPeriod:"Renseignez une période valide.", invalidHours:"Renseignez un volume horaire positif ou égal à zéro.",
  missingReason:"Renseignez le motif de la décision.", missingLevel:"Choisissez un niveau N0 à N4 pour chaque compétence retenue.",
  uncertain:"Sauvegarde non confirmée. Vérifiez le résultat avant toute nouvelle écriture.",
  receiptPending:"Le besoin a été enregistré. Sa relecture dans le registre n’a pas encore abouti.",verifySave:"Vérifier l’enregistrement",openSaved:"Ouvrir le besoin enregistré",
  rejected:"Enregistrement refusé. Vérifiez les champs et vos autorisations.",
  conflict:"Ce besoin a changé depuis son ouverture. Rechargez-le avant de réessayer.",
  skills:"Compétences requises", selected:"Exigences retenues", catalogue:"Catalogue", chapter:"Chapitre", subchapter:"Sous-chapitre",
  allChapters:"Tous les chapitres", allSubchapters:"Tous les sous-chapitres", noSelected:"Ouvrez le catalogue pour sélectionner une compétence requise.",
  noSkills:"Aucune compétence canonique active accessible.", canonicalSkill:"Compétence canonique", choose:"Sélectionner", explicitLevel:"Choisissez un niveau explicite.",
  retain:"Retenir", notSelected:"Non retenue", selectedRequirement:"Exigence retenue", yes:"Oui", no:"Non", code:"Code",
  legacyRequirements:"Les références historiques restent visibles. La couverture repose sur les exigences canoniques.",
  detail:"Détail du besoin", edit:"Modifier le besoin", formDescription:"Projet, période, charge demandée et compétences requises.",
  save:"Enregistrer le besoin", saved:"Besoin enregistré.", unchanged:"Aucune modification à enregistrer.", openAssignments:"Voir les affectations de ce besoin", openCandidates:"Comparer les candidats de ce besoin",
  needStatus:"Statut du besoin", formHours:"Charge demandée sur la période (h)", detailDescription:"Description", reason:"Motif / décision",
  statuses:{draft:"Brouillon",open:"Ouvert",partially_staffed:"Partiellement couvert",staffed:"Couvert",closed:"Clos",cancelled:"Annulé"},
  priorities:{low:"Basse",normal:"Normale",high:"Haute",critical:"Critique"},
};
const en:typeof fr = {
  title:"Staffing needs", description:"Role, period, hours and skills required for each staffing need.",
  create:"New staffing need", register:"Staffing need register", write:"The Resources write permission is required.",
  loading:"Loading staffing references.", unavailable:"Could not load the needs or their references. Adjust the scope or try again.",
  canonicalUnavailable:"Canonical requirements are unavailable. The need can still be viewed.",
  requirementsCoverage:"Required skills coverage", openRequirementSkill:"View skill criteria",
  skillScope:"Need linked to skill", clearSkillScope:"Clear skill filter", skillScopeUnavailable:"Skill unavailable", skillScopeUnavailableDetail:"The requested skill is absent from the accessible active canonical catalogue.", noSkillNeeds:"No accessible staffing need references this canonical skill.",
  skillScopeIncomplete:"Linked staffing needs unavailable", skillScopeIncompleteDetail:"The canonical links are unavailable. The number of linked staffing needs cannot be determined.", openSkill:"Back to skill details", returnProjectSkill:"Back to project skill",
  skillReturnUnavailable:"Return to skill unavailable", skillReturnUnavailableDetail:"The original scope could not be confirmed. You can keep or clear the current filter.",
  recordUnavailable:"Staffing need unavailable", recordUnavailableDetail:"The requested record is unavailable in the current scope.", back:"Back to the register",
  name:"Staffing need", project:"Project", projectUnavailable:"Project unavailable", role:"Required role", missing:"Not provided",
  from:"Start", to:"End", hours:"Requested (h)", status:"Status", priority:"Priority", requirements:"Requirements",
  historical:"Historical reference", level:"Required level", emptyRequirements:"No requirements recorded", unknown:"Not provided",
  skillUnavailable:"Linked skill unavailable", unclassified:"Unclassified", needProject:"Enter the staffing need name and select a project.",
  invalidPeriod:"Enter valid dates.", invalidHours:"Enter non-negative hours.",
  missingReason:"Enter the reason for the decision.", missingLevel:"Select a level from N0 to N4 for every selected skill.",
  uncertain:"Could not confirm the save. Verify the result before making another change.",
  receiptPending:"The staffing need was saved. The register could not reload it yet.",verifySave:"Verify the save",openSaved:"Open the saved staffing need",
  rejected:"The save was rejected. Check the fields and your permissions.",
  conflict:"This need changed after it was opened. Refresh it before retrying.",
  skills:"Required skills", selected:"Selected requirements", catalogue:"Catalogue", chapter:"Chapter", subchapter:"Subchapter",
  allChapters:"All chapters", allSubchapters:"All subchapters", noSelected:"Open the catalogue to select a required skill.",
  noSkills:"No accessible active canonical skills.", canonicalSkill:"Canonical skill", choose:"Select", explicitLevel:"Select an explicit level.",
  retain:"Select", notSelected:"Not selected", selectedRequirement:"Selected requirement", yes:"Yes", no:"No", code:"Code",
  legacyRequirements:"Historical references remain visible. Coverage is based on canonical requirements.",
  detail:"Staffing need details", edit:"Edit staffing need", formDescription:"Project, dates, requested hours and required skills.",
  save:"Save staffing need", saved:"Staffing need saved.", unchanged:"No changes to save.", openAssignments:"View assignments for this need", openCandidates:"Compare candidates for this need",
  needStatus:"Need status", formHours:"Hours requested for the period", detailDescription:"Description", reason:"Reason / decision",
  statuses:{draft:"Draft",open:"Open",partially_staffed:"Partially staffed",staffed:"Staffed",closed:"Closed",cancelled:"Cancelled"},
  priorities:{low:"Low",normal:"Normal",high:"High",critical:"Critical"},
};
export const staffingNeedCopy=(language:string)=>language==='EN'?en:fr;

const helpFr:PageHelpContent={
 objective:'Relier les besoins projet, les affectations et la capacité réelle des ressources.',
 audience:['Équipes Ressources et responsables de projet autorisés.'],
 whenToUse:['Avant une affectation et lors d’un arbitrage de charge.'],
 requiredInputs:['Projet, ressource, fonction, dates, heures et motif. Les compétences requises utilisent les niveaux N0 à N4.'],
 whyItMatters:'La disponibilité dépend des contrats, rythmes de travail, calendriers, absences approuvées et engagements de la ressource.',
 howToRead:['Le périmètre filtre par projet, ressource, statut, site et période. Les valeurs absentes restent inconnues.','Le plan distingue les tâches planifiées, les heures affectées et le temps approuvé. La couverture d’un besoin compare les heures affectées aux heures demandées.'],
 howToFill:['Ouvrez un besoin puis ses affectations. Pour créer une affectation, choisissez la ressource et la fonction, vérifiez les dates préremplies, saisissez les heures, l’allocation et le motif.','Après confirmation, la fiche permet de consulter la capacité sur les dates de l’affectation. Le lien de retour rouvre la même fiche.'],
 recommendedActions:['Comparez la disponibilité avec tous les engagements de la personne sur les mêmes dates. La validation et les exports nécessitent les droits correspondants.'],
 commonMistakes:['Additionner des ETP calculés sur des périodes différentes ou traiter un temps manquant comme zéro.'],
 practicalExample:'Pour un besoin du 3 au 15 novembre, ouvrez l’affectation et consultez la capacité de cette personne sur les mêmes dates.',
};
const helpEn:PageHelpContent={
 objective:'Connect project needs, assignments and actual resource capacity.',
 audience:['Authorised Resources teams and project leads.'],
 whenToUse:['Before creating an assignment and when resolving workload conflicts.'],
 requiredInputs:['Project, resource, role, dates, hours and reason. Required skills use levels N0 to N4.'],
 whyItMatters:'Availability depends on contracts, work schedules, calendars, approved absence and the resource’s commitments.',
 howToRead:['Filter by project, resource, status, site and dates. Missing measurements remain unknown.','The workload plan distinguishes scheduled tasks, assigned hours and approved time. Need coverage compares assigned with requested hours.'],
 howToFill:['Open a need and its assignments. To create an assignment, select a resource and role, check the prefilled dates and enter hours, allocation and a reason.','After confirmation, open capacity for the assignment period. The return link reopens the same details.'],
 recommendedActions:['Compare availability with all commitments for the person over the same dates. Validation and exports require their respective permissions.'],
 commonMistakes:['Adding FTE values from different periods or treating missing time as zero.'],
 practicalExample:'For a need from 3 to 15 November, open the assignment and check the person’s capacity over those dates.',
};
export const staffingWorkflowHelp=(language:string)=>language==='EN'?helpEn:helpFr;

const workloadFr={
  capacity:'Capacité nette', assigned:'Charge affectée', comparableAssigned:'Charge affectée comparable',
  actual:'Réel approuvé recensé', demand:'Reste à staffer projets', coverage:'Couverture des besoins projets',
  occupation:'Occupation', overload:'Surcharge', actualVariance:'Écart affecté/réel', notApplicable:'Non applicable',
  missingAbsences:'Source des absences indisponible.', emptyPeople:'Aucune ressource dans le périmètre.',
  resourcePeriods:(known:number,total:number)=>`${known<total?'Partiel · ':''}${known}/${total} couples ressource × période calculables.`,
  projected:'Projets filtrés.', allCommitments:'Tous les engagements des ressources filtrées.',
  unavailableScope:'Total du périmètre indisponible.',
  comparableHours:(hours:string,known:number,total:number)=>`${hours} comparables dans le graphique · ${known}/${total} couples ressource × période.`,
  invalidApprovedTime:'Une durée approuvée est incohérente. Le total ne peut pas être calculé.',
  reportedPeople:(known:number,total:number)=>`${known}/${total} ressources avec temps approuvé dans l’horizon. Ce total recense les heures visibles.`,
  remainingProjects:(known:number,total:number)=>`${known}/${total} projets avec reste connu sur les périodes complètes des besoins ouverts.`,
  coveredProjects:(known:number,total:number)=>`${known}/${total} projets avec demande positive et heures affectées connues sur les périodes complètes des besoins.`,
  comparedActual:(known:number,total:number)=>`${known}/${total} couples ressource × période avec charge affectée et réel connus, jusqu’à aujourd’hui.`,
  capacityFormula:'Somme des heures contractuelles après exceptions du calendrier et absences approuvées, limitée aux couples ressource × période calculables.',
  assignedFormula:'Heures des affectations planifiées, confirmées ou actives, pondérées par l’horaire applicable sur la période.',
  actualProjectFormula:'Somme du temps approuvé sur les projets filtrés.',
  actualAllFormula:'Somme du temps approuvé, activités hors projet incluses. Une saisie absente reste inconnue.',
  demandFormula:'Heures demandées par les besoins projet moins heures affectées.',
  coverageFormula:'Heures affectées divisées par les heures demandées.',
  occupationFormula:'Charge affectée divisée par la capacité nette.',
  overloadFormula:'Somme des surcharges individuelles. Pour chaque période, retenir uniquement la charge affectée qui dépasse la capacité nette.',
  varianceFormula:'Somme de l’affecté moins le temps approuvé sur les mêmes ressources et périodes écoulées. Un temps absent reste inconnu.',
  history:'Événements de Staffing accessibles dans l’organisation.',
  chartTitle:'Capacité, charges et disponibilité',
};
const workloadEn:typeof workloadFr={
  capacity:'Net capacity', assigned:'Assigned workload', comparableAssigned:'Comparable assigned workload',
  actual:'Recorded approved time', demand:'Remaining project staffing', coverage:'Project demand coverage',
  occupation:'Utilization', overload:'Overload', actualVariance:'Assigned versus actual variance', notApplicable:'Not applicable',
  missingAbsences:'Absence data unavailable.', emptyPeople:'No resources in scope.',
  resourcePeriods:(known,total)=>`${known<total?'Partial · ':''}${known}/${total} resource-period pairs can be calculated.`,
  projected:'Filtered projects.', allCommitments:'All commitments for the filtered resources.',
  unavailableScope:'The full scope total is unavailable.',
  comparableHours:(hours,known,total)=>`${hours} comparable in the chart · ${known}/${total} resource-period pairs.`,
  invalidApprovedTime:'An approved duration is invalid. The total cannot be calculated.',
  reportedPeople:(known,total)=>`${known}/${total} resources have approved time in the period. This total counts the visible hours.`,
  remainingProjects:(known,total)=>`${known}/${total} projects have a known remainder for the full periods of their open needs.`,
  coveredProjects:(known,total)=>`${known}/${total} projects have positive demand and known assigned hours for the full need periods.`,
  comparedActual:(known,total)=>`${known}/${total} resource-period pairs have known assigned hours and actuals through today.`,
  capacityFormula:'Sum of contracted hours after calendar exceptions and approved absences, limited to measurable resource-period pairs.',
  assignedFormula:'Hours from planned, confirmed or active assignments, weighted by the work schedule for the period.',
  actualProjectFormula:'Sum of approved time on the filtered projects.',
  actualAllFormula:'Sum of approved time, including activities outside projects. Unrecorded time remains unknown.',
  demandFormula:'Hours requested by project needs minus assigned hours.',
  coverageFormula:'Assigned hours divided by requested hours.',
  occupationFormula:'Assigned workload divided by net capacity.',
  overloadFormula:'Sum of individual overloads. For each period, count only the assigned hours above net capacity.',
  varianceFormula:'Assigned hours minus approved time for the same resources and elapsed periods. Unrecorded time remains unknown.',
  history:'Staffing events accessible in the organisation.',
  chartTitle:'Capacity, workload and availability',
};
export const staffingWorkloadCopy=(language:string)=>language==='EN'?workloadEn:workloadFr;

const coverageFr = {
  sources:'Couverture des sources Staffing',
  missingAbsences:'Les absences applicables sont indisponibles. La capacité nette et les écarts associés restent non calculables.',
  historicalTime:'Les temps approuvés restent consultables par ressource. Leur rattachement aux projets est indisponible.',
  historicalSkills:'Les données de compétences disponibles ne permettent pas de vérifier la couverture des besoins. Les taux de correspondance restent non calculables.',
  partialComparison:'Comparaison partielle',
  comparison:(coverage:string)=>`${coverage} ressources calculables selon la période. Les trois unités comparent les mêmes populations. Consultez les références manquantes et les totaux complets dans « Couverture du plan et du réel ».`,
};
const coverageEn:typeof coverageFr = {
  sources:'Staffing source coverage',
  missingAbsences:'Applicable absence data is unavailable. Net capacity and related variances cannot be calculated.',
  historicalTime:'Approved time remains available by resource. Links to projects are unavailable.',
  historicalSkills:'The available skill data cannot verify coverage of staffing needs. Match rates remain unavailable.',
  partialComparison:'Partial comparison',
  comparison:(coverage:string)=>`${coverage} resources could be measured, depending on the period. All three units compare the same resource groups. See missing references and full totals in Plan and actual coverage.`,
};
export const staffingCoverageCopy=(language:string)=>language==='EN'?coverageEn:coverageFr;

const consolidatedSpecialStatuses = {
  preboarding: {fr:'Pré-intégration', en:'Preboarding', tone:'info'},
  probation: {fr:'Période d’essai', en:'Probation', tone:'warning'},
  notice_period: {fr:'Préavis', en:'Notice period', tone:'warning'},
  departed: {fr:'Sorti', en:'Departed', tone:'neutral'},
  matching: {fr:'Correspondance de compétences', en:'Skill match', tone:'neutral'},
} as const;

const consolidatedEnglishStatuses: Readonly<Record<string,string>> = {
  draft:'Draft', planned:'Planned', open:'Open', todo:'Open', active:'Active', actif:'Active',
  in_progress:'In progress', pending:'Pending', review:'In review', on_hold:'On hold',
  completed:'Completed', done:'Completed', closed:'Closed', delivered:'Delivered', accepted:'Accepted',
  approved:'Approved', validated:'Validated', blocked:'Blocked', late:'Late', cancelled:'Cancelled',
  suspended:'Suspended', inactive:'Inactive', archived:'Archived', mitigating:'Being addressed',
};

export function staffingConsolidatedStatus(value:string,english:boolean){
  const code=value.trim().toLowerCase();
  if(Object.hasOwn(consolidatedSpecialStatuses,code)){
    const status=consolidatedSpecialStatuses[code as keyof typeof consolidatedSpecialStatuses];
    return {label:english?status.en:status.fr,tone:status.tone};
  }
  const canonical=operationalStatusEntry(code);
  return {label:english
    ? (Object.hasOwn(consolidatedEnglishStatuses,code)?consolidatedEnglishStatuses[code]
      : code?'Historical status to review':'Not provided')
    : canonical.label,tone:canonical.tone};
}

const scopeFr={
  client:'Client à analyser',project:'Projet à analyser',resource:'Ressource à analyser',status:'Statut projet',
  site:'Site à analyser',department:'Service à analyser',horizon:'Horizon d’analyse',scale:'Granularité',
  capacitySource:'Source de capacité sur la période',allClients:'Tous les clients',allProjects:'Tous les projets',
  allResources:'Toutes les ressources',allStatuses:'Tous les statuts',allSites:'Tous les sites',allDepartments:'Tous les services',
  weeks4:'4 semaines',weeks8:'8 semaines',weeks12:'12 semaines',weeks26:'26 semaines',months12:'12 mois',
  day:'Vue jour',week:'Vue semaine',month:'Vue mois',quarter:'Vue trimestre',year:'Vue année',
  allCapacity:'Toutes les sources de capacité',knownCapacity:'Capacité calculable sur la période',
  unknownCapacity:'Capacité non calculable sur la période',
  calendarOverridesHorizon:'Le calendrier sélectionné dans le graphique remplace cet horizon glissant.',
};
const scopeEn:typeof scopeFr={
  client:'Client to analyse',project:'Project to analyse',resource:'Resource to analyse',status:'Project status',
  site:'Site to analyse',department:'Department to analyse',horizon:'Analysis horizon',scale:'Time scale',
  capacitySource:'Capacity source for the period',allClients:'All clients',allProjects:'All projects',
  allResources:'All resources',allStatuses:'All statuses',allSites:'All sites',allDepartments:'All departments',
  weeks4:'4 weeks',weeks8:'8 weeks',weeks12:'12 weeks',weeks26:'26 weeks',months12:'12 months',
  day:'Daily view',week:'Weekly view',month:'Monthly view',quarter:'Quarterly view',year:'Yearly view',
  allCapacity:'All capacity sources',knownCapacity:'Capacity can be calculated for the period',
  unknownCapacity:'Capacity cannot be calculated for the period',
  calendarOverridesHorizon:'The period selected in the chart overrides this rolling horizon.',
};
export const staffingScopeCopy=(language:string)=>language==='EN'?scopeEn:scopeFr;

const secondaryFr={
  projectTable:'Projets et couverture staffing',code:'Référence',project:'Projet',status:'Statut',
  assignedResources:'Ressources affectées',noResources:'Aucune ressource affectée',needs:'Besoins',
  requested:'Demandé (h)',assigned:'Affecté (h)',remaining:'Reste à staffer (h)',coverage:'Couverture',
  projectLegend:'Les besoins et les engagements sont lus sur leurs périodes complètes. La couverture s’applique aux projets dont la demande est positive.',
  notApplicable:'Non applicable',notCalculable:'Non calculable',
  skillsTable:'Compétences et coûts de référence',resource:'Ressource',employeeNumber:'Matricule',need:'Besoin',
  job:'Fonction / métier',department:'Service',validatedSkills:'Compétences validées',missingRequirements:'Exigences non renseignées',
  skillCoverage:'Couverture compétences',needHours:'Volume du besoin (h)',hourCost:'Coût horaire chargé',dayCost:'Coût journalier chargé',
  skillsLegend:'Coûts issus du module Ressources. Vérifiez la disponibilité et les incompatibilités de chaque candidat sur la période du besoin.',
};
const secondaryEn:typeof secondaryFr={
  projectTable:'Projects and staffing coverage',code:'Reference',project:'Project',status:'Status',
  assignedResources:'Assigned resources',noResources:'No resource assigned',needs:'Needs',
  requested:'Requested (h)',assigned:'Assigned (h)',remaining:'Remaining staffing (h)',coverage:'Coverage',
  projectLegend:'Needs and commitments cover their full periods. Coverage applies to projects with positive staffing demand.',
  notApplicable:'Not applicable',notCalculable:'Not calculable',
  skillsTable:'Skills and reference costs',resource:'Resource',employeeNumber:'Employee number',need:'Staffing need',
  job:'Job / function',department:'Department',validatedSkills:'Validated skills',missingRequirements:'Requirements not provided',
  skillCoverage:'Skill coverage',needHours:'Required workload (h)',hourCost:'Loaded hourly cost',dayCost:'Loaded daily cost',
  skillsLegend:'Costs come from Resources. Check each candidate’s availability and conflicts for the period of the need.',
};
export const staffingSecondaryCopy=(language:string)=>language==='EN'?secondaryEn:secondaryFr;

export function staffingProjectCoverageState(requested:number|null,rate:number|null){
  if(requested===0)return 'notApplicable';
  return requested===null||!Number.isFinite(requested)||requested<0||rate===null||!Number.isFinite(rate)||rate<0
    ?'notCalculable':'measured';
}
