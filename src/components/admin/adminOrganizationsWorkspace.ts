import {adminUserSelection} from '../../lib/admin/adminUsersWorkspace.ts';
import {formatP6Date} from '../../lib/p6-ui/formatters.ts';

export const adminOrganizationsWorkspaceDefaults = {admin_organization: ''};

export function adminOrganizationSelection<Row extends {id: string}>(rows: readonly Row[], values: readonly string[]) {
  const selected = adminUserSelection(rows, values);
  return selected && rows.filter(row => row.id === selected.id).length === 1 ? selected : null;
}

export function adminOrganizationPaginationSearch(search: Pick<URLSearchParams, 'toString'>) {
  const params = new URLSearchParams(search.toString());
  params.delete('admin_organization');
  return params;
}

const fr = {
  name: 'Organisation', type: 'Type', slug: 'Identifiant d’URL', created: 'Créée le', reference: 'Référence',
  company: 'Entreprise', unknown: 'Non renseigné', unknownType: 'Type inconnu',
  details: 'Fiche de l’organisation', back: 'Revenir au registre',
  empty: 'Aucune organisation dans ce lot',
  unavailable: 'Organisation indisponible', unavailableDetail: 'Aucune organisation accessible ne correspond à cette référence.', detailSourceUnavailable: 'La lecture de cette fiche n’a pas pu être confirmée. Actualisez la page pour réessayer.',
  sourceUnavailable: 'Registre des organisations indisponible', sourceDetail: 'La lecture des organisations n’a pas pu être confirmée. Actualisez la page pour réessayer.',
  help: {
    why: 'Consulter les organisations de la plateforme.',
    contains: 'Nom, type et date de création de chaque organisation du lot chargé. La fiche affiche aussi son identifiant d’URL et sa référence.',
    audience: 'Founder ou superadministrateur de la plateforme.',
    actions: 'Recherchez une organisation par nom ou affinez le lot avec les filtres. Ouvrez sa fiche pour vérifier ses identifiants, et sa situation contractuelle avec une session renforcée. Revenez au registre pour retrouver les mêmes critères.',
    relations: 'L’identifiant d’URL est utilisé par les routes de l’organisation. Le type décrit l’organisation. Les abonnements et les droits d’accès se consultent dans leurs propres registres.',
  },
};

const en: typeof fr = {
  name: 'Organization', type: 'Type', slug: 'URL identifier', created: 'Created', reference: 'Reference',
  company: 'Company', unknown: 'Not provided', unknownType: 'Unknown type',
  details: 'Organization details', back: 'Back to the register',
  empty: 'No organizations on this page',
  unavailable: 'Organization unavailable', unavailableDetail: 'No accessible organization matches this reference.', detailSourceUnavailable: 'The organization details could not be loaded. Refresh the page to try again.',
  sourceUnavailable: 'Organization register unavailable', sourceDetail: 'The organizations could not be loaded. Refresh the page to try again.',
  help: {
    why: 'Review the organizations on the platform.',
    contains: 'Name, type and creation date for each organization on the loaded page. The details also show its URL identifier and reference.',
    audience: 'Platform Founder or Superadmin.',
    actions: 'Search by organization name or narrow the page using filters. Open the details to check its identifiers, and view its subscription status with an MFA session. Return to the register to keep the same criteria.',
    relations: 'The URL identifier is used by organization routes. Type describes the organization. Subscriptions and access rights are available in their own registers.',
  },
};

export const adminOrganizationsCopy = (language: string) => language === 'EN' ? en : fr;

export function adminOrganizationType(value: unknown) {
  return value === 'company' ? value : 'unknown';
}

export function adminOrganizationValue(key: string, value: unknown, language: string) {
  const copy = adminOrganizationsCopy(language);
  if (key === 'type') return adminOrganizationType(value) === 'company' ? copy.company : copy.unknownType;
  if (key === 'created_at') return formatP6Date(typeof value === 'string' ? value : null, {locale: language === 'EN' ? 'en' : 'fr', timeZone: 'UTC', fallback: copy.unknown});
  return typeof value === 'string' && value.trim() ? value : copy.unknown;
}
