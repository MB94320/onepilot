const uuid='[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';
const accessId=new RegExp('^(?:membership-)?'+uuid+'$','i');

export const accountAccessFilters={
 'account.access.type':'','account.access.status':'',
 'account.access.expiration':'','account.access.module':'','account.access.offer':'',
};
export const accountAccessDefaults={...accountAccessFilters,'account.access':''};

export function accountAccessSelection<T extends {id:string}>(
 search:Pick<URLSearchParams,'getAll'>,rows:readonly T[],ready:boolean,
) {
 const values=search.getAll('account.access');
 const id=values.length===1&&accessId.test(values[0])?values[0].toLowerCase():null;
 const matching=ready&&id?rows.filter(row=>row.id.toLowerCase()===id):[];
 return {requested:values.length>0,valid:id!==null,row:matching.length===1?matching[0]:null};
}

const copy={
 FR:{
  title:'Accès du compte',current:'Accès courant',currentDetail:'Vos accès dans cette organisation.',
  founder:'Les attributions personnelles enregistrées figurent ici. Votre accès de super administrateur reste distinct.',
  filter:'Les filtres s’appliquent aux accès du compte et à leur export.',
  search:'Rechercher dans les accès',placeholder:'Utilisateur, offre, accès, organisation…',
  allOrganizations:'Toutes les organisations',allTypes:'Tous les types',allStatuses:'Tous les statuts',
  expiration:'Expiration',allExpirations:'Toutes les expirations',allModules:'Tous les modules',allPlans:'Toutes les offres',
  loading:'Lecture des accès du compte…',sourceError:'La source des accès du compte est indisponible.',
  retry:'Réessayer',checking:'Vérification de l’accès demandé…',
  missing:'L’accès demandé n’est plus disponible dans les attributions personnelles de cette organisation.',
  invalid:'Le lien ne désigne pas un accès unique du compte.',
  empty:'Aucun accès autorisé n’est visible pour ce périmètre.',back:'Retour aux accès du compte',
  modify:'Modifier',suspend:'Suspendre',reactivate:'Réactiver',
  readOnly:'La modification de cet accès nécessite une autorisation d’administration.',
  loadSubscription:'Chargement de l’abonnement…',subscriptionError:'L’abonnement ou ses droits ne peuvent pas être lus. Réessayez ou contactez votre administrateur.',
  columns:{account:'Utilisateur / Compte',organization:'Organisation',accessType:'Type d’accès',offer:'Offre',status:'Statut',start:'Date de début',end:'Date de fin / expiration',category:'Origine de l’accès',modules:'Modules',scopes:'Périmètres et permissions',updated:'Dernière modification'},
  expiry:{none:'Sans expiration',expired:'Expiré',soon:'Expire bientôt',future:'À venir',unknown:'Date inconnue'},
  types:{internal:'Interne',external:'Externe',external_client:'Client externe',external_partner:'Partenaire externe',exceptional:'Exceptionnel',guest:'Invité'},
  statuses:{active:'Actif',pending:'En attente',invited:'Invité',suspended:'Suspendu',expired:'Expiré',revoked:'Révoqué',inactive:'Inactif',archived:'Archivé'},
  analytics:{title:'Analyses d’usage',scope:'Organisation sélectionnée',scopeDetail:'Périmètre des attributions personnelles.',plan:'Offre souscrite',planDetail:'Version confirmée dans le registre des abonnements.',active:'Attributions actives',activeDetail:'Attributions ouvertes à la date de lecture, hors refus et suspensions.',soon:'Échéances à 30 jours',soonDetail:'Attributions actives qui arrivent à échéance dans les 30 jours.',partial:'Le registre chargé est partiel. Aucun total exhaustif ne peut être confirmé.',open:'Voir les échéances',usage:'Consulter les sièges',back:'Retour aux analyses d’usage',scopeActive:'Seules les attributions actives arrivant à échéance dans les 30 jours sont affichées.'},
  categories:{membership:'Accès principal',external:'Externe',manual:'Manuel'},
  roleModules:'Selon le rôle dans l’organisation',allAllowedModules:'Tous les modules autorisés',standardScope:'Périmètre standard',
  missingPlan:'Non configurée',missingOrganization:'Organisation indisponible',unknown:'Non renseigné',
  help:{objective:'Vérifier les attributions de votre compte dans cette organisation.',audience:['Membres et administrateurs.'],
    whenToUse:['Consulter la période, la provenance et le périmètre d’un accès.'],requiredInputs:['Organisation accessible et session active.'],
    whyItMatters:'Les attributions personnelles peuvent différer de l’offre et des droits d’administration.',
    howToRead:['Filtrez le registre, ouvrez une ligne et relisez son statut et ses dates. Le lien de la fiche reste valide tant que cet accès reste consultable.'],
    recommendedActions:['Utilisez Retour aux accès du compte pour retrouver les filtres. Si la lecture échoue, actualisez ou contactez votre administrateur.'],
    commonMistakes:['Un statut enregistré ne suffit pas à établir un droit effectif pour tous les modules.'],
    practicalExample:'Une attribution suspendue peut rester visible dans le registre avec ses dates et son périmètre.'},
 },
 EN:{
  title:'Account access',current:'Current access',currentDetail:'Your access in this organization.',
  founder:'Your personal access assignments are listed here. Your platform administrator access is separate.',
  filter:'Filters apply to account access and its export.',
  search:'Search account access',placeholder:'User, plan, access, organization…',
  allOrganizations:'All organizations',allTypes:'All types',allStatuses:'All statuses',
  expiration:'Expiry',allExpirations:'All expiry dates',allModules:'All modules',allPlans:'All plans',
  loading:'Reading account access…',sourceError:'The account access source is unavailable.',
  retry:'Try again',checking:'Checking the requested access…',
  missing:'The requested access is no longer available in your personal assignments for this organization.',
  invalid:'The link does not identify one account access record.',
  empty:'No authorized access is visible in this scope.',back:'Back to account access',
  modify:'Edit',suspend:'Suspend',reactivate:'Reactivate',
  readOnly:'Changing this access requires administrator permission.',
  loadSubscription:'Loading subscription…',subscriptionError:'The subscription or its access rules could not be read. Try again or contact your administrator.',
  columns:{account:'User / Account',organization:'Organization',accessType:'Access type',offer:'Plan',status:'Status',start:'Start date',end:'End date / expiry',category:'Access source',modules:'Modules',scopes:'Scopes and permissions',updated:'Last changed'},
  expiry:{none:'No expiry',expired:'Expired',soon:'Expiring soon',future:'Upcoming',unknown:'Unknown date'},
  types:{internal:'Internal',external:'External',external_client:'External customer',external_partner:'External partner',exceptional:'Exceptional',guest:'Guest'},
  statuses:{active:'Active',pending:'Pending',invited:'Invited',suspended:'Suspended',expired:'Expired',revoked:'Revoked',inactive:'Inactive',archived:'Archived'},
  analytics:{title:'Usage analytics',scope:'Selected organization',scopeDetail:'Scope of your personal assignments.',plan:'Subscribed plan',planDetail:'Version confirmed by the subscription registry.',active:'Active assignments',activeDetail:'Assignments current at the time of reading, excluding denials and suspensions.',soon:'Expiry in 30 days',soonDetail:'Active assignments that expire within 30 days.',partial:'The loaded register is partial. A complete total cannot be confirmed.',open:'View expiring assignments',usage:'Review seat usage',back:'Back to usage analytics',scopeActive:'Showing only active assignments that expire within 30 days.'},
  categories:{membership:'Primary access',external:'External',manual:'Manual'},
  roleModules:'From the organization role',allAllowedModules:'All authorized modules',standardScope:'Standard scope',
  missingPlan:'Not configured',missingOrganization:'Organization unavailable',unknown:'Not provided',
  help:{objective:'Review your account assignments in this organization.',audience:['Members and administrators.'],
    whenToUse:['Check an assignment’s dates, source and scope.'],requiredInputs:['An accessible organization and an active session.'],
    whyItMatters:'Personal assignments may differ from the plan and administrator permissions.',
    howToRead:['Filter the register, open a row and check its status and dates. The record link remains valid while you can still read this assignment.'],
    recommendedActions:['Use Back to account access to return to your filters. If the read fails, retry or contact your administrator.'],
    commonMistakes:['A recorded status alone does not establish effective access to every module.'],
    practicalExample:'A suspended assignment can remain visible in the register with its dates and scope.'},
 },
} as const;

export function getAccountAccessCopy(language:string){return copy[language==='EN'?'EN':'FR'];}
