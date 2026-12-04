"use server";

import {cookies} from "next/headers";
import {activeAdminMembership,requireAdminSection} from "@/lib/admin/adminContext";
import {projectSupportMandate,supportMandateCommand,supportMandateCommandReceipt,supportMandateId,supportParty,type SupportParty} from "@/lib/admin/adminSupportMandate";
import {isOvhDemoDeployment} from "@/lib/auth/ovhDemoDeployment";
import {getAdminContext} from "@/lib/server/admin/context";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";
import {createClient} from "@/lib/supabase/server";

async function supportDatabase(organization:string,party:SupportParty){
 if(!isOvhDemoDeployment(process.env)||(await cookies()).has(ROLE_SIMULATION_COOKIE))return null;
 const context=party==="platform"?await getAdminContext("platform"):await getAdminContext("tenant",organization);
 requireAdminSection(context,party==="platform"?"organizations":"overview");
 if(party==="platform"){
  if(context.scope!=="platform"||context.authoritySource!=="platform_superadmin"||context.activeTenantId!==null)return null;
 }else if(context.scope!=="tenant"||context.activeTenantId!==organization||context.authoritySource!=="tenant_owner"||
   context.actorPlatformRole||!activeAdminMembership(context.actorTenantMembership))return null;
 return createClient();
}

export async function readSupportMandate(organization:string,party:SupportParty){
 if(!supportParty(party)||typeof organization!=="string"||!supportMandateId.test(organization))return null;
 const tenant=organization.toLowerCase();
 try{
  const db=await supportDatabase(tenant,party);
  if(!db)return null;
  const result=await db.rpc("p6_admin_support_mandate" as never,{p_tenant:tenant,p_party:party} as never,{get:true});
  return result.error?null:projectSupportMandate(result.data,tenant,party);
 }catch{return null;}
}

export async function saveSupportMandate(raw:unknown){
 const command=supportMandateCommand(raw);
 if(!command)return {state:"invalid"} as const;
 let submitted=false;
 try{
  const db=await supportDatabase(command.organization,command.party);
  if(!db)return {state:"unavailable"} as const;
  const target={p_tenant:command.organization,p_party:command.party};
  submitted=true;
  const response=await db.rpc("p6_admin_support_mandate_command" as never,{...target,
   p_action:command.action,p_request:command.id,p_reason:command.reason} as never);
  if(response.error)return {state:response.error.code==="40001"?"conflict":
   response.error.code==="42501"||response.error.code==="22023"?"unavailable":"verification_pending"} as const;
  if(!supportMandateCommandReceipt(response.data,command))return {state:"verification_pending"} as const;
  const persisted=await db.rpc("p6_admin_support_mandate" as never,target as never,{get:true});
  const page=persisted.error?null:supportMandateCommandReceipt(persisted.data,command);
  return page?{state:"saved",page} as const:{state:"verification_pending"} as const;
 }catch{return {state:submitted?"verification_pending":"unavailable"} as const;}
}
