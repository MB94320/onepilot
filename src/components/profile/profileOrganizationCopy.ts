import type { ProfileModel } from '@/lib/profile/profileContract';

export const profileOrganizationQueryDefaults = { profile_organization: '' };
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function readProfileOrganization(organizations: readonly ProfileModel['organizations'][number][], values: readonly string[]) {
  if (values.length !== 1 || !idPattern.test(values[0])) return null;
  return organizations.find(organization => organization.id === values[0].toLowerCase()) ?? null;
}

export function profileOrganizationGrants(model: Pick<ProfileModel, 'grants' | 'unavailable'>, organizationId: string) {
  if (model.unavailable.includes('Accès ciblés')) return { state: 'unavailable' as const, rows: [] };
  const rows = model.grants.filter(grant => grant.organization_id === organizationId);
  return { state: rows.length ? 'ready' as const : 'empty' as const, rows };
}

const fr = {
  title:'Organisations et rôles', table:'Mes organisations', description:'Consultez vos appartenances et les règles d’accès ciblé chargées pour chaque organisation.',
  founder:'Autorité plateforme Founder / Platform Superadmin.', empty:'Aucune appartenance dans le lot chargé.',
  organization:'Organisation', role:'Rôle', status:'Statut', modules:'Modules', scopes:'Périmètres', effect:'Effet',
  fallbackScopes:'Selon le rôle et les accès ciblés', unknown:'Non renseigné',
  missing:'Organisation indisponible', missingDescription:'Cette organisation ne figure pas dans vos appartenances chargées.', back:'Retour aux organisations',
  grants:'Accès ciblés enregistrés', grantsUnavailable:'Source des accès ciblés indisponible', grantsUnavailableDetail:'Actualisez la page pour relancer la lecture.',
  noGrants:'Aucun accès ciblé dans le lot chargé pour cette organisation.', grantScope:'Ces règles enregistrées sont limitées au lot chargé. Le droit effectif reste évalué pour chaque action.',
  membershipCoverage:'Les appartenances affichées sont limitées au lot chargé.',
  help:{why:'Comprendre vos appartenances et examiner les accès ciblés associés.',contains:'Organisation, rôle, statut, modules et périmètres. La fiche indique le module, le type de périmètre et l’effet des règles chargées.',
    audience:'Utilisateur connecté à son propre compte.',actions:'Recherchez ou filtrez une organisation et ouvrez sa fiche. Après rechargement, elle reste ouverte si elle figure encore dans le lot autorisé. Pour revenir au registre, fermez la fiche.',
    relations:'L’appartenance et les règles ciblées éclairent vos accès. Les modules évaluent les droits effectifs au moment de chaque action.'},
  roles:{owner:'Propriétaire',tenant_owner:'Propriétaire',admin:'Administrateur',tenant_admin:'Administrateur',manager:'Responsable',member:'Membre',external:'Externe'},
  statuses:{active:'Actif',pending:'En attente',suspended:'Suspendu',revoked:'Révoqué',archived:'Archivé',expired:'Expiré'},
  effects:{allow:'Autorisation',deny:'Refus'},
};

const en:typeof fr = {
  title:'Organizations and roles', table:'My organizations', description:'Review your memberships and the scoped access rules loaded for each organization.',
  founder:'Founder / Platform Superadmin authority.', empty:'No memberships in the loaded results.',
  organization:'Organization', role:'Role', status:'Status', modules:'Modules', scopes:'Scopes', effect:'Effect',
  fallbackScopes:'Based on role and scoped access', unknown:'Not provided',
  missing:'Organization unavailable', missingDescription:'This organization is not in your loaded memberships.', back:'Back to organizations',
  grants:'Recorded scoped access rules', grantsUnavailable:'Scoped access source unavailable', grantsUnavailableDetail:'Refresh the page to retry.',
  noGrants:'No scoped access rules in the loaded results for this organization.', grantScope:'The list covers the loaded rules. Effective permissions are evaluated for each action.',
  membershipCoverage:'The list covers the loaded memberships.',
  help:{why:'Understand your memberships and review their scoped access rules.',contains:'Organization, role, status, modules and scopes. Details include the module, scope type and effect of each loaded rule.',
    audience:'Users signed in to their own account.',actions:'Search or filter for an organization and open its details. They stay open after reload if the organization is still in the authorized results. Close the details to return to the register.',
    relations:'Membership and scoped rules describe your access. Modules evaluate effective permissions when you take an action.'},
  roles:{owner:'Owner',tenant_owner:'Owner',admin:'Administrator',tenant_admin:'Administrator',manager:'Manager',member:'Member',external:'External'},
  statuses:{active:'Active',pending:'Pending',suspended:'Suspended',revoked:'Revoked',archived:'Archived',expired:'Expired'},
  effects:{allow:'Allow',deny:'Deny'},
};

export const getProfileOrganizationCopy = (language: string) => language === 'EN' ? en : fr;

export function profileOrganizationLabel(kind: 'roles' | 'statuses' | 'effects', code: string, language: string) {
  const copy = getProfileOrganizationCopy(language);
  const entries: Record<string, string> = copy[kind];
  return Object.hasOwn(entries, code) ? entries[code] : copy.unknown;
}
