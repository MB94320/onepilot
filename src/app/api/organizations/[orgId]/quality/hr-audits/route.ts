import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { ROLE_SIMULATION_COOKIE } from '@/lib/server/authorization/requireOrganizationAccess';
import { createClient } from '@/lib/supabase/server';

const headers = { 'Cache-Control': 'private, no-store' };
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const messages = {
  invalid: 'Les informations de l’audit RH sont invalides.',
  denied: 'Vous ne disposez pas des droits requis pour cet audit RH.',
  missing: 'Audit RH introuvable.',
  conflict: 'Un audit RH existe déjà avec cette référence. Actualisez votre saisie.',
  unavailable: 'Le service d’audit RH est indisponible.',
} as const;

type Context = { params: Promise<{ orgId: string }> };
type DraftInput = { id: string; title: string; date: string; scope?: string };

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
  const { id, title, date, scope } = value as Partial<DraftInput>;
  return typeof id === 'string' && uuid.test(id)
    && typeof title === 'string' && title.trim().length > 0 && title.length <= 240
    && typeof date === 'string' && isoDate.test(date)
    && (scope === undefined || typeof scope === 'string' && scope.length <= 12000);
}

async function resolveTenant(db: Awaited<ReturnType<typeof createClient>>, context: Context) {
  if ((await cookies()).has(ROLE_SIMULATION_COOKIE)) return null;
  const { orgId } = await context.params;
  if (uuid.test(orgId)) return orgId;
  // Resolve only the requested slug under normal RLS. The RPC rechecks the tenant and authority.
  const result = await db.from('organizations').select('id').eq('slug', orgId).maybeSingle();
  if (result.error) {
    if (result.error.code === '42501') return null;
    throw new Error('HR_AUDIT_TENANT_SOURCE_UNAVAILABLE');
  }
  return result.data?.id ?? null;
}

export async function GET(request: Request, context: Context) {
  const params = new URL(request.url).searchParams;
  const ids = params.getAll('id');
  const pages = params.getAll('page');
  const searches = params.getAll('search');
  const page = pages[0] ?? '0';
  const search = searches[0]?.trim() ?? '';
  const id = ids[0];
  if (ids.length > 1 || id !== undefined && (!uuid.test(id) || pages.length || searches.length)
    || pages.length > 1 || searches.length > 1 || !/^\d{1,6}$/.test(page) || Number(page) > 100000
    || search.length > 120) return failure('invalid', 400);

  try {
    const db = await createClient();
    const tenant = await resolveTenant(db, context);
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

  try {
    const db = await createClient();
    const tenant = await resolveTenant(db, context);
    if (!tenant) return failure('denied', 403);
    const result = await db.rpc('p6one_hr_audit_create' as never, {
      p_tenant: tenant,
      p_audit: payload.id,
      p_title: payload.title,
      p_date: payload.date,
      p_scope: payload.scope ?? null,
    } as never);
    if (result.error) return databaseFailure(result.error.code);
    if (!result.data) return failure('unavailable', 503);
    return NextResponse.json(result.data, { headers });
  } catch {
    return failure('unavailable', 503);
  }
}
