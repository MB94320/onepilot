import type { AdminSection } from './adminContext';

export const adminSectionLabelsEn = {
  overview: 'Administration', analytics: 'Analytics', organizations: 'Organizations', users: 'Users & access',
  identities: 'Identities & resources', invitations: 'Invitations', subscriptions: 'Subscriptions', plans: 'Plans & pricing',
  seats: 'User licences', security: 'Security', sessions: 'Sessions', alerts: 'Alerts', audit: 'Audit', privacy: 'Privacy',
  settings: 'Settings', integrations: 'Integrations', help: 'Help',
} as const satisfies Record<AdminSection, string>;

export const adminMetricsCopy = {
  FR: {organizations:"Organisations",memberships:"Adhésions actives",members:"Membres actifs",subscriptions:"Abonnements actifs",
    grants:"Règles d’accès enregistrées",usedSeats:"Licences utilisées",pendingInvitations:"Invitations en attente",
    securityAlerts:"Alertes de sécurité",unavailable:"Indisponible",source:"Registre de référence · périmètre actif",
    coverageTitle:"Couverture des indicateurs",coverageDescription:"La synthèse analytique ne consolide pas les sessions ni les événements de sécurité."},
  EN: {organizations:"Organizations",memberships:"Active memberships",members:"Active members",subscriptions:"Active subscriptions",
    grants:"Recorded access rules",usedSeats:"Seats in use",pendingInvitations:"Pending invitations",
    securityAlerts:"Security alerts",unavailable:"Unavailable",source:"System of record · active scope",
    coverageTitle:"Indicator coverage",coverageDescription:"The analytics overview does not consolidate sessions or security events."},
} as const;

export const adminSeatRegistryCopy = {
  FR:{tenant:"Licences utilisateurs & utilisation",platform:"Organisations & licences utilisateurs",
    plan:"Plan",limit:"Limite technique",reserved:"Licences réservées",used:"Licences utilisées",available:"Licences disponibles",
    details:"Détail des licences",back:"Retour aux licences",row:"Licence utilisateur",
    help:{why:"Suivre les licences dans le périmètre autorisé.",contains:"Le registre présente le plan, la limite technique et les licences réservées, utilisées et disponibles.",
      actions:"Ouvrez une ligne pour lire ses mesures. Triez, filtrez et exportez le lot affiché selon vos droits.",
      relations:"Consultez Abonnements pour le plan commercial et Invitations pour les demandes qui réservent une licence."}},
  EN:{tenant:"User licences and usage",platform:"Organizations and user licences",
    plan:"Plan",limit:"Technical limit",reserved:"Reserved seats",used:"Seats in use",available:"Available seats",
    details:"Licence details",back:"Back to user licences",row:"User licence",
    help:{why:"Monitor user licences within the authorized scope.",contains:"The register shows the plan, technical limit, and reserved, used and available seats.",
      actions:"Open a row to read its measures. Sort, filter and export the displayed page according to your permissions.",
      relations:"Open Subscriptions for the commercial plan and Invitations for requests that reserve a seat."}},
} as const;

