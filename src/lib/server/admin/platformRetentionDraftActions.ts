"use server";

import {cookies} from "next/headers";
import {requireAdminSection} from "@/lib/admin/adminContext";
import {projectRetentionDraft,projectRetentionDraftPage,retentionDraftCategory,retentionDraftCommand} from "@/lib/admin/adminPlatformRetentionDrafts";
import {isOvhDemoDeployment} from "@/lib/auth/ovhDemoDeployment";
import {getAdminContext} from "@/lib/server/admin/context";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";
import {createClient} from "@/lib/supabase/server";

async function retentionDraftDatabase(){
 if(!isOvhDemoDeployment(process.env)||(await cookies()).has(ROLE_SIMULATION_COOKIE))return null;
 const context=await getAdminContext("platform");
 requireAdminSection(context,"settings");
 if(context.scope!=="platform"||context.authoritySource!=="platform_superadmin"||context.activeTenantId!==null)return null;
 const db=await createClient();
 const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
 return assurance.error||assurance.data?.currentLevel!=="aal2"?null:db;
}

export async function readPlatformRetentionDrafts(after:string|null){
 try{
  if(after!==null&&(typeof after!=="string"||after.length>120||!retentionDraftCategory.test(after)))return null;
  const db=await retentionDraftDatabase();
  if(!db)return null;
  const result=await db.rpc("p6_admin_retention_drafts" as never,{p_after:after} as never);
  return result.error?null:projectRetentionDraftPage(result.data,after);
 }catch{return null;}
}

export async function savePlatformRetentionDraft(form:FormData){
 try{
  const command=retentionDraftCommand(form);
  if(!command)return {state:"invalid"} as const;
  const db=await retentionDraftDatabase();
  if(!db)return {state:"unavailable"} as const;
  const result=await db.rpc("p6_admin_retention_draft_save" as never,command as never);
  if(result.error)return {state:result.error.code==="40001"?"conflict":"unavailable"} as const;
  const draft=projectRetentionDraft(result.data);
  if(!draft||draft.category!==command.p_category||draft.state!==(command.p_action==="archive"?"archived":"draft")||
     (command.p_action!=="archive"&&(draft.basis!==command.p_basis||draft.months!==command.p_months)))return {state:"unavailable"} as const;
  return {state:"saved",draft} as const;
 }catch{return {state:"unavailable"} as const;}
}
