import {redirect} from 'next/navigation';
import {PilotageExecutiveDashboard} from '@/components/pilotage/PilotageExecutiveDashboard';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {pilotageReadAuthority} from '@/lib/pilotage/authorization';
import {executiveDashboard, readExecutiveScope, type ExecutivePeriod, type ExecutiveProject, type ExecutiveRead} from '@/lib/pilotage/executiveDashboard';
import {resourcePagedCollection, type ResourcePage} from '@/lib/hr/resourcePagedCollection';
import {readAuthorizedCommerceReporting} from '@/lib/business/commerceReportingRead';
import {documentReadAuthority} from '@/lib/business/documentExportAuthority';
import {documentReviewProjection, documentReviewStatuses} from '@/lib/business/documentReferences';
import type {CommercialOpportunityMetric} from '@/lib/business/commerceMetrics';
import {executiveCommerceSignal, executiveDocumentReviewSourceSignal, executiveMilestoneSourceSignal, executiveObjectives, executiveCapaClosures, executiveQualityWithEvidence, executiveRiskWithEvidence, executiveRiskTreatments, executiveSignal, executiveStaffingAssignmentStatusValues, executiveStaffingNeedStatusValues, executiveStaffingPeriodSignal, executiveStaffingSignal, type ExecutiveMilestone, type ExecutiveObjective, type ExecutiveObjectiveMeasurement, type ExecutiveRisk, type ExecutiveStaffingAssignment, type ExecutiveStaffingNeed, type ExecutiveSignals} from '@/lib/pilotage/executiveSignals';
import {pilotageProjectSourceModules} from '@/lib/pilotage/projectScope';

type ExecutiveDocumentReviewRow = {id:string} & Record<string, unknown>;

async function readSource<Row extends {id: string}>(
  read: (from: number, to: number) => PromiseLike<ResourcePage<Row>>,
): Promise<ExecutiveRead<Row>> {
  try {
    return {state: 'complete', rows: await resourcePagedCollection(read, row => row.id)};
  } catch {
    return {state: 'unavailable'};
  }
}

