import {invitationClaimRecord,normalizeInvitationClaimId} from "./adminInvitationClaim";

const states=["active","suspended","revoked","expired","pending"] as const;
type MembershipState=(typeof states)[number];
type PlatformOrganizationMember={user_id:string;role:string;state:MembershipState;ends_at:string|null};
export type PlatformOrganizationMembersPage={organization_id:string;members:PlatformOrganizationMember[];next_after:string|null};

export function platformOrganizationMembersPage(value:unknown,organization:string,after:string|null):PlatformOrganizationMembersPage|null{
 const row=invitationClaimRecord(value);
 if(!row||row.organization_id!==organization||!Array.isArray(row.members)||row.members.length>50)return null;
 const members:PlatformOrganizationMember[]=[];
 let previous=after;
 for(const candidate of row.members){
  const member=invitationClaimRecord(candidate);
  const user=normalizeInvitationClaimId(member?.user_id);
  const role=member?.role;
  const state=states.find(key=>key===member?.state);
  const ends=member?.ends_at;
  if(!user||(previous!==null&&user<=previous)||typeof role!=="string"||!/^[a-z][a-z0-9_]{0,62}$/.test(role)||!state||
     (ends!==null&&(typeof ends!=="string"||!Number.isFinite(Date.parse(ends)))))return null;
  members.push({user_id:user,role,state,ends_at:ends});
  previous=user;
 }
 const next=row.next_after===null?null:normalizeInvitationClaimId(row.next_after);
 if(row.next_after!==null&&(!next||members.length!==50||next!==previous))return null;
 return {organization_id:organization,members,next_after:next};
}
