import type {LanguageCode} from '@/config/translations';
import type {resourceSkillCatalogStatus} from '@/lib/hr/resourceSkillCatalog';

const fr={
 radarBack:'Revenir au radar',
 unavailableComparison:'Comparaison Staffing indisponible : les exigences des projets ne sont pas accessibles.',
 unavailableSkill:{title:'Compétence indisponible',description:'La fiche demandée n’est pas accessible dans le catalogue de cette organisation.',close:'Effacer la sélection'},
 unknownCatalogStatus:'Statut non renseigné',
 filter:{label:'Statut du catalogue',active:'Compétences actives',inactive:'Compétences inactives',all:'Tous les statuts'},
 catalog:{title:'Catalogue canonique des compétences',create:'Créer une compétence',legend:'Identifiant partagé RH / Projet. Désactiver conserve les évaluations et l’historique ; modifier les attendus ne valide aucune personne.',code:'Code',skill:'Compétence',chapter:'Chapitre',subchapter:'Sous-chapitre',status:'Statut',criticality:'Criticité',description:'Description',expectation:'Attendu',evidence:'Preuve',active:'Active',inactive:'Inactive',critical:'Critique',important:'Importante',standard:'Standard'},
 drawer:{classificationMissing:'Classement non renseigné',edit:'Modifier la compétence',staffingNeeds:'Voir les besoins liés',projectStaffingNeeds:'Voir les besoins liés de ce projet',returnToNeed:'Revenir au besoin de staffing',serverVersion:'Version serveur',canonicalId:'ID canonique',descriptionMissing:'Description non renseignée.',levels:'Attendus et preuves N0–N4',level:'Niveau',expectation:'Attendu',evidence:'Preuve attendue',notProvided:'Non renseigné',notProvidedFeminine:'Non renseignée'},
 editor:{editTitle:'Modifier une compétence du catalogue',createTitle:'Créer une compétence',description:'Référentiel canonique partagé RH / Projet · les évaluations individuelles restent inchangées',submit:'Enregistrer',identification:'Identification',canonicalCode:'Code canonique *',skill:'Compétence *',classification:'Chapitre / sous-chapitre',unclassified:'Non classée',criticality:'Criticité',status:'Statut',descriptionLabel:'Description',definitions:'Attendus et preuves par niveau',definitionsDescription:'Définir un attendu ne valide aucune compétence d’une personne. Un champ vide reste non renseigné.',expectation:'Attendu',evidence:'Preuve attendue',history:'Historique serveur de la compétence'},
 errors:{committed:'Enregistrement présent sur le serveur. Rechargez le catalogue avant toute autre opération.',stale:'La version a changé ou n’est plus accessible. Fermez puis rouvrez cette fiche.',duplicate:'Ce code est déjà utilisé dans le catalogue. Aucun rapprochement par nom n’est effectué.',denied:'Enregistrement non confirmé. Vérifiez vos droits et les champs, puis rechargez avant de réessayer.',fallback:'Enregistrement non confirmé. Rechargez la liste avant de réessayer.',invalidIdentity:'Renseignez un code et un libellé valides.',invalidCriticality:'Choisissez une criticité du référentiel.',staleClassification:'Le classement a changé. Rechargez le catalogue.',definitionTooLong:'Un attendu ou une preuve dépasse 4 000 caractères.'},
} as const;
const en={
 radarBack:'Return to radar',
 unavailableComparison:'Staffing comparison unavailable: project requirements are not accessible.',
 unavailableSkill:{title:'Skill unavailable',description:'The requested skill is unavailable in this organization’s catalog.',close:'Clear selection'},
 unknownCatalogStatus:'Status not provided',
 filter:{label:'Catalog status',active:'Active skills',inactive:'Inactive skills',all:'All statuses'},
 catalog:{title:'Canonical skills catalog',create:'Create a skill',legend:'Shared HR / Project identifier. Deactivation preserves assessments and history; changing expectations does not validate any person.',code:'Code',skill:'Skill',chapter:'Chapter',subchapter:'Subchapter',status:'Status',criticality:'Criticality',description:'Description',expectation:'Expectation',evidence:'Evidence',active:'Active',inactive:'Inactive',critical:'Critical',important:'Important',standard:'Standard'},
 drawer:{classificationMissing:'Classification not provided',edit:'Edit skill',staffingNeeds:'View related staffing needs',projectStaffingNeeds:'View related needs for this project',returnToNeed:'Back to the staffing need',serverVersion:'Server version',canonicalId:'Canonical ID',descriptionMissing:'Description not provided.',levels:'N0–N4 expectations and evidence',level:'Level',expectation:'Expectation',evidence:'Expected evidence',notProvided:'Not provided',notProvidedFeminine:'Not provided'},
 editor:{editTitle:'Edit catalog skill',createTitle:'Create a skill',description:'Canonical catalog shared by HR / Project · individual assessments remain unchanged',submit:'Save',identification:'Identification',canonicalCode:'Canonical code *',skill:'Skill *',classification:'Chapter / subchapter',unclassified:'Unclassified',criticality:'Criticality',status:'Status',descriptionLabel:'Description',definitions:'Expectations and evidence by level',definitionsDescription:'Defining an expectation does not validate a person’s skill. An empty field remains not provided.',expectation:'Expectation',evidence:'Expected evidence',history:'Server skill history'},
 errors:{committed:'The record exists on the server. Reload the catalog before any other operation.',stale:'The version changed or is no longer accessible. Close and reopen this record.',duplicate:'This code is already used in the catalog. No name-based matching is performed.',denied:'The save was not confirmed. Check your permissions and fields, then reload before trying again.',fallback:'The save was not confirmed. Reload the list before trying again.',invalidIdentity:'Enter a valid code and label.',invalidCriticality:'Select a catalog criticality.',staleClassification:'The classification changed. Reload the catalog.',definitionTooLong:'An expectation or evidence exceeds 4,000 characters.'},
} as const;

