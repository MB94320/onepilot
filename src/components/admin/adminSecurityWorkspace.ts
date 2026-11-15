import {adminUsersCopy, adminUserValue} from '../../lib/admin/adminUsersCopy.ts';
import {adminUserSelection} from '../../lib/admin/adminUsersWorkspace.ts';

export const adminAlertSourceParameter = 'admin_alert_source';
export const adminSecurityWorkspaceDefaults = {admin_security_user: '', [adminAlertSourceParameter]: ''};
type SecurityRow = {id: string; organization_id?: string | null};

export function adminSecuritySelection<Row extends SecurityRow>(rows: readonly Row[], values: readonly string[], tenantId: string | null) {
  const selected = adminUserSelection(rows, values);
  if (!selected || rows.filter(row => row.id === selected.id).length !== 1) return null;
  return tenantId === null || selected.organization_id === tenantId ? selected : null;
}

export function adminSecurityPaginationSearch(search: Pick<URLSearchParams, 'toString'>) {
  const params = new URLSearchParams(search.toString());
  params.delete('admin_security_user');
  params.delete(adminAlertSourceParameter);
  return params;
}

const fr = {
  account: 'Compte', authority: 'Autorité', status: 'État', mfa: 'Facteur MFA vérifié',
  activity: 'Dernière activité (UTC)', details: 'Sécurité du compte', back: 'Revenir au registre',
  backToAlert: 'Revenir à l’alerte source', backToAlerts: 'Revenir au lot d’alertes',
  empty: 'Aucun compte dans ce lot', unavailable: 'Compte indisponible',
  unavailableDetail: 'Ce compte ne figure pas dans le lot autorisé actuellement chargé.',
  sourceUnavailable: 'Registre de sécurité indisponible',
  sourceDetail: 'La lecture du registre n’a pas pu être confirmée. Actualisez la page pour réessayer.',
  help: {
    why: 'Consulter l’état des comptes et vérifier la présence d’un facteur MFA vérifié.',
    contains: 'Identité, autorités enregistrées, état du compte, facteur MFA vérifié et dernière activité enregistrée en UTC pour les comptes du lot courant.',
    audience: 'Administrateurs habilités dans le périmètre actif.',
    actions: 'Filtrez le lot par état, autorité ou présence d’un facteur MFA vérifié. Ouvrez la fiche d’un compte puis fermez-la pour reprendre le même lot et les mêmes filtres.',
    relations: 'Consultez Sessions pour connaître le niveau d’authentification d’une session. Si vous venez d’une alerte, revenez au même lot pour poursuivre sa revue.',
  },
};
const en: typeof fr = {
  account: 'Account', authority: 'Authority', status: 'Status', mfa: 'Verified MFA factor',
  activity: 'Last activity (UTC)', details: 'Account security', back: 'Back to the register',
  backToAlert: 'Back to the source alert', backToAlerts: 'Back to the alerts page',
  empty: 'No accounts on this page', unavailable: 'Account unavailable',
  unavailableDetail: 'This account is absent from the authorized page currently loaded.',
  sourceUnavailable: 'Security register unavailable',
  sourceDetail: 'The register could not be loaded. Refresh the page to try again.',
  help: {
    why: 'Review account status and check whether a verified MFA factor exists.',
    contains: 'Account identity, recorded authorities, account status, verified MFA factor and last recorded activity in UTC on the current page.',
    audience: 'Authorized administrators in the active scope.',
    actions: 'Filter the page by status, authority or presence of a verified MFA factor. Open and close an account to return to the same page and filters.',
    relations: 'Open Sessions to check a session’s assurance level. If you started from an alert, return to the same page to continue reviewing it.',
  },
};

export const adminSecurityCopy = (language: keyof typeof adminUsersCopy) => language === 'EN' ? en : fr;

export function adminSecurityFacet(key: string, value: unknown) {
  if (key === 'mfa') return value === true ? 'verified' : value === false ? 'unverified' : 'unknown';
  return typeof value === 'string' && value.trim() ? value : 'unknown';
}

export const adminSecurityValue = adminUserValue;
