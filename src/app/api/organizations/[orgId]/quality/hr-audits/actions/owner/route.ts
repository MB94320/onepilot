import { NextResponse } from 'next/server';
import { sameOriginBusinessRequest } from '@/lib/business/requestSecurity';
import { hrAuditUuid, resolveHrAuditTenant } from '@/lib/server/hrAuditTenant';
import { createClient } from '@/lib/supabase/server';

const noStore = { 'Cache-Control': 'private, no-store' };
type Context = { params: Promise<{ orgId: string }> };
type FailureCode = 'denied' | 'stale' | 'immutable' | 'ineligible' | 'invalid' | 'unavailable';
type OwnerInput = { ownerId: string; updatedAt: string };
const revisionFormat = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;

function scope(request: Request, read: boolean) {
  const values = new URL(request.url).searchParams;
  const audit = values.getAll('id');
  const action = values.getAll('action');
  const searches = values.getAll('search');
  const search = searches[0]?.trim() ?? '';
  if (audit.length !== 1 || action.length !== 1 || !hrAuditUuid.test(audit[0]) || !hrAuditUuid.test(action[0])
    || searches.length > Number(read) || values.size !== 2 + searches.length || search.length > 80) return null;
  return { audit: audit[0], action: action[0], search };
}

function isOwnerInput(value: unknown): value is OwnerInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { ownerId, updatedAt } = value as Partial<OwnerInput>;
  return Object.keys(value).length === 2 && typeof ownerId === 'string' && hrAuditUuid.test(ownerId)
    && typeof updatedAt === 'string' && revisionFormat.test(updatedAt);
}

function failure(code: FailureCode, status: number) {
  return NextResponse.json({ code }, { status, headers: noStore });
}

function databaseFailure(error: { code?: string; message?: string }) {
  if (error.message === 'HR_AUDIT_ACTION_OWNER_INELIGIBLE') return failure('ineligible', 403);
  if (error.code === '42501') return failure('denied', 403);
  if (error.message === 'HR_AUDIT_ACTION_OWNER_IMMUTABLE') return failure('immutable', 409);
  if (error.code === '40001') return failure('stale', 409);
  if (error.code?.startsWith('22')) return failure('invalid', 400);
  return failure('unavailable', 503);
}

export async function GET(request: Request, context: Context) {
  const target = scope(request, true);
  if (!target) return failure('invalid', 400);
  try {
    const db = await createClient();
    const tenant = await resolveHrAuditTenant(db, (await context.params).orgId);
    if (!tenant) return failure('denied', 403);
    const result = await db.rpc('p6one_hr_audit_action_owner_choices' as never, {
      p_tenant: tenant, p_audit: target.audit, p_action: target.action, p_search: target.search,
    } as never);
    if (result.error) return databaseFailure(result.error);
    return result.data ? NextResponse.json(result.data, { headers: noStore }) : failure('unavailable', 503);
  } catch {
    return failure('unavailable', 503);
  }
}

export async function POST(request: Request, context: Context) {
  if (!sameOriginBusinessRequest(request)) return failure('denied', 403);
  const type = request.headers.get('content-type')?.split(';', 1)[0].trim();
  if (type?.toLowerCase() !== 'application/json') return failure('invalid', 415);
  const target = scope(request, false);
  if (!target) return failure('invalid', 400);
  const input: unknown = await request.json().catch(() => null);
  if (!isOwnerInput(input)) return failure('invalid', 400);
  try {
    const db = await createClient();
    const tenant = await resolveHrAuditTenant(db, (await context.params).orgId);
    if (!tenant) return failure('denied', 403);
    const result = await db.rpc('p6one_hr_audit_action_assign' as never, {
      p_tenant: tenant, p_audit: target.audit, p_action: target.action,
      p_expected_updated_at: input.updatedAt, p_owner: input.ownerId,
    } as never);
    if (result.error) return databaseFailure(result.error);
    return result.data ? NextResponse.json(result.data, { headers: noStore }) : failure('unavailable', 503);
  } catch {
    return failure('unavailable', 503);
  }
}
