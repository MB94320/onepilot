import { pulseAuditLimit, pulseAuditReference, pulseAuditReply } from '@/lib/business/pulseAuditAnswer';
import { pulseChatIsFollowUp } from '@/lib/business/pulseChatContext';
import { auditRegistryReadAuthority } from './auditRegistryReadAuthority';
import type { PulseSourceContext, PulseSourceOutcome } from './pulseOperationalSources';
import { readPulseScopedProject } from './pulseProjectChainSource';

export async function readPulseAudit(context: PulseSourceContext, signal?: AbortSignal): Promise<PulseSourceOutcome> {
  const { db, input, tenant, allowedModules } = context;
  if (!allowedModules.includes('quality')) return { kind: 'denied' };
  const authority = await auditRegistryReadAuthority(db, tenant.id);
  if (authority !== 'allowed') return { kind: authority };

  const scope = await readPulseScopedProject(context, {
    FR: 'Sélectionnez un projet ou indiquez sa référence pour consulter ses audits.',
    EN: 'Select a project or provide its reference to look up its audits.',
  });
  if (scope.kind !== 'project') return scope;
  const { project, period } = scope;
  const projectRead = await db.rpc('p6_project_record_detail' as never, {
    p_tenant: tenant.id, p_project: project.id,
  } as never);
  if (projectRead.error) return { kind: projectRead.error.code === '42501' ? 'denied' : 'unavailable' };
  if (!projectRead.data) return { kind: 'denied' };

  const reference = pulseAuditReference(input.question, pulseChatIsFollowUp(input.question) ? input.previousQuestion : undefined);
  if (reference === false) return { kind: 'invalid' };
  let query = db.from('project_audits')
    .select('id,organization_id,project_id,audit_number,audit_title,audit_date,status,archived_at')
    .eq('organization_id', tenant.id).eq('project_id', project.id).is('archived_at', null);
  if (reference) query = query.eq('audit_number', reference);
  if (period) {
    const nextMonth = new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 1)).toISOString().slice(0, 10);
    query = query.gte('audit_date', period + '-01').lt('audit_date', nextMonth);
  }
  query = query.order('audit_date', { ascending: false, nullsFirst: false }).order('id').limit(pulseAuditLimit);
  const { data, error } = await (signal ? query.abortSignal(signal) : query);
  if (error || !data) return { kind: error?.code === '42501' ? 'denied' : 'unavailable' };
  if (data.some(row => row.organization_id !== tenant.id || row.project_id !== project.id || row.archived_at !== null
    || reference && row.audit_number !== reference || period && row.audit_date?.slice(0, 7) !== period)) {
    return { kind: 'denied' };
  }
  return { kind: 'reply', reply: pulseAuditReply({
    language: input.language, organization: tenant.name, tenantSlug: tenant.slug ?? tenant.id,
    project, period, reference, rows: data,
  }) };
}
