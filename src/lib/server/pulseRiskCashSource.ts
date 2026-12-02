import { pulseRiskCashReply } from '@/lib/business/pulseRiskCashAnswer';
import { financeAuthoritySubmodules } from '@/lib/finance/authorization';
import { OrganizationAuthorizationError, requireOrganizationAccess } from '@/lib/server/authorization/requireOrganizationAccess';
import { readPulseRiskRows, type PulseSourceContext, type PulseSourceOutcome } from './pulseOperationalSources';
import { readPulseScopedProject } from './pulseProjectChainSource';

async function readSource<T>(reader: () => Promise<T>) {
  try {
    return await reader();
  } catch (error) {
    const detail = error instanceof Error && error.cause ? error.cause : error;
    if (error instanceof OrganizationAuthorizationError && [401,403,404].includes(error.status)
      || detail && typeof detail === 'object' && 'code' in detail && detail.code === '42501') return 'restricted' as const;
    return 'unavailable' as const;
  }
}

export async function readPulseRiskCash(context: PulseSourceContext, allowDemoExternalFounderFinanceRead: boolean,
  signal: AbortSignal): Promise<PulseSourceOutcome> {
  const { db, input, tenant, allowedModules } = context;
  const scope = await readPulseScopedProject(context, {
    FR: 'Sélectionnez un seul projet pour examiner ses risques et sa trésorerie.',
    EN: 'Select one project to review its risks and cash flow.',
  });
  if (scope.kind !== 'project') return scope;
  const { project, period } = scope;
  if (!period) return { kind: 'reply', reply: { status: 'insufficient', links: [],
    answer: input.language === 'EN' ? 'Specify the month to review.' : 'Indiquez le mois à examiner.' } };
  const start = period + '-01';
  const next = new Date(start + 'T00:00:00Z');
  next.setUTCMonth(next.getUTCMonth() + 1);
  const end = next.toISOString().slice(0, 10);

  const projectRead = async (module: 'quality' | 'finance') => {
    const decision = await db.rpc('p6one_authorize' as never, {
      p_organization_id: tenant.id, p_module_key: module, p_permission_key: 'READ',
      p_scope_key: 'project', p_scope_id: project.id,
    } as never).abortSignal(signal);
    if (decision.error) throw decision.error;
    if (typeof decision.data !== 'boolean') throw Error('PROJECT_READ_UNAVAILABLE');
    return decision.data;
  };
  const [risks, cash] = await Promise.all([
    readSource(async () => {
      if (!allowedModules.includes('quality') || !await projectRead('quality')) return 'restricted' as const;
      return readPulseRiskRows(db, tenant.id, [project.id], period);
    }),
    readSource(async () => {
      if (!allowedModules.includes('finance')) return 'restricted' as const;
      await requireOrganizationAccess({ orgId: tenant.id, module: 'finance', submodule: financeAuthoritySubmodules.cash,
        action: 'view', authorizeMembershipRoles: false, allowDemoExternalFounderFinanceRead });
      if (!await projectRead('finance')) return 'restricted' as const;
      const rows = await db.from('project_financial_periods').select('period_start,period_end,collected_amount,cash_outflow_amount')
        .eq('organization_id', tenant.id).eq('project_id', project.id).is('archived_at',null)
        .gte('period_end', start).lt('period_start', end).order('id').limit(2).abortSignal(signal);
      if (rows.error) throw rows.error;
      return rows.data;
    }),
  ]);

  return { kind: 'reply', reply: pulseRiskCashReply({
    language: input.language, organization: tenant.name, tenantSlug: tenant.slug ?? tenant.id, project, period, risks, cash,
  }) };
}
