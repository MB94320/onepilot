"use server";

import {cookies} from "next/headers";
import {requireAdminSection} from "@/lib/admin/adminContext";
import {parsePlatformPlanDraftCommand,planDraftCode,platformPlanDraft,platformPlanDraftPage} from "@/lib/admin/adminPlatformPlanDrafts";
import {isOvhDemoDeployment} from "@/lib/auth/ovhDemoDeployment";
import {getAdminContext} from "@/lib/server/admin/context";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";
import {createClient} from "@/lib/supabase/server";

async function databaseForPlanDrafts(){
 if(!isOvhDemoDeployment(process.env)||(await cookies()).has(ROLE_SIMULATION_COOKIE))return null;
 const context=await getAdminContext("platform");
 requireAdminSection(context,"plans");
 if(context.authoritySource!=="platform_superadmin"||context.activeTenantId!==null)return null;
 const db=await createClient();
 const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
 return assurance.error||assurance.data?.currentLevel!=="aal2"?null:db;
}

export async function readPlatformPlanDrafts(after:string|null){
 try{
  if(after!==null&&(typeof after!=="string"||after.length>64||!planDraftCode.test(after)))return null;
  const db=await databaseForPlanDrafts();
  if(!db)return null;
  const result=await db.rpc("p6_admin_plan_drafts" as never,{p_after:after} as never);
  return result.error?null:platformPlanDraftPage(result.data,after);
 }catch{return null;}
}

export async function savePlatformPlanDraft(form:FormData){
 try{
  const command=parsePlatformPlanDraftCommand(form);
  if(!command)return {state:"invalid"} as const;
  const db=await databaseForPlanDrafts();
  if(!db)return {state:"unavailable"} as const;
  const result=await db.rpc("p6_admin_plan_draft_save" as never,command as never);
  if(result.error)return {state:result.error.code==="40001"?"conflict":"unavailable"} as const;
  const draft=platformPlanDraft(result.data);
  if(!draft||draft.code!==command.p_code||draft.status!==(command.p_action==="archive"?"archived":"draft")||
   (command.p_action!=="archive"&&(draft.name!==command.p_name||draft.description!==command.p_description)))return {state:"unavailable"} as const;
  return {state:"saved",draft} as const;
 }catch{return {state:"unavailable"} as const;}
}
