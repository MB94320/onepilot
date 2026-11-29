import {commerceExportScope} from '@/lib/business/commerceExportAuthority';
import ThirdPartiesPage from "@/components/commerce/ThirdPartiesPage";
import { CommerceExportPolicy } from "@/components/commerce/CommerceExportPolicy";
import { createClient } from "@/lib/supabase/server";
import { getUiContext } from "@/lib/server/auth/uiContext";

export default async function CommerceThirdPartiesPage({
  params,
  searchParams,
}: Readonly<{ params: Promise<{ orgId: string }>; searchParams: Promise<{ role?: string; tab?: string }> }>) {
  const {orgId}=await params;
  const context=await getUiContext(orgId);
  const tenant=context?.tenants.find(candidate=>candidate.id===orgId||candidate.slug===orgId);
  let canExport=false;
  if(tenant&&context?.allowedModules.includes('commerce')){
    const db=await createClient();
    const decision=await db.rpc('p6one_authorize' as never,{p_organization_id:tenant.id,p_module_key:'commerce',p_permission_key:'EXPORT',...commerceExportScope(tenant.id)} as never);
    canExport=!decision.error&&decision.data===true;
  }
  return <CommerceExportPolicy orgId={tenant?.id??orgId} allowed={canExport}><ThirdPartiesPage params={params} searchParams={searchParams} canExport={canExport}/></CommerceExportPolicy>;
}
