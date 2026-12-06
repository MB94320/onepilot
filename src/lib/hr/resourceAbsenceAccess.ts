import type { createClient } from '../supabase/client';

export type AbsenceRow = Record<string, unknown> & { id: string };
export type AbsenceReadSource = 'governed' | 'legacy';

type Client = Pick<ReturnType<typeof createClient>, 'rpc' | 'from'>;
type AbsenceError = { code?: string; message: string };

export function isAbsenceRegisterMissing(error: AbsenceError | null, status: number) {
  return status === 404 && error?.code === 'PGRST202'
    && /function\s+(?:public\.)?p6one_hr_absence_register\s*\(/i.test(error.message);
}

function rows(value: unknown): AbsenceRow[] {
  if (!Array.isArray(value) || value.some(row => !row || typeof row.id !== 'string')) {
    throw Error('RH_ABSENCE_RESPONSE_INVALID');
  }
  return value;
}

export async function readGovernedAbsenceRegister(db: Client, organizationId: string) {
  const result = await db.rpc('p6one_hr_absence_register' as never, {
    p_organization_id: organizationId,
    p_from: null,
    p_to: null,
  } as never);
  if (isAbsenceRegisterMissing(result.error, result.status)) return null;
  if (result.error) throw result.error;

  const value = result.data as Record<string, unknown> | null;
  if (!value || value.organizationId !== organizationId) throw Error('RH_ABSENCE_RESPONSE_INVALID');
  return {
    source: 'governed' as const,
    organization: { id: organizationId },
    requests: rows(value.requests),
    employees: rows(value.employees),
    types: rows(value.types),
    balances: rows(value.balances),
  };
}

export async function previewAbsence(db: Client, source: AbsenceReadSource, input: {
  organizationId: string;
  employee: string;
  from: string;
  to: string;
  first: string;
  last: string;
}) {
  const { organizationId, employee, from, to, first, last } = input;
  if (source === 'governed') {
    const result = await db.rpc('p6one_hr_absence_preview' as never, {
      p_organization_id: organizationId, p_employee_id: employee,
      p_from: from, p_to: to, p_first: first, p_last: last,
    } as never);
    return { data: result.data as Record<string, unknown> | null, error: result.error };
  }
  const result = await db.rpc('calculate_hr_absence_amount' as never, {
    target_employee_id: employee, target_start_date: from, target_end_date: to,
    target_start_period: first, target_end_period: last,
  } as never);
  return { data: (result.data as Record<string, unknown>[] | null)?.[0] ?? null, error: result.error };
}

export async function readAbsenceHistory(db: Client, source: AbsenceReadSource, organizationId: string, id: string) {
  const result = source === 'governed'
    ? await db.rpc('p6one_hr_absence_history' as never, { p_organization_id: organizationId, p_request_id: id } as never)
    : await db.from('hr_absence_approvals' as never).select('id,action,previous_status,next_status,actor_user_id,created_at')
      .eq('organization_id', organizationId).eq('request_id', id).order('created_at', { ascending: false }).limit(30);
  if (result.error) throw result.error;
  return rows(result.data);
}

export function saveAbsence(db: Client, source: AbsenceReadSource, organizationId: string, id: string,
  expectedUpdatedAt: unknown, values: Record<string, unknown>) {
  return source === 'governed'
    ? db.rpc('p6one_hr_absence_operate' as never, {
      p_organization_id: organizationId, p_request_id: id, p_expected_updated_at: expectedUpdatedAt,
      p_action: 'save', p_values: values,
    } as never)
    : db.rpc('p6one_hr_save_absence' as never, {
      p_organization_id: organizationId, p_id: id, p_expected_updated_at: expectedUpdatedAt, p_values: values,
    } as never);
}

export function decideAbsence(db: Client, source: AbsenceReadSource, organizationId: string, id: string,
  expectedUpdatedAt: unknown, action: string, comment: string) {
  return source === 'governed'
    ? db.rpc('p6one_hr_absence_operate' as never, {
      p_organization_id: organizationId, p_request_id: id, p_expected_updated_at: expectedUpdatedAt,
      p_action: action, p_comment: comment,
    } as never)
    : db.rpc('p6one_hr_decide_absence' as never, {
      p_id: id, p_expected_updated_at: expectedUpdatedAt, p_action: action, p_comment: comment,
    } as never);
}
