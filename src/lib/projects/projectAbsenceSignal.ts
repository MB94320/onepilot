export const projectAbsenceView = 'absence-impact';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export type ProjectAbsenceSignal =
  | { kind: 'available'; status: 'observed' | 'unavailable' }
  | { kind: 'denied' | 'source-unavailable' | 'invalid-period' };

type ProjectAbsenceRpc = (args: {
  p_tenant: string; p_project: string; p_month: string;
}) => PromiseLike<{ data: unknown; error: { code?: string } | null }>;

export function projectAbsenceMonths(now = new Date()): string[] {
  return Array.from({ length: 12 }, (_, index) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - index - 1, 1))
      .toISOString().slice(0, 7),
  );
}

export function projectAbsenceMonth(requested: string | string[] | undefined, months: readonly string[]) {
  if (requested === undefined) return months[0] ?? null;
  return typeof requested === 'string' && months.includes(requested) ? requested : null;
}

export async function readProjectAbsenceSignal(
  read: ProjectAbsenceRpc, organizationId: string, projectId: string, month: string,
): Promise<ProjectAbsenceSignal> {
  if (!uuid.test(organizationId) || !uuid.test(projectId)) return { kind: 'denied' };
  const expectedProjectId = projectId.toLowerCase();
  const expectedMonth = month + '-01';
  try {
    const { data, error } = await read({
      p_tenant: organizationId.toLowerCase(), p_project: expectedProjectId, p_month: expectedMonth,
    });
    if (error?.code === '42501') return { kind: 'denied' };
    if (error?.code === '22023') return { kind: 'invalid-period' };
    if (error || !data || typeof data !== 'object' || Array.isArray(data)) return { kind: 'source-unavailable' };

    const signal = data as Record<string, unknown>;
    if (Object.keys(signal).length !== 3 || signal.projectId !== expectedProjectId
      || signal.periodMonth !== expectedMonth
      || (signal.status !== 'observed' && signal.status !== 'unavailable')) return { kind: 'source-unavailable' };
    return { kind: 'available', status: signal.status };
  } catch {
    return { kind: 'source-unavailable' };
  }
}
