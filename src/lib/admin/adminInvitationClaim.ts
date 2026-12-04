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

export function invitationReferencePath(organization:unknown,invitation:unknown):string|null {
 const organizationId=normalizeInvitationClaimId(organization);
 const invitationId=normalizeInvitationClaimId(invitation);
 if(!organizationId||!invitationId)return null;
 const query=new URLSearchParams({organization:organizationId,invitation:invitationId});
 return "/invitation-rattachement?"+query;
}

export function readInvitationReference(query:Pick<URLSearchParams,"keys"|"getAll">|null){
 if(!query||[...query.keys()].some(key=>key!=="organization"&&key!=="invitation"))return null;
 const organization=query.getAll("organization");
 const invitation=query.getAll("invitation");
 if(organization.length!==1||invitation.length!==1)return null;
 const organizationId=normalizeInvitationClaimId(organization[0]);
 const invitationId=normalizeInvitationClaimId(invitation[0]);
 return organizationId&&invitationId?{organizationId,invitationId}:null;
}
const moduleKey=/^[a-z][a-z0-9_]{0,63}$/;
function invitationModules(value:unknown):string[]|null {
 return Array.isArray(value)&&value.length<=100&&value.every(key=>typeof key==="string"&&moduleKey.test(key))&&
  new Set(value).size===value.length?value:null;
}

const invitationProfileCompatibilities=["complete","partial_ceiling","selection_mismatch","selection_changed","role_profile_unavailable","licence_unavailable","plan_changed"] as const;
type InvitationProfileCompatibility=(typeof invitationProfileCompatibilities)[number];

type InvitationClaimProfile={
 required_modules:string[];
 selected_modules:string[];
 missing_modules:string[];
 complete:boolean;
 outside_modules?:string[];
 compatibility?:InvitationProfileCompatibility;
};
type InvitationClaimStatus={
 organization_id:string;
 invitation_id:string;
 state:InvitationClaimState;
 expires_at:string|null;
 profile?:InvitationClaimProfile;
};

function matchesModuleSet(actual:string[],expected:string[]){
 return actual.length===expected.length&&actual.every(module=>expected.includes(module));
}

export function parseInvitationClaimStatus(value:unknown,tenant:string,invitation:string):InvitationClaimStatus|null{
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
 const expectedOutside=selected.filter(module=>!required.includes(module));
 const actionable=profile.complete||profile.compatibility==="partial_ceiling";
 if(!matchesModuleSet(missing,expectedMissing)||
    (profile.complete&&(!required.length||missing.length>0||expectedOutside.length>0))||
    (actionable?!["unprepared","awaiting_verification","verified"].includes(status.state):status.state!=="unsupported"))
  return null;
 const projection={required_modules:required,selected_modules:selected,missing_modules:missing,complete:profile.complete};
 if(profile.compatibility===undefined&&profile.outside_modules===undefined)return {...status,profile:projection};

 const outside=invitationModules(profile.outside_modules);
 const compatibility=invitationProfileCompatibilities.find(value=>value===profile.compatibility);
 if(!outside||!matchesModuleSet(outside,expectedOutside)||!compatibility||
    profile.complete!==(compatibility==="complete")||
    (compatibility==="partial_ceiling"&&(!selected.length||selected.length>20||!missing.length||outside.length>0))||
    (compatibility==="selection_mismatch"&&(!required.length||(!missing.length&&!outside.length)))||
    (compatibility==="licence_unavailable"&&required.length>0))
  return null;
 return {...status,profile:{...projection,outside_modules:outside,compatibility}};
}
