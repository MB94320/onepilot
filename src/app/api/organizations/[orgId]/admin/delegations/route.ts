import {NextResponse} from "next/server";
import {getAdminContext} from "@/lib/server/admin/context";
import {readManagedAdminAccess} from "@/lib/server/admin/accessDelegation";
import {AdminDenied} from "@/lib/admin/adminContext";
import {createClient} from "@/lib/supabase/server";

const headers={"Cache-Control":"private, no-store"};
const account=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){
 const {orgId}=await params;
 const values=new URL(request.url).searchParams.getAll("recipient");
 if(values.length!==1||!account.test(values[0]))return NextResponse.json({error:"VALIDATION_ERROR"},{status:400,headers});
 if(request.headers.get("sec-fetch-site")==="cross-site")return NextResponse.json({error:"FORBIDDEN"},{status:403,headers});
 try{
  const context=await getAdminContext("tenant",orgId);
  if(!context.activeTenantId||!context.accessDelegationOptions)return NextResponse.json({error:"ADMIN_CUTOVER_REQUIRED"},{status:503,headers});
  const result=await readManagedAdminAccess(await createClient(),context.activeTenantId,values[0].toLowerCase());
  if(!result.ok)return NextResponse.json({error:result.status===403?"FORBIDDEN":"SOURCE_OF_TRUTH_UNAVAILABLE"},{status:result.status,headers});
  return NextResponse.json({organization_id:context.activeTenantId,user_id:values[0].toLowerCase(),rules:result.rules},{headers});
 }catch(error){
  if(error instanceof AdminDenied)return NextResponse.json({error:error.code},{status:error.status,headers});
  return NextResponse.json({error:"SOURCE_OF_TRUTH_UNAVAILABLE"},{status:503,headers});
 }
}
