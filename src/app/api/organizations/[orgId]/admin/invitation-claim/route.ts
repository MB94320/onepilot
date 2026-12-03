import {editAdminInvitationClaim,readAdminInvitationClaim} from "@/lib/server/admin/invitationClaimRoutes";

type Context={params:Promise<{orgId:string}>};
export async function GET(request:Request,{params}:Context){
 return readAdminInvitationClaim(request,(await params).orgId);
}
export async function POST(request:Request,{params}:Context){
 return editAdminInvitationClaim(request,(await params).orgId);
}
