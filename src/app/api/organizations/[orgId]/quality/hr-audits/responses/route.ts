import { NextResponse } from 'next/server';
import { hrAuditUuid, resolveHrAuditTenant } from '@/lib/server/hrAuditTenant';
import { createClient } from '@/lib/supabase/server';

const headers = { 'Cache-Control': 'private, no-store' };
type Context = { params: Promise<{ orgId: string }> };
type FailureCode = 'denied' | 'stale' | 'invalid' | 'notFound' | 'unavailable' | 'reevaluation' | 'treatment';

function failure(code: FailureCode, status: number) {
  return NextResponse.json({ code }, { status, headers });
}

function databaseFailure(error: { code?: string; message?: string }) {
  if (error.code === '42501') return failure('denied', 403);
  if (error.code === '40001') return failure('stale', 409);
  if (error.code?.startsWith('22')) return failure('invalid', 400);
  if (error.message === 'AUDIT_REEVALUATION_PROOF_REQUIRED') return failure('reevaluation', 422);
  if (error.message === 'AUDIT_TREATMENT_NOT_VERIFIED') return failure('treatment', 422);
  return failure('unavailable', 503);
}

function auditFromUrl(request: Request) {
  const values = new URL(request.url).searchParams.getAll('id');
  const audit = values[0] ?? '';
  return values.length === 1 && hrAuditUuid.test(audit) ? audit : null;
}

export async function GET(request: Request, context: Context) {
  const audit = auditFromUrl(request);
  if (!audit) return failure('invalid', 400);

  try {
    const db = await createClient();
    const tenant = await resolveHrAuditTenant(db, (await context.params).orgId);
    if (!tenant) return failure('denied', 403);
    const result = await db.rpc('p6one_hr_audit_responses_read' as never, {
      p_tenant: tenant, p_audit: audit,
    } as never);
    if (result.error) return databaseFailure(result.error);
    return result.data ? NextResponse.json(result.data, { headers }) : failure('notFound', 404);
  } catch {
    return failure('unavailable', 503);
  }
}

export async function POST(request: Request, context: Context) {
  const type = request.headers.get('content-type')?.split(';', 1)[0].trim();
  if (type?.toLowerCase() !== 'application/json') return failure('invalid', 415);
  const audit = auditFromUrl(request);
  if (!audit) return failure('invalid', 400);

  let changes: unknown;
  try {
    changes = await request.json();
  } catch {
    return failure('invalid', 400);
  }
  if (!Array.isArray(changes) || changes.length < 1 || changes.length > 40) return failure('invalid', 400);

  try {
    const db = await createClient();
    const tenant = await resolveHrAuditTenant(db, (await context.params).orgId);
    if (!tenant) return failure('denied', 403);
    const result = await db.rpc('p6one_hr_audit_responses_save' as never, {
      p_tenant: tenant, p_audit: audit, p_changes: changes,
    } as never);
    if (result.error) return databaseFailure(result.error);
    return result.data ? NextResponse.json(result.data, { headers }) : failure('unavailable', 503);
  } catch {
    return failure('unavailable', 503);
  }
}
