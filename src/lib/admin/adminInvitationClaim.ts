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
const moduleKey=/^[a-z][a-z0-9_]{0,63}$/;
function invitationModules(value:unknown):string[]|null {
 return Array.isArray(value)&&value.length<=100&&value.every(key=>typeof key==="string"&&moduleKey.test(key))&&
  new Set(value).size===value.length?value:null;
}

export function parseInvitationClaimStatus(value:unknown,tenant:string,invitation:string){
 const row=invitationClaimRecord(value);
 if(!row||row.organization_id!==tenant||row.invitation_id!==invitation||
  !invitationClaimStates.includes(row.state as InvitationClaimState)||
  (row.expires_at!==null&&(typeof row.expires_at!=="string"||!Number.isFinite(Date.parse(row.expires_at)))))return null;
 const status={organization_id:tenant,invitation_id:invitation,state:row.state as InvitationClaimState,expires_at:row.expires_at as string|null};
 if(row.profile===undefined)return status;
 const profile=invitationClaimRecord(row.profile);
 const required=invitationModules(profile?.required_modules);
 const selected=invitationModules(profile?.selected_modules);
 const missing=invitationModules(profile?.missing_modules);
 if(!profile||typeof profile.complete!=="boolean"||!required||!selected||!missing)return null;
 const expectedMissing=required.filter(module=>!selected.includes(module));
 if(missing.length!==expectedMissing.length||!missing.every(module=>expectedMissing.includes(module))||
    (profile.complete&&(!required.length||missing.length>0||required.length!==selected.length))||
    (profile.complete?!["unprepared","awaiting_verification","verified"].includes(status.state):status.state!=="unsupported"))
  return null;
 return {...status,profile:{required_modules:required,selected_modules:selected,missing_modules:missing,complete:profile.complete}};
}
