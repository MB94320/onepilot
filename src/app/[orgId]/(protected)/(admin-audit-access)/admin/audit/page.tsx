import AdminLayout from "@/app/[orgId]/(protected)/admin/layout";
import {AdminRoute} from "@/components/admin/AdminRoute";
import {DelegatedAuditWorkspace} from "@/components/admin/DelegatedAuditWorkspace";
import {P6ModuleDenied} from "@/components/p6/P6ModuleDenied";
import {getUiContext} from "@/lib/server/auth/uiContext";
import {getDelegatedAuditCapability,readDelegatedAuditPage} from "@/lib/server/admin/delegatedAudit";

export default async function Page({params,searchParams}:{
 params:Promise<{orgId:string}>;searchParams:Promise<{page?:string}>;
}) {
 const [{orgId},{page}]=await Promise.all([params,searchParams]);
 const value=typeof page==="string"&&/^[0-9]{1,4}$/.test(page)?Number(page):0;
 const index=Math.min(value,2000);
 const context=await getUiContext(orgId).catch(()=>null);
 const tenant=context?.tenants.find(item=>item.id===orgId||item.slug===orgId);
 if(tenant&&!context?.canAdmin&&(await getDelegatedAuditCapability(tenant.id)).canRead){
  const read=await readDelegatedAuditPage(tenant.id,index*50);
  if(read.state!=="available")return <P6ModuleDenied orgId={orgId} reason={read.state==="denied"?"missing-right":"unavailable"}/>;
  return <DelegatedAuditWorkspace key={tenant.id} reference={orgId} organization={tenant.name} {...read.page}/>;
 }
 return <AdminLayout params={params}><AdminRoute scope="tenant" reference={orgId} section="audit" page={index}/></AdminLayout>;
}
