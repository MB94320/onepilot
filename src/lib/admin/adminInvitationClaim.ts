export const invitationClaimId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const invitationClaimToken=/^[0-9a-f]{64}$/;
export const invitationClaimStates=["unprepared","awaiting_verification","verified","activated","closed","expired","unsupported"] as const;
export type InvitationClaimState=(typeof invitationClaimStates)[number];

export function invitationClaimRecord(value:unknown){
 return value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:null;
}
export function normalizeInvitationClaimId(value:unknown){
 return typeof value==="string"&&invitationClaimId.test(value)?value.toLowerCase():null;
}
export function parseInvitationClaimStatus(value:unknown,tenant:string,invitation:string){
 const row=invitationClaimRecord(value);
 if(!row||row.organization_id!==tenant||row.invitation_id!==invitation||
  !invitationClaimStates.includes(row.state as InvitationClaimState)||
  (row.expires_at!==null&&(typeof row.expires_at!=="string"||!Number.isFinite(Date.parse(row.expires_at)))))return null;
 return {organization_id:tenant,invitation_id:invitation,state:row.state as InvitationClaimState,expires_at:row.expires_at as string|null};
}
