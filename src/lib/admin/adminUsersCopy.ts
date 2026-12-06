import {formatP6DateTime} from '../p6-ui/formatters.ts';

const fr={
 details:'Détail de l’utilisateur',unavailable:'Utilisateur indisponible',description:'Cet utilisateur ne figure pas dans le lot autorisé actuellement chargé.',back:'Retour aux utilisateurs',
 name:'Identité',email:'E-mail',role:'Rôle',status:'État',modules:'Modules',activity:'Dernière activité',mfa:'MFA',
 unknown:'Non renseigné',verified:'Vérifiée',notVerified:'Non vérifiée',noUsers:'Aucun utilisateur dans ce lot',sourceUnavailable:'Annuaire indisponible',sourceDescription:'Actualisez la lecture ou contactez votre administrateur.',
 accessSources:'Sources des droits d’accès',accessSourceRole:'Rôle principal · actions par défaut',
 accessSourceRule:'Règle explicite',accessSourceScope:'Périmètre',accessSourceActions:'Actions enregistrées',
 accessSourceUnavailable:'Une source des droits est indisponible.',
 accessSourceTruncated:'Les règles les plus récentes du lot sont affichées. Des règles plus anciennes peuvent exister.',
 openRulePages:'Parcourir les règles de ce compte',firstRulePage:'Première page',nextRulePage:'Page suivante',rulePage:(page:number,count:number)=>`Page ${page} · ${count} règles chargées`,
 accessSourceEmpty:'Aucune permission de rôle ni règle explicite dans les sources chargées.',
 accessSourceCoverage:'Le serveur vérifie les droits effectifs selon la licence, les restrictions, la session et l’objet demandé.',
 accessSourceInactiveMembership:'Adhésion inactive à la date de consultation. Les droits issus de cette adhésion sont indisponibles.',
 accessSourceExactRestriction:'Un refus en cours est enregistré pour cette action et ce périmètre.',
 recordedScope:'Périmètre enregistré',projectScope:'Projet',submoduleScope:'Sous-module',scopeReference:'Référence d’objet',
 ownProjectCheck:'Vérifier la lecture Projet avec ma session',
 ownOrderCheck:'Ouvrir la commande avec ma session',
 recipientOrderLink:'Copier le lien pour le bénéficiaire',
 recipientOrderCopied:'Lien copié. Le bénéficiaire peut l’ouvrir avec sa propre session.',
 recipientOrderCopyFailed:'Le lien n’a pas pu être copié.',
 ownProjectSelect:'Sélectionner un projet du périmètre chargé',
 ownProjectAllowed:'Lecture Projet autorisée par le résolveur pour cette session.',
 ownProjectDenied:'Lecture Projet refusée par le résolveur pour cette session.',
 ownProjectUnavailable:'La décision de lecture Projet est indisponible.',
 ownProjectSource:'Source de la décision',
 ownProjectSources:{role:'Rôle',grant:'Habilitation accordée',exact_delegation:'Délégation sur cet objet',consumer_guard:'Restriction du sous-module',explicit_deny:'Refus explicite',scope:'Périmètre',
  plan:'Licence',tenant_boundary:'Frontière d’organisation',identity:'Identité',founder_demo_tenant:'Autorité Founder DEMO'},
 sourcePageCoverage:'Les refus affichés correspondent aux règles de cette page.',
 memberships:'Appartenances par organisation',noMemberships:'Aucune appartenance dans le périmètre chargé.',organization:'Organisation',
 projectRules:'Règles de lecture Projet',noRules:'Aucune règle Projet enregistrée dans le lot chargé.',noRuleSource:'Les règles Projet sont indisponibles.',projectUnknown:'Projet non renseigné',allow:'Autorisation',deny:'Refus',
 rulesCoverage:'Règles autorisées du lot chargé. La validité temporelle est calculée à l’instant de consultation ; le droit effectif reste réévalué par le serveur pour chaque action.',
 membershipStart:'Début de l’adhésion (UTC)',membershipEnd:'Échéance de l’adhésion (UTC)',membershipRevokedAt:'Révocation de l’adhésion (UTC)',
 ruleValidity:'Période',grantStates:{current:'Dans sa période',scheduled:'Planifiée',expired:'Expirée',revoked:'Révoquée',invalid:'Période invalide'},
 allGrantStates:'Toutes les validités',ruleStarts:'Début (UTC)',ruleEnds:'Fin (UTC)',ruleRevoked:'Révocation (UTC)',ruleNoEnd:'Aucune fin enregistrée',
 allOrganizations:'Toutes les organisations du lot',allEffects:'Tous les effets',ruleEffect:'Effet de la règle',
 noFilteredMemberships:'Aucune appartenance pour cette organisation dans le lot chargé.',
 noFilteredRules:'Aucune règle Projet dans le périmètre filtré.',invalidFilters:'Un filtre de cette fiche n’est plus disponible.',
 invalidFiltersDetail:'Réinitialisez les filtres pour relire les résultats autorisés de cet utilisateur.',
 resetFilters:'Réinitialiser les filtres de la fiche',
 help:{why:'Consulter les identités, les adhésions et les sources d’habilitation du périmètre autorisé.',contains:'Identité, e-mail, rôles, état, modules, dernière activité et présence d’un facteur MFA vérifié.',audience:'Administrateurs autorisés dans le périmètre actif.',actions:'Recherchez et filtrez le lot chargé, puis ouvrez la fiche. Fermez la fiche pour revenir au même lot et à ses filtres. Les actions proposées sont soumises à une vérification serveur.',relations:'Dans la fiche tenant, les sources sont regroupées par module. Vérifiez le rôle principal, les règles explicites, la portée et les dates. La décision serveur tient aussi compte de la licence, de la session et des restrictions en vigueur.'},
 roles:{owner:'Propriétaire',tenant_owner:'Propriétaire',admin:'Administrateur',tenant_admin:'Administrateur',manager:'Responsable',member:'Membre',external:'Externe',executive_director:'Direction générale',finance_director:'Direction financière',hr_responsible:'Responsable RH','Platform Superadmin':'Platform Superadmin','Sans appartenance':'Sans appartenance'},
 statuses:{active:'Actif',pending:'En attente',suspended:'Suspendu',expired:'Expiré',revoked:'Révoqué',archived:'Archivé',invited:'Invité'},
};
const en:typeof fr={
 details:'User details',unavailable:'User unavailable',description:'This user is not in the currently loaded authorized results.',back:'Back to users',
 name:'Identity',email:'Email',role:'Role',status:'Status',modules:'Modules',activity:'Last activity',mfa:'MFA',
 unknown:'Not provided',verified:'Verified',notVerified:'Not verified',noUsers:'No users in this server page',sourceUnavailable:'Directory unavailable',sourceDescription:'Refresh the data or contact your administrator.',
 accessSources:'Access sources',accessSourceRole:'Primary role · default actions',
 accessSourceRule:'Explicit rule',accessSourceScope:'Scope',accessSourceActions:'Recorded actions',
 accessSourceUnavailable:'An access source is unavailable.',
 accessSourceTruncated:'This page shows the most recent rules. Older rules may exist.',
 openRulePages:'Browse this account’s rules',firstRulePage:'First page',nextRulePage:'Next page',rulePage:(page:number,count:number)=>`Page ${page} · ${count} rules loaded`,
 accessSourceEmpty:'No role permission or explicit rule in the loaded sources.',
 accessSourceCoverage:'The server checks effective permissions against licensing, restrictions, the session and the requested object.',
 accessSourceInactiveMembership:'Membership is inactive at the time of review. Permissions from this membership are unavailable.',
 accessSourceExactRestriction:'A current denial is recorded for this action and scope.',
 recordedScope:'Recorded scope',projectScope:'Project',submoduleScope:'Submodule',scopeReference:'Object reference',
 ownProjectCheck:'Check Project read access with my session',
 ownOrderCheck:'Open the order with my session',
 recipientOrderLink:'Copy link for the recipient',
 recipientOrderCopied:'Link copied. The recipient can open it in their own session.',
 recipientOrderCopyFailed:'The link could not be copied.',
 ownProjectSelect:'Select a project from the loaded scope',
 ownProjectAllowed:'The authorization resolver allowed Project read access for this session.',
 ownProjectDenied:'The authorization resolver denied Project read access for this session.',
 ownProjectUnavailable:'The Project read decision is unavailable.',
 ownProjectSource:'Decision source',
 ownProjectSources:{role:'Role',grant:'Granted rule',exact_delegation:'Delegation on this object',consumer_guard:'Submodule restriction',explicit_deny:'Explicit denial',scope:'Scope',
  plan:'Licence',tenant_boundary:'Organization boundary',identity:'Identity',founder_demo_tenant:'Founder DEMO authority'},
 sourcePageCoverage:'The displayed denials are based on the rules on this page.',
 memberships:'Memberships by organization',noMemberships:'No memberships in the loaded scope.',organization:'Organization',
 projectRules:'Project read rules',noRules:'No Project rules in the loaded results.',noRuleSource:'Project rules are unavailable.',projectUnknown:'Project not provided',allow:'Allow',deny:'Deny',
 rulesCoverage:'Authorized rules from the loaded results. Temporal validity is calculated at consultation time; the server still re-evaluates effective permission for every action.',
 membershipStart:'Membership starts (UTC)',membershipEnd:'Membership expires (UTC)',membershipRevokedAt:'Membership revoked (UTC)',
 ruleValidity:'Period',grantStates:{current:'Within its dates',scheduled:'Scheduled',expired:'Expired',revoked:'Revoked',invalid:'Invalid window'},
 allGrantStates:'All validity states',ruleStarts:'Starts (UTC)',ruleEnds:'Ends (UTC)',ruleRevoked:'Revoked (UTC)',ruleNoEnd:'No end recorded',
 allOrganizations:'All organizations in the loaded results',allEffects:'All effects',ruleEffect:'Rule effect',
 noFilteredMemberships:'No membership for this organization in the loaded results.',
 noFilteredRules:'No Project rules in the filtered scope.',invalidFilters:'A filter for this record is no longer available.',
 invalidFiltersDetail:'Reset the filters to review the authorized results for this user.',
 resetFilters:'Reset record filters',
 help:{why:'Review identities, memberships and access sources in the authorized scope.',contains:'Identity, email, roles, status, modules, last activity and presence of a verified MFA factor.',audience:'Administrators authorized in the active scope.',actions:'Search and filter the loaded results, then open a user. Close the details to return to the same page and filters. The server checks any available action.',relations:'In the tenant record, sources are grouped by module. Check the primary role, explicit rules, scope and dates. The server decision also considers the licence, session and active restrictions.'},
 roles:{owner:'Owner',tenant_owner:'Owner',admin:'Administrator',tenant_admin:'Administrator',manager:'Manager',member:'Member',external:'External',executive_director:'Chief executive',finance_director:'Finance director',hr_responsible:'HR manager','Platform Superadmin':'Platform Superadmin','Sans appartenance':'No membership'},
 statuses:{active:'Active',pending:'Pending',suspended:'Suspended',expired:'Expired',revoked:'Revoked',archived:'Archived',invited:'Invited'},
};
export const adminUsersCopy={FR:fr,EN:en};

export function adminUserValue(key:string,value:unknown,language:keyof typeof adminUsersCopy){
 const copy=adminUsersCopy[language];
 if(key==='mfa')return value===true?copy.verified:value===false?copy.notVerified:copy.unknown;
 if(typeof value!=='string'||!value.trim()||value==='Non renseigné')return copy.unknown;
 if(key==='last_activity')return formatP6DateTime(value,{locale:language==='EN'?'en':'fr',fallback:copy.unknown});
 if(key==='role')return [...new Set(value.split(/,\s*/).map(role=>Object.hasOwn(copy.roles,role)?copy.roles[role as keyof typeof copy.roles]:copy.unknown))].join(', ');
 if(key==='status')return Object.hasOwn(copy.statuses,value)?copy.statuses[value as keyof typeof copy.statuses]:copy.unknown;
 if(key==='organization'&&value==='Vue plateforme')return language==='EN'?'Platform view':value;
 return value;
}

export function adminUserScopedRows<T extends {organization_id:string}>(rows:readonly T[],scope:'tenant'|'platform',tenantId:string|null) {
 return rows.filter(row=>scope==='platform'||(tenantId!==null&&row.organization_id===tenantId));
}
