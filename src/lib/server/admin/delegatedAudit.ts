import "server-only";
import {cache} from "react";
import {cookies} from "next/headers";
import {createClient} from "@/lib/supabase/server";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";
import {noDelegatedAudit,parseDelegatedAuditCapability,parseDelegatedAuditPage} from "@/lib/admin/delegatedAudit";

export const getDelegatedAuditCapability=cache(async (tenantId:string)=>{
  if((await cookies()).has(ROLE_SIMULATION_COOKIE))return noDelegatedAudit;
  const db=await createClient();
  const result=await db.rpc("p6_admin_audit_delegation_capability" as never,{p_tenant:tenantId} as never);
  return result.error?noDelegatedAudit:parseDelegatedAuditCapability(result.data,tenantId);
});

export async function readDelegatedAuditPage(tenantId:string,offset:number){
  if((await cookies()).has(ROLE_SIMULATION_COOKIE))return {state:"denied"} as const;
  const db=await createClient();
  const info=await db.rpc("p6_admin_delegated_audit" as never,{p_tenant:tenantId,p_offset:offset} as never);
  if(info.error)return {state:info.error.code==="42501"?"denied":"unavailable"} as const;
  const page=parseDelegatedAuditPage(info.data,tenantId,offset);
  return page?{state:"available",page} as const:{state:"unavailable"} as const;
}
