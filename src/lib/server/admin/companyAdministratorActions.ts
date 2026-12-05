"use server";

import {cookies} from "next/headers";
import {requireAdminSection} from "@/lib/admin/adminContext";
import {companyAdministratorActionInput,companyAdministratorActionReceipt,companyMembershipLifecycleInput,companyMembershipLifecycleReceipt,organizationMemberCursorBefore,platformOrganizationMembersPage} from "@/lib/admin/adminPlatformOrganizationMembers";
import {isOvhDemoDeployment} from "@/lib/auth/ovhDemoDeployment";
import {getAdminContext} from "@/lib/server/admin/context";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";
import {createClient} from "@/lib/supabase/server";

async function companyMembershipAccess(target:string){
 if(!isOvhDemoDeployment(process.env)||(await cookies()).has(ROLE_SIMULATION_COOKIE))return null;
 const context=await getAdminContext("platform");
 requireAdminSection(context,"organizations");
 if(context.scope!=="platform"||context.authoritySource!=="platform_superadmin"||context.activeTenantId!==null||context.actorId===target)return null;
 const db=await createClient();
 const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
 if(assurance.error||assurance.data?.currentLevel!=="aal2")return null;
 return {db,actor:context.actorId};
}

async function readCompanyMembership(db:Awaited<ReturnType<typeof createClient>>,organization:string,target:string){
 const after=organizationMemberCursorBefore(target);
 const verified=await db.rpc("p6_admin_platform_organization_members" as never,{
  p_organization:organization,p_after:after,
 } as never);
 const member=verified.error?null:platformOrganizationMembersPage(verified.data,organization,after)?.members[0];
 return member?.user_id===target?member:null;
}

export async function changeCompanyAdministrator(input:unknown){
 const command=companyAdministratorActionInput(input);
 if(!command)return {state:"invalid"} as const;
 let writeInvoked=false;
 try{
  const access=await companyMembershipAccess(command.target);
  if(!access)return {state:"denied"} as const;
  const {db,actor}=access;
  writeInvoked=true;
  const response=await db.rpc("p6_admin_command" as never,{p_scope:"platform",p_tenant:command.organization,p_target:command.target,
   p_action:"set_membership_role",p_reason:command.reason,p_payload:{role:command.role,expected_role:command.expectedRole}} as never);
  if(response.error){
   if(response.error.code==="42501")return {state:"denied"} as const;
   if(response.error.code==="P0002"||response.error.code==="22023")return {state:"conflict"} as const;
   return {state:"verification_pending"} as const;
  }
  const receipt=companyAdministratorActionReceipt(response.data,command,actor);
  if(!receipt)return {state:"verification_pending"} as const;
  const membership=await readCompanyMembership(db,command.organization,command.target);
  if(membership?.user_id!==command.target||membership.state!=="active"||membership.role!==receipt.role)
   return {state:"verification_pending"} as const;
  return {state:"saved",...receipt} as const;
 }catch{return {state:writeInvoked?"verification_pending":"unavailable"} as const;}
}

export async function changeCompanyMembershipState(input:unknown){
 const command=companyMembershipLifecycleInput(input);
 if(!command)return {state:"invalid"} as const;
 let writeInvoked=false;
 try{
  const access=await companyMembershipAccess(command.target);
  if(!access)return {state:"denied"} as const;
  const {db,actor}=access;
  writeInvoked=true;
  const response=await db.rpc("p6_admin_command" as never,{
   p_scope:"platform",p_tenant:command.organization,p_target:command.target,
   p_action:command.action,p_reason:command.reason,
   p_payload:{expected_role:command.expectedRole,expected_revision:command.expectedRevision},
  } as never);
  if(response.error){
   if(response.error.code==="42501")return {state:"denied"} as const;
   if(response.error.code==="P0002"||response.error.code==="22023")return {state:"conflict"} as const;
   return {state:"verification_pending"} as const;
  }
  const receipt=companyMembershipLifecycleReceipt(response.data,command,actor);
  if(!receipt)return {state:"verification_pending"} as const;
  const membership=await readCompanyMembership(db,command.organization,command.target);
  if(!membership||membership.state!==receipt.status||membership.role!==command.expectedRole)
   return {state:"verification_pending"} as const;
  return {state:"saved",...receipt} as const;
 }catch{return {state:writeInvoked?"verification_pending":"unavailable"} as const;}
}
