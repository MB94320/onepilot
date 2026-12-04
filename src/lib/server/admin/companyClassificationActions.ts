"use server";

import {cookies} from "next/headers";
import {requireAdminSection} from "@/lib/admin/adminContext";
import {invitationClaimRecord,normalizeInvitationClaimId} from "@/lib/admin/adminInvitationClaim";
import {isOvhDemoDeployment} from "@/lib/auth/ovhDemoDeployment";
import {getAdminContext} from "@/lib/server/admin/context";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";
import {createClient} from "@/lib/supabase/server";

async function companyClassificationDatabase(){
 if(!isOvhDemoDeployment(process.env)||(await cookies()).has(ROLE_SIMULATION_COOKIE))return null;
 const context=await getAdminContext("platform");
 requireAdminSection(context,"organizations");
 if(context.scope!=="platform"||context.authoritySource!=="platform_superadmin"||context.activeTenantId!==null)return null;
 const db=await createClient();
 const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
 return assurance.error||assurance.data?.currentLevel!=="aal2"?null:db;
}

function projectCompanyClassification(value:unknown,id:string){
 const result=invitationClaimRecord(value);
 if(!result||result.id!==id||(result.status!=="current"&&result.status!=="archived"))return null;
 const status:"current"|"archived"=result.status;
 if(result.revision===null&&status==="current"&&result.changed_at===null&&result.reason===null)
  return {id,status,revision:null,changedAt:null,reason:null};
 const revision=typeof result.revision==="string"?normalizeInvitationClaimId(result.revision):null;
 if(revision&&result.changed_at===null&&result.reason===null)
  return {id,status,revision,changedAt:null,reason:null};
 if(!revision||typeof result.changed_at!=="string"||!Number.isFinite(Date.parse(result.changed_at))||
    typeof result.reason!=="string"||result.reason.length<12||result.reason.length>500)return null;
 return {id,status,revision,changedAt:result.changed_at,reason:result.reason};
}

export async function readCompanyClassification(organization:string){
 try{
  const id=typeof organization==="string"?normalizeInvitationClaimId(organization):null;
  if(!id)return null;
  const db=await companyClassificationDatabase();
  if(!db)return null;
  const result=await db.rpc("p6_admin_company_classification" as never,{p_organization:id} as never,{get:true});
  return result.error?null:projectCompanyClassification(result.data,id);
 }catch{return null;}
}

export async function saveCompanyClassification(form:FormData){
 try{
  const organization=form.get("organization");
  const id=typeof organization==="string"?normalizeInvitationClaimId(organization):null;
  const submittedRevision=form.get("revision");
  const revision=typeof submittedRevision==="string"?normalizeInvitationClaimId(submittedRevision):null;
  const submittedRequest=form.get("requestId");
  const requestId=typeof submittedRequest==="string"?normalizeInvitationClaimId(submittedRequest):null;
  const status=form.get("status");
  const submittedReason=form.get("reason");
  const reason=typeof submittedReason==="string"?submittedReason.trim():"";
  if(!id||!requestId||(submittedRevision!==""&&!revision)||(status!=="current"&&status!=="archived")||
     reason.length<12||reason.length>500||/\p{Cc}/u.test(reason))return {state:"invalid"} as const;
  const db=await companyClassificationDatabase();
  if(!db)return {state:"unavailable"} as const;
  const result=await db.rpc("p6_admin_set_company_classification" as never,{
   p_organization:id,p_expected_revision:revision,p_status:status,p_reason:reason,p_request_id:requestId,
  } as never);
  if(result.error)return {state:result.error.code==="40001"?"conflict":"unavailable"} as const;
  const entry=projectCompanyClassification(result.data,id);
  if(!entry||entry.status!==status||entry.revision!==requestId||entry.reason!==reason)return {state:"unavailable"} as const;
  return {state:"saved",entry} as const;
 }catch{return {state:"unavailable"} as const;}
}
