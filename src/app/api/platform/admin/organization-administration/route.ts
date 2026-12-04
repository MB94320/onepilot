import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {AdminDenied,activeAdminMembership,adminDenial,adminRole,requireAdminSection} from "@/lib/admin/adminContext";
import {organizationContractId} from "@/lib/admin/adminOrganizationContract";
import type {OrganizationAdministrationReceipt} from "@/lib/admin/adminOrganizationAdministration";
import {organizationMemberCursorBefore,platformOrganizationMembersPage} from "@/lib/admin/adminPlatformOrganizationMembers";
import {getAdminContext} from "@/lib/server/admin/context";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";
import {createClient} from "@/lib/supabase/server";

const headers={"Cache-Control":"private, no-store"};

export async function GET(request:Request){
 if(request.headers.get("sec-fetch-site")==="cross-site"||(await cookies()).has(ROLE_SIMULATION_COOKIE))
  return NextResponse.json({error:"FORBIDDEN"},{status:403,headers});
 const params=new URL(request.url).searchParams;
 const ids=params.getAll("organization"),views=params.getAll("view"),cursors=params.getAll("after"),members=params.getAll("member");
 const readMembers=views.length===1&&views[0]==="members";
 if(ids.length!==1||!organizationContractId.test(ids[0])||(views.length>0&&!readMembers)||
    cursors.length>1||(cursors.length===1&&(!readMembers||!organizationContractId.test(cursors[0])))||
    members.length>1||(members.length===1&&(!readMembers||cursors.length!==0||!organizationContractId.test(members[0]))))
  return NextResponse.json({error:"INVALID_TARGET"},{status:400,headers});
 const site=request.headers.get("sec-fetch-site");
 if(readMembers&&site&&site!=="same-origin")return NextResponse.json({error:"FORBIDDEN"},{status:403,headers});
 const organization=ids[0].toLowerCase();
 const member=members[0]?.toLowerCase()??null;
 const after=member?organizationMemberCursorBefore(member):cursors[0]?.toLowerCase()??null;
 const membershipRequired={organization_id:organization,state:"membership_required"} satisfies OrganizationAdministrationReceipt;

 try{
  const platform=await getAdminContext("platform");
  requireAdminSection(platform,"organizations");
  if(platform.scope!=="platform"||platform.authoritySource!=="platform_superadmin"||platform.activeTenantId!==null)
   throw new AdminDenied("FORBIDDEN");
  const db=await createClient();
  const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if(assurance.error||assurance.data?.currentLevel!=="aal2")
   return NextResponse.json({error:"MFA_REQUIRED"},{status:403,headers});

  if(readMembers){
   const result=await db.rpc("p6_admin_platform_organization_members" as never,{p_organization:organization,p_after:after} as never);
   if(result.error){
    if(result.error.code==="P0002")return NextResponse.json({error:"NOT_FOUND"},{status:404,headers});
    if(result.error.code==="42501")return NextResponse.json({error:"FORBIDDEN"},{status:403,headers});
    return NextResponse.json({error:"ORGANIZATION_MEMBERS_UNAVAILABLE"},{status:503,headers});
   }
   const page=platformOrganizationMembersPage(result.data,organization,after);
   if(!page)return NextResponse.json({error:"ORGANIZATION_MEMBERS_UNAVAILABLE"},{status:503,headers});
   if(member)return NextResponse.json({organization_id:organization,lookup_user_id:member,
    members:page.members[0]?.user_id===member?[page.members[0]]:[],next_after:null},{headers});
   return NextResponse.json(page,{headers});
  }

  const tenant=await getAdminContext("tenant",organization).catch(error=>{
   const denied=adminDenial(error);
   if(denied?.status===403&&["TENANT_DENIED","ROLE_DENIED","ENTITLEMENT_DENIED"].includes(denied.code))return null;
   throw error;
  });
  const role=adminRole(tenant?.actorTenantMembership?.role);
  if(!tenant||tenant.scope!=="tenant"||tenant.activeTenantId!==organization||tenant.actorId!==platform.actorId||
     tenant.actorTenantMembership?.organization_id!==organization||!activeAdminMembership(tenant.actorTenantMembership)||
     !role||tenant.authoritySource!==role)return NextResponse.json(membershipRequired,{headers});
  const receipt={organization_id:organization,state:"available",role} satisfies OrganizationAdministrationReceipt;
  return NextResponse.json(receipt,{headers});
 }catch(error){
  return NextResponse.json({error:"ORGANIZATION_ADMINISTRATION_UNAVAILABLE"},{status:adminDenial(error)?.status??503,headers});
 }
}
