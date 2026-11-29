import { hasLocalDemoContext } from '../ui/demoEnvironment.ts';

type PlanningArchiveTable = 'project_milestones' | 'project_deliverables';
const demoBackend = 'https://rstazhtzkfftspusooqc.supabase.co';

export function planningArchiveRpcTable(table: string, operation: string, frontendHostname: string,
  apiUrl?: string, localDemoUrl?: string, rehearsal = false): PlanningArchiveTable | null {
  if (operation !== 'archive' || (table !== 'project_milestones' && table !== 'project_deliverables')) return null;
  return apiUrl === demoBackend || (rehearsal && hasLocalDemoContext(frontendHostname, apiUrl, localDemoUrl)) ? table : null;
}

export function planningArchiveRpcArguments(table: PlanningArchiveTable, organizationId: string, projectId: string, recordId: string) {
  return {
    p_tenant: organizationId,
    p_project: projectId,
    p_milestone: table === 'project_milestones' ? recordId : null,
    p_deliverable: table === 'project_deliverables' ? recordId : null,
  };
}

export function planningArchiveRpcOutcome(data: unknown, error: { code?: string; message?: string } | null,
  args: ReturnType<typeof planningArchiveRpcArguments>) {
  if (error?.code === '42501') return { ok: false as const, code: 'PLANNING_ARCHIVE_DENIED', status: 403 };
  if (error?.code === '23514' && error.message === 'PLANNING_ARCHIVE_ACTIVE_DELIVERABLE') {
    return { ok: false as const, code: error.message, status: 409 };
  }
  if (error?.code === '22023') return { ok: false as const, code: 'INVALID_PROJECT_MUTATION_REQUEST', status: 400 };
  const result = data as { ok?: unknown; operation?: unknown; milestoneId?: unknown; deliverableId?: unknown; replayed?: unknown } | null;
  if (!error && result?.ok === true && result.operation === 'archive' && typeof result.replayed === 'boolean' &&
    result.milestoneId === args.p_milestone && result.deliverableId === args.p_deliverable) {
    return { ok: true as const };
  }
  return { ok: false as const, code: 'PLANNING_ARCHIVE_UNCONFIRMED', status: 503 };
}
