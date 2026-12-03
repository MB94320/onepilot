import "server-only";
import { cookies,headers } from "next/headers";
import type { AdminContext } from "@/lib/admin/adminContext";
import { projectAdminPlatformRuntimeConfiguration } from "@/lib/admin/adminPlatformRuntimeConfiguration";
import { ROLE_SIMULATION_COOKIE } from "@/lib/server/authorization/requireOrganizationAccess";
import { createClient } from "@/lib/supabase/server";

export async function readAdminPlatformRuntimeConfiguration(context:AdminContext){
 if(context.scope!=="platform"||context.activeTenantId!==null||context.authoritySource!=="platform_superadmin"||
   (await cookies()).has(ROLE_SIMULATION_COOKIE))return null;
 const db=await createClient();
 const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
 if(assurance.error||assurance.data?.currentLevel!=="aal2")return null;
 return projectAdminPlatformRuntimeConfiguration(process.env,(await headers()).get("host"));
}
