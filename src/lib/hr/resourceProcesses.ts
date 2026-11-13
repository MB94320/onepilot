import type {BusinessProcess,ProcessStage,ProcessEdge} from '../business/processes.ts';

type Step=Readonly<{id:string;label:string;detail:string;actor:string;decision?:string;document?:boolean;link?:string}>;
/** Documentation of canonical workflows, not a workflow executor or a grant.
 * Every refusal has a real holding/correction path. Future interfaces remain
 * explicitly marked; the diagram never claims that they have executed. */
function define(id:string,name:string,objective:string,objects:string[],steps:readonly Step[]):BusinessProcess{
 const phase='Parcours opérationnel';
 const main:ProcessStage[]=[{id:'start',label:'Début',kind:'step',inputs:[],outputs:[],roles:[],phase,objective:'Déclenchement du parcours documenté.'},...steps.map(step=>({id:step.id,label:step.label,kind:step.decision?'decision' as const:'step' as const,inputs:[],outputs:[],roles:[step.actor],phase,objective:step.detail,criteria:step.decision,onRefusal:step.decision?'Refus motivé : conserver le dossier en attente ou corriger. Aucune suite automatique.':undefined,businessLink:step.link,shape:step.document?'document' as const:undefined})),{id:'closed',label:'Fin du parcours',kind:'step',inputs:[],outputs:[],roles:[],phase,objective:'Résultat et décisions conservés dans les objets et journaux canoniques.'}];
 const edges:ProcessEdge[]=main.slice(1).map((to,index)=>({from:main[index].id,to:to.id,kind:'forward',...(main[index].kind==='decision'?{label:'Oui : poursuivre'}:{})}));
 const holds:ProcessStage[]=[];
 for(const step of steps.filter(step=>step.decision)){
  const hold='hold-'+step.id;holds.push({id:hold,label:'En attente / correction',kind:'step',inputs:[],outputs:[],roles:[step.actor],phase:'Exceptions',objective:step.decision!,criteria:'Motif, responsable et prochaine action conservés. Aucune validation implicite.'});
  edges.push({from:step.id,to:hold,label:'Non : décision motivée',kind:'branch'},{from:hold,to:step.id,label:'Corriger puis réexaminer',kind:'loop'});
 }
 return {processId:id,name,domain:'resources',objective,trigger:steps[0]?.label??'Événement RH',prerequisites:['Tenant actif','Identifiants canoniques','Autorisation réelle sur les objets du parcours'],roles:[...new Set(steps.map(step=>step.actor))],stages:[...main,...holds],inputs:[],outputs:[],kpis:[],alerts:[],responsibilities:'Les acteurs documentés décrivent une responsabilité métier ; ils ne créent ni rôle ni droit. Les décisions canoniques serveur restent obligatoires.',exceptions:steps.filter(step=>step.decision).map(step=>step.label+' : refus motivé, dossier conservé et réexamen explicite.'),audit:'Journal serveur existant : objet, tenant, acteur, date, changement, décision et motif. Aucun événement n’est créé par ce diagramme.',canonicalObjects:objects,availability:'DEFINITION',version:1,status:'DRAFT',owner:'Gouvernance Ressources P6ONE',effectiveFrom:null,effectiveTo:null,transitions:edges,raci:main.concat(holds).map(stage=>({id:stage.id,label:stage.label,assignments:{}}))};
}
export const resourceProcessCatalog:readonly BusinessProcess[]=[
 define('RH_RECRUIT','Du besoin de recrutement à l’arrivée','Qualifier un besoin, évaluer factuellement, décider puis préparer l’arrivée sans créer automatiquement un compte.', ['StaffingNeed','RecruitmentNeed','Candidate','Document','Resource','Onboarding'],[
  {id:'need',label:'Besoin de recrutement',detail:'Origine, poste, compétences, dates et justification ; lien au besoin de staffing existant.',actor:'Responsable du besoin',link:'/rh/recrutement'},
  {id:'authorize',label:'Besoin autorisé ?',detail:'Budget et autorité selon le périmètre réel ; aucune approbation par le titre du rôle seul.',actor:'Autorité autorisée',decision:'Besoin et décision motivés.'},
  {id:'source',label:'Fiche de poste & sourcing',detail:'Description du poste, exigences factuelles et origine des candidatures ; pas de diffusion externe simulée.',actor:'Recrutement',document:true},
  {id:'assess',label:'Préqualification & entretiens',detail:'Contributions RH/métier distinctes ; critères évalués, faits STAR et compte rendu daté.',actor:'Évaluateurs',document:true},
  {id:'decision',label:'Décision collégiale favorable ?',detail:'GO, réserve ou NOGO motivé, sans score opaque ni décision automatique.',actor:'Décideurs autorisés',decision:'Décision et justification requises.'},
  {id:'offer',label:'Proposition acceptée ?',detail:'Offre, acceptation/refus et contrat liés à la GED canonique ; aucune signature simulée.',actor:'Recrutement et candidat',decision:'Acceptation réelle documentée.'},
  {id:'arrival',label:'Pré-intégration & arrivée',detail:'Créer ou relier la ressource par identifiant canonique ; identité du compte par le canal Admin exclusivement.',actor:'RH',link:'/rh/onboarding'},
 ]),
 define('RH_ONBOARD','De l’intégration à l’autonomie','Préparer l’arrivée, suivre les étapes applicables et clôturer sur preuves.', ['Resource','OnboardingPlan','Action','Document'],[
  {id:'plan',label:'Plan d’intégration',detail:'Ressource, arrivée, responsable, étapes, dates et critères explicites.',actor:'RH',document:true,link:'/rh/onboarding'},
  {id:'documents',label:'Dossier & documents',detail:'Contrat et pièces autorisées liés à la GED existante ; aucun stockage RH parallèle.',actor:'RH',document:true},
  {id:'access',label:'Matériel & accès',detail:'Actions des responsables ; les accès sont provisionnés par Admin, jamais par une checklist RH.',actor:'Responsables habilités'},
  {id:'tutoring',label:'Tutorat & mise en pratique',detail:'Tuteur, connaissances, importance, réserves, date et validation ; aucune validation de compétence automatique.',actor:'Tuteur et responsable'},
  {id:'ready',label:'Étapes applicables terminées ?',detail:'Progression fondée sur les étapes, retards et preuves ; statut réellement sauvegardé.',actor:'Validateur indépendant',decision:'Toutes les conditions de clôture doivent être satisfaites.'},
 ]),
 define('RH_STAFF','Du besoin à l’affectation','Comparer besoin, compétences validées et disponibilité avant engagement.', ['StaffingNeed','Skill','Resource','Assignment','Project'],[
  {id:'need',label:'Besoin projet daté',detail:'Projet canonique, rôle, période, volume, niveaux requis et source.',actor:'Responsable projet',document:true,link:'/rh/charge?charge_view=needs'},
  {id:'capacity',label:'Capacité & disponibilité',detail:'Contrats, calendriers, absences approuvées et engagements tous projets ; inconnu reste inconnu.',actor:'Responsable ressources'},
  {id:'skills',label:'Compétences et validité suffisantes ?',detail:'Comparer IDs canoniques, niveau validé, preuve et validité sur la période du besoin.',actor:'Responsable compétences',decision:'Une déclaration seule ou expirée ne prouve pas la couverture.'},
  {id:'conditions',label:'Conditions d’engagement réunies ?',detail:'Contrat, disponibilité et éventuelle source de coût. Finance reste propriétaire de ses calculs et arbitrages.',actor:'Autorité d’affectation',decision:'Surcharge éventuelle explicitement motivée selon la règle serveur.'},
  {id:'assign',label:'Affectation & couverture',detail:'Même affectation canonique liée au besoin et au projet ; comparer demandé, affecté et restant.',actor:'Responsable ressources',link:'/rh/charge?charge_view=assignments'},
 ]),
 define('RH_SKILL','De la compétence au développement','Séparer auto-évaluation, validation indépendante et actions sur les écarts.', ['Skill','ResourceSkill','StaffingNeed','Action','Document'],[
  {id:'declare',label:'Bilan groupé N0–N4',detail:'Initial, déclaration, cible et niveau validé distincts ; catalogue hiérarchique applicable.',actor:'Collaborateur',document:true,link:'/rh/competences'},
  {id:'proof',label:'Preuve & évaluation',detail:'Preuve, expérience ou certification selon la politique applicable, pas une pièce obligatoire pour chaque déclaration.',actor:'Évaluateur',document:true},
  {id:'validate',label:'Validation indépendante obtenue ?',detail:'Niveau validé explicite, justification, autorité réelle et validité éventuelle.',actor:'Manager / autorité compétences',decision:'Pas d’auto-validation ni de validation dérivée d’un entretien.'},
  {id:'matrix',label:'Matrice & écarts projet',detail:'Niveau validé contre exigence projet datée ; validité inconnue ou expirée signalée.',actor:'Responsable compétences'},
  {id:'develop',label:'Développement & réévaluation',detail:'Tutorat, documentation, mise en pratique, formation ou autre ressource ; actions canoniques si nécessaires.',actor:'Manager'},
 ]),
 define('RH_ABSENCE','De l’absence à la capacité','Déduire uniquement les absences approuvées, avec confidentialité des motifs.', ['Absence','Resource','Calendar','Capacity'],[
  {id:'request',label:'Demande d’absence',detail:'Type local configuré, période et journée/demi-journée ou granularité autorisée.',actor:'Collaborateur',document:true,link:'/rh/absences'},
  {id:'approve',label:'Approbation indépendante obtenue ?',detail:'Contrôle des droits et de la continuité ; refus motivé conservé.',actor:'Approbateur autorisé',decision:'Le demandeur ne s’auto-approuve pas.'},
  {id:'hr',label:'Contrôle selon politique',detail:'Contrôle RH applicable et confidentialité. Aucun automatisme supposé depuis une préférence legacy.',actor:'Autorité RH'},
  {id:'capacity',label:'Projection capacité',detail:'Déduire une fois dans le moteur canonique ; Staffing/Projet n’accèdent pas aux motifs ou documents privés.',actor:'Moteur Ressources'},
 ]),
 define('RH_TIME','Du Temps au réalisé','Enregistrer transactionnellement puis approuver indépendamment avant toute mesure réelle.', ['TimeActivity','Resource','Project','Contract'],[
  {id:'entry',label:'Saisie hebdomadaire',detail:'Projets canoniques accessibles ou activité hors projet ; heures enregistrables sans source de coût.',actor:'Collaborateur',document:true,link:'/rh/temps-activites'},
  {id:'approval',label:'Temps approuvé indépendamment ?',detail:'Contrôle de la journée, permission spécialisée et refus de l’auto-validation.',actor:'Validateur autorisé',decision:'Un temps soumis ne constitue pas un réel.'},
  {id:'actual',label:'Réel approuvé & immutabilité',detail:'Seuls les temps approuvés datés et attestés alimentent le réalisé. Les lignes approuvées sont immuables.',actor:'Moteur Temps'},
  {id:'finance',label:'Interface Finance',detail:'Volumes, ressource, projet, contrat et source de coût datée. Calculs Finance par Finance ; aucun coût zéro inventé.',actor:'Finance — module consommateur'},
 ]),
 define('RH_REVIEW','De l’entretien au développement','Préparation séparée, consolidation et validation auditable sans altérer les compétences.', ['ReviewCycle','ReviewItem','Resource','Action','Document'],[
  {id:'cycle',label:'Cycle & préparation',detail:'Ressource, reviewer, période, thèmes et contributions collaborateur/manager séparés.',actor:'RH et participants',document:true,link:'/rh/entretiens'},
  {id:'assessment',label:'Bilan & objectifs',detail:'Réussites, difficultés, conditions de travail, objectifs passés/futurs et souhaits de développement.',actor:'Collaborateur et manager'},
  {id:'validation',label:'Synthèse validée ?',detail:'Contributions et décision tracées selon l’autorité réelle ; pas d’auto-validation.',actor:'Validateur indépendant',decision:'Préparation et validation restent deux états distincts.'},
  {id:'development',label:'Actions & suivi',detail:'Actions canoniques et documents liés ; une compétence suit toujours son propre workflow d’évaluation.',actor:'Manager'},
 ]),
 define('RH_CONTRACT','Du contrat à la capacité','Appliquer le contrat et le calendrier à leur date effective, sans défaut local implicite.', ['Resource','Contract','Schedule','Calendar'],[
  {id:'contract',label:'Contrat & période d’effet',detail:'Type, début/fin, quotité, heures, référence temps plein et règles locales explicites.',actor:'RH autorisé',document:true,link:'/rh/ressources'},
  {id:'references',label:'Références cohérentes ?',detail:'Rythme, calendrier, site/pays et référence ETP applicables. Donnée manquante = non renseignée.',actor:'Responsable capacité',decision:'Aucune conversion universelle ni calendrier France implicite.'},
  {id:'measure',label:'Capacité datée & conversion',detail:'Calcul individuel par date, puis agrégation tenant ; Projet consomme la même vérité.',actor:'Moteur Ressources'},
 ]),
 define('RH_TRIAL','De l’essai à la confirmation','Évaluer et tracer la décision de période d’essai selon les règles configurées.', ['Resource','Contract','ReviewItem','Document'],[
  {id:'trial',label:'Période d’essai applicable',detail:'Contrat, date d’entrée, fin d’essai et éventuelle prolongation explicite ; aucune règle légale universelle.',actor:'RH',document:true},
  {id:'assess',label:'Évaluation datée',detail:'Compétences professionnelles, adaptation, assiduité, attitude, potentiel et commentaires factuels.',actor:'Responsable'},
  {id:'decision',label:'Confirmation autorisée ?',detail:'Confirmation, renouvellement configuré ou fin à l’initiative indiquée ; décision humaine justifiée.',actor:'Autorité habilitée',decision:'Aucune décision d’emploi automatique ni signature simulée.'},
  {id:'record',label:'Notification & historique',detail:'Décision et documents canoniques ; l’état opérationnel de la ressource suit la commande autorisée.',actor:'RH'},
 ]),
 define('RH_EXIT','De la ressource au départ','Organiser passation et restitution, puis clôturer explicitement les accès par Admin.', ['Resource','Contract','Assignment','Action','Document'],[
  {id:'notice',label:'Départ & fin de contrat',detail:'Dates, contexte et décision autorisée ; documents liés à la GED canonique.',actor:'RH',document:true,link:'/rh/ressources'},
  {id:'handover',label:'Passation projets & savoirs',detail:'Responsables, affectations à terminer et actions canoniques de passation.',actor:'Manager'},
  {id:'access',label:'Accès et matériel traités ?',detail:'Admin gère identité/sessions/accès ; une modification de statut RH ne fabrique pas une révocation.',actor:'Admin / responsable habilité',decision:'Confirmation explicite du traitement des accès et restitutions.'},
  {id:'balance',label:'Documents & soldes',detail:'Pièces et références réellement disponibles ; pas de paie ou calcul légal inventé.',actor:'RH',document:true},
  {id:'archive',label:'Conservation de l’historique',detail:'Statut et historique conservés selon politique ; pas de suppression d’identité.',actor:'RH'},
 ]),
];
