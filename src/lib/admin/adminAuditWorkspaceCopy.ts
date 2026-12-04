import { formatP6DateTime } from '../p6-ui/formatters.ts';
import { adminDisplay } from './adminPresentation.ts';

const fr={
  details:'Détail de l’événement',back:'Retour au journal',unavailable:'Événement indisponible',
  unavailableDetail:'Cet événement ne figure pas dans le lot d’audit autorisé actuellement chargé.',
  sourceUnavailable:'Journal d’audit indisponible',sourceDetail:'Actualisez la lecture ou contactez votre administrateur.',
  empty:'Aucun événement dans ce lot',date:'Date',actor:'Acteur',authority:'Autorité de l’acteur',action:'Action',target:'Type de cible',result:'Résultat',reason:'Motif',eventId:'Identifiant de l’événement',targetId:'Identifiant de la cible',unknown:'Non renseigné',
  help:{why:'Consulter les traces administratives du périmètre autorisé.',contains:'Date, acteur, autorité, action, type de cible, résultat et motif lorsque la source les renseigne.',audience:'Administrateurs autorisés pour ce périmètre.',actions:'Triez et filtrez le lot chargé, puis ouvrez un événement. Fermez la fiche pour retrouver le lot et ses filtres. Changez de lot pour consulter d’autres événements.',relations:'Le journal conserve la trace des actions administratives. La fiche est en lecture seule.'},
  actions:{
    "admin.project_role_assignment.create":"Attribution d’un rôle additionnel",
    "admin.project_role_assignment.extend":"Prolongation d’un rôle additionnel",
    "admin.project_role_assignment.suspend":"Suspension d’un rôle additionnel",
    "admin.project_role_assignment.reactivate":"Réactivation d’un rôle additionnel",
    "admin.access_delegation.suspend":"Suspension d’une délégation",
    "admin.access_delegation.reactivate":"Réactivation d’une délégation",
    "admin.project_role_assignment.revoke":"Révocation d’un rôle additionnel",
    "admin.create_organization":"Création d’une entreprise de recette",
    "admin.rename_organization":"Modification de la désignation",
    "admin.transfer_company_owner":"Transfert de propriété de l’entreprise",
    "admin.create_plan_draft":"Création d’un brouillon d’offre",
    "admin.update_plan_draft":"Modification d’un brouillon d’offre",
    "admin.archive_plan_draft":"Archivage d’un brouillon d’offre",
    "admin.create_retention_draft":"Création d’un brouillon de conservation",
    "admin.update_retention_draft":"Modification d’un brouillon de conservation",
    "admin.archive_retention_draft":"Archivage d’un brouillon de conservation",
    "admin.extend_manual_subscription":"Prolongation d’une licence manuelle",
    "admin.suspend_manual_subscription":"Suspension d’une licence manuelle",
    "admin.reactivate_manual_subscription":"Réactivation d’une licence manuelle",
    "admin.revoke_manual_subscription":"Révocation d’une licence manuelle",
   'admin.publish_plan_version':'Publication d’une version d’offre','admin.assign_subscription':'Attribution d’un abonnement','admin.people.read':'Consultation de l’annuaire','admin.sessions.read':'Consultation des sessions','admin.suspend_membership':'Suspension d’une appartenance','admin.reactivate_membership':'Réactivation d’une appartenance','admin.set_membership_role':'Modification du rôle','admin.access_delegation.create':'Attribution d’une délégation', 'admin.access_delegation.extend':'Prolongation d’une délégation', 'admin.access_delegation.shorten':'Réduction de la durée d’une délégation', 'admin.access_delegation.revoke':'Révocation d’une délégation','admin.change_plan':'Changement de plan','admin.modify_profile':'Modification de l’identité','admin.set_membership_modules':'Modification des modules autorisés','admin.create_project_grant':'Création d’un accès ciblé','admin.revoke_project_grant':'Révocation d’un accès ciblé','admin.create_invitation':'Préparation d’une invitation','admin.cancel_invitation':'Annulation d’une invitation','admin.attach_resource':'Rattachement d’une ressource','admin.detach_resource':'Détachement d’une ressource','admin.create_privacy_request':'Création d’une demande de confidentialité','admin.cancel_privacy_request':'Annulation d’une demande de confidentialité'},
  beforeName:'Désignation précédente',afterName:'Nouvelle désignation',
  beforeRole:'Rôle précédent',afterRole:'Nouveau rôle',roles:{member:'Membre',admin:'Administrateur'},
  beforeOwner:'Propriétaire sortant devenu administrateur',afterOwner:'Administrateur devenu propriétaire',
  draftCode:'Code du brouillon',beforeDescription:'Description précédente',afterDescription:'Nouvelle description',
  beforeStatus:'État précédent',afterStatus:'Nouvel état',draftStatuses:{draft:'Brouillon',archived:'Archivé'},
  retentionCategory:'Catégorie de recette',beforeBasis:'Justification précédente',afterBasis:'Nouvelle justification',
  beforeMonths:'Durée précédente (mois)',afterMonths:'Nouvelle durée (mois)',
  fallbackAction:'Événement d’administration',
  results:{allow:'Autorisation',deny:'Refus',success:'Réussite',failure:'Échec'},
  targets:{account:'Compte',membership:'Appartenance',subscription:"Abonnement",role_assignment:"Attribution de rôle",session:'Session',organization:'Organisation',platform:'Plateforme',canonical_access_grants:'Accès ciblés','auth.users':'Compte',grant:'Accès ciblé',resource:'Ressource',invitation:'Invitation',privacy_request:'Demande de confidentialité'},
};
const en:typeof fr={
  details:'Event details',back:'Back to the audit log',unavailable:'Event unavailable',
  unavailableDetail:'This event is not in the currently loaded authorized audit results.',
  sourceUnavailable:'Audit log unavailable',sourceDetail:'Refresh the data or contact your administrator.',
  empty:'No events in this server page',date:'Date',actor:'Actor',authority:'Actor authority',action:'Action',target:'Target type',result:'Result',reason:'Reason',eventId:'Event ID',targetId:'Target ID',unknown:'Not provided',
  help:{why:'Review administrative records in the authorized scope.',contains:'Date, actor, authority, action, target type, result and reason where the source provides them.',audience:'Administrators authorized in this scope.',actions:'Sort and filter the loaded results, then open an event. Close it to return to the same page and filters. Change server pages to review other events.',relations:'The audit log records administrative actions. Event details are read-only.'},
  actions:{
    "admin.project_role_assignment.create":"Additional role assigned",
    "admin.project_role_assignment.extend":"Additional role extended",
    "admin.project_role_assignment.suspend":"Additional role suspended",
    "admin.project_role_assignment.reactivate":"Additional role reactivated",
    "admin.access_delegation.suspend":"Delegation suspended",
    "admin.access_delegation.reactivate":"Delegation reactivated",
    "admin.project_role_assignment.revoke":"Additional role revoked",
    "admin.create_organization":"Test organization created",
    "admin.rename_organization":"Organization name changed",
    "admin.transfer_company_owner":"Organization ownership transferred",
    "admin.create_plan_draft":"Offer draft created",
    "admin.update_plan_draft":"Offer draft updated",
    "admin.archive_plan_draft":"Offer draft archived",
    "admin.create_retention_draft":"Retention draft created",
    "admin.update_retention_draft":"Retention draft updated",
    "admin.archive_retention_draft":"Retention draft archived",
    "admin.extend_manual_subscription":"Manual licence extended",
    "admin.suspend_manual_subscription":"Manual licence suspended",
    "admin.reactivate_manual_subscription":"Manual licence reactivated",
    "admin.revoke_manual_subscription":"Manual licence revoked",
   'admin.publish_plan_version':'Plan version published','admin.assign_subscription':'Subscription assigned','admin.people.read':'Directory viewed','admin.sessions.read':'Sessions viewed','admin.suspend_membership':'Membership suspended','admin.reactivate_membership':'Membership reactivated','admin.set_membership_role':'Role changed','admin.access_delegation.create':'Delegation granted', 'admin.access_delegation.extend':'Delegation extended', 'admin.access_delegation.shorten':'Delegation shortened', 'admin.access_delegation.revoke':'Delegation revoked','admin.change_plan':'Plan changed','admin.modify_profile':'Identity changed','admin.set_membership_modules':'Authorized modules changed','admin.create_project_grant':'Scoped access created','admin.revoke_project_grant':'Scoped access revoked','admin.create_invitation':'Invitation prepared','admin.cancel_invitation':'Invitation cancelled','admin.attach_resource':'Resource linked','admin.detach_resource':'Resource unlinked','admin.create_privacy_request':'Privacy request created','admin.cancel_privacy_request':'Privacy request cancelled'},
  beforeName:'Previous name',afterName:'New name',
  beforeRole:'Previous role',afterRole:'New role',roles:{member:'Member',admin:'Administrator'},
  beforeOwner:'Outgoing owner, now administrator',afterOwner:'Administrator appointed as owner',
  draftCode:'Draft code',beforeDescription:'Previous description',afterDescription:'New description',
  beforeStatus:'Previous status',afterStatus:'New status',draftStatuses:{draft:'Draft',archived:'Archived'},
  retentionCategory:'Test category',beforeBasis:'Previous rationale',afterBasis:'New rationale',
  beforeMonths:'Previous period (months)',afterMonths:'New period (months)',
  fallbackAction:'Administrative event',
  results:{allow:'Allowed',deny:'Denied',success:'Succeeded',failure:'Failed'},
  targets:{account:'Account',membership:'Membership',subscription:"Subscription",role_assignment:"Role assignment",session:'Session',organization:'Organization',platform:'Platform',canonical_access_grants:'Scoped access','auth.users':'Account',grant:'Scoped access',resource:'Resource',invitation:'Invitation',privacy_request:'Privacy request'},
};
export const adminAuditWorkspaceCopy={FR:fr,EN:en};
const authority={platform_superadmin:'Platform Founder / Superadmin',tenant_owner:'Tenant Owner',tenant_admin:'Tenant Admin'} as const;

