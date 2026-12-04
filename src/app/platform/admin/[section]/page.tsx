import { cookies } from "next/headers";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { ROLE_SIMULATION_COOKIE } from "@/lib/server/authorization/requireOrganizationAccess";
import { AdminRoute } from "@/components/admin/AdminRoute";
import { parsePlatformOrganizationLookup } from "@/lib/admin/platformOrganizationLookup";
export default async function Page({params,searchParams}:{
 params:Promise<{section:string}>;
 searchParams:Promise<{page?:string;admin_organization?:string|string[];org_query?:string|string[];org_field?:string|string[]}>;
}){
 const [{section},{page,admin_organization,org_query,org_field}]=await Promise.all([params,searchParams]);
 if(section==="organizations"&&(await cookies()).has(ROLE_SIMULATION_COOKIE))return <AdminAccessDenied code="FORBIDDEN"/>;
 const organizationLookup=section==="organizations"?parsePlatformOrganizationLookup(org_query,org_field):undefined;
 const detail=section==="organizations"?parsePlatformOrganizationLookup(admin_organization,"reference"):null;
 return <AdminRoute scope="platform" section={section} page={Number(page??0)} organizationLookup={organizationLookup}
  organizationReference={detail?.state==="search"?detail.value:undefined}/>;
}
