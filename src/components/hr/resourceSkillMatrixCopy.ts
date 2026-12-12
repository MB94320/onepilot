import {formatP6Number} from '../../lib/p6-ui/formatters.ts';

const fr={
 title:'Matrice des compétences',skill:'Compétence',measure:'Mesure',job:'Métier',allJobs:'Tous les métiers',missingJob:'Métier non renseigné',
 project:'Projet des besoins',allProjects:'Tous les besoins ouverts',coverage:'Couverture des ressources affichées',
 allMeasures:'Toutes les mesures',gaps:'Écarts prouvés',unknown:'Couverture non prouvée',
 columns:'Colonnes ressources',resources:(count:string)=>`${count} ressources`,previous:'Précédent',next:'Suivant',
 summary:(people:number,page:string,pages:string,skills:number)=>`${formatP6Number(people,{locale:'fr'})} ${people>1?'ressources':'ressource'} · page ${page}/${pages} · ${formatP6Number(skills,{locale:'fr'})} ${skills>1?'compétences':'compétence'}`,
 dimensions:{initial:'Niveau initial',declared:'Niveau déclaré',current:'Niveau actuel et validation',validated:'Niveau validé',target:'Niveau cible',required:'Exigence Staffing',gap:'Écart à l’exigence'},
 legend:'Initial, actuel, cible et exigence sont distincts. Le niveau actuel est qualifié par son état de validation. N0 est une mesure explicite. L’exigence correspond au niveau maximal des besoins Staffing ouverts du périmètre.',
 requirementsUnavailable:'Comparaison Staffing indisponible',requirementsDetail:'La source des exigences ne peut pas être confirmée pour cette comparaison.',
 projectUnavailable:'Projet indisponible',projectDetail:'Le projet sélectionné ne figure pas parmi les besoins ouverts accessibles.',
 resetProject:'Tous les besoins ouverts',resetComparison:'Revenir au niveau actuel',unavailableProjectOption:'Projet sélectionné indisponible',
 readError:'Les évaluations du périmètre ne sont pas entièrement accessibles.',
 versatilityTitle:'Polyvalence des ressources affichées',
 team:{
  title:'Couverture collective des compétences',criticality:'Criticité',threshold:'Niveau minimal',
  assessed:'Niveaux attestés',qualified:'Ressources qualifiées',relays:'Relais possibles',coverage:'Couverture constatée',
  unknown:'Exigence non calculable',unproven:'Couverture non prouvée',single:'Une seule ressource confirmée',relay:'Relais qualifié',
  help:'Seules les ressources affichées sont comptées. Le seuil est N1 au minimum et suit les exigences connues des besoins ouverts. Au-delà de la première ressource qualifiée, chaque ressource au seuil compte comme relais possible. Vérifiez la disponibilité avant d’affecter un relais.',
 },
 versatilityCoverage:(proven:string,assessed:string,total:string,chapters:string)=>`${proven} compétences validées N1+ · ${assessed}/${total} niveaux attestés · ${chapters} chapitres couverts`,
 versatilityHelp:'Seules les validations encore valides entrent dans le calcul. Un niveau N0 est attesté sans compter comme compétence acquise.',
 editResource:(name:string)=>`Modifier le bilan de ${name}`,
 openAssessment:(name:string)=>`Ouvrir l’évaluation de ${name}`,
};
const en:typeof fr={
 title:'Skills matrix',skill:'Skill',measure:'Measure',job:'Job',allJobs:'All jobs',missingJob:'Job not provided',
 project:'Staffing project',allProjects:'All open needs',coverage:'Coverage for displayed resources',
 allMeasures:'All measures',gaps:'Proven gaps',unknown:'Unproven coverage',
 columns:'Resource columns',resources:(count:string)=>`${count} resources`,previous:'Previous',next:'Next',
 summary:(people:number,page:string,pages:string,skills:number)=>`${formatP6Number(people,{locale:'en'})} ${people===1?'resource':'resources'} · page ${page}/${pages} · ${formatP6Number(skills,{locale:'en'})} ${skills===1?'skill':'skills'}`,
 dimensions:{initial:'Initial level',declared:'Declared level',current:'Current level and validation',validated:'Validated level',target:'Target level',required:'Staffing requirement',gap:'Gap to requirement'},
 legend:'Initial, current, target, and required levels are distinct. The current level shows its validation status. N0 is an explicit measurement. The requirement is the highest level from open staffing needs in scope.',
 requirementsUnavailable:'Staffing comparison unavailable',requirementsDetail:'The requirements source could not be confirmed for this comparison.',
 projectUnavailable:'Project unavailable',projectDetail:'The selected project is absent from the accessible open staffing needs.',
 resetProject:'All open needs',resetComparison:'Return to current levels',unavailableProjectOption:'Selected project unavailable',
 readError:'The assessments in this scope could not all be read.',
 versatilityTitle:'Versatility for displayed resources',
 team:{
  title:'Collective skill coverage',criticality:'Criticality',threshold:'Minimum level',
  assessed:'Attested levels',qualified:'Qualified resources',relays:'Potential backups',coverage:'Observed coverage',
  unknown:'Requirement unavailable',unproven:'Coverage unproven',single:'One confirmed resource',relay:'Qualified backup',
  help:'Only displayed resources are counted. The threshold is at least N1 and follows known requirements for open needs. Each qualifying resource beyond the first counts as a potential backup. Check availability before assigning a backup.',
 },
 versatilityCoverage:(proven:string,assessed:string,total:string,chapters:string)=>`${proven} validated L1+ skills · ${assessed}/${total} attested levels · ${chapters} chapters covered`,
 versatilityHelp:'Only current validations are counted. An attested L0 does not count as an acquired skill.',
 editResource:(name:string)=>`Edit the assessment for ${name}`,
 openAssessment:(name:string)=>`Open the assessment for ${name}`,
};

export const resourceSkillMatrixCopy=(locale:'fr'|'en')=>locale==='en'?en:fr;
