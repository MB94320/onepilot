import "server-only";
import { cookies } from "next/headers";
import type { AdminContext } from "@/lib/admin/adminContext";
import { platformSubscriptionCoverageLimit,projectPlatformSubscriptionCoverage,type AdminPlatformIntegrationRuntime } from "@/lib/admin/adminPlatformIntegrationCoverage";
import { isOvhDemoDeployment,ovhPublicDemoOrigin } from "@/lib/auth/ovhDemoDeployment";
import { ROLE_SIMULATION_COOKIE } from "@/lib/server/authorization/requireOrganizationAccess";
import { createClient } from "@/lib/supabase/server";

export async function readAdminPlatformIntegrationCoverage(context:AdminContext){
 if(context.scope!=="platform"||context.activeTenantId!==null||context.authoritySource!=="platform_superadmin"||
   (await cookies()).has(ROLE_SIMULATION_COOKIE))return null;
 const db=await createClient();
 const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
 if(assurance.error||assurance.data?.currentLevel!=="aal2")return null;
 const demo=isOvhDemoDeployment(process.env);
 const runtime:AdminPlatformIntegrationRuntime={
  authAssurance:"aal2",
  deployment:demo?"ovh_demo":"unclassified",
  publicDemoUrl:demo&&process.env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN===ovhPublicDemoOrigin?ovhPublicDemoOrigin:null,
 };
 const {data,count,error}=await db.from("platform_subscriptions").select("source",{count:"exact"})
  .eq("is_current",true).order("id").range(0,platformSubscriptionCoverageLimit-1);
 return {runtime,coverage:error?{state:"unavailable"} as const:projectPlatformSubscriptionCoverage(data,count)};
}
