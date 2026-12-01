import { pulseClosureReply } from '@/lib/business/pulseClosureAnswer';
import { financeAuthoritySubmodules } from '@/lib/finance/authorization';
import { financeClosureReview, type FinanceClosureSourceRow } from '@/lib/finance/closureReview';
import { resourcePagedCollection } from '@/lib/hr/resourcePagedCollection';
import { OrganizationAuthorizationError, requireOrganizationAccess } from '@/lib/server/authorization/requireOrganizationAccess';
import type { PulseSourceContext, PulseSourceOutcome } from './pulseOperationalSources';
import { readPulseScopedProject } from './pulseProjectChainSource';

export async function readPulseClosure(
  context: PulseSourceContext, allowDemoExternalFounderFinanceRead: boolean, signal?: AbortSignal,
): Promise<PulseSourceOutcome> {
  const { db, input, tenant, allowedModules } = context;
  if (!allowedModules.includes('finance')) return { kind: 'denied' };
  const scope = await readPulseScopedProject(context, {
    FR: 'Sélectionnez un seul projet pour la revue de clôture.',
    EN: 'Select one project for the closing review.',
  });
  if (scope.kind !== 'project') return scope;
  const { project, period } = scope;
  const access = { orgId: tenant.id, module: 'finance', action: 'view',
    authorizeMembershipRoles: false, allowDemoExternalFounderFinanceRead } as const;
  await requireOrganizationAccess({ ...access, submodule: financeAuthoritySubmodules.margins });
  const authority = db.rpc('p6one_authorize' as never, {
    p_organization_id: tenant.id, p_module_key: 'finance', p_permission_key: 'READ',
    p_scope_key: 'project', p_scope_id: project.id,
  } as never);
  const decision = await (signal ? authority.abortSignal(signal) : authority);
  if (decision.error || typeof decision.data !== 'boolean') return { kind: 'unavailable' };
  if (!decision.data) return { kind: 'denied' };
  if (!period) return { kind: 'reply', reply: {
    status: 'insufficient', links: [],
    answer: input.language === 'EN' ? 'Choose the month to review.' : 'Indiquez le mois de clôture à examiner.',
  } };

  const start = period + '-01';
  const endDate = new Date(start + 'T00:00:00.000Z');
  endDate.setUTCMonth(endDate.getUTCMonth() + 1);
  const end = endDate.toISOString().slice(0, 10);
  const toSourceRow = (row: FinanceClosureSourceRow['period'] & { id: string; invoice_date?: unknown }): FinanceClosureSourceRow => ({
    id: row.id, projectId: project.id, projectCode: project.code, projectLabel: project.name,
    currency: project.currency, period: row, invoiceDate: row.invoice_date,
  });
  const query = db.from('project_financial_periods').select('id,period_start,production_amount,invoiced_amount,unbilled_revenue_amount,pca_amount')
    .eq('organization_id', tenant.id).eq('project_id', project.id).is('archived_at', null)
    .gte('period_start', start).lt('period_start', end).order('id').limit(2);
  const periodRows = await (signal ? query.abortSignal(signal) : query);
  if (periodRows.error || !periodRows.data) return { kind: periodRows.error?.code === '42501' ? 'denied' : 'unavailable' };
  const rows = periodRows.data.map(toSourceRow);
  const [review] = financeClosureReview(rows, []);

  const readInvoiceContext = async () => {
    if (rows.length !== 1 || review.fae === null || review.fae <= 0) return 'not-needed' as const;
    try {
      await requireOrganizationAccess({ ...access, submodule: financeAuthoritySubmodules.billing });
      const invoiceRows = await resourcePagedCollection((from, to) => {
        const invoices = db.from('project_financial_periods').select('id,period_start,invoice_reference,invoice_date,invoiced_amount', { count: 'exact' })
          .eq('organization_id', tenant.id).eq('project_id', project.id).is('archived_at', null)
          .not('invoice_reference', 'is', null).not('invoice_date', 'is', null).gt('invoiced_amount', 0)
          .neq('id', rows[0].id).order('id').range(from, to);
        return signal ? invoices.abortSignal(signal) : invoices;
      }, row => row.id, 300, 3000);
      return invoiceRows.map(toSourceRow);
    } catch (error) {
      const cause = error instanceof Error ? error.cause : null;
      const denied = error instanceof OrganizationAuthorizationError && [401, 403, 404].includes(error.status)
        || cause && typeof cause === 'object' && 'code' in cause && cause.code === '42501';
      return denied ? 'restricted' as const : 'unavailable' as const;
    }
  };
  return { kind: 'reply', reply: pulseClosureReply({
    language: input.language, organization: tenant.name, tenantPath: '/' + encodeURIComponent(tenant.slug ?? tenant.id),
    project, period, rows, invoiceContext: await readInvoiceContext(),
  }) };
}
