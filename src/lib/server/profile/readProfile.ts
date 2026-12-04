import "server-only";
import { normalizePreferences } from "@/lib/profile/preferences";
import { createClient } from "@/lib/supabase/server";
import { isMissingProfileMembershipAccessColumns, profileMembershipStatus, profileStatus, type ProfileModel } from "@/lib/profile/profileContract";
import { projectProfileSessions } from "@/lib/server/profile/projectProfileSessions";

/** No caller-selected user id. Every query is bounded BEFORE execution. */
export async function readSelfProfile():Promise<ProfileModel|null> {
 const db=await createClient();
 const {data:{user},error}=await db.auth.getUser();
 if(error || !user)return null;
 const membershipQuery=async()=>{
  const full=await db.from("organization_members").select("organization_id,role,status,module_keys,scope_keys,starts_at,ends_at,suspended_at,revoked_at").eq("user_id",user.id).limit(100);
  if(!isMissingProfileMembershipAccessColumns(full.error))return full;
  const basic=await db.from("organization_members").select("organization_id,role,status,starts_at,ends_at,suspended_at,revoked_at").eq("user_id",user.id).limit(100);
  return {...basic,data:basic.data?.map(row=>({...row,module_keys:null,scope_keys:null}))??null};
 };
 const [profile,members,founder,grants,privacy,factors,aal,capability,sessions]=await Promise.all([
  db.from("profiles").select("full_name,avatar_url").eq("id",user.id).maybeSingle(),
  membershipQuery(),
  db.rpc("is_platform_superadmin"),
  db.from("canonical_access_grants" as never).select("id,organization_id,module_key,scope_key,effect" as never).eq("user_id" as never,user.id as never).is("revoked_at" as never,null).limit(100),
  db.from("account_privacy_requests" as never).select("id,organization_id,request_type,status,created_at" as never).eq("user_id" as never,user.id as never).order("created_at" as never,{ascending:false}).limit(50),
  db.auth.mfa.listFactors(),db.auth.mfa.getAuthenticatorAssuranceLevel(),
  db.rpc("p6_profile_capabilities" as never),
  db.rpc("p6_self_sessions" as never),
 ]);
 if(founder.error || members.error)throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
 const membershipRows=members.data ?? [];
 const orgIds=membershipRows.map(row=>row.organization_id);
 const orgs=orgIds.length ? await db.from("organizations").select("id,name").in("id",orgIds) : {data:[],error:null};
 if(orgs.error)throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
 const orgMap=new Map((orgs.data ?? []).map(row=>[row.id,row.name]));
 const meta=user.user_metadata ?? {};
 const text=(key:string)=>typeof meta[key]==="string"?meta[key]:"";
 const now=Date.now();
 return {
  personal:{firstName:text("first_name"),lastName:text("last_name"),displayName:profile.data?.full_name || text("display_name") || text("full_name"),phone:text("phone")},
  account:{email:user.email ?? "",status:profileStatus(founder.data===true,membershipRows,now),createdAt:user.created_at,lastSignIn:user.last_sign_in_at ?? null,founder:founder.data===true},
  organizations:membershipRows.filter(row=>orgMap.has(row.organization_id)).map(row=>({id:row.organization_id,name:orgMap.get(row.organization_id)!,role:row.role,status:profileMembershipStatus(row,now),domains:row.module_keys,scopes:row.scope_keys})),
  grants:grants.error?[]:grants.data as unknown as ProfileModel["grants"],privacy:privacy.error?[]:privacy.data as unknown as ProfileModel["privacy"],
  preferences:normalizePreferences(meta),
  security:{aal:aal.error?"unavailable":aal.data?.currentLevel ?? "unavailable",methods:factors.error?[]:(factors.data?.all ?? []).filter(row=>row.status==="verified").map(row=>row.factor_type==="totp"?"Application d’authentification":row.factor_type)},
  unavailable:[...(profile.error?["Informations canoniques"]:[]),...(grants.error?["Accès ciblés"]:[]),...(privacy.error?["Demandes de confidentialité"]:[]),...(aal.error||factors.error?["Sécurité"]:[])],
  canSave:!capability.error && (capability.data as unknown as {save?:boolean})?.save===true,
  sessionHistory:projectProfileSessions(sessions.data,sessions.error),
 };
}
