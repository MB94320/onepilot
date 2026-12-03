import {readRecipientInvitationAccountReference,verifyRecipientInvitationClaim} from "@/lib/server/admin/invitationClaimRoutes";

export async function GET(request: Request) {
 return readRecipientInvitationAccountReference(request);
}

export async function POST(request:Request){
 return verifyRecipientInvitationClaim(request);
}
