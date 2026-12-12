import { NextResponse } from 'next/server';
import { sameOriginBusinessRequest } from '@/lib/business/requestSecurity';
import { hrAuditUuid, resolveHrAuditTenant } from '@/lib/server/hrAuditTenant';
import { createClient } from '@/lib/supabase/server';

const noStore = { 'Cache-Control': 'private, no-store' };
const revision = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const date = /^\d{4}-\d{2}-\d{2}$/;
type Context = { params: Promise<{ orgId: string }> };
type Decision = { reviewedOn: string; updatedAt: string; decision: 'effective' | 'ineffective'; comment: string };

function validInput(value: unknown): value is Decision {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { reviewedOn, updatedAt, decision, comment } = value as Partial<Decision>;
  return Object.keys(value).length === 4 && typeof reviewedOn === 'string' && date.test(reviewedOn)
    && typeof updatedAt === 'string' && revision.test(updatedAt)
    && (decision === 'effective' || decision === 'ineffective')
    && typeof comment === 'string' && comment.length <= 2000;
}

function failure(code: string, status: number) {
  return NextResponse.json({ code }, { status, headers: noStore });
}

async function command(request: Request, context: Context, input?: Decision) {
  const params = new URL(request.url).searchParams;
  const audit = params.get('id') ?? '';
  const action = params.get('action') ?? '';
  if (params.size !== 2 || !hrAuditUuid.test(audit) || !hrAuditUuid.test(action)) return failure('invalid', 400);
  try {
    const db = await createClient();
    const tenant = await resolveHrAuditTenant(db, (await context.params).orgId);
    if (!tenant) return failure('denied', 403);
    const result = await db.rpc('p6one_hr_audit_action_effectiveness' as never, {
      p_tenant: tenant, p_audit: audit, p_action: action,
      p_revision: input?.updatedAt ?? null, p_reviewed_on: input?.reviewedOn ?? null,
      p_decision: input?.decision ?? null, p_comment: input?.comment ?? null,
    } as never);
    if (result.error) {
      if (result.error.code === '42501') return failure('denied', 403);
      if (result.error.code === '40001') return failure('stale', 409);
      if (result.error.code?.startsWith('22')) return failure('invalid', 400);
      return failure('unavailable', 503);
    }
    return result.data ? NextResponse.json(result.data, { headers: noStore }) : failure('unavailable', 503);
  } catch {
    return failure('unavailable', 503);
  }
}

export function GET(request: Request, context: Context) {
  return command(request, context);
}

export async function POST(request: Request, context: Context) {
  if (!sameOriginBusinessRequest(request)) return failure('denied', 403);
  const type = request.headers.get('content-type')?.split(';', 1)[0].trim();
  if (type?.toLowerCase() !== 'application/json') return failure('invalid', 415);
  const input: unknown = await request.json().catch(() => null);
  return validInput(input) ? command(request, context, input) : failure('invalid', 400);
}
