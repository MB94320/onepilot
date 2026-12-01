import { pulseDeliveryBillingReply } from '@/lib/business/pulseDeliveryBillingAnswer';
import { pulseFinanceReply } from '@/lib/business/pulseFinanceAnswer';
import { financeAuthoritySubmodules } from '@/lib/finance/authorization';
import { resourcePagedCollection } from '@/lib/hr/resourcePagedCollection';
import { OrganizationAuthorizationError, requireOrganizationAccess } from '@/lib/server/authorization/requireOrganizationAccess';
import { readPulseScopedProject } from './pulseProjectChainSource';
import type { PulseSourceContext, PulseSourceOutcome } from './pulseOperationalSources';

const restrictedError = (error: unknown) => {
  const source = error instanceof Error ? error.cause : error;
  return !!source && typeof source === 'object' && 'code' in source && source.code === '42501';
};

export async function readPulseDeliveryBilling(
  context: PulseSourceContext, allowDemoExternalFounderFinanceRead: boolean,
): Promise<PulseSourceOutcome> {
  const { db, input, tenant, allowedModules } = context;
  const scoped = await readPulseScopedProject(context, {
    FR: 'Sélectionnez un seul projet ou indiquez sa référence pour examiner ses livraisons et sa facturation.',
    EN: 'Select one project or give its reference to review deliveries and billing together.',
  });
  if (scoped.kind !== 'project') return scoped;
  const { project, client, period } = scoped;
  const tenantSlug = tenant.slug ?? tenant.id;
  const tenantPath = '/' + encodeURIComponent(tenantSlug);
  const end = period ? new Date(period + '-01T00:00:00.000Z') : null;
  if (end) end.setUTCMonth(end.getUTCMonth() + 1);
  const fromDay = period ? period + '-01' : null;
  const untilDay = end?.toISOString().slice(0, 10);

  const readDeliveries = async () => {
    try {
      return await resourcePagedCollection((from, to) => {
        let query = db.from('project_deliverables')
          .select('id,code,project_id,actual_delivery_date,accepted_date,acceptance_decision', { count: 'exact' })
          .eq('organization_id', tenant.id).eq('project_id', project.id).is('archived_at', null);
        if (fromDay && untilDay) query = query.gte('actual_delivery_date', fromDay).lt('actual_delivery_date', untilDay);
        return query.order('actual_delivery_date', { ascending: false, nullsFirst: false }).order('id').range(from, to);
      }, row => row.id, 300, 3000);
    } catch (error) {
      return restrictedError(error) ? 'restricted' as const : 'unavailable' as const;
    }
  };
  const readBilling = async () => {
    if (!allowedModules.includes('finance')) return 'restricted' as const;
    try {
      await requireOrganizationAccess({ orgId: tenant.id, module: 'finance', submodule: financeAuthoritySubmodules.billing, action: 'view',
        authorizeMembershipRoles: false, allowDemoExternalFounderFinanceRead });
      const decision = await db.rpc('p6one_authorize' as never, {
        p_organization_id: tenant.id, p_module_key: 'finance', p_permission_key: 'READ',
        p_scope_key: 'project', p_scope_id: project.id,
      } as never);
      if (decision.error || typeof decision.data !== 'boolean') return 'unavailable' as const;
      if (!decision.data) return 'restricted' as const;
      const rows = await resourcePagedCollection((from, to) => {
        let query = db.from('project_financial_periods')
          .select('id,project_id,period_start,invoiced_amount,collected_amount,outstanding_amount', { count: 'exact' })
          .eq('organization_id', tenant.id).eq('project_id', project.id).is('archived_at', null);
        if (fromDay && untilDay) query = query.gte('period_start', fromDay).lt('period_start', untilDay);
        return query.order('period_start').order('id').range(from, to);
      }, row => row.id, 300, 3000);
      return pulseFinanceReply({
        language: input.language, organization: tenant.name, tenantPath, rows,
        projectCurrencies: new Map([[project.id, project.currency]]), intent: 'billing',
        selectedMonth: period, client, projectIds: [project.id], visibleProjectCount: 1,
      });
    } catch (error) {
      const denied = error instanceof OrganizationAuthorizationError && [401, 403, 404].includes(error.status);
      return denied || restrictedError(error) ? 'restricted' as const : 'unavailable' as const;
    }
  };
  const [deliveries, billing] = await Promise.all([readDeliveries(), readBilling()]);
  return {
    kind: 'reply',
    reply: pulseDeliveryBillingReply({ language: input.language, organization: tenant.name, tenantSlug, project, period, deliveries, billing }),
  };
}
