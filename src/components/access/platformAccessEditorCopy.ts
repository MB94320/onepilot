const fr = {
  module: 'Module', accessLevel: 'Droit global', submodulePermissions: 'Droits par sous-module',
  fullModule: 'Module complet',
  levels: {view: 'Lecture', edit: 'Modification', admin: 'Administration'},
  expired: 'Expiré', expiring: 'À échéance', expiresSoon: 'Autorisations valides qui expirent dans les 30 jours.',
  expiryAlert: 'Échéances dans les 30 jours',
  modules: {pilotage:'Pilotage', commerce:'Commerce', projects:'Projet', hr:'RH', quality:'Qualité', finance:'Finance', workspace:'GED et outils'},
  page: {title:'Accès et partage', description:'Consultez les habilitations historiques que votre rôle peut lire.', admin:'Gérer les accès dans Administration'},
  register: {title:'Registre des habilitations', history:'Ce registre présente les habilitations historiques. Les opérations auditées sont disponibles dans Administration pour les rôles habilités.', empty:'Aucune habilitation dans ce périmètre.', detail:'Détail de l’habilitation', scope:'État de l’habilitation', all:'Tous les états', person:'Bénéficiaire', email:'E-mail', status:'Statut', starts:'Début', ends:'Fin', noEnd:'Sans échéance', identityUnknown:'Bénéficiaire non renseigné', active:'Actif', scheduled:'Planifié', suspended:'Suspendu', expired:'Expiré', archived:'Archivé', unknown:'Non renseigné', yes:'Oui', no:'Non', export:'Export enregistré', share:'Partage enregistré', effect:'Effet', allow:'Autorisation', deny:'Refus', reason:'Justification'},
  states: {load:'Chargement des habilitations…', error:'Impossible de charger les habilitations.', retry:'Réessayer', permission:'Votre rôle ne permet pas de lire ce registre.', session:'Votre session ne permet plus de lire le registre.', signIn:'Se reconnecter', context:'Organisation active indisponible.', filtered:'Aucun résultat pour les filtres choisis.', filteredDetail:'Modifiez ou réinitialisez les filtres.', incomplete:'Aucune ligne trouvée dans les données chargées.', emptyDetail:'Ce résultat porte sur les habilitations visibles dans votre périmètre.', partial:'Couverture partielle', partialDetail:'Le registre est limité aux habilitations consultables chargées. Les totaux restent indisponibles.'},
  pilotageScope: 'Périmètre : habilitations historiques Pilotage du tenant.',
  stats: {visible:'Habilitations lues', valid:'Habilitations valides', soon:'Expirent sous 30 jours', expired:'Habilitations expirées'},
  views: {label:'Espace accès et partage', pilotage:'Registre', analyses:'Analyses', alerts:'Alertes', noAlerts:'Aucune habilitation valide n’expire dans les 30 prochains jours.'},
  help: {description:'Vérifiez le bénéficiaire, le module, les droits déclarés et les dates.', analysis:'Les états sont calculés à partir de l’archivage, du statut et de la fenêtre de validité. Une habilitation expirée est distincte d’une échéance à venir.'},
};

const en: typeof fr = {
  module: 'Module', accessLevel: 'Default permission', submodulePermissions: 'Permissions by submodule',
  fullModule: 'Entire module',
  levels: {view: 'Read', edit: 'Edit', admin: 'Administration'},
  expired: 'Expired', expiring: 'Expiring soon', expiresSoon: 'Current grants that expire within 30 days.',
  expiryAlert: 'Expiring within 30 days',
  modules: {pilotage:'Executive management', commerce:'Sales', projects:'Project', hr:'HR', quality:'Quality', finance:'Finance', workspace:'Documents and tools'},
  page: {title:'Access and sharing', description:'Review historical access grants visible to your role.', admin:'Manage access in Administration'},
  register: {title:'Access register', history:'This register shows historical grants. Audited operations are available in Administration to roles with permission.', empty:'No grants in this scope.', detail:'Grant details', scope:'Grant status', all:'All statuses', person:'Recipient', email:'Email', status:'Status', starts:'Start', ends:'End', noEnd:'No expiry', identityUnknown:'Recipient unavailable', active:'Active', scheduled:'Scheduled', suspended:'Suspended', expired:'Expired', archived:'Archived', unknown:'Unavailable', yes:'Yes', no:'No', export:'Recorded export permission', share:'Recorded sharing permission', effect:'Effect', allow:'Allow', deny:'Deny', reason:'Reason'},
  states: {load:'Loading access grants…', error:'Access grants could not be loaded.', retry:'Try again', permission:'Your role does not allow access to this register.', session:'Your session can no longer read the register.', signIn:'Sign in again', context:'Active organization unavailable.', filtered:'No results match the selected filters.', filteredDetail:'Change or reset the filters.', incomplete:'No rows found in the records loaded.', emptyDetail:'This result covers the grants visible within your scope.', partial:'Partial coverage', partialDetail:'The register is limited to readable grants in the loaded data. Summary totals remain unavailable.'},
  pilotageScope: 'Scope: historical Pilotage grants for this organization.',
  stats: {visible:'Grants read', valid:'Current grants', soon:'Expiring within 30 days', expired:'Expired grants'},
  views: {label:'Access and sharing workspace', pilotage:'Register', analyses:'Analysis', alerts:'Alerts', noAlerts:'No current grants expire in the next 30 days.'},
  help: {description:'Check the recipient, module, recorded permissions and dates.', analysis:'Status uses archival, suspension and validity dates. Expired grants are counted separately from upcoming expirations.'},
};

export const getPlatformAccessCopy = (language: string) => language === 'EN' ? en : fr;

export function platformAccessExpiry(value: string | null | undefined, now: number) {
  const end = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(end)) return 'unspecified';
  if (end <= now) return 'expired';
  return end <= now + 30 * 86400000 ? 'soon' : 'later';
}

export function platformAccessState(row: {archived_at: string | null; status: string; starts_at: string; ends_at: string | null}, now: number) {
  if (row.archived_at) return 'archived';
  if (row.status === 'suspended') return 'suspended';
  if (row.status !== 'active') return 'unknown';
  if (platformAccessExpiry(row.ends_at, now) === 'expired') return 'expired';
  const start = Date.parse(row.starts_at);
  if (!Number.isFinite(start) || row.ends_at && !Number.isFinite(Date.parse(row.ends_at))) return 'unknown';
  return start > now ? 'scheduled' : 'active';
}
