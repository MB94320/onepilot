import {NextResponse} from "next/server";
import {getAdminContext,getAdminDelegationOptions} from "@/lib/server/admin/context";
import {readAdminBusinessObjectDelegationOffers,readAdminManagerTeamValidation,readAdminTenantDelegationOffers,readAdminProjectDelegationOffers,readManagedAdminAccess} from "@/lib/server/admin/accessDelegation";
import {AdminDenied} from "@/lib/admin/adminContext";
import {adminDelegationObjectId,isAdminBusinessObjectDelegationScope,isAdminProjectDelegationScope,isAdminTenantDelegationScope,MANAGER_TEAM_VALIDATION_SCOPE} from "@/lib/admin/adminAccessDelegation";
import {createClient} from "@/lib/supabase/server";

const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){
 const {orgId}=await params;
 const query=new URL(request.url).searchParams;
 const values=query.getAll("recipient");
 const projects=query.getAll("project");
 const objects=query.getAll("object");
 const scopes=query.getAll("scope");
 const scope=scopes[0]??"project";
 const tenantScope=isAdminTenantDelegationScope(scope);
 const teamValidation=scope===MANAGER_TEAM_VALIDATION_SCOPE;
 const businessObject=isAdminBusinessObjectDelegationScope(scope);
 const validScope=businessObject ? projects.length===0&&objects.length===1&&adminDelegationObjectId(objects[0])
  : objects.length===0&&(tenantScope||teamValidation ? projects.length===0
    : isAdminProjectDelegationScope(scope)&&(projects.length===1&&adminDelegationObjectId(projects[0])||projects.length===0&&scopes.length===0));
 if(values.length!==1||!adminDelegationObjectId(values[0])||scopes.length>1||!validScope)
  return NextResponse.json({error:"VALIDATION_ERROR"},{status:400,headers});
 if(request.headers.get("sec-fetch-site")==="cross-site")return NextResponse.json({error:"FORBIDDEN"},{status:403,headers});
 try{
  const context=await getAdminContext("tenant",orgId);
  if(!context.activeTenantId||!await getAdminDelegationOptions(context))return NextResponse.json({error:"ADMIN_CUTOVER_REQUIRED"},{status:503,headers});
  const db=await createClient();
  const recipient=values[0].toLowerCase();
  if(teamValidation){
   const result=await readAdminManagerTeamValidation(db,context.activeTenantId,recipient);
   if(!result.ok)return NextResponse.json({error:result.status===403?"FORBIDDEN":"SOURCE_OF_TRUTH_UNAVAILABLE"},{status:result.status,headers});
   return NextResponse.json({organization_id:context.activeTenantId,user_id:recipient,scope_key:scope,validated:result.validated},{headers});
  }
  if(businessObject){
   const objectId=objects[0].toLowerCase();
   const result=await readAdminBusinessObjectDelegationOffers(db,context.activeTenantId,recipient,scope,objectId);
   if(!result.ok)return NextResponse.json({error:result.status===403?"FORBIDDEN":"SOURCE_OF_TRUTH_UNAVAILABLE"},{status:result.status,headers});
   return NextResponse.json({organization_id:context.activeTenantId,user_id:recipient,scope_key:scope,
    scope_id:objectId,checked_at:result.checked_at,options:result.options},{headers});
  }
  if(tenantScope){
   const result=await readAdminTenantDelegationOffers(db,context.activeTenantId,recipient,scope);
   if(!result.ok)return NextResponse.json({error:result.status===403?"FORBIDDEN":"SOURCE_OF_TRUTH_UNAVAILABLE"},{status:result.status,headers});
   return NextResponse.json({organization_id:context.activeTenantId,user_id:recipient,scope_key:scope,
    scope_id:context.activeTenantId,checked_at:result.checked_at,options:result.options},{headers});
  }
  if(projects.length===1&&isAdminProjectDelegationScope(scope)){
   const project=projects[0].toLowerCase();
   const result=await readAdminProjectDelegationOffers(db,context.activeTenantId,recipient,project,scope);
   if(!result.ok)return NextResponse.json({error:result.status===403?"FORBIDDEN":"SOURCE_OF_TRUTH_UNAVAILABLE"},{status:result.status,headers});
   return NextResponse.json({organization_id:context.activeTenantId,user_id:recipient,scope_key:scope,
    scope_id:project,checked_at:result.checked_at,options:result.options},{headers});
  }
  const result=await readManagedAdminAccess(db,context.activeTenantId,recipient);
  if(!result.ok)return NextResponse.json({error:result.status===403?"FORBIDDEN":"SOURCE_OF_TRUTH_UNAVAILABLE"},{status:result.status,headers});
  return NextResponse.json({organization_id:context.activeTenantId,user_id:values[0].toLowerCase(),
   rules:result.rules,can_shorten:result.canShorten,can_suspend:result.canSuspend},{headers});
 }catch(error){
  if(error instanceof AdminDenied)return NextResponse.json({error:error.code},{status:error.status,headers});
  return NextResponse.json({error:"SOURCE_OF_TRUTH_UNAVAILABLE"},{status:503,headers});
 }
}
