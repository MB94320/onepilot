import { pulseDelayCostReply } from '@/lib/business/pulseDelayCostAnswer';
import { financeAuthoritySubmodules } from '@/lib/finance/authorization';
import { resourcePagedCollection } from '@/lib/hr/resourcePagedCollection';
import { PILOT_ROUTE_POLICIES } from '@/lib/server/authorization/pilotRoutes';
import { OrganizationAuthorizationError, requireOrganizationAccess } from '@/lib/server/authorization/requireOrganizationAccess';
import type { PulseSourceContext, PulseSourceOutcome } from './pulseOperationalSources';
import { readPulseScopedProject } from './pulseProjectChainSource';

async function readSource<T>(reader: () => Promise<T>) {
  try {
    return await reader();
  } catch (error) {
    const source = error instanceof Error && error.cause ? error.cause : error;
    if (error instanceof OrganizationAuthorizationError && [401,403,404].includes(error.status)
      || source && typeof source === 'object' && 'code' in source && source.code === '42501') return 'restricted' as const;
    return 'unavailable' as const;
  }
}

export async function readPulseDelayCost(context: PulseSourceContext, signal: AbortSignal): Promise<PulseSourceOutcome> {
  const { db, input, tenant, allowedModules } = context;
  const scope = await readPulseScopedProject(context, {
    FR: 'Sélectionnez un seul projet pour examiner ses retards et ses coûts.',
    EN: 'Select one project to review its delays and costs.',
  });
  if (scope.kind !== 'project') return scope;
  const { project, period } = scope;
  if (!period) return { kind: 'reply', reply: { status: 'insufficient', links: [],
    answer: input.language === 'EN' ? 'Specify the month to review.' : 'Indiquez le mois à examiner.' } };
  await requireOrganizationAccess({ orgId: tenant.id, ...PILOT_ROUTE_POLICIES.projectDetail,
    resource: { type: 'project', id: project.id } });
  const date = new Date(period + '-01T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth() + 1);
  const end = date.toISOString().slice(0, 10);
  const start = period + '-01';
  const dateScope = (revised: 'forecast_date' | 'replanned_date') =>
    'and('+revised+'.gte.'+start+','+revised+'.lt.'+end+
    '),and('+revised+'.is.null,planned_date.gte.'+start+',planned_date.lt.'+end+')';
  const [milestones, deliveries, costs] = await Promise.all([
    readSource(() => resourcePagedCollection((from,to) => db.from('project_milestones')
      .select('id,status,planned_date,forecast_date,actual_date',{ count: 'exact' })
      .or(dateScope('forecast_date'))
      .eq('organization_id',tenant.id).eq('project_id',project.id).is('archived_at',null)
      .order('id').range(from,to).abortSignal(signal), row => row.id, 300, 3000)),
    readSource(() => resourcePagedCollection((from,to) => db.from('project_deliverables')
      .select('id,status,planned_date,replanned_date,actual_delivery_date,accepted_date',{ count: 'exact' })
      .or(dateScope('replanned_date'))
      .eq('organization_id',tenant.id).eq('project_id',project.id).is('archived_at',null)
      .order('id').range(from,to).abortSignal(signal), row => row.id, 300, 3000)),
    readSource(async () => {
      if (!allowedModules.includes('finance')) return 'restricted' as const;
      await requireOrganizationAccess({ orgId: tenant.id, module: 'finance', submodule: financeAuthoritySubmodules.margins,
        action: 'view', authorizeMembershipRoles: false });
      const authority = await db.rpc('p6one_authorize' as never, {
        p_organization_id: tenant.id, p_module_key: 'finance', p_permission_key: 'READ',
        p_scope_key: 'project', p_scope_id: project.id,
      } as never).abortSignal(signal);
      if (authority.error) throw authority.error;
      if (typeof authority.data !== 'boolean') return 'unavailable' as const;
      if (!authority.data) return 'restricted' as const;
      const result = await db.from('project_financial_periods').select('period_start,period_end,actual_cost')
        .eq('organization_id', tenant.id).eq('project_id', project.id).is('archived_at',null)
        .gte('period_end',start).lt('period_start',end).order('id').limit(2).abortSignal(signal);
      if (result.error) throw result.error;
      return result.data;
    }),
  ]);
  return { kind: 'reply', reply: pulseDelayCostReply({
    language: input.language, organization: tenant.name, tenantSlug: tenant.slug ?? tenant.id,
    project, period, today: new Date().toISOString().slice(0,10), milestones, deliveries, costs,
  }) };
}
