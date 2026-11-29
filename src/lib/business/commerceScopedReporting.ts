import type {CommercialOpportunityMetric, CommercialOrganizationMetric} from './commerceMetrics.ts';

type ReadError = {code?: string; message: string};
type ReadResult<T> = {data: T[] | null; error: ReadError | null; count: number | null};
type OpportunityResult<T> = ReadResult<T> & {readModel: 'current' | 'legacy'};
type Source = 'commercial_opportunities' | 'external_organizations';
type ProjectionReply = {data: unknown; error: unknown};

export function commerceTableAclMissing(error: ReadError | null, source: Source) {
  return error?.code === '42501' && error.message.trim() === `permission denied for table ${source}`;
}

function validCount(value: unknown, rows: unknown[]): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= rows.length && rows.length <= 500;
}

async function readProjection(organizationId: string, read: () => PromiseLike<ProjectionReply>) {
  let result: ProjectionReply;
  try {
    result = await read();
  } catch {
    return null;
  }
  if (result.error || !result.data || typeof result.data !== 'object') return null;
  const {organizationId: tenant, rows, organizations, count, organizationCount} = result.data as Record<string, unknown>;
  if (tenant !== organizationId || !Array.isArray(rows) || !Array.isArray(organizations) ||
      !validCount(count, rows) || !validCount(organizationCount, organizations)) return null;
  return {rows, organizations, count, organizationCount};
}

/** A table-level ACL may intentionally require the existing, tenant-guarded
 * business RPC instead. Authorization, RLS, transport and schema errors stay visible. */
export async function resolveScopedCommerceSources<T extends CommercialOpportunityMetric>(
  organizationId: string,
  opportunities: OpportunityResult<T>,
  organizations: ReadResult<CommercialOrganizationMetric>,
  read: () => PromiseLike<ProjectionReply>,
) {
  const opportunityAcl = commerceTableAclMissing(opportunities.error, 'commercial_opportunities');
  const organizationAcl = commerceTableAclMissing(organizations.error, 'external_organizations');
  if ((!opportunityAcl && !organizationAcl) ||
      (opportunities.error && !opportunityAcl) || (organizations.error && !organizationAcl)) return {opportunities, organizations};
  const projected = await readProjection(organizationId, read);
  if (!projected) return {opportunities, organizations};
  return {
    opportunities: {data: projected.rows as T[], error: null, count: projected.count, readModel: 'current' as const},
    organizations: {data: projected.organizations as CommercialOrganizationMetric[], error: null, count: projected.organizationCount},
  };
}

export async function resolveScopedOpportunitySource<T extends CommercialOpportunityMetric>(
  organizationId: string,
  opportunities: OpportunityResult<T>,
  read: () => PromiseLike<ProjectionReply>,
): Promise<OpportunityResult<T>> {
  if (!commerceTableAclMissing(opportunities.error, 'commercial_opportunities')) return opportunities;
  const projected = await readProjection(organizationId, read);
  if (!projected) return opportunities;
  return {data: projected.rows as T[], error: null, count: projected.count, readModel: 'current'};
}