export function adminAuditDisplay(key:string,value:unknown,language:keyof typeof adminAuditWorkspaceCopy) {
  const copy=adminAuditWorkspaceCopy[language];
  if((key==='before_months'||key==='after_months')&&typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=1200)
    return new Intl.NumberFormat(language==='EN'?'en':'fr').format(value);
  const text=typeof value==='string'&&value.trim()?value:null;
  if(!text)return copy.unknown;
  if(key==='occurred_at')return formatP6DateTime(text,{locale:language==='EN'?'en':'fr',fallback:copy.unknown});
  if(key==='action_key'){
    if(Object.hasOwn(copy.actions,text))return copy.actions[text as keyof typeof copy.actions];
    return language==='FR'?String(adminDisplay(key,text)??copy.fallbackAction):copy.fallbackAction;
  }
  if(key==='result')return Object.hasOwn(copy.results,text)?copy.results[text as keyof typeof copy.results]:copy.unknown;
  if(key==='before_role'||key==='after_role')return text==='member'||text==='admin'?copy.roles[text]:copy.unknown;
  if(key==='before_status'||key==='after_status')return Object.hasOwn(copy.draftStatuses,text)?copy.draftStatuses[text as keyof typeof copy.draftStatuses]:copy.unknown;
  if(key==='target_type')return Object.hasOwn(copy.targets,text)?copy.targets[text as keyof typeof copy.targets]:copy.unknown;
  if(key==='authority_source')return Object.hasOwn(authority,text)?authority[text as keyof typeof authority]:copy.unknown;
  if(key==='actor_name'&&text==='Identité de l’acteur non disponible')return copy.unknown;
  return text;
}
