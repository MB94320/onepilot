import { NextResponse } from 'next/server';
import { sameOriginBusinessRequest } from '@/lib/business/requestSecurity';
import { isHrAuditWeighting, type HrAuditWeighting } from '@/lib/hr/hrAuditWeighting';
import { hrAuditUuid, resolveHrAuditTenant } from '@/lib/server/hrAuditTenant';
import { createClient } from '@/lib/supabase/server';

const headers = { 'Cache-Control': 'private, no-store' };
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const messages = {
  invalid: 'Les informations de l’audit RH sont invalides.',
  denied: 'Vous ne disposez pas des droits requis pour cet audit RH.',
  missing: 'Audit RH introuvable.',
  conflict: 'Un audit RH existe déjà avec cette référence. Actualisez votre saisie.',
  unavailable: 'Le service d’audit RH est indisponible.',
} as const;

type Context = { params: Promise<{ orgId: string }> };
type DraftInput = { id: string; title: string; date: string; scope?: string; weights?: HrAuditWeighting };

function failure(message: keyof typeof messages, status: number) {
  return NextResponse.json({ message: messages[message] }, { status, headers });
}

function databaseFailure(code: string | undefined) {
  if (code === '42501') return failure('denied', 403);
  if (code === '23505') return failure('conflict', 409);
  if (code?.startsWith('22')) return failure('invalid', 400);
  return failure('unavailable', 503);
}

function isDraftInput(value: unknown): value is DraftInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { id, title, date, scope, weights } = value as Partial<DraftInput>;
  return typeof id === 'string' && hrAuditUuid.test(id)
    && typeof title === 'string' && title.trim().length > 0 && title.length <= 240
    && typeof date === 'string' && isoDate.test(date)
    && (scope === undefined || typeof scope === 'string' && scope.length <= 12000)
    && (weights === undefined || isHrAuditWeighting(weights));
}

export async function GET(request: Request, context: Context) {
  const params = new URL(request.url).searchParams;
  const ids = params.getAll('id');
  const pages = params.getAll('page');
  const searches = params.getAll('search');
  const page = pages[0] ?? '0';
  const search = searches[0]?.trim() ?? '';
  const id = ids[0];
  if (ids.length > 1 || id !== undefined && (!hrAuditUuid.test(id) || pages.length || searches.length)
    || pages.length > 1 || searches.length > 1 || !/^\d{1,6}$/.test(page) || Number(page) > 100000
    || search.length > 120) return failure('invalid', 400);

  try {
    const db = await createClient();
    const tenant = await resolveHrAuditTenant(db, (await context.params).orgId);
    if (!tenant) return failure('denied', 403);
    const result = id
      ? await db.rpc('p6one_hr_audit_read' as never, { p_tenant: tenant, p_audit: id } as never)
      : await db.rpc('p6one_hr_audit_list' as never, {
        p_tenant: tenant, p_search: search, p_page: Number(page),
      } as never);
    if (result.error) return databaseFailure(result.error.code);
    if (!result.data) return failure(id ? 'missing' : 'unavailable', id ? 404 : 503);
    return NextResponse.json(result.data, { headers });
  } catch {
    return failure('unavailable', 503);
  }
}
export async function POST(request: Request, context: Context) {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim();
  if (contentType?.toLowerCase() !== 'application/json') return failure('invalid', 415);
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return failure('invalid', 400);
  }
  if (!isDraftInput(payload)) return failure('invalid', 400);
  const customWeights = payload.weights && Object.keys(payload.weights).length > 0 ? payload.weights : undefined;
  if (customWeights && !sameOriginBusinessRequest(request)) return failure('denied', 403);

  try {
    const db = await createClient();
    const tenant = await resolveHrAuditTenant(db, (await context.params).orgId);
    if (!tenant) return failure('denied', 403);
    const result = await db.rpc((customWeights ? 'p6one_hr_audit_create_with_weights' : 'p6one_hr_audit_create') as never, {
      p_tenant: tenant,
      p_audit: payload.id,
      p_title: payload.title,
      p_date: payload.date,
      p_scope: payload.scope ?? null,
      ...(customWeights ? { p_weights: customWeights } : {}),
    } as never);
    if (result.error) return databaseFailure(result.error.code);
    if (!result.data) return failure('unavailable', 503);
    return NextResponse.json(result.data, { headers });
  } catch {
    return failure('unavailable', 503);
  }
}
