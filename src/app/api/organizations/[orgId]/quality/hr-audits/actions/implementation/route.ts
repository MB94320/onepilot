import { NextResponse } from 'next/server';
import { sameOriginBusinessRequest } from '@/lib/business/requestSecurity';
import { hrAuditUuid, resolveHrAuditTenant } from '@/lib/server/hrAuditTenant';
import { createClient } from '@/lib/supabase/server';

const noStore = { 'Cache-Control': 'private, no-store' };
const revision = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const date = /^\d{4}-\d{2}-\d{2}$/;
type Context = { params: Promise<{ orgId: string }> };
type Input = { completedOn: string; updatedAt: string; result: string; proof: string };

function validInput(value: unknown): value is Input {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { completedOn, updatedAt, result, proof } = value as Partial<Input>;
  return Object.keys(value).length === 4 && typeof completedOn === 'string' && date.test(completedOn)
    && typeof updatedAt === 'string' && revision.test(updatedAt)
    && typeof result === 'string' && result.trim().length > 0 && result.length <= 2000
    && typeof proof === 'string' && proof.trim().length > 0 && proof.length <= 250;
}

function failure(code: string, status: number) {
  return NextResponse.json({ code }, { status, headers: noStore });
}

export async function POST(request: Request, context: Context) {
  if (!sameOriginBusinessRequest(request)) return failure('denied', 403);
  const type = request.headers.get('content-type')?.split(';', 1)[0].trim();
  if (type?.toLowerCase() !== 'application/json') return failure('invalid', 415);
  const params = new URL(request.url).searchParams;
  const audit = params.get('id') ?? '';
  const action = params.get('action') ?? '';
  if (params.size !== 2 || !hrAuditUuid.test(audit) || !hrAuditUuid.test(action)) return failure('invalid', 400);
  const input: unknown = await request.json().catch(() => null);
  if (!validInput(input)) return failure('invalid', 400);
  try {
    const db = await createClient();
    const tenant = await resolveHrAuditTenant(db, (await context.params).orgId);
    if (!tenant) return failure('denied', 403);
    const result = await db.rpc('p6one_hr_audit_action_record_implementation' as never, {
      p_tenant: tenant, p_audit: audit, p_action: action, p_revision: input.updatedAt,
      p_completed_on: input.completedOn, p_result: input.result, p_proof: input.proof,
    } as never);
    if (result.error) {
      if (result.error.code === '42501') return failure('denied', 403);
      if (result.error.code === '40001') return failure(
        result.error.message === 'HR_AUDIT_IMPLEMENTATION_IMMUTABLE' ? 'immutable' : 'stale', 409);
      if (result.error.code?.startsWith('22')) return failure('invalid', 400);
      return failure('unavailable', 503);
    }
    return result.data ? NextResponse.json(result.data, { headers: noStore }) : failure('unavailable', 503);
  } catch {
    return failure('unavailable', 503);
  }
}
