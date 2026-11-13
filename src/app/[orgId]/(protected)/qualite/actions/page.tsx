import ProjectManagementPage from "@/components/projects/ProjectManagementPage";
import { getGoldenCapabilities } from "@/lib/server/authorization/goldenCapabilities";

import { getUiContext } from "@/lib/server/auth/uiContext";
import { createClient } from "@/lib/supabase/server";

async function qualityCreateAuthority(orgId:string):Promise<"allowed"|"denied"|"unavailable">{
  try {
    const ui=await getUiContext(orgId);
    const tenant=ui?.tenants.find(item=>item.id===orgId||item.slug===orgId);
    if(!tenant)return "denied";
    const db=await createClient();
    const result=await db.rpc("p6one_authorize" as never,{p_organization_id:tenant.id,p_module_key:"quality",p_permission_key:"WRITE"} as never);
    return result.error?"unavailable":result.data===true?"allowed":"denied";
  } catch { return "unavailable"; }
}

export default async function QualityActionsPage({
  params,
}: Readonly<{ params: Promise<{ orgId: string }> }>) {
  const {orgId}=await params;
  const [capabilities,createAuthority]=await Promise.all([getGoldenCapabilities(orgId),qualityCreateAuthority(orgId)]);
  return <ProjectManagementPage params={params} mode="actions" qualityContext qualityCreateAuthority={createAuthority} {...capabilities} />;
}
