import type {PageHelpContent} from '@/components/ui/PageHelp';

const fr = {
  title:"Besoins de staffing", description:"Fonction, période, volume et compétences nécessaires pour couvrir chaque besoin.",
  create:"Nouveau besoin", register:"Registre des besoins", write:"L’autorisation d’écriture Ressources est requise.",
  loading:"Chargement des références de staffing.", unavailable:"Les besoins ou leurs références sont indisponibles. Ajustez le périmètre ou réessayez.",
  canonicalUnavailable:"Les exigences canoniques sont indisponibles. Le besoin reste consultable.",
  requirementsCoverage:"Couverture des compétences requises",
  skillScope:"Besoin lié à la compétence", clearSkillScope:"Retirer le filtre compétence", skillScopeUnavailable:"Compétence indisponible", skillScopeUnavailableDetail:"La compétence demandée n’est pas accessible dans le catalogue canonique actif.", noSkillNeeds:"Aucun besoin accessible ne référence cette compétence canonique.",
  recordUnavailable:"Besoin de staffing indisponible", recordUnavailableDetail:"La fiche demandée est indisponible dans le périmètre actuel.", back:"Revenir au registre",
  name:"Besoin", project:"Projet", projectUnavailable:"Projet non accessible", role:"Fonction requise", missing:"Non renseignée",
  from:"Début", to:"Fin", hours:"Demandé (h)", status:"Statut", priority:"Priorité", requirements:"Exigences",
  historical:"Référence historique", level:"Niveau requis", emptyRequirements:"Aucune exigence renseignée", unknown:"Non renseigné",
  skillUnavailable:"Compétence liée non accessible", unclassified:"Non classé", needProject:"Renseignez le nom du besoin et le projet.",
  invalidPeriod:"Renseignez une période valide.", invalidHours:"Renseignez un volume horaire positif ou égal à zéro.",
  missingReason:"Renseignez le motif de la décision.", missingLevel:"Choisissez un niveau N0 à N4 pour chaque compétence retenue.",
  uncertain:"Sauvegarde non confirmée. Relisez le besoin avant de réessayer.",
  conflict:"Ce besoin a changé depuis son ouverture. Rechargez-le avant de réessayer.",
  skills:"Compétences requises", selected:"Exigences retenues", catalogue:"Catalogue", chapter:"Chapitre", subchapter:"Sous-chapitre",
  allChapters:"Tous les chapitres", allSubchapters:"Tous les sous-chapitres", noSelected:"Ouvrez le catalogue pour sélectionner une compétence requise.",
  noSkills:"Aucune compétence canonique active accessible.", canonicalSkill:"Compétence canonique", choose:"Sélectionner", explicitLevel:"Choisissez un niveau explicite.",
  retain:"Retenir", notSelected:"Non retenue", selectedRequirement:"Exigence retenue", yes:"Oui", no:"Non", code:"Code",
  legacyRequirements:"Les références historiques restent visibles. La couverture repose sur les exigences canoniques.",
  detail:"Détail du besoin", edit:"Modifier le besoin", formDescription:"Projet, période, charge demandée et compétences requises.",
  save:"Enregistrer le besoin", saved:"Besoin enregistré.", unchanged:"Aucune modification à enregistrer.", openAssignments:"Voir les affectations de ce besoin",
  needStatus:"Statut du besoin", formHours:"Charge demandée sur la période (h)", detailDescription:"Description", reason:"Motif / décision",
  statuses:{draft:"Brouillon",open:"Ouvert",partially_staffed:"Partiellement couvert",staffed:"Couvert",closed:"Clos",cancelled:"Annulé"},
  priorities:{low:"Basse",normal:"Normale",high:"Haute",critical:"Critique"},
};
const en:typeof fr = {
  title:"Staffing needs", description:"Role, period, hours and skills required for each staffing need.",
  create:"New staffing need", register:"Staffing need register", write:"The Resources write permission is required.",
  loading:"Loading staffing references.", unavailable:"Could not load the needs or their references. Adjust the scope or try again.",
  canonicalUnavailable:"Canonical requirements are unavailable. The need can still be viewed.",
  requirementsCoverage:"Required skills coverage",
  skillScope:"Need linked to skill", clearSkillScope:"Clear skill filter", skillScopeUnavailable:"Skill unavailable", skillScopeUnavailableDetail:"The requested skill is absent from the accessible active canonical catalogue.", noSkillNeeds:"No accessible staffing need references this canonical skill.",
  recordUnavailable:"Staffing need unavailable", recordUnavailableDetail:"The requested record is unavailable in the current scope.", back:"Back to the register",
  name:"Staffing need", project:"Project", projectUnavailable:"Project unavailable", role:"Required role", missing:"Not provided",
  from:"Start", to:"End", hours:"Requested (h)", status:"Status", priority:"Priority", requirements:"Requirements",
  historical:"Historical reference", level:"Required level", emptyRequirements:"No requirements recorded", unknown:"Not provided",
  skillUnavailable:"Linked skill unavailable", unclassified:"Unclassified", needProject:"Enter the staffing need name and select a project.",
  invalidPeriod:"Enter valid dates.", invalidHours:"Enter non-negative hours.",
  missingReason:"Enter the reason for the decision.", missingLevel:"Select a level from N0 to N4 for every selected skill.",
  uncertain:"Could not confirm the save. Reopen the need before retrying.",
  conflict:"This need changed after it was opened. Refresh it before retrying.",
  skills:"Required skills", selected:"Selected requirements", catalogue:"Catalogue", chapter:"Chapter", subchapter:"Subchapter",
  allChapters:"All chapters", allSubchapters:"All subchapters", noSelected:"Open the catalogue to select a required skill.",
  noSkills:"No accessible active canonical skills.", canonicalSkill:"Canonical skill", choose:"Select", explicitLevel:"Select an explicit level.",
  retain:"Select", notSelected:"Not selected", selectedRequirement:"Selected requirement", yes:"Yes", no:"No", code:"Code",
  legacyRequirements:"Historical references remain visible. Coverage is based on canonical requirements.",
  detail:"Staffing need details", edit:"Edit staffing need", formDescription:"Project, dates, requested hours and required skills.",
  save:"Save staffing need", saved:"Staffing need saved.", unchanged:"No changes to save.", openAssignments:"View assignments for this need",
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

const coverageFr = {
  sources:'Couverture des sources Staffing',
  missingAbsences:'Les absences applicables sont indisponibles. La capacité nette et les écarts associés restent non calculables.',
  historicalTime:'Les temps approuvés restent consultables par ressource. Leur rattachement aux projets est indisponible.',
  partialComparison:'Comparaison partielle',
  comparison:(coverage:string)=>`${coverage} ressources calculables selon la période. Les trois unités comparent les mêmes populations. Consultez les références manquantes et les totaux complets dans « Couverture du plan et du réel ».`,
};
const coverageEn:typeof coverageFr = {
  sources:'Staffing source coverage',
  missingAbsences:'Applicable absence data is unavailable. Net capacity and related variances cannot be calculated.',
  historicalTime:'Approved time remains available by resource. Links to projects are unavailable.',
  partialComparison:'Partial comparison',
  comparison:(coverage:string)=>`${coverage} resources could be measured, depending on the period. All three units compare the same resource groups. See missing references and full totals in Plan and actual coverage.`,
};
export const staffingCoverageCopy=(language:string)=>language==='EN'?coverageEn:coverageFr;
