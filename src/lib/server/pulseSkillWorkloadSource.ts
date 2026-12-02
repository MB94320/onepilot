import { pulseCapacityDateRange } from '@/lib/business/pulseOperationalAnswer';
import { pulseSkillWorkloadReply, skillPairKey, summarizeStaffingSkills, type SkillAssignmentPair,
  type SkillMatchProjection } from '@/lib/business/pulseSkillWorkloadAnswer';
import { resourcePagedCollection } from '@/lib/hr/resourcePagedCollection';
import { readStaffingCapacityTotals, staffingCapacityPeriod } from '@/lib/projects/staffingCapacityTotals';
import { readPulseScopedProject } from './pulseProjectChainSource';
import type { PulseSourceContext, PulseSourceOutcome } from './pulseOperationalSources';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

async function readSkills(db: PulseSourceContext['db'], tenantId: string, projectId: string, from: string, to: string, signal: AbortSignal) {
  try {
    const needs = await resourcePagedCollection((start,end) => db.from('project_staffing_needs')
      .select('id,start_date,end_date',{ count: 'exact' })
      .eq('organization_id',tenantId).eq('project_id',projectId).in('staffing_status',['open','partially_staffed'])
      .lte('start_date',to).gte('end_date',from).order('id').range(start,end).abortSignal(signal), row => row.id, 300, 3000);
    if (!needs.length) return summarizeStaffingSkills(0,[],[])!;
    const needById = new Map(needs.map(need => [need.id,need]));
    const assignments = await resourcePagedCollection((start,end) => db.from('project_staffing_assignments')
      .select('id,staffing_need_id,employee_id,start_date,end_date',{ count: 'exact' })
      .eq('organization_id',tenantId).eq('project_id',projectId).not('staffing_need_id','is',null)
      .in('assignment_status',['planned','confirmed','active']).lte('start_date',to).gte('end_date',from)
      .order('id').range(start,end).abortSignal(signal), row => row.id, 300, 3000);
    const pairs = new Map<string,SkillAssignmentPair>();
    for (const assignment of assignments) {
      const need = assignment.staffing_need_id && needById.get(assignment.staffing_need_id);
      if (!need || assignment.start_date>need.end_date || assignment.end_date<need.start_date) continue;
      if (!uuid.test(need.id) || !uuid.test(assignment.employee_id)) return 'unavailable' as const;
      const pair = {needId:need.id,resourceId:assignment.employee_id};
      pairs.set(skillPairKey(pair),pair);
    }
    const selected = [...pairs.values()];
    const rows: SkillMatchProjection[] = [];
    // The view covers candidates outside this project team. Read exact eligible
    // pairs and only the three canonical counters, never employee names or costs.
    for (let offset=0;offset<selected.length;offset+=40) {
      const filter = selected.slice(offset,offset+40).map(({needId,resourceId}) =>
        'and(staffing_need_id.eq.'+needId+',employee_id.eq.'+resourceId+')').join(',');
      const result = await db.from('project_staffing_skill_match_overview')
        .select('staffing_need_id,employee_id,required_skill_count,matched_skill_count,unknown_skill_count',{ count:'exact' })
        .eq('organization_id',tenantId).eq('project_id',projectId).or(filter)
        .order('staffing_need_id').order('employee_id').limit(41).abortSignal(signal)
        .overrideTypes<SkillMatchProjection[],{ merge:false }>();
      if (result.error) throw result.error;
      if (!result.data || result.count !== result.data.length || result.data.length>40) return 'unavailable' as const;
      rows.push(...result.data);
    }
    return summarizeStaffingSkills(needs.length,selected,rows) ?? 'unavailable' as const;
  } catch (error) {
    const cause = error instanceof Error && error.cause ? error.cause : error;
    return cause && typeof cause === 'object' && 'code' in cause && cause.code==='42501'
      ? 'restricted' as const : 'unavailable' as const;
  }
}

export async function readPulseSkillWorkload(context: PulseSourceContext, signal: AbortSignal): Promise<PulseSourceOutcome> {
  const { db, input, tenant, allowedModules } = context;
  if (!allowedModules.includes('resources')) return { kind:'denied' };
  const scope = await readPulseScopedProject(context, {
    FR:'Sélectionnez un seul projet pour examiner ses compétences et sa charge.',
    EN:'Select one project to review its skills and workload.',
  });
  if (scope.kind !== 'project') return scope;
  const { project, period } = scope;
  const exact = pulseCapacityDateRange(input.question);
  if (exact === false) return { kind:'invalid' };
  const range = exact ?? (period ? {from:period+'-01',to:new Date(Date.UTC(Number(period.slice(0,4)),Number(period.slice(5,7)),0)).toISOString().slice(0,10)} : null);
  if (!range) return { kind:'reply', reply:{ status:'insufficient',links:[],answer:input.language==='EN'
    ? 'Specify a month or two dates in YYYY-MM-DD format (up to 92 days apart).'
    : 'Indiquez un mois ou deux dates au format AAAA-MM-JJ espacées de 92 jours au plus.' } };
  const { from, to } = range;
  if (!staffingCapacityPeriod(from,to)) return { kind:'invalid' };
  const read = await db.rpc('p6one_authorize' as never,{
    p_organization_id:tenant.id,p_module_key:'resources',p_permission_key:'READ',
  } as never).abortSignal(signal);
  if (read.error?.code==='42501'||read.data===false) return { kind:'denied' };
  if (read.error || read.data!==true) return { kind:'unavailable' };

  const [load,skills] = await Promise.all([
    db.rpc('p6one_project_staffing_capacity' as never, {
      p_organization_id:tenant.id,p_project_id:project.id,p_from:from,p_to:to,
    } as never).abortSignal(signal),
    readSkills(db,tenant.id,project.id,from,to,signal),
  ]);
  const capacity = load.error?.code==='42501' ? 'restricted'
    : load.error ? 'unavailable' : readStaffingCapacityTotals(load.data,from,to) ?? 'unavailable';
  return {kind:'reply',reply:pulseSkillWorkloadReply({
    language:input.language,organization:tenant.name,tenantSlug:tenant.slug??tenant.id,project,from,to,capacity,skills,
  })};
}
