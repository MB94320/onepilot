import { redirect } from 'next/navigation';
import { CommerceExportPolicy } from '@/components/commerce/CommerceExportPolicy';
import { P6BusinessWorkspace } from '@/components/p6/P6BusinessWorkspace';
import { P6ModuleDenied } from '@/components/p6/P6ModuleDenied';
import { commerceExportScope } from '@/lib/business/commerceExportAuthority';
import { getUiContext } from '@/lib/server/auth/uiContext';
import { createClient } from '@/lib/supabase/server';

export async function CommerceDocumentWorkspace({ orgId, document }: {
  orgId: string;
  document: { type: 'quote' | 'order' };
}) {
  const context = await getUiContext(orgId);
  if (!context) redirect('/login');
  const tenant = context.tenants.find(({ id, slug }) => id === orgId || slug === orgId);
  if (!tenant || !context.allowedModules.includes('commerce')) return <P6ModuleDenied orgId={orgId} />;
  const db = await createClient();
  const decision = await db.rpc('p6one_authorize' as never, {
    p_organization_id: tenant.id,
    p_module_key: 'commerce',
    p_permission_key: 'EXPORT',
    ...commerceExportScope(tenant.id),
  } as never);
  const canExport = !decision.error && decision.data === true;

  return <CommerceExportPolicy orgId={tenant.id} allowed={canExport}>
    <P6BusinessWorkspace orgId={orgId} module="commerce" document={document} canExport={canExport} />
  </CommerceExportPolicy>;
}
