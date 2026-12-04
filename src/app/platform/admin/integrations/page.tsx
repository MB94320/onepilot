import { AdminPlatformIntegrations } from "@/components/admin/AdminPlatformIntegrations";
import { requireAdminSection } from "@/lib/admin/adminContext";
import { getAdminContext } from "@/lib/server/admin/context";
import { readAdminPlatformIntegrationCoverage } from "@/lib/server/admin/platformIntegrationCoverage";

export default async function PlatformAdminIntegrationsPage({searchParams}:{searchParams:Promise<{check?:string|string[]}>}){
 const context=await getAdminContext("platform");
 requireAdminSection(context,"integrations");
 const {check}=await searchParams;
 const model=await readAdminPlatformIntegrationCoverage(context,check==="1");
 return <AdminPlatformIntegrations coverage={model?.coverage??null} runtime={model?.runtime??null} check={model?.check??null}/>;
}
