"use server";

import {cookies} from "next/headers";
import {requireAdminSection} from "@/lib/admin/adminContext";
import {companyAdministratorActionInput,companyAdministratorActionReceipt,organizationMemberCursorBefore,platformOrganizationMembersPage} from "@/lib/admin/adminPlatformOrganizationMembers";
import {isOvhDemoDeployment} from "@/lib/auth/ovhDemoDeployment";
import {getAdminContext} from "@/lib/server/admin/context";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";
import {createClient} from "@/lib/supabase/server";

export async function changeCompanyAdministrator(input:unknown){
 const command=companyAdministratorActionInput(input);
 if(!command)return {state:"invalid"} as const;
 let writeInvoked=false;
 try{
  if(!isOvhDemoDeployment(process.env)||(await cookies()).has(ROLE_SIMULATION_COOKIE))return {state:"denied"} as const;
  const context=await getAdminContext("platform");
  requireAdminSection(context,"organizations");
  if(context.scope!=="platform"||context.authoritySource!=="platform_superadmin"||context.activeTenantId!==null||context.actorId===command.target)
   return {state:"denied"} as const;
  const db=await createClient();
  const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if(assurance.error||assurance.data?.currentLevel!=="aal2")return {state:"denied"} as const;
  writeInvoked=true;
  const response=await db.rpc("p6_admin_command" as never,{p_scope:"platform",p_tenant:command.organization,p_target:command.target,
   p_action:"set_membership_role",p_reason:command.reason,p_payload:{role:command.role,expected_role:command.expectedRole}} as never);
  if(response.error){
   if(response.error.code==="42501")return {state:"denied"} as const;
   if(response.error.code==="P0002"||response.error.code==="22023")return {state:"conflict"} as const;
   return {state:"verification_pending"} as const;
  }
  const receipt=companyAdministratorActionReceipt(response.data,command,context.actorId);
  if(!receipt)return {state:"verification_pending"} as const;
  const after=organizationMemberCursorBefore(command.target);
  const verified=await db.rpc("p6_admin_platform_organization_members" as never,{
   p_organization:command.organization,p_after:after,
  } as never);
  const membership=verified.error?null:platformOrganizationMembersPage(verified.data,command.organization,after)?.members[0];
  if(membership?.user_id!==command.target||membership.state!=="active"||membership.role!==receipt.role)
   return {state:"verification_pending"} as const;
  return {state:"saved",...receipt} as const;
 }catch{return {state:writeInvoked?"verification_pending":"unavailable"} as const;}
}
