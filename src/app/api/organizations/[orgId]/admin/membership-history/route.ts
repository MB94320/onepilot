import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {AdminDenied} from "@/lib/admin/adminContext";
import {getAdminContext} from "@/lib/server/admin/context";
import {readAdminMembershipHistory} from "@/lib/server/admin/readModel";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){
 const headers={"Cache-Control":"private, no-store"};
 if(request.headers.get("sec-fetch-site")==="cross-site"||(await cookies()).has(ROLE_SIMULATION_COOKIE))
  return NextResponse.json({error:"FORBIDDEN"},{status:403,headers});
 const ids=new URL(request.url).searchParams.getAll("user");
 if(ids.length!==1)return NextResponse.json({error:"INVALID_TARGET"},{status:400,headers});
 try{
  const {orgId}=await params;
  const context=await getAdminContext("tenant",orgId);
  const history=await readAdminMembershipHistory(context,ids[0].toLowerCase());
  return NextResponse.json(history,{headers});
 }catch(cause){
  const status=cause instanceof AdminDenied?cause.status:503;
  return NextResponse.json({error:"MEMBERSHIP_HISTORY_UNAVAILABLE"},{status,headers});
 }
}
