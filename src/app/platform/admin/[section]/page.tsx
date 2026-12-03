import { AdminRoute } from "@/components/admin/AdminRoute";
import { parsePlatformOrganizationLookup } from "@/lib/admin/platformOrganizationLookup";
export default async function Page({params,searchParams}:{
 params:Promise<{section:string}>;
 searchParams:Promise<{page?:string;org_query?:string|string[];org_field?:string|string[]}>;
}){
 const [{section},{page,org_query,org_field}]=await Promise.all([params,searchParams]);
 const organizationLookup=section==="organizations"?parsePlatformOrganizationLookup(org_query,org_field):undefined;
 return <AdminRoute scope="platform" section={section} page={Number(page??0)} organizationLookup={organizationLookup}/>;
}