export const adminInvitationCopy = {
  FR: {
    details: 'Détail de l’invitation', missing: 'Invitation indisponible',
    missingDescription: 'Cette invitation ne figure pas dans le lot autorisé actuellement chargé.', back: 'Retour aux invitations',
    navigation: 'Navigation administration', platform: 'Administration plateforme', platformView: 'Vue plateforme',
    platformAuthority: 'Autorité Platform Superadmin', tenantOwner: 'Tenant Owner', tenantAdmin: 'Tenant Admin',
    organization: 'Organisation', email: 'Adresse e-mail', role: 'Rôle', modules: 'Modules préparés',
    status: 'État', delivery: 'Envoi', created: 'Création', firstName: 'Prénom', lastName: 'Nom',
    timeline: {title:'Dates du cycle',dates:{created:'Création enregistrée',sent:'Envoi enregistré',accepted:'Acceptation enregistrée',revoked:'Révocation enregistrée',expiry:'Échéance de validité'},
      expired:'Échéance dépassée',expiredDetail:'Cette invitation a dépassé son échéance et ne permet plus de rattacher un compte.',
      unknown:'Échéance non confirmée',unknownDetail:'La validité de cette invitation ne peut pas être établie à partir des dates enregistrées.',
      coverage:'Dates conservées dans le registre. L’envoi enregistré ne confirme ni la réception ni l’acceptation.',
      incomplete:'Dates à vérifier',incompleteDescription:'Certaines dates sont invalides ou incohérentes avec l’ordre des événements. Consultez l’audit pour vérifier le suivi.'},
    unavailable: 'Non renseigné', noModules: 'Aucun module préparé',
    noRows: 'Aucune invitation', noRowsDescription: 'Aucune invitation ne figure dans ce lot du périmètre autorisé.',
    sourceUnavailable: 'Source non disponible', sourceError: 'Actualisez ou contactez votre administrateur si le registre ne se charge pas.',
    prepare: 'Préparer une invitation', cancel: 'Annuler l’invitation', menu: 'Invitation',
    deliveryNotice: 'L’envoi d’e-mails n’est pas configuré.',
    commandUnavailable: 'La préparation et l’annulation des invitations sont indisponibles pour cette session.',
    reasonMinimum: 'Le motif doit comporter au moins 12 caractères.',
    prepared: 'Invitation préparée et confirmée. Aucun e-mail n’a été envoyé.',
    cancellation: 'Le siège réservé sera recalculé. L’historique restera visible dans l’audit.',
    cancellationReadbackTitle: 'État de l’annulation à vérifier',
    cancellationReadbackDetail: 'Relisez cette invitation pour connaître son état enregistré. Le motif reste disponible tant que ce dialogue est ouvert.',
    cancellationReadbackAction: 'Relire cette invitation',
    consultationScope: 'La copie porte sur le lot chargé après filtrage. L’export du registre est indisponible.',
    help: {
      why: 'Préparer et suivre les invitations dans le périmètre administratif autorisé.',
      contains: 'Le registre affiche l’adresse, le rôle, les modules préparés, la date et les états du cycle et d’envoi. La recherche, les filtres et la copie portent sur le lot chargé. L’export du registre est indisponible.',
      tenantAudience: 'Fondateur dans cette organisation, Tenant Owner et Tenant Admin autorisés. Le serveur contrôle le rôle, l’organisation et la hiérarchie pour chaque commande.',
      platformAudience: 'Platform Founder / Superadmin uniquement. Sélectionnez l’organisation cible avant de préparer une invitation.',
      actions: 'Renseignez l’e-mail, le rôle, les modules et le motif pour préparer une invitation. Ouvrez une ligne pour lire la fiche. Pour une invitation admissible, indiquez le motif et confirmez l’annulation. L’envoi d’e-mails n’est pas configuré.',
      relations: 'Une invitation peut réserver un siège. Vérifiez la capacité dans Licences utilisateurs et le résultat de chaque commande dans Audit. Après un résultat non confirmé, actualisez le registre avant de réessayer.',
    },
    statusLabels: {pending:'En attente', sent:'Envoyée', accepted:'Acceptée', expired:'Expirée', revoked:'Révoquée', failed:'Échec'},
    deliveryLabels: {READY_TO_SEND:'Préparée, non envoyée', SENT:'Envoyée', CANCELLED:'Annulée', UNAVAILABLE:'Envoi non confirmé'},
    roleLabels: {owner:'Tenant Owner', tenant_owner:'Tenant Owner', admin:'Tenant Admin', tenant_admin:'Tenant Admin', manager:'Manager', member:'Membre', external:'Externe'},
    errors: {
      TENANT_DENIED:'Cette organisation n’est pas autorisée.', ROLE_DENIED:'Votre rôle ne permet pas cette action.',
      ENTITLEMENT_DENIED:'Cette action n’est pas autorisée par votre abonnement.', VALIDATION_ERROR:'Vérifiez l’adresse, le rôle, les modules et le motif.',
      NOT_FOUND:'L’invitation n’existe plus dans ce périmètre.', CONFLICT:'L’état de l’invitation a changé. Actualisez avant de réessayer.',
      SEAT_LIMIT_EXCEEDED:'Aucun siège n’est disponible pour cette invitation.', MFA_REQUIRED:'La vérification en deux étapes est requise.',
      SESSION_REVOKED:'Votre session a été révoquée. Reconnectez-vous.', SESSION_REQUIRED:'Connectez-vous pour continuer.', FORBIDDEN:'Accès refusé.',
      ADMIN_CUTOVER_REQUIRED:'Le service d’administration des invitations est indisponible.',
      SOURCE_OF_TRUTH_UNAVAILABLE:'Le service d’administration des invitations est indisponible.',
      MUTATION_VERIFICATION_PENDING:'L’action a pu être enregistrée. Actualisez le registre pour vérifier son résultat avant de réessayer.',
      UNKNOWN:'L’action n’a pas été confirmée. Actualisez le registre et réessayez si nécessaire.',
    },
  },
  EN: {
    details: 'Invitation details', missing: 'Invitation unavailable',
    missingDescription: 'This invitation is not in the currently loaded authorised results.', back: 'Back to invitations',
    navigation: 'Administration navigation', platform: 'Platform administration', platformView: 'Platform view',
    platformAuthority: 'Platform Superadmin authority', tenantOwner: 'Tenant Owner', tenantAdmin: 'Tenant Admin',
    organization: 'Organization', email: 'Email address', role: 'Role', modules: 'Prepared modules',
    status: 'Status', delivery: 'Delivery', created: 'Created', firstName: 'First name', lastName: 'Last name',
    timeline: {title:'Lifecycle dates',dates:{created:'Creation recorded',sent:'Sending recorded',accepted:'Acceptance recorded',revoked:'Revocation recorded',expiry:'Validity deadline'},
      expired:'Validity deadline passed',expiredDetail:'This invitation is past its deadline and can no longer be used to link an account.',
      unknown:'Validity deadline unconfirmed',unknownDetail:'The recorded dates do not establish whether this invitation is valid.',
      coverage:'Dates recorded in the register. A recorded send does not confirm receipt or acceptance.',
      incomplete:'Check these dates',incompleteDescription:'Some dates are invalid or out of sequence. Review the audit log to verify what happened.'},
    unavailable: 'Not provided', noModules: 'No prepared modules',
    noRows: 'No invitations', noRowsDescription: 'This page contains no invitations in the authorised scope.',
    sourceUnavailable: 'Source unavailable', sourceError: 'Refresh or contact your administrator if the register fails to load.',
    prepare: 'Prepare an invitation', cancel: 'Cancel invitation', menu: 'Invitation',
    deliveryNotice: 'Email delivery is not configured.',
    commandUnavailable: 'Invitation preparation and cancellation are unavailable for this session.',
    reasonMinimum: 'Enter a reason of at least 12 characters.',
    prepared: 'Invitation prepared and verified. No email was sent.',
    cancellation: 'The reserved seat will be recalculated. The audit trail will retain the history.',
    cancellationReadbackTitle: 'Cancellation status to verify',
    cancellationReadbackDetail: 'Read this invitation again to check its recorded status. Your reason remains visible while this dialog is open.',
    cancellationReadbackAction: 'Read this invitation again',
    consultationScope: 'Copy applies to the loaded server page after filtering. Register export is unavailable.',
    help: {
      why: 'Prepare and track invitations within the authorised administrative scope.',
      contains: 'The register shows the address, role, prepared modules, date, lifecycle and delivery states. Search, filters and copy apply to the loaded server page. Register export is unavailable.',
      tenantAudience: 'Founder within this organization, Tenant Owner and authorised Tenant Admin. The server checks role, organization and hierarchy on every command.',
      platformAudience: 'Platform Founder / Superadmin only. Select the target organization before preparing an invitation.',
      actions: 'Enter the email address, role, modules and reason to prepare an invitation. Open a row to view its details. For an eligible invitation, provide a reason and confirm cancellation. Email delivery is not configured.',
      relations: 'An invitation can reserve a seat. Check capacity under User licences and look up command results in Audit. Refresh the register after an unconfirmed result before trying again.',
    },
    statusLabels: {pending:'Pending', sent:'Sent', accepted:'Accepted', expired:'Expired', revoked:'Revoked', failed:'Failed'},
    deliveryLabels: {READY_TO_SEND:'Prepared, not sent', SENT:'Sent', CANCELLED:'Cancelled', UNAVAILABLE:'Delivery unconfirmed'},
    roleLabels: {owner:'Tenant Owner', tenant_owner:'Tenant Owner', admin:'Tenant Admin', tenant_admin:'Tenant Admin', manager:'Manager', member:'Member', external:'External'},
    errors: {
      TENANT_DENIED:'This organization is not authorised.', ROLE_DENIED:'Your role does not permit this action.',
      ENTITLEMENT_DENIED:'Your subscription does not allow this action.', VALIDATION_ERROR:'Check the address, role, modules and reason.',
      NOT_FOUND:'The invitation no longer exists in this scope.', CONFLICT:'The invitation state changed. Refresh before trying again.',
      SEAT_LIMIT_EXCEEDED:'No seats are available for this invitation.', MFA_REQUIRED:'Two-step verification is required.',
      SESSION_REVOKED:'Your session was revoked. Sign in again.', SESSION_REQUIRED:'Sign in to continue.', FORBIDDEN:'Access denied.',
      ADMIN_CUTOVER_REQUIRED:'The invitation administration service is unavailable.',
      SOURCE_OF_TRUTH_UNAVAILABLE:'The invitation administration service is unavailable.',
      MUTATION_VERIFICATION_PENDING:'The action may have been recorded. Refresh the register to verify the outcome before trying again.',
      UNKNOWN:'The action was not confirmed. Refresh the register and try again if needed.',
    },
  },
} as const;

