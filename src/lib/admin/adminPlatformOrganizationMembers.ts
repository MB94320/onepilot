import {invitationClaimRecord,normalizeInvitationClaimId} from "./adminInvitationClaim";
import {exportDeniedMessage} from "../p6-ui/exportAuthorization";

const states=["active","suspended","revoked","expired","pending"] as const;
type MembershipState=(typeof states)[number];
type PlatformOrganizationMember={user_id:string;role:string;state:MembershipState;ends_at:string|null;can_manage_administrator?:true};
export type PlatformOrganizationMembersPage={organization_id:string;members:PlatformOrganizationMember[];next_after:string|null};
export type PlatformOrganizationMembersQuery={after:string|null;member:null}|{after:null;member:string};

export function platformOrganizationMembersPath(organization:string,selection:PlatformOrganizationMembersQuery){
 const params=new URLSearchParams({organization,view:"members"});
 if(selection.after)params.set("after",selection.after);
 if(selection.member)params.set("member",selection.member);
 return `/api/platform/admin/organization-administration?${params}`;
}

export function organizationMemberCursorBefore(userId:string):string|null{
 const id=normalizeInvitationClaimId(userId);
 if(!id)return null;
 const value=BigInt(`0x${id.replaceAll("-","")}`);
 if(value===BigInt(0))return null;
 // PostgreSQL sorts uuid by its 16 hexadecimal bytes. Reading after the previous value
 // puts the requested account in the first position whenever that membership exists.
 const hex=(value-BigInt(1)).toString(16).padStart(32,"0");
 return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
}

export function platformOrganizationMembersPage(value:unknown,organization:string,after:string|null,exactMember:string|null=null):PlatformOrganizationMembersPage|null{
 const row=invitationClaimRecord(value);
 if(!row||row.organization_id!==organization||!Array.isArray(row.members)||row.members.length>50)return null;
 if(exactMember&&(row.lookup_user_id!==exactMember||row.members.length>1||row.next_after!==null))return null;
 const members:PlatformOrganizationMember[]=[];
 let previous=after;
 for(const candidate of row.members){
  const member=invitationClaimRecord(candidate);
  const user=normalizeInvitationClaimId(member?.user_id);
  const role=member?.role;
  const state=states.find(key=>key===member?.state);
  const ends=member?.ends_at;
  if(!user||(exactMember&&user!==exactMember)||(previous!==null&&user<=previous)||typeof role!=="string"||!/^[a-z][a-z0-9_]{0,62}$/.test(role)||!state||
     (ends!==null&&(typeof ends!=="string"||!Number.isFinite(Date.parse(ends)))))return null;
  members.push({user_id:user,role,state,ends_at:ends,
   ...(member?.can_manage_administrator===true&&state==="active"&&(role==="member"||role==="admin")?{can_manage_administrator:true as const}:{})});
  previous=user;
 }
 const next=row.next_after===null?null:normalizeInvitationClaimId(row.next_after);
 if(row.next_after!==null&&(!next||members.length!==50||next!==previous))return null;
 return {organization_id:organization,members,next_after:next};
}

export function platformOrganizationMembersRestitutionRows(page:PlatformOrganizationMembersPage){
 return page.members.map(({user_id,role,state,ends_at})=>({user_id,role,state,ends_at}));
}

export async function authorizePlatformOrganizationMembersRestitution(
 organization:string,selection:PlatformOrganizationMembersQuery,displayed:PlatformOrganizationMembersPage,
 signal?:AbortSignal,request:typeof fetch=fetch,
){
 if(signal?.aborted||displayed.organization_id!==organization||displayed.members.length===0)throw Error(exportDeniedMessage);
 const timeout=AbortSignal.timeout(12_000);
 const result=await request(platformOrganizationMembersPath(organization,selection),{
  cache:"no-store",credentials:"same-origin",signal:signal?AbortSignal.any([signal,timeout]):timeout,
 }).catch(()=>null);
 const fresh=result?.ok?platformOrganizationMembersPage(await result.json().catch(()=>null),organization,selection.after,selection.member):null;
 const snapshot=(page:PlatformOrganizationMembersPage)=>JSON.stringify([
  page.next_after,platformOrganizationMembersRestitutionRows(page),
 ]);
 if(signal?.aborted||!fresh||snapshot(displayed)!==snapshot(fresh))throw Error(exportDeniedMessage);
}

export function companyAdministratorActionInput(input:unknown){
 const row=invitationClaimRecord(input);
 const organization=normalizeInvitationClaimId(row?.organization),target=normalizeInvitationClaimId(row?.target);
 const expectedRole=row?.expectedRole;
 const reason=typeof row?.reason==="string"?row.reason.trim():"";
 if(!organization||!target||!(expectedRole==="member"||expectedRole==="admin")||reason.length<12||reason.length>500)return null;
 return {organization,target,expectedRole,role:expectedRole==="admin"?"member":"admin",reason} as const;
}

export function companyAdministratorActionReceipt(raw:unknown,input:NonNullable<ReturnType<typeof companyAdministratorActionInput>>,actor:string){
 const response=invitationClaimRecord(raw);
 const result=invitationClaimRecord(response?.result),context=invitationClaimRecord(response?.audit_context);
 if(result?.organization_id!==input.organization||result?.user_id!==input.target||result?.status!=="active"||result?.role!==input.role||
    context?.actor!==actor||context?.target_tenant!==input.organization||context?.authority_source!=="platform_superadmin"||
    context?.scope!=="platform"||context?.active_context!==null||!normalizeInvitationClaimId(context.session_id))return null;
 return {role:input.role};
}
