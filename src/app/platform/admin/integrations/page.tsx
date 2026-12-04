import { AdminPlatformIntegrations } from "@/components/admin/AdminPlatformIntegrations";
import { requireAdminSection } from "@/lib/admin/adminContext";
import { getAdminContext } from "@/lib/server/admin/context";
import { readAdminPlatformIntegrationCoverage } from "@/lib/server/admin/platformIntegrationCoverage";

export default async function PlatformAdminIntegrationsPage(){
 const context=await getAdminContext("platform");
 requireAdminSection(context,"integrations");
 const model=await readAdminPlatformIntegrationCoverage(context);
 return <AdminPlatformIntegrations coverage={model?.coverage??null} runtime={model?.runtime??null}/>;
}
