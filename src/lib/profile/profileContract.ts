import type { ProfilePreferences } from "./preferences";
export type PersonalProfile={firstName:string;lastName:string;displayName:string;phone:string};
export function isMissingProfileMembershipAccessColumns(error: {code: string; message: string} | null): boolean {
 return !!error && (error.code === '42703' || error.code === 'PGRST204') && /\b(?:module_keys|scope_keys)\b/.test(error.message);
}
type ProfileMembership = {
 status:string;starts_at?:string|null;ends_at?:string|null;suspended_at?:string|null;revoked_at?:string|null;
};
export function profileMembershipStatus(row:ProfileMembership,now=Date.now()):string {
 if(row.revoked_at||row.status==="revoked")return "revoked";
 if(row.suspended_at||row.status==="suspended")return "suspended";
 if(row.status!=="active")return row.status;
 const starts=row.starts_at?Date.parse(row.starts_at):null;
 const ends=row.ends_at?Date.parse(row.ends_at):null;
 if(ends!==null&&ends<=now)return "expired";
 if((starts!==null&&!(starts<=now))||(ends!==null&&!(ends>now)))return "pending";
 return "active";
}
export function profileStatus(founder:boolean,members:readonly ProfileMembership[],now=Date.now()):string {
 if(founder || members.some(row=>row.status==="active"&&!row.suspended_at&&!row.revoked_at&&(!row.starts_at||Date.parse(row.starts_at)<=now)&&(!row.ends_at||Date.parse(row.ends_at)>now)))return "active";
 if(members.some(row=>row.status==="suspended"))return "suspended";
 if(members.some(row=>row.status==="revoked"))return "revoked";
 return "pending";
}
export function parsePersonalProfile(body:unknown):PersonalProfile {
 if(!body || typeof body!=="object" || Array.isArray(body))throw new Error("VALIDATION_ERROR");
 const row=body as Record<string,unknown>;
 if(Object.keys(row).some(key=>!["firstName","lastName","displayName","phone"].includes(key)))throw new Error("SELF_SCOPE_DENIED");
 const result={} as PersonalProfile;
 for(const [key,max] of [["firstName",100],["lastName",100],["displayName",160],["phone",50]] as const){
  if(typeof row[key]!=="string" || row[key].length>max)throw new Error("VALIDATION_ERROR");
  result[key]=row[key].trim();
 }
 if(!result.displayName)throw new Error("PROFILE_FIELDS_REQUIRED");
 return result;
}
export type ProfileSession={id:string;created_at:string|null;updated_at:string|null;aal:'AAL1'|'AAL2'|null;current:boolean};
export type ProfileSessionHistory={state:'ready';rows:ProfileSession[]}|{state:'mfa-required'|'session-required'|'unavailable';rows:[]};
export type ProfileModel={
 personal:PersonalProfile;account:{email:string;status:string;createdAt:string;lastSignIn:string|null;founder:boolean};
 organizations:Array<{id:string;name:string;role:string;status:string;domains:string[]|null;scopes:string[]|null}>;
 grants:Array<{id:string;organization_id:string;module_key:string;scope_key:string;effect:string}>;
 privacy:Array<{id:string;organization_id:string;request_type:string;status:string;created_at:string}>;
 preferences:ProfilePreferences;
 security:{aal:string;methods:string[]};sessionHistory:ProfileSessionHistory;unavailable:string[];canSave:boolean;
};
