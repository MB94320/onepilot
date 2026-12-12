import 'server-only';

import { cookies } from 'next/headers';
import { ROLE_SIMULATION_COOKIE } from '@/lib/server/authorization/requireOrganizationAccess';
import type { createClient } from '@/lib/supabase/server';

export const hrAuditUuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function resolveHrAuditTenant(db: Awaited<ReturnType<typeof createClient>>, reference: string) {
  if ((await cookies()).has(ROLE_SIMULATION_COOKIE)) return null;
  if (hrAuditUuid.test(reference)) return reference;
  // Resolve only the requested slug under normal RLS. Every RPC rechecks the tenant and authority.
  const result = await db.from('organizations').select('id').eq('slug', reference).maybeSingle();
  if (result.error) {
    if (result.error.code === '42501') return null;
    throw new Error('HR_AUDIT_TENANT_SOURCE_UNAVAILABLE');
  }
  return result.data?.id ?? null;
}
