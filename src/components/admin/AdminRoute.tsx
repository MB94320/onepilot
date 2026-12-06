import { redirect } from "next/navigation";
import { getAdminContext, getAdminDelegationOptions, hasExternalFounderAdminEntry } from "@/lib/server/admin/context";
import { readAdminSection } from "@/lib/server/admin/readModel";
import { adminDenial, requireAdminSection, type AdminScope, type AdminContext, type AdminSection } from "@/lib/admin/adminContext";
import { AdminWorkspace } from "./AdminWorkspace";
import type { PlatformOrganizationLookup } from "@/lib/admin/platformOrganizationLookup";
import { AdminAccessDenied } from "./AdminAccessDenied";
import { AdminPlatformRuntimeSettings } from "./AdminPlatformRuntimeSettings";
import { readAdminPlatformRuntimeConfiguration } from "@/lib/server/admin/platformRuntimeConfiguration";
import { AdminPlatformPlanDrafts } from "./AdminPlatformPlanDrafts";
import { readPlatformPlanDrafts } from "@/lib/server/admin/platformPlanDraftActions";
import { AdminPlatformRetentionDrafts } from "./AdminPlatformRetentionDrafts";
import { readPlatformRetentionDrafts } from "@/lib/server/admin/platformRetentionDraftActions";
import { AdminSupportMandate } from "./AdminSupportMandate";

export async function AdminRoute({scope,reference,section="overview",page=0,organizationLookup,organizationReference}: {scope:AdminScope;reference?:string;section?:string;page?:number;organizationLookup?:PlatformOrganizationLookup;organizationReference?:string}) {
 let context:AdminContext|null=null;
 let authorizedSection:AdminSection|null=null;
 let denial:ReturnType<typeof adminDenial>=null;
 let platformEntry = false;
 try {
  platformEntry = scope === "tenant" && !!reference && await hasExternalFounderAdminEntry(reference);
  if (!platformEntry) {
   context=await getAdminContext(scope,reference);
   authorizedSection=requireAdminSection(context,section);
  }
 }catch(error){denial=adminDenial(error);if(!denial)throw error;}
 if(denial?.status===401)redirect("/login");
 if(denial)return <AdminAccessDenied code={denial.code} reference={reference}/>;
 if(platformEntry)redirect("/platform/admin");
 if(!context || !authorizedSection)throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
 const isPlatformSettings=context.scope==="platform"&&authorizedSection==="settings";
 const [model,configuration,planDrafts,retentionDrafts,accessDelegationOptions]=await Promise.all([
  readAdminSection(context,authorizedSection,Number.isSafeInteger(page) && page>=0 ? page : 0,organizationLookup),
  isPlatformSettings?readAdminPlatformRuntimeConfiguration(context):null,
  context.scope==="platform"&&authorizedSection==="plans"?readPlatformPlanDrafts(null):null,
  isPlatformSettings?readPlatformRetentionDrafts(null):null,
  context.scope==="tenant"&&authorizedSection==="users"?getAdminDelegationOptions(context):null,
 ]);
 // Deep links can outlive a page or a filter. Use the same guarded administrative registry for the exact reference.
 const detail=context.scope==="platform"&&authorizedSection==="organizations"&&organizationReference&&
  organizationLookup?.state!=="invalid"&&!model.unavailable&&!model.rows.some(row=>row.id===organizationReference)
  ?await readAdminSection(context,"organizations",0,{state:"search",field:"reference",value:organizationReference}):null;
 const organizationDetail=detail?{
  row:detail.rows.find(row=>row.id===organizationReference)??null,
  unavailable:detail.unavailable!==null,
 }:undefined;
 // A context switch must also discard any open drawer/local selection from the previous tenant.
 const workspace=<AdminWorkspace key={`${context.scope}:${context.activeTenantId ?? "platform"}`} context={{...context,accessDelegationOptions}} section={authorizedSection} model={model} organizationLookup={organizationLookup} organizationDetail={organizationDetail}/>;
 if(isPlatformSettings)return <div className="space-y-4">
  {workspace}<AdminPlatformRuntimeSettings configuration={configuration}/>
  {retentionDrafts&&<AdminPlatformRetentionDrafts initial={retentionDrafts}/>}
 </div>;
 if(planDrafts)return <div className="space-y-4">{workspace}<AdminPlatformPlanDrafts initial={planDrafts}/></div>;
 if(context.scope==="tenant"&&context.authoritySource==="tenant_owner"&&!context.actorPlatformRole&&
    context.activeTenantId&&authorizedSection==="overview")return <div className="space-y-4">{workspace}
  <AdminSupportMandate key={context.activeTenantId} organization={context.activeTenantId} party="owner"/>
 </div>;
 return workspace;
}
