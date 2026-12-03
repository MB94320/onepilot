import {verifyRecipientInvitationClaim} from "@/lib/server/admin/invitationClaimRoutes";

export async function POST(request:Request){
 return verifyRecipientInvitationClaim(request);
}
