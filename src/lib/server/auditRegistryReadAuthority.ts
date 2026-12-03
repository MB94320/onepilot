import type { createClient } from '@/lib/supabase/server';

type SessionClient = Awaited<ReturnType<typeof createClient>>;

export async function auditRegistryReadAuthority(db: SessionClient, tenantId: string) {
  const [read, feature] = await Promise.all([
    db.rpc('p6one_authorize' as never, {
      p_organization_id: tenantId, p_module_key: 'quality', p_permission_key: 'READ',
    } as never),
    db.rpc('p6_feature_authorized' as never, {
      p_tenant: tenantId, p_feature: 'quality.capa', p_permission: 'READ',
    } as never),
  ]);
  if (read.error || feature.error) return 'unavailable';
  return read.data === true && feature.data === true ? 'allowed' : 'denied';
}
