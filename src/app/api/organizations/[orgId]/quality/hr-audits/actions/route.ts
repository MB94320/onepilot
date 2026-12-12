import { NextResponse } from 'next/server';
import { hrAuditUuid, resolveHrAuditTenant } from '@/lib/server/hrAuditTenant';
import { createClient } from '@/lib/supabase/server';

const noStore = { 'Cache-Control': 'private, no-store' };
type Context = { params: Promise<{ orgId: string }> };
type FailureCode = 'denied' | 'stale' | 'conflict' | 'invalid' | 'notFound' | 'unavailable';
type ActionInput = { questionId: string; revision: number; id: string; title: string; dueDate: string; expected: string };

function auditFromUrl(request: Request) {
  const values = new URL(request.url).searchParams.getAll('id');
  const audit = values[0] ?? '';
  return values.length === 1 && hrAuditUuid.test(audit) ? audit : null;
}

function isActionInput(value: unknown): value is ActionInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { questionId, revision, id, title, dueDate, expected } = value as Partial<ActionInput>;
  return Object.keys(value).length === 6 && typeof questionId === 'string' && hrAuditUuid.test(questionId)
    && typeof revision === 'number' && Number.isInteger(revision) && revision >= 1 && revision <= 999999999
    && typeof id === 'string' && hrAuditUuid.test(id)
    && typeof title === 'string' && Boolean(title.trim()) && title.length <= 200
    && typeof expected === 'string' && Boolean(expected.trim()) && expected.length <= 2000
    && typeof dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dueDate);
}

function failure(code: FailureCode, status: number) {
  return NextResponse.json({ code }, { status, headers: noStore });
}

function databaseFailure(error: { code?: string }) {
  if (error.code === '42501') return failure('denied', 403);
  if (error.code === '40001') return failure('stale', 409);
  if (error.code === '23505') return failure('conflict', 409);
  if (error.code?.startsWith('22')) return failure('invalid', 400);
  return failure('unavailable', 503);
}

export async function GET(request: Request, context: Context) {
  const audit = auditFromUrl(request);
  if (!audit) return failure('invalid', 400);
  try {
    const db = await createClient();
    const tenant = await resolveHrAuditTenant(db, (await context.params).orgId);
    if (!tenant) return failure('denied', 403);
    const result = await db.rpc('p6one_hr_audit_actions_read' as never, {
      p_tenant: tenant, p_audit: audit,
    } as never);
    if (result.error) return databaseFailure(result.error);
    return result.data ? NextResponse.json(result.data, { headers: noStore }) : failure('notFound', 404);
  } catch {
    return failure('unavailable', 503);
  }
}

export async function POST(request: Request, context: Context) {
  const type = request.headers.get('content-type')?.split(';', 1)[0].trim();
  if (type?.toLowerCase() !== 'application/json') return failure('invalid', 415);
  const audit = auditFromUrl(request);
  if (!audit) return failure('invalid', 400);
  const input: unknown = await request.json().catch(() => null);
  if (!isActionInput(input)) return failure('invalid', 400);
  try {
    const db = await createClient();
    const tenant = await resolveHrAuditTenant(db, (await context.params).orgId);
    if (!tenant) return failure('denied', 403);
    const result = await db.rpc('p6one_hr_audit_action_create' as never, {
      p_tenant: tenant, p_audit: audit, p_question: input.questionId, p_revision: input.revision,
      p_action: input.id, p_title: input.title, p_due: input.dueDate, p_expected: input.expected,
    } as never);
    if (result.error) return databaseFailure(result.error);
    return result.data ? NextResponse.json(result.data, { headers: noStore }) : failure('unavailable', 503);
  } catch {
    return failure('unavailable', 503);
  }
}
