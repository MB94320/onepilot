"use server";

import {cookies} from "next/headers";
import {requireAdminSection} from "@/lib/admin/adminContext";
import {invitationClaimRecord,normalizeInvitationClaimId} from "@/lib/admin/adminInvitationClaim";
import {isOvhDemoDeployment} from "@/lib/auth/ovhDemoDeployment";
import {getAdminContext} from "@/lib/server/admin/context";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";
import {createClient} from "@/lib/supabase/server";

async function companyOwnerDatabase(){
 if(!isOvhDemoDeployment(process.env)||(await cookies()).has(ROLE_SIMULATION_COOKIE))return null;
 const context=await getAdminContext("platform");
 requireAdminSection(context,"organizations");
 if(context.scope!=="platform"||context.authoritySource!=="platform_superadmin"||context.activeTenantId!==null)return null;
 const db=await createClient();
 const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
 return assurance.error||assurance.data?.currentLevel!=="aal2"?null:{db,actorId:context.actorId};
}

function validDisplayName(value:unknown):value is string|null{
 return value===null||typeof value==="string"&&value===value.trim()&&value.length>0&&
  Array.from(value).length<=160&&!/[\p{Cc}@]/u.test(value);
}

export async function readCompanyOwnerOptions(organization:string,after:string|null){
 try{
  const id=normalizeInvitationClaimId(organization);
  const cursor=normalizeInvitationClaimId(after);
  if(!id||(after!==null&&!cursor))return null;
  const access=await companyOwnerDatabase();
  if(!access)return null;
  // The initial UUID cursor is JSON null. The GET transport sends the string "null".
  const response=await access.db.rpc("p6_admin_company_owner_options" as never,
   {p_company:id,p_after:cursor} as never);
  const page=invitationClaimRecord(response.data);
  if(response.error||!page||page.organization_id!==id||typeof page.available!=="boolean"||
    !Array.isArray(page.candidates)||page.candidates.length>50)return null;
  const ownerId=normalizeInvitationClaimId(page.owner_id);
  const next=normalizeInvitationClaimId(page.next_after);
  const candidates:{id:string;name:string|null}[]=[];
  if(!validDisplayName(page.owner_name)||(!page.available&&page.owner_name!==null))return null;
  let previous=cursor;
  for(const entry of page.candidates){
   const candidate=invitationClaimRecord(entry);
   const candidateId=normalizeInvitationClaimId(candidate?.id);
   if(!candidate||!candidateId||candidateId!==candidate.id||!validDisplayName(candidate.name)||
      candidateId===ownerId||candidateId===access.actorId||(previous!==null&&candidateId<=previous))return null;
   candidates.push({id:candidateId,name:candidate.name});
   previous=candidateId;
  }
  if((page.owner_id!==null&&!ownerId)||(!ownerId&&page.available)||(!page.available&&candidates.length>0)||
     (page.next_after!==null&&(!next||candidates.length!==50||candidates.at(-1)?.id!==next)))return null;
  return {ownerId,ownerName:page.owner_name,available:page.available,candidates,next};
 }catch{return null;}
}

export async function transferCompanyOwner(form:FormData){
 try{
  const organization=normalizeInvitationClaimId(form.get("organization"));
  const current=normalizeInvitationClaimId(form.get("current"));
  const target=normalizeInvitationClaimId(form.get("target"));
  const requestId=normalizeInvitationClaimId(form.get("requestId"));
  const submittedReason=form.get("reason");
  const reason=typeof submittedReason==="string"?submittedReason.trim():"";
  if(!organization||!current||!target||current===target||!requestId||reason.length<12||
     reason.length>500||/\p{Cc}/u.test(reason))return {state:"invalid"} as const;
  const access=await companyOwnerDatabase();
  if(!access||current===access.actorId||target===access.actorId)return {state:"denied"} as const;
  const result=await access.db.rpc("p6_admin_transfer_company_owner" as never,{
   p_company:organization,p_expected_owner:current,p_next_owner:target,p_reason:reason,p_request_id:requestId,
  } as never);
  if(result.error)return {state:result.error.code==="40001"?"conflict":
   result.error.code==="42501"||result.error.code==="P0002"?"denied":"unavailable"} as const;
  const receipt=invitationClaimRecord(result.data);
  if(!receipt||receipt.organization_id!==organization||receipt.previous_owner!==current||
     receipt.owner_id!==target||receipt.request_id!==requestId)return {state:"unavailable"} as const;
  return {state:"saved",ownerId:target} as const;
 }catch{return {state:"unavailable"} as const;}
}
