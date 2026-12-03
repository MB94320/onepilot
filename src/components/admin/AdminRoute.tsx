import { redirect } from "next/navigation";
import { getAdminContext, hasExternalFounderAdminEntry } from "@/lib/server/admin/context";
import { readAdminSection } from "@/lib/server/admin/readModel";
import { adminDenial, requireAdminSection, type AdminScope, type AdminContext, type AdminSection } from "@/lib/admin/adminContext";
import { AdminWorkspace } from "./AdminWorkspace";
import type { PlatformOrganizationLookup } from "@/lib/admin/platformOrganizationLookup";
import { AdminAccessDenied } from "./AdminAccessDenied";
import { AdminPlatformRuntimeSettings } from "./AdminPlatformRuntimeSettings";
import { readAdminPlatformRuntimeConfiguration } from "@/lib/server/admin/platformRuntimeConfiguration";

export async function AdminRoute({scope,reference,section="overview",page=0,organizationLookup}: {scope:AdminScope;reference?:string;section?:string;page?:number;organizationLookup?:PlatformOrganizationLookup}) {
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
 const [model,configuration]=await Promise.all([
  readAdminSection(context,authorizedSection,Number.isSafeInteger(page) && page>=0 ? page : 0,organizationLookup),
  isPlatformSettings?readAdminPlatformRuntimeConfiguration(context):null,
 ]);
 // A context switch must also discard any open drawer/local selection from the previous tenant.
 const workspace=<AdminWorkspace key={`${context.scope}:${context.activeTenantId ?? "platform"}`} context={context} section={authorizedSection} model={model} organizationLookup={organizationLookup}/>;
 if(isPlatformSettings)return <div className="space-y-4">
  {workspace}<AdminPlatformRuntimeSettings configuration={configuration}/>
 </div>;
 return workspace;
}
