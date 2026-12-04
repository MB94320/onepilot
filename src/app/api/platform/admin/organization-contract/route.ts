import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {AdminDenied,requireAdminSection} from "@/lib/admin/adminContext";
import {organizationContractId,projectOrganizationContract} from "@/lib/admin/adminOrganizationContract";
import {parsePlatformOrganizationRegistryPage} from "@/lib/admin/platformOrganizationLookup";
import {getAdminContext} from "@/lib/server/admin/context";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";
import {manualDemoLicenceEnvironment,manualLicenceActions,manualLicenceLifecycleIds,manualLicenceTargets} from "@/lib/subscription/manualDemoLicence";
import {createClient} from "@/lib/supabase/server";

const headers={"Cache-Control":"private, no-store"};

export async function GET(request:Request){
 if(request.headers.get("sec-fetch-site")==="cross-site"||(await cookies()).has(ROLE_SIMULATION_COOKIE))
  return NextResponse.json({error:"FORBIDDEN"},{status:403,headers});
 const ids=new URL(request.url).searchParams.getAll("organization");
 if(ids.length!==1||!organizationContractId.test(ids[0]))return NextResponse.json({error:"INVALID_TARGET"},{status:400,headers});
 const organization=ids[0].toLowerCase();
 try{
  const context=await getAdminContext("platform");
  requireAdminSection(context,"organizations");
  if(context.scope!=="platform"||context.authoritySource!=="platform_superadmin"||context.activeTenantId!==null)
   throw new AdminDenied("FORBIDDEN");
  const db=await createClient();
  const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if(assurance.error||assurance.data?.currentLevel!=="aal2")
   return NextResponse.json({error:"MFA_REQUIRED"},{status:403,headers});

  const identity=await db.from("organizations").select("id").eq("id",organization).maybeSingle();
  if(identity.error)throw new Error("ORGANIZATION_SOURCE_UNAVAILABLE");
  if(identity.data?.id!==organization){
   const registry=await db.rpc("p6_admin_platform_organization_registry" as never,{
    p_offset:0,p_field:"reference",p_query:organization,
   } as never);
   if(registry.error){
    if(registry.error.code==="PGRST202"&&registry.error.message.includes("p6_admin_platform_organization_registry"))
     return NextResponse.json({error:"NOT_FOUND"},{status:404,headers});
    throw new Error("ORGANIZATION_SOURCE_UNAVAILABLE");
   }
   const exact=parsePlatformOrganizationRegistryPage(registry.data,0,{state:"search",field:"reference",value:organization});
   if(!exact)throw new Error("ORGANIZATION_SOURCE_UNAVAILABLE");
   if(exact.rows.length===0)return NextResponse.json({error:"NOT_FOUND"},{status:404,headers});
  }
  const result=await db.from("platform_subscriptions")
   .select("id,organization_id,status,billing_cycle,starts_at,renews_at,ends_at,cancel_at_period_end,is_current,plan_version_id,platform_plan_versions(id,version,platform_plans(name))")
   .eq("organization_id",organization).eq("is_current",true).limit(2);
  if(result.error)throw new Error("ORGANIZATION_CONTRACT_UNAVAILABLE");
  const resultProjection=projectOrganizationContract(result.data,organization);
  if(!resultProjection)throw new Error("ORGANIZATION_CONTRACT_UNAVAILABLE");
  let canManageLicence=false;
  if(manualDemoLicenceEnvironment(process.env.NEXT_PUBLIC_SUPABASE_URL)){
   const current=resultProjection.state==="available"?result.data?.[0]:null;
   const [assignment,lifecycle]=await Promise.allSettled([
    db.rpc("p6_admin_manual_subscription_targets" as never),
    current?db.rpc("p6_admin_manual_subscription_lifecycle_targets" as never):Promise.resolve(null),
   ]);
   const canAssign=assignment.status==="fulfilled"&&manualLicenceTargets(assignment.value).ids.includes(organization);
   const canManageCurrent=current&&lifecycle.status==="fulfilled"&&lifecycle.value&&
    manualLicenceActions(current,manualLicenceLifecycleIds(lifecycle.value)).length>0;
   canManageLicence=Boolean(canAssign||canManageCurrent);
  }
  return NextResponse.json({organization_id:organization,...resultProjection,can_manage_licence:canManageLicence},{headers});
 }catch(cause){
  const status=cause instanceof AdminDenied?cause.status:503;
  return NextResponse.json({error:"ORGANIZATION_CONTRACT_UNAVAILABLE"},{status,headers});
 }
}