export function getHrSkillsCopy(language:LanguageCode){return language==='EN'?en:fr;}
export function hrSkillCatalogStatusLabel(status:ReturnType<typeof resourceSkillCatalogStatus>,language:LanguageCode){
 const copy=getHrSkillsCopy(language);
 return status==='unknown'?copy.unknownCatalogStatus:copy.catalog[status];
}
export function hrSkillCriticalityLabel(value:unknown,language:LanguageCode){const copy=getHrSkillsCopy(language).catalog;return value==='critical'?copy.critical:value==='important'?copy.important:value==='standard'?copy.standard:null;}
export function hrSkillCatalogError(code:string,language:LanguageCode){const errors=getHrSkillsCopy(language).errors;if(code==='STALE')return errors.stale;if(code==='DUPLICATE')return errors.duplicate;if(code==='DENIED')return errors.denied;const known:Record<string,string>={'Renseignez un code et un libellé valides.':errors.invalidIdentity,'Choisissez une criticité du référentiel.':errors.invalidCriticality,'Le classement a changé. Rechargez le catalogue.':errors.staleClassification,'Un attendu ou une preuve dépasse 4 000 caractères.':errors.definitionTooLong};return known[code]??errors.fallback;}

export function getHrSkillsPageCopy(language:LanguageCode){
 if(language==='EN')return {
  charts:{rows:(count:string,single=false)=>`${count} ${single?"assessment":"assessments"} in the filtered scope.`,assessment:'Assessments',skill:'Skills',chapter:'Chapter',level:'Level',criticality:'Criticality',unclassified:'Not provided',byChapter:'Assessments by chapter',byChapterDescription:'Number of assessments in the filtered scope for each chapter.',byLevel:'Assessments by level',byLevelDescription:'Recorded levels N0–N4. Expired and rejected assessments are excluded. Validation is shown separately.',library:'Active catalog by criticality',libraryDescription:'Active skills in the selected chapters and subchapters.'},
  title:'Skills',subtitle:'Skills library, assessments, gaps and expertise for staffing and projects.',loading:'Loading skills…',unavailable:'Skills are unavailable',retry:'Retry',
  scope:'Catalog scope',workspace:'Skills workspace',start:'Record an assessment',returnToMatrix:'Return to the matrix',history:'Assessment events in the visible scope.',finishEditing:'Save or close the current assessment.',writeRequired:'Resources write permission is required.',
  assessmentMetrics:{
   resources:['People with a validated skill','People with at least one validated skill level in scope.'],
   catalog:['Skills library','Active skills in the reference catalog.'],
   critical:['Critical gaps','Not computable','No critical assessments in this scope.'],
   experts:['Validated experts','People with a validated level of N3 or N4.'],
   known:(count:number)=>`${count} known`,comparison:(measured:number,total:number,complete:boolean)=>
    `${measured}/${total} critical assessments can be compared. ${complete?"Gap between current and target levels.":"Enter the missing current or target levels."}`,
  },
  tabs:{main:'Resources',graphs:'Radars and charts',assessments:'Assessments',alerts:'Alerts',resource:'Assessment by resource',matrix:'Team / project matrix',versatility:'Versatility',catalog:'Catalog and expectations'},
  kpis:{active:['Active skills','Active entries matching the catalog search.'],people:['Accessible resources','People visible in the organization. Assessments load on demand.'],critical:['Active critical skills','Active entries classified as critical in the filtered catalog.'],chapters:['Chapters represented','Distinct chapters among active search results, including historical chapter labels without a code.']},
  help:{title:'Manage skills',description:'Maintain the shared skills catalog and compare assessments with project requirements when available.',
   objectives:['Maintain skill definitions and criteria.', 'Support training and staffing decisions with traceable assessments.'],
   steps:[
    {title:'Set the scope',description:'Search by code, name, chapter or subchapter. The cards count active results, accessible resources, critical entries and represented chapters. The catalog status filter applies to the register.'},
    {title:'Read the criteria',description:'Open Catalog and expectations, then a skill. The details show the code, classification, status, N0–N4 expectations, expected evidence and audit history. Empty criteria are not provided.'},
    {title:'Assess a resource',description:'Open Assessment by resource, choose a person and expand the relevant chapter and subchapter. Save declared levels or discard changes to reload the recorded values. N0 is a recorded level.'},
    {title:'Compare sources',description:'The matrix compares visible resources. Use Charts to read declared, validated and required levels. Staffing comparisons require accessible project requirements. Missing evidence leaves coverage incomplete.'},
    {title:'Check permissions and history',description:'Writing, validating and exporting require separate permissions. The skill details show audit history. The linked needs action appears when the project requirements are accessible.'},
   ],analyses:[{title:'Example',description:'Before a project review, open the N3 expectation in the catalog. Record N2 for a resource and check the declaration in the assessment. The validation decision and its author appear in HR history.'}],
   recommendations:['Review criteria as project requirements evolve.', 'Use recorded gaps to plan training and staffing.']},
 };
 return {
  charts:{rows:(count:string,single=false)=>`${count} ${single?"évaluation":"évaluations"} dans le périmètre filtré.`,assessment:'Évaluations',skill:'Compétences',chapter:'Chapitre',level:'Niveau',criticality:'Criticité',unclassified:'Non renseigné',byChapter:'Évaluations par chapitre',byChapterDescription:'Nombre d’évaluations du périmètre filtré pour chaque chapitre.',byLevel:'Évaluations par niveau',byLevelDescription:'Niveaux N0 à N4 renseignés. Les évaluations expirées ou rejetées sont exclues. La validation reste distincte.',library:'Catalogue actif par criticité',libraryDescription:'Compétences actives dans les chapitres et sous-chapitres sélectionnés.'},
  title:'Compétences',subtitle:'Bibliothèque, évaluations, écarts et expertise pour le staffing et les projets.',loading:'Chargement des compétences…',unavailable:'Compétences indisponibles',retry:'Réessayer',
  scope:'Périmètre du catalogue',workspace:'Espace Compétences',start:'Renseigner le bilan',returnToMatrix:'Revenir à la matrice',history:'Événements des évaluations dans le périmètre visible.',finishEditing:'Enregistrez ou fermez le bilan en cours.',writeRequired:'L’autorisation d’écriture Ressources est requise.',
  assessmentMetrics:{
   resources:['Ressources avec validation','Ressources distinctes avec au moins un niveau de compétence validé dans le périmètre.'],
   catalog:['Bibliothèque','Compétences de référence actives.'],
   critical:['Écarts critiques','Non calculable','Aucune évaluation critique dans ce périmètre.'],
   experts:['Experts validés','Ressources distinctes avec au moins un niveau 3 ou 4 et une validation enregistrée.'],
   known:(count:number)=>`${count} connus`,comparison:(measured:number,total:number,complete:boolean)=>
    `${measured}/${total} évaluations critiques comparables. ${complete?"Écart entre niveau actuel et niveau cible.":"Renseignez les niveaux actuels ou cibles manquants."}`,
  },
  tabs:{main:'Ressources',graphs:'Radars et graphiques',assessments:'Évaluations',alerts:'Alertes',resource:'Bilan par ressource',matrix:'Matrice équipe / projet',versatility:'Polyvalence',catalog:'Catalogue et attendus'},
  kpis:{active:['Compétences actives','Entrées actives correspondant à la recherche du catalogue.'],people:['Ressources accessibles','Collaborateurs visibles dans l’organisation. Les bilans sont chargés à la demande.'],critical:['Compétences critiques actives','Entrées actives classées Critique dans le catalogue filtré.'],chapters:['Chapitres représentés','Chapitres distincts des entrées actives trouvées, y compris les libellés historiques sans code.']},
  help:{title:'Piloter les compétences',description:'Maintenir le catalogue partagé et comparer les évaluations aux exigences projet disponibles.',
   objectives:['Maintenir les définitions et les critères de compétences.', 'Fonder les décisions de formation et de staffing sur des évaluations traçables.'],
   steps:[
    {title:'Définir le périmètre',description:'Recherchez par code, libellé, chapitre ou sous-chapitre. Les cartes comptent les entrées actives trouvées, les ressources accessibles, les entrées critiques et les chapitres représentés. Le filtre de statut s’applique au registre.'},
    {title:'Lire les critères',description:'Ouvrez Catalogue et attendus, puis une compétence. La fiche présente le code, le classement, le statut, les attendus N0 à N4, les preuves et l’historique. Les critères vides restent non renseignés.'},
    {title:'Évaluer une ressource',description:'Ouvrez Bilan par ressource, choisissez une personne et dépliez le chapitre puis le sous-chapitre. Enregistrez les niveaux déclarés ou abandonnez les changements pour relire les valeurs enregistrées. N0 correspond à un niveau renseigné.'},
    {title:'Comparer les sources',description:'La matrice compare les ressources visibles. Graphiques présente les niveaux déclarés, validés et requis. La comparaison Staffing nécessite des exigences projet accessibles. Une preuve manquante laisse la couverture incomplète.'},
    {title:'Vérifier les droits et l’historique',description:'La saisie, la validation et l’export ont des droits distincts. La fiche de compétence affiche l’historique. Le lien vers les besoins apparaît quand les exigences projet sont accessibles.'},
   ],analyses:[{title:'Exemple',description:'Avant une revue de projet, ouvrez l’attendu N3 dans le catalogue. Renseignez N2 pour une ressource, puis vérifiez la déclaration dans son bilan. La décision de validation et son auteur figurent dans Historique RH.'}],
   recommendations:['Réviser les critères quand les exigences projet évoluent.', 'Utiliser les écarts renseignés pour préparer formation et staffing.']},
 };
}
