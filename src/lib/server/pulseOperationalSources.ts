import type { createClient } from '@/lib/supabase/server';
import { pulseBusinessScope, type PulseBusinessInput, type PulseBusinessReply } from '@/lib/business/pulseFinanceAnswer';
import { pulseCapacityDateRange, pulseCapacityReply, pulseProjectReferenceMatches, pulseRiskReply } from '@/lib/business/pulseOperationalAnswer';
import { nexaStaffingProject, nexaStaffingWeek } from '@/lib/hr/nexaFounderRecords';
import { resourcePagedCollection } from '@/lib/hr/resourcePagedCollection';
import { projectStaffingReferences, readProjectResourceScope } from '@/lib/projects/projectResourceScope';
import { formatP6Month } from '@/lib/p6-ui/formatters';
import { readStaffingCapacityTotals } from '@/lib/projects/staffingCapacityTotals';

type StaffDb = Awaited<ReturnType<typeof createClient>>;
export type PulseSourceContext = {
  db: StaffDb; input: PulseBusinessInput; tenant: { id: string; slug: string | null; name: string };
  allowedModules: readonly string[]; nexaDemo: boolean;
};
export type PulseSourceOutcome = { kind: 'denied' | 'unavailable' | 'invalid' } | { kind: 'reply'; reply: PulseBusinessReply };

export async function readPulseOperationalSource(context: PulseSourceContext, topic: 'risks' | 'capacity'): Promise<PulseSourceOutcome> {
  const { db, input, tenant, allowedModules, nexaDemo } = context;
  const tenantPath = '/' + encodeURIComponent(tenant.slug ?? tenant.id);
  const scope = pulseBusinessScope(input);
  const { refs, client, period } = scope;
  if (refs === null) return { kind: 'invalid' };

  if (topic === 'capacity') {
    if (!allowedModules.includes('projects') || !allowedModules.includes('resources')) return { kind: 'denied' };
    const exactDateRange = pulseCapacityDateRange(input.question);
    if (exactDateRange === false) return { kind: 'invalid' };
    const useDemo = nexaDemo && !client && !refs.length && !period && !exactDateRange;
    const projectReference = useDemo ? nexaStaffingProject : refs.length === 1 ? refs[0] : null;
    const lastDay = period ? new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0)).toISOString().slice(0,10) : null;
    const dateRange = useDemo ? nexaStaffingWeek : exactDateRange ?? (period && lastDay ? { from: period + '-01', to: lastDay } : null);
    if (!projectReference || !dateRange) {
      const english = input.language === 'EN';
      const requestedMonth = period ? formatP6Month(period + '-01', {locale: english ? 'en' : 'fr'}) : null;
      const scopeMessage = requestedMonth ? (english ? 'Requested month: ' : 'Mois demandé : ') + requestedMonth + '. ' : '';
      return { kind: 'reply', reply: {
        status: 'insufficient', links: [{ href: tenantPath + '/projects', label: english ? 'Project sources' : 'Projets sources' }],
        answer: scopeMessage + (english
          ? 'Select one readable project and a month, or enter two dates in YYYY-MM-DD format (up to 92 days apart). The project staffing source does not consolidate shared resources across projects.'
          : 'Choisissez un projet lisible et un mois, ou saisissez deux dates au format AAAA-MM-JJ espacées de 92 jours au plus. La source Staffing projet ne consolide pas les ressources partagées entre plusieurs projets.'),
      } };
    }

    const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(projectReference);
    let query = db.from('project_projects').select('id,code').eq('organization_id', tenant.id).is('archived_at', null);
    query = uuid ? query.eq('id', projectReference.toLowerCase()) : query.ilike('code', projectReference);
    if (client) query = query.eq('client_id', client);
    const record = await query.maybeSingle();
    if (record.error) return { kind: 'unavailable' };
    if (!record.data || !pulseProjectReferenceMatches(record.data, projectReference)) return { kind: 'denied' };
    const candidate = await readProjectResourceScope((name, args) => db.rpc(name as never, args as never), tenant.id, record.data.id);
    const project = projectStaffingReferences(candidate, record.data.id);
    if (project.kind === 'denied' || project.kind === 'not-found') return { kind: 'denied' };
    if (project.kind !== 'available') return { kind: 'unavailable' };
    const result = await db.rpc('p6one_project_staffing_capacity' as never, {
      p_organization_id: tenant.id, p_project_id: project.references.project.id, p_from: dateRange.from, p_to: dateRange.to,
    } as never);
    if (result.error?.code === '42501') return { kind: 'denied' };
    const metrics = result.error ? null : readStaffingCapacityTotals(result.data, dateRange.from, dateRange.to);
    return metrics ? { kind: 'reply', reply: pulseCapacityReply({
      language: input.language, organization: tenant.name, tenantPath, project: project.references.project, metrics,
    }) } : { kind: 'unavailable' };
  }

  if (!allowedModules.includes('quality') || !allowedModules.includes('projects')) return { kind: 'denied' };
  let projectsQuery = db.from('project_projects').select('id,code', { count: 'exact' })
    .eq('organization_id', tenant.id).is('archived_at', null);
  if (client) projectsQuery = projectsQuery.eq('client_id', client);
  const projects = await projectsQuery.order('id').limit(128);
  if (projects.error || projects.count === null || !projects.data || projects.count > projects.data.length) return { kind: 'unavailable' };
  const matching = refs.length ? projects.data.filter(project => refs.some(ref => pulseProjectReferenceMatches(project, ref))) : projects.data;
  if (refs.length && matching.length !== refs.length) return { kind: 'denied' };

  const ids: string[] = [];
  for (let offset = 0; offset < matching.length; offset += 8) {
    const allowed = await Promise.all(matching.slice(offset, offset + 8).map(async project => {
      const decision = await db.rpc('p6one_authorize' as never, {
        p_organization_id: tenant.id, p_module_key: 'projects', p_permission_key: 'READ',
        p_scope_key: 'project', p_scope_id: project.id,
      } as never);
      if (decision.error || typeof decision.data !== 'boolean') throw Error('RISK_PROJECT_AUTHORITY_UNAVAILABLE');
      return decision.data === true ? project.id : null;
    }));
    for (const id of allowed) if (id) ids.push(id);
  }
  if (refs.length && ids.length !== matching.length) return { kind: 'denied' };
  const rows = await readPulseRiskRows(db, tenant.id, ids, period);

  return { kind: 'reply', reply: pulseRiskReply({
    language: input.language, organization: tenant.name, tenantPath, rows, period, projectIds: refs.length ? ids : [],
  }) };
}

export function readPulseRiskRows(db: StaffDb, tenantId: string, ids: string[], period: string | null) {
  return ids.length ? resourcePagedCollection(async (from, to) => {
    let source = db.from('project_risks').select('id,code,title,project_id,status,probability,impact', { count: 'exact' })
      .eq('organization_id', tenantId).is('archived_at', null).eq('risk_type', 'threat').in('project_id', ids);
    if (period) {
      const end = new Date(period + '-01T00:00:00.000Z');
      end.setUTCMonth(end.getUTCMonth() + 1);
      source = source.gte('review_date', period + '-01').lt('review_date', end.toISOString().slice(0,10));
    }
    return await source.order('id').range(from, to);
  }, row => row.id, 300, 3000) : [];
}
