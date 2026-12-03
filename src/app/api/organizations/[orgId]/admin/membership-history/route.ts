import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {parseMembershipHistoryCursor} from "@/lib/admin/adminMembershipHistory";
import {AdminDenied} from "@/lib/admin/adminContext";
import {getAdminContext} from "@/lib/server/admin/context";
import {readAdminMembershipHistory} from "@/lib/server/admin/readModel";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){
 const headers={"Cache-Control":"private, no-store"};
 if(request.headers.get("sec-fetch-site")==="cross-site"||(await cookies()).has(ROLE_SIMULATION_COOKIE))
  return NextResponse.json({error:"FORBIDDEN"},{status:403,headers});
 const query=new URL(request.url).searchParams;
 const ids=query.getAll("user"), times=query.getAll("beforeAt"), keys=query.getAll("beforeId");
 const cursor=times.length===1&&keys.length===1?parseMembershipHistoryCursor(keys[0],times[0]):null;
 if(ids.length!==1||((times.length>0||keys.length>0)&&!cursor))return NextResponse.json({error:"INVALID_TARGET"},{status:400,headers});
 try{
  const {orgId}=await params;
  const context=await getAdminContext("tenant",orgId);
  const history=await readAdminMembershipHistory(context,ids[0].toLowerCase(),cursor??undefined);
  return NextResponse.json(history,{headers});
 }catch(cause){
  const status=cause instanceof AdminDenied?cause.status:503;
  return NextResponse.json({error:"MEMBERSHIP_HISTORY_UNAVAILABLE"},{status,headers});
 }
}
