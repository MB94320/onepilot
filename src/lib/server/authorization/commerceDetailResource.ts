import type { OrganizationResourceType } from './requireOrganizationAccessCore';

type Lookup = (table: string, documentType?: 'quote' | 'order') => Promise<boolean>;

/** Exact UUID + tenant lookups. This adapts identity only, never the edit policy. */
export async function commerceDetailResourceBelongs(type: OrganizationResourceType, lookup: Lookup) {
  if (type === 'project') return lookup('project_projects');
  const documentType = type === 'presale_offer' ? 'quote' : 'order';
  // A failed canonical query must throw: no silent fallback on backend failure.
  if (await lookup('commercial_documents', documentType)) return true;
  return lookup(type === 'presale_offer' ? 'offres' : 'commandes');
}