export default async function PilotagePage({params, searchParams}: {
  params: Promise<{orgId: string}>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{orgId}, search] = await Promise.all([params, searchParams]);
  const scope = readExecutiveScope(search);
  let context: Awaited<ReturnType<typeof getUiContext>>;
  try {
    context = await getUiContext(orgId);
  } catch (error) {
    return <PilotageExecutiveDashboard failure={error instanceof Error && error.message === 'TENANT_DENIED' ? 'denied' : 'unavailable'}/>;
  }
  if (context === null) redirect('/login');
  const authority = await pilotageReadAuthority(orgId, async () => context).catch(() => null);
  const tenant = context.tenants.find(candidate => candidate.id === authority?.organizationId);
  if (!authority || !tenant) return <PilotageExecutiveDashboard failure="denied"/>;

  const db = await createClient();
  const canReadProjects = context.allowedModules.includes('projects');
  const canReadFinance = context.allowedModules.includes('finance');
  const canReadCommerce = context.allowedModules.includes('commerce');
  const canReadStaffing = canReadProjects && context.allowedModules.includes('resources');
  const canReadQuality = context.allowedModules.includes('quality');
  const canReadDocuments = context.allowedModules.includes('documents');
  const today = new Date().toISOString().slice(0, 10);
  const commerceRead = !canReadCommerce ? Promise.resolve(executiveSignal('denied'))
    : !scope.valid || scope.projectId ? Promise.resolve(executiveSignal('notApplicable'))
    : readAuthorizedCommerceReporting(orgId, {
      context: async () => context,
      readProjection: organizationId => db.rpc('p6_business_read' as never, {p_tenant:organizationId,p_module:'commerce-reporting',p_offset:0} as never),
      read: input => db.from('commercial_opportunities').select(input.columns, {count: 'exact'})
        .eq('organization_id', input.organizationId).neq('status', input.excludeStatus).order(input.order, {ascending: false})
        .limit(input.limit) as unknown as PromiseLike<{data: CommercialOpportunityMetric[] | null; error: {code?: string; message: string} | null; count: number | null}>,
    }).then(result => executiveCommerceSignal(result.rows, result.truncated), () => executiveSignal('unavailable'));
  const projects: ExecutiveRead<ExecutiveProject> = !canReadProjects ? {state: 'denied'} : await readSource((from, to) =>
    db.from('project_projects').select('id,code,name,status,currency,project_manager_name', {count: 'exact'})
      .eq('organization_id', authority.organizationId).is('archived_at', null).order('code').order('id').range(from, to),
  );
  const canReadScope = scope.valid && (!scope.projectId || projects.rows?.some(project => project.id === scope.projectId));
  const periodsRead: Promise<ExecutiveRead<ExecutivePeriod>> = !canReadFinance || !canReadProjects ? Promise.resolve({state: 'denied'})
    : !canReadScope || projects.state !== 'complete' ? Promise.resolve({state: 'unavailable'})
    : readSource((from, to) => {
      let query = db.from('project_financial_periods')
        .select('id,project_id,period_start,baseline_budget,production_amount,actual_cost,forecast_to_complete,outstanding_amount,invoiced_amount,collected_amount,invoice_reference,invoice_due_date,forecast_collection_date,collection_status,comment,dispute_reason', {count: 'exact'})
        .eq('organization_id', authority.organizationId).is('archived_at', null);
      if (scope.projectId) query = query.eq('project_id', scope.projectId);
      if (scope.year) query = query.gte('period_start', scope.year + '-01-01').lte('period_start', scope.year + '-12-31');
      return query.order('period_start').order('id').range(from, to);
    });
  const staffingRead = !canReadStaffing ? Promise.resolve(executiveSignal('denied'))
    : !canReadScope || projects.state !== 'complete' ? Promise.resolve(executiveSignal('notApplicable'))
    : scope.year ? Promise.all([
      readSource<ExecutiveStaffingNeed>((from, to) => {
        let query = db.from('project_staffing_needs')
          .select('id,project_id,staffing_status,start_date,end_date,requested_hours', {count:'exact'})
          .eq('organization_id', authority.organizationId).in('staffing_status', [...executiveStaffingNeedStatusValues])
          .lte('start_date', scope.year + '-12-31').gte('end_date', scope.year + '-01-01');
        if (scope.projectId) query = query.eq('project_id', scope.projectId);
        return query.order('id').range(from, to);
      }),
      readSource<ExecutiveStaffingAssignment>((from, to) => {
        let query = db.from('project_staffing_assignments')
          .select('id,project_id,assignment_status,start_date,end_date,planned_hours', {count:'exact'})
          .eq('organization_id', authority.organizationId).in('assignment_status', [...executiveStaffingAssignmentStatusValues])
          .lte('start_date', scope.year + '-12-31').gte('end_date', scope.year + '-01-01');
        if (scope.projectId) query = query.eq('project_id', scope.projectId);
        return query.order('id').range(from, to);
      }),
    ]).then(([needs, assignments]) => {
      if (needs.state !== 'complete' || assignments.state !== 'complete') return executiveSignal('unavailable');
      const visibleIds = new Set(projects.rows.filter(project => !scope.projectId || project.id === scope.projectId).map(project => project.id));
      return executiveStaffingPeriodSignal(needs.rows, assignments.rows, visibleIds, scope.year + '-01-01', scope.year + '-12-31');
    }) : readSource((from, to) => {
      let query = db.from('project_staffing_project_overview')
        .select('project_id,staffing_need_count,requested_hours,assigned_hours,remaining_to_staff_hours', {count: 'exact'})
        .eq('organization_id', authority.organizationId);
      if (scope.projectId) query = query.eq('project_id', scope.projectId);
      return query.order('project_id').range(from, to).then(result => ({
        ...result, data: result.data?.map(row => ({...row, id: row.project_id ?? ''})) ?? null,
      }));
    }).then(result => {
      if (result.state !== 'complete') return executiveSignal(result.state);
      const visibleIds = new Set(projects.rows.filter(project => !scope.projectId || project.id === scope.projectId).map(project => project.id));
      const visibleRows = result.rows.filter(row => visibleIds.has(row.id));
      return visibleRows.length === visibleIds.size ? executiveStaffingSignal(visibleRows) : executiveSignal('partial');
    });
  const milestoneRead = !canReadProjects ? Promise.resolve(executiveMilestoneSourceSignal({state:'denied'}, today))
    : !scope.valid ? Promise.resolve(executiveMilestoneSourceSignal({state:'notApplicable'}, today))
    : projects.state !== 'complete' ? Promise.resolve(executiveMilestoneSourceSignal({state:projects.state}, today))
    : !canReadScope ? Promise.resolve(executiveMilestoneSourceSignal({state:'notApplicable'}, today))
    : readSource<ExecutiveMilestone>((from, to) => {
      let query = db.from('project_milestones')
        .select('id,code,name,project_id,status,planned_date,forecast_date,actual_date', {count:'exact'})
        .eq('organization_id', authority.organizationId).is('archived_at', null);
      if (scope.projectId) query = query.eq('project_id', scope.projectId);
      return query.order('planned_date').order('id').range(from, to);
    }).then(result => {
      if (result.state !== 'complete') return executiveMilestoneSourceSignal(result, today);
      const visibleIds = new Set(projects.rows.filter(project => !scope.projectId || project.id === scope.projectId).map(project => project.id));
      return executiveMilestoneSourceSignal({state:'complete', rows:result.rows.filter(row => visibleIds.has(row.project_id))}, today);
    });
  const documentReviewRead = !canReadDocuments ? Promise.resolve(executiveDocumentReviewSourceSignal({state:'denied'}))
    : documentReadAuthority(orgId, async () => context).then(async ({organizationId}) => {
      const result = await readSource<ExecutiveDocumentReviewRow>((from, to) => db.from('platform_document_catalog')
        .select('id,organization_id,code,title,status,archived_at,owner_name', {count:'exact'})
        .eq('organization_id', organizationId).is('archived_at', null).in('status', documentReviewStatuses)
        .order('code').order('id').range(from, to) as unknown as PromiseLike<ResourcePage<ExecutiveDocumentReviewRow>>);
      if (result.state !== 'complete') return executiveDocumentReviewSourceSignal(result);
      const rows = documentReviewProjection(result.rows, organizationId);
      return executiveDocumentReviewSourceSignal({state:'complete', rows, unqualifiedCount:result.rows.length - rows.length});
    }).catch(error => executiveDocumentReviewSourceSignal({
      state:error instanceof Error && error.message === 'DOCUMENT_READ_DENIED' ? 'denied' : 'unavailable',
    }));
  const qualityRead:Promise<ExecutiveSignals["quality"] & {authorizedActions?:readonly Record<string,unknown>[]}> = !canReadQuality ? Promise.resolve(executiveSignal('denied'))
    : !canReadScope ? Promise.resolve(executiveSignal('notApplicable'))
    : readSource((from, to) => {
      let query = db.from('project_actions').select(
        'id,code,title,project_id,owner_name,status,priority,closure_validated,closure_validated_at,closure_validated_by,closed_at,proof_reference,evidence_url,due_date,replanned_due_date,source_entity_type,origin_type,action_category,effectiveness_status,effectiveness_review_date,actual_result,source_entity_id',
        {count: 'exact'},
      ).eq('organization_id', authority.organizationId).is('archived_at', null);
      if (scope.projectId) query = query.eq('project_id', scope.projectId);
      return query.order('id').range(from, to);
    }).then(result => result.state === 'complete' ? {...executiveQualityWithEvidence(result.rows, today),
      closures:executiveCapaClosures(result.rows, today, scope.year), authorizedActions:result.rows} : executiveSignal(result.state));
  const riskRead = !canReadQuality ? Promise.resolve(executiveSignal('denied'))
    : !canReadScope ? Promise.resolve(executiveSignal('notApplicable'))
    : projects.state !== 'complete' ? Promise.resolve(executiveSignal('unavailable'))
    : readSource<ExecutiveRisk>((from, to) => {
      let query = db.from('project_risks').select(
        'id,code,title,project_id,status,probability,impact', {count:'exact'},
      ).eq('organization_id', authority.organizationId).is('archived_at', null);
      if (scope.projectId) query = query.eq('project_id', scope.projectId);
      return query.order('id').range(from, to);
    }).then(async result => {
      if (result.state !== 'complete') return executiveSignal(result.state);
      const visibleIds = new Set(projects.rows.filter(project => !scope.projectId || project.id === scope.projectId).map(project => project.id));
      const visibleRisks=result.rows.filter(row => visibleIds.has(row.project_id));
      const quality=await qualityRead;
      return {...executiveRiskWithEvidence(visibleRisks), treatmentSourceState:quality.state, treatments:quality.authorizedActions ? executiveRiskTreatments(visibleRisks,quality.authorizedActions) : undefined};
    });
  const objectivesRead: Promise<ExecutiveRead<ExecutiveObjective>> = !canReadScope ? Promise.resolve({state: 'unavailable'})
    : readSource((from, to) => {
      let query = db.from('pilotage_objectives').select(
        'id,code,title,status,owner_name,target_date,source_entity_id,source_module,baseline_value,current_value,target_value,improvement_direction,unit',
        {count: 'exact'},
      ).eq('organization_id', authority.organizationId).is('archived_at', null);
      if (scope.projectId) query = query.eq('source_entity_id', scope.projectId).in('source_module', [...pilotageProjectSourceModules]);
      if (scope.year) query = query.gte('target_date', scope.year + '-01-01').lte('target_date', scope.year + '-12-31');
      return query.order('target_date').order('id').range(from, to);
    });
  const measurementsRead: Promise<ExecutiveRead<ExecutiveObjectiveMeasurement>> = objectivesRead.then(async objectives => {
    if (objectives.state !== 'complete') return {state: 'unavailable'};
    if (!objectives.rows.length) return {state: 'complete', rows: []};
    const groups: ExecutiveObjective[][] = [];
    for (let offset = 0; offset < objectives.rows.length; offset += 80) groups.push(objectives.rows.slice(offset, offset + 80));
    const rows: ExecutiveObjectiveMeasurement[] = [];
    for (let offset = 0; offset < groups.length; offset += 4) {
      const results = await Promise.all(groups.slice(offset, offset + 4).map(group =>
        readSource((from, to) => db.from('pilotage_objective_measurements').select('id,objective_id,measured_on,measured_value,target_value', {count: 'exact'})
          .eq('organization_id', authority.organizationId).in('objective_id', group.map(objective => objective.id))
          .lte('measured_on', today).order('measured_on').order('id').range(from, to)),
      ));
      for (const result of results) {
        if (result.state !== 'complete') return {state: 'unavailable'};
        rows.push(...result.rows);
      }
    }
    return {state: 'complete', rows};
  });
  const [periods, commerce, staffing, milestones, documents, quality, risks, objectives, measurements] = await Promise.all([
    periodsRead, commerceRead, staffingRead, milestoneRead, documentReviewRead, qualityRead, riskRead, objectivesRead, measurementsRead,
  ]);
  return <PilotageExecutiveDashboard orgId={tenant.slug || tenant.id} organizationId={authority.organizationId} organization={tenant.name} scope={scope}
    projects={projects} financeState={periods.state} canReadFinance={canReadFinance && canReadProjects}
    canOpenTime={context.allowedModules.includes('resources')}
    signals={{commerce, staffing, milestones, documents, quality:{state:quality.state,value:quality.value,evidence:quality.evidence,closures:quality.closures}, risks}} objectives={{
      state: objectives.state, measurementState: measurements.state,
      rows: objectives.state === 'complete' ? executiveObjectives(objectives.rows, measurements.rows ?? null, scope.projectId, scope.year, today) : [],
    }}
    summary={executiveDashboard(projects, periods, scope, today)}/>;
}
