import type {AdminContext} from "./adminContext";

export const ADMIN_TENANT_INVITATION_ACTIONS=["create_invitation","cancel_invitation"] as const;
export type AdminTenantInvitationAction=(typeof ADMIN_TENANT_INVITATION_ACTIONS)[number];

const roles=["admin","manager","member"] as const;
type AdminInvitationRole=(typeof roles)[number];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isAdminTenantInvitationAction(action:string):action is AdminTenantInvitationAction{
 return (ADMIN_TENANT_INVITATION_ACTIONS as readonly string[]).includes(action);
}

export function adminTenantInvitationActions(value:unknown,tenant:string,authority:AdminContext["authoritySource"]):AdminTenantInvitationAction[]{
 if(authority==="platform_superadmin"||!value||typeof value!=="object")return [];
 const row=value as Record<string,unknown>;
 if(row.organization_id!==tenant||row.authority!==authority||!Array.isArray(row.actions)||
   row.actions.some(action=>typeof action!=="string"||!isAdminTenantInvitationAction(action)))return [];
 return ADMIN_TENANT_INVITATION_ACTIONS.filter(action=>(row.actions as unknown[]).includes(action));
}

export function canOfferAdminInvitationAction(context:AdminContext,action:AdminTenantInvitationAction){
 if(context.scope==="platform")return context.membershipLifecycleActions===undefined;
 return context.invitationActions?.includes(action)===true;
}

export function adminSupportsInvitationExpiry(value:unknown,tenant:string,authority:AdminContext["authoritySource"]){
 return adminTenantInvitationActions(value,tenant,authority).includes("create_invitation")&&
  (value as Record<string,unknown>).supports_membership_expiry===true;
}

export function isInvitationExpiry(value:unknown):value is string {
 return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value)&&Number.isFinite(Date.parse(value));
}

const nullableDate=(value:unknown):value is string|null=>value===null||(typeof value==="string"&&Number.isFinite(Date.parse(value)));
export function adminTenantInvitationReceipt(value:unknown,tenant:string,target:string){
 if(!value||typeof value!=="object")return null;
 const row=value as Record<string,unknown>;
 if(!uuid.test(target)||row.invitation_id!==target||row.organization_id!==tenant||row.email_sent!==false||
   (row.status!=="pending"&&row.status!=="revoked")||!roles.includes(row.intended_role as AdminInvitationRole)||
   !Array.isArray(row.module_keys)||row.module_keys.length>20||
   row.module_keys.some(key=>typeof key!=="string"||!key.trim())||
  !nullableDate(row.sent_at)||!nullableDate(row.revoked_at)||
  (row.ends_at!==undefined&&!nullableDate(row.ends_at)))return null;
 return {invitation_id:target,organization_id:tenant,status:row.status,sent_at:row.sent_at,revoked_at:row.revoked_at,
  intended_role:row.intended_role,module_keys:[...row.module_keys as string[]].sort(),email_sent:false,
  ...(row.ends_at!==undefined?{ends_at:row.ends_at}:{})};
}