const definiteCancellationRefusals=new Set([
 'TENANT_DENIED','ROLE_DENIED','ENTITLEMENT_DENIED','VALIDATION_ERROR','NOT_FOUND','SEAT_LIMIT_EXCEEDED',
 'MFA_REQUIRED','SESSION_REVOKED','SESSION_REQUIRED','FORBIDDEN','ADMIN_CUTOVER_REQUIRED',
]);

export function invitationCancellationNeedsReadback(code:string){
 return !definiteCancellationRefusals.has(code);
}

type Language = keyof typeof adminInvitationCopy;
type Delivery = keyof (typeof adminInvitationCopy)['FR']['deliveryLabels'];

export function invitationDelivery(status: unknown, delivery: unknown): Delivery {
  if (delivery === 'SENT' || delivery === 'CANCELLED') return delivery;
  if (status === 'pending' && delivery === 'READY_TO_SEND') return 'READY_TO_SEND';
  return 'UNAVAILABLE';
}

export function invitationValueLabel(kind: 'statusLabels' | 'roleLabels', value: unknown, language: Language) {
  const copy = adminInvitationCopy[language];
  const labels: Record<string, string> = copy[kind];
  return typeof value === 'string' && Object.hasOwn(labels, value) ? labels[value] : copy.unavailable;
}

export function invitationCommandError(value: unknown, language: Language) {
  const labels: Record<string, string> = adminInvitationCopy[language].errors;
  return typeof value === 'string' && Object.hasOwn(labels, value) ? labels[value] : labels.UNKNOWN;
}
