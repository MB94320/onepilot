import {commerceExportScope} from '@/lib/business/commerceExportAuthority';
import {redirect} from 'next/navigation';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {P6BusinessWorkspace} from '@/components/p6/P6BusinessWorkspace';
import {P6ModuleDenied} from '@/components/p6/P6ModuleDenied';
import {CommerceExportPolicy} from '@/components/commerce/CommerceExportPolicy';

export default async function CommerceWorkflow({
  params, searchParams,
}: {
  params: Promise<{orgId:string}>;
  searchParams: Promise<{section?:string;type?:string;documentId?:string}>;
}) {
  const {orgId}=await params;
  const [search,context]=await Promise.all([searchParams,getUiContext(orgId)]);
  if(!context)redirect('/login');
  const tenant=context.tenants.find(({id,slug})=>id===orgId||slug===orgId);
  if(!tenant||!context.allowedModules.includes('commerce'))return <P6ModuleDenied orgId={orgId}/>;
  const db=await createClient();
  const decision=await db.rpc('p6one_authorize' as never,{
    p_organization_id:tenant.id,p_module_key:'commerce',p_permission_key:'EXPORT',...commerceExportScope(tenant.id),
  } as never);
  const canExport=!decision.error&&decision.data===true;
  return <CommerceExportPolicy orgId={tenant.id} allowed={canExport}>
    <P6BusinessWorkspace key={`${search.section??''}:${search.type??''}:${search.documentId??''}`} orgId={orgId} module="commerce" canExport={canExport}/>
  </CommerceExportPolicy>;
}
