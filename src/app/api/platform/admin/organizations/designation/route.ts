import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {AdminDenied,requireAdminSection} from "@/lib/admin/adminContext";
import {parsePlatformOrganizationDesignation,projectPlatformOrganizationDesignation} from "@/lib/admin/adminPlatformOrganizationDesignation";
import {normalizeInvitationClaimId} from "@/lib/admin/adminInvitationClaim";
import {sameOriginBusinessRequest} from "@/lib/business/requestSecurity";
import {getAdminContext} from "@/lib/server/admin/context";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";
import {createClient} from "@/lib/supabase/server";

const headers={"Cache-Control":"private, no-store"};
const error=(code:string,status:number)=>NextResponse.json({error:code},{status,headers});

async function authorizedDatabase(){
 if((await cookies()).has(ROLE_SIMULATION_COOKIE))throw new AdminDenied("FORBIDDEN",403);
 const context=await getAdminContext("platform");
 requireAdminSection(context,"organizations");
 if(context.authoritySource!=="platform_superadmin"||context.activeTenantId!==null)throw new AdminDenied("FORBIDDEN",403);
 return createClient();
}

function rpcError(cause:{code?:string;message:string}){
 if(cause.code==="P0002")return error("NOT_FOUND",404);
 if(cause.code==="40001")return error("ORGANIZATION_CONFLICT",409);
 if(cause.code==="22023")return error("VALIDATION_ERROR",400);
 if(cause.code==="42501")return error(cause.message==="MFA_REQUIRED"?"MFA_REQUIRED":"FORBIDDEN",403);
 return error("DESIGNATION_UNAVAILABLE",503);
}

function failed(cause:unknown){
 return cause instanceof AdminDenied?error(cause.code,cause.status):error("DESIGNATION_UNAVAILABLE",503);
}

export async function GET(request:Request){
 const site=request.headers.get("sec-fetch-site");
 if(site&&site!=="same-origin")return error("FORBIDDEN",403);
 const identifiers=new URL(request.url).searchParams.getAll("organization");
 const id=identifiers.length===1?normalizeInvitationClaimId(identifiers[0]):null;
 if(!id)return error("VALIDATION_ERROR",400);
 try{
  const db=await authorizedDatabase();
  const result=await db.rpc("p6_admin_organization_designation" as never,{p_organization:id} as never);
  if(result.error)return rpcError(result.error);
  const projected=projectPlatformOrganizationDesignation(result.data,id);
  return projected?NextResponse.json(projected,{headers}):error("DESIGNATION_UNAVAILABLE",503);
 }catch(cause){return failed(cause);}
}

export async function PATCH(request:Request){
 if(!sameOriginBusinessRequest(request))return error("FORBIDDEN",403);
 try{
  const db=await authorizedDatabase();
  let payload:unknown;
  try{
   const body=await request.text();
   if(body.length>4096)return error("VALIDATION_ERROR",400);
   payload=JSON.parse(body);
  }catch{return error("VALIDATION_ERROR",400);}
  const input=parsePlatformOrganizationDesignation(payload);
  if(!input)return error("VALIDATION_ERROR",400);
  const result=await db.rpc("p6_admin_rename_organization" as never,{
   p_organization:input.id,p_expected_name:input.expectedName,p_name:input.name,p_reason:input.reason,
  } as never);
  if(result.error)return rpcError(result.error);
  const receipt=projectPlatformOrganizationDesignation(result.data,input.id,input.name);
  return receipt?NextResponse.json(receipt,{headers}):error("DESIGNATION_UNAVAILABLE",503);
 }catch(cause){return failed(cause);}
}
