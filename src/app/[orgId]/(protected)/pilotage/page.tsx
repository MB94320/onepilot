import {redirect} from 'next/navigation';
import {PilotageExecutiveDashboard} from '@/components/pilotage/PilotageExecutiveDashboard';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {pilotageReadAuthority} from '@/lib/pilotage/authorization';
import {executiveDashboard, readExecutiveScope, type ExecutivePeriod, type ExecutiveProject, type ExecutiveRead} from '@/lib/pilotage/executiveDashboard';
import {resourcePagedCollection, type ResourcePage} from '@/lib/hr/resourcePagedCollection';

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
  const projects: ExecutiveRead<ExecutiveProject> = !canReadProjects ? {state: 'denied'} : await readSource((from, to) =>
    db.from('project_projects').select('id,code,name,status,currency,project_manager_name', {count: 'exact'})
      .eq('organization_id', authority.organizationId).is('archived_at', null).order('code').order('id').range(from, to),
  );
  const canReadScope = scope.valid && (!scope.projectId || projects.rows?.some(project => project.id === scope.projectId));
  const periods: ExecutiveRead<ExecutivePeriod> = !canReadFinance || !canReadProjects ? {state: 'denied'}
    : !canReadScope || projects.state !== 'complete' ? {state: 'unavailable'}
    : await readSource((from, to) => {
      let query = db.from('project_financial_periods')
        .select('id,project_id,period_start,production_amount,actual_cost', {count: 'exact'})
        .eq('organization_id', authority.organizationId).is('archived_at', null);
      if (scope.projectId) query = query.eq('project_id', scope.projectId);
      if (scope.year) query = query.gte('period_start', scope.year + '-01-01').lte('period_start', scope.year + '-12-31');
      return query.order('period_start').order('id').range(from, to);
    });
  return <PilotageExecutiveDashboard orgId={tenant.slug || tenant.id} organization={tenant.name} scope={scope}
    projects={projects} financeState={periods.state} canReadFinance={canReadFinance && canReadProjects}
    summary={executiveDashboard(projects, periods, scope)}/>;
}
