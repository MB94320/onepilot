import { assistantProjectId } from '@/lib/business/assistantProjectFacts';
import { pulseBusinessScope } from '@/lib/business/pulseFinanceAnswer';
import { pulseProjectReferenceMatches, pulseRiskReply } from '@/lib/business/pulseOperationalAnswer';
import { pulseProjectChainReply } from '@/lib/business/pulseProjectChainAnswer';
import { projectHandoverOrderId, projectOpportunityId } from '@/lib/projects/projectSemantics';
import { readPulseRiskRows, type PulseSourceContext, type PulseSourceOutcome } from './pulseOperationalSources';

export async function readPulseProjectChain(context: PulseSourceContext): Promise<PulseSourceOutcome> {
  const { db, input, tenant, allowedModules } = context;
  if (!allowedModules.includes('projects')) return { kind: 'denied' };
  const { refs, client, period } = pulseBusinessScope(input);
  if (!refs) return { kind: 'invalid' };
  if (refs.length !== 1) return {
    kind: 'reply',
    reply: {
      status: 'insufficient',
      answer: input.language === 'EN'
        ? 'Select one project or give its reference to check its order and risks together.'
        : 'Sélectionnez un seul projet ou indiquez sa référence pour rapprocher sa commande et ses risques.',
      links: [],
    },
  };
  const reference = refs[0];
  const projectId = assistantProjectId(reference);
  let query = db.from('project_projects')
    .select('id,code,name,opportunity_id,source_type,source_id,source_snapshot')
    .eq('organization_id', tenant.id).is('archived_at', null);
  query = projectId ? query.eq('id', projectId) : query.eq('code', reference);
  if (client) query = query.eq('client_id', client);
  const record = await query.maybeSingle();
  if (record.error) return { kind: record.error.code === '42501' ? 'denied' : 'unavailable' };
  const project = record.data;
  if (!project || !pulseProjectReferenceMatches(project, reference)) return { kind: 'denied' };
  const decision = await db.rpc('p6one_authorize' as never, {
    p_organization_id: tenant.id, p_module_key: 'projects', p_permission_key: 'READ',
    p_scope_key: 'project', p_scope_id: project.id,
  } as never);
  if (decision.error || typeof decision.data !== 'boolean') return { kind: 'unavailable' };
  if (!decision.data) return { kind: 'denied' };

  const tenantPath = '/' + encodeURIComponent(tenant.slug ?? tenant.id);
  const readOrder = async () => {
    if (!allowedModules.includes('commerce')) return 'restricted' as const;
    const permission = await db.rpc('p6one_authorize' as never, {
      p_organization_id: tenant.id, p_module_key: 'commerce', p_permission_key: 'READ',
    } as never);
    if (permission.error || typeof permission.data !== 'boolean') return 'unavailable' as const;
    if (!permission.data) return 'restricted' as const;
    const id = projectHandoverOrderId(project);
    const opportunityId = projectOpportunityId(project);
    if (!id || !opportunityId) return 'unconfirmed' as const;
    const result = await db.from('commercial_documents').select('id,reference')
      .eq('organization_id', tenant.id).eq('id', id).eq('opportunity_id', opportunityId)
      .eq('document_type', 'order').neq('status', 'ARCHIVED').maybeSingle();
    if (result.error) return result.error.code === '42501' ? 'restricted' as const : 'unavailable' as const;
    return result.data ?? 'unconfirmed' as const;
  };
  const readRisks = async () => {
    if (!allowedModules.includes('quality')) return 'restricted' as const;
    try {
      const rows = await readPulseRiskRows(db, tenant.id, [project.id], period);
      return pulseRiskReply({
        language: input.language, organization: tenant.name, tenantPath, period, rows, projectIds: [project.id],
      });
    } catch (error) {
      const cause = error instanceof Error ? error.cause : null;
      if (cause && typeof cause === 'object' && 'code' in cause && cause.code === '42501') return 'restricted' as const;
      return 'unavailable' as const;
    }
  };

  const [order, risks] = await Promise.all([readOrder(), readRisks()]);
  const reply = pulseProjectChainReply({ language: input.language, organization: tenant.name, tenantPath, project, order, risks });
  return { kind: 'reply', reply };
}
