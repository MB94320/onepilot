import "server-only";
import { cookies } from "next/headers";
import type { AdminContext } from "@/lib/admin/adminContext";
import { platformSubscriptionCoverageLimit,projectPlatformSubscriptionCoverage,type AdminPlatformIntegrationCheck,type AdminPlatformIntegrationRuntime } from "@/lib/admin/adminPlatformIntegrationCoverage";
import { parseAdminPlatformFeatureCatalogue } from "@/lib/admin/adminPlatformFeatureCatalogue";
import { isOvhDemoDeployment,ovhPublicDemoOrigin } from "@/lib/auth/ovhDemoDeployment";
import { ROLE_SIMULATION_COOKIE } from "@/lib/server/authorization/requireOrganizationAccess";
import { createClient } from "@/lib/supabase/server";

export async function readAdminPlatformIntegrationCoverage(context:AdminContext,checkDependencies=false){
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
 const signal=checkDependencies?AbortSignal.timeout(5000):null;
 const subscriptionRequest=db.from("platform_subscriptions").select("source",{count:"exact"})
  .eq("is_current",true).order("id").range(0,platformSubscriptionCoverageLimit-1);
 const [subscriptions,featureCatalogue]=await Promise.allSettled([
  signal?subscriptionRequest.abortSignal(signal):subscriptionRequest,
  signal?db.rpc("p6_admin_feature_catalog" as never,undefined,{get:true}).abortSignal(signal):null,
 ]);
 const coverage=subscriptions.status==="fulfilled"&&!subscriptions.value.error
  ?projectPlatformSubscriptionCoverage(subscriptions.value.data,subscriptions.value.count):{state:"unavailable"} as const;
 if(!checkDependencies)return {runtime,coverage,check:null};

 const features=featureCatalogue.status==="fulfilled"&&featureCatalogue.value&&!featureCatalogue.value.error
  ?parseAdminPlatformFeatureCatalogue(featureCatalogue.value.data):null;
 const check:AdminPlatformIntegrationCheck={
  checkedAt:new Date().toISOString(),auth:"available",
  subscriptions:coverage.state==="unavailable"?"unavailable":coverage.total===0?"empty":"available",
  catalogue:features===null?"unavailable":features.length===0?"empty":"available",
 };
 return {runtime,coverage,check};
}
