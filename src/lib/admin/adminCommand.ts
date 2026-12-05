import {ADMIN_ACCESS_DELEGATION_ACTIONS,isAdminAccessDelegationAction,validAdminAccessDelegationPayload} from "./adminAccessDelegation.ts";
import { canManageExecutiveMembership, type AdminContext } from "./adminContext.ts";
import { isExecutiveOrganizationRole } from "../server/authorization/requireOrganizationAccessCore.ts";
import { validAuditReason } from "../p6-ui/reason.ts";
import {isInvitationExpiry} from "./adminInvitationCommandReceipt.ts";
export const ADMIN_COMMANDS=[
 "suspend_membership","reactivate_membership","set_membership_role","set_membership_expiry","revoke_membership","archive_membership","change_plan",
 "modify_profile","set_membership_modules","create_project_grant","revoke_project_grant",
 "create_invitation","cancel_invitation","attach_resource","detach_resource",
 "create_privacy_request","cancel_privacy_request","create_audit_delegation","revoke_audit_delegation",
 ...ADMIN_ACCESS_DELEGATION_ACTIONS,
] as const;
export type AdminCommand=(typeof ADMIN_COMMANDS)[number];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parseAdminCommand(context:AdminContext,input:unknown) {
 if(!input || typeof input!=="object" || Array.isArray(input))throw new Error("VALIDATION_ERROR");
 const body=input as Record<string,unknown>;
 if(Object.keys(body).some(key=>!["action","targetId","tenantId","reason","payload"].includes(key)))throw new Error("VALIDATION_ERROR");
 if(!ADMIN_COMMANDS.includes(body.action as AdminCommand) || typeof body.targetId!=="string" || !uuid.test(body.targetId) || !validAuditReason(body.reason))throw new Error("VALIDATION_ERROR");
 const tenantId=context.scope === "tenant" ? context.activeTenantId : body.tenantId;
 if(typeof tenantId!=="string" || !uuid.test(tenantId))throw new Error("TENANT_DENIED");
 if(context.scope === "tenant" && body.tenantId!==undefined && body.tenantId!==tenantId)throw new Error("TENANT_DENIED");
 const payload=body.payload ?? {};
 if(typeof payload!=="object" || payload===null || Array.isArray(payload))throw new Error("VALIDATION_ERROR");
 const patch=payload as Record<string,unknown>;
 const action=body.action as AdminCommand;
 const keys:Record<AdminCommand,readonly string[]>={
  suspend_membership:[],reactivate_membership:[],set_membership_role:["role"],set_membership_expiry:["ends_at"],revoke_membership:[],archive_membership:[],change_plan:["plan_version_id","billing_cycle"],
  modify_profile:["full_name"],set_membership_modules:["module_keys"],create_project_grant:["project_id","effect"],revoke_project_grant:[],
  create_invitation:["email","first_name","last_name","role","module_keys","ends_at"],cancel_invitation:[],
  attach_resource:["user_id","expected_email","confirmed"],detach_resource:["user_id","confirmed"],
  create_privacy_request:["request_type"],cancel_privacy_request:[],create_audit_delegation:["ends_at"],revoke_audit_delegation:[],
  create_access_delegation:["module_key","permission_key","scope_key","scope_id","starts_at","ends_at"],
  extend_access_delegation:["ends_at"],shorten_access_delegation:["ends_at"],
  suspend_access_delegation:[],reactivate_access_delegation:[],revoke_access_delegation:[],
 };
 if(Object.keys(patch).some(key=>!keys[action].includes(key)))throw new Error("VALIDATION_ERROR");
 if(action === "set_membership_role" && !["admin","manager","member"].includes(String(patch.role)) &&
    !(patch.role==="external" && context.scope==="tenant" && context.canTransitionExternalMembership===true) &&
    !(typeof patch.role==="string" && isExecutiveOrganizationRole(patch.role) && canManageExecutiveMembership(context) &&
      context.membershipLifecycleActions?.includes(action) && body.targetId.toLowerCase()!==context.actorId.toLowerCase()))throw new Error("ROLE_DENIED");
 if(action === "revoke_membership"){
  if(context.scope!=="tenant"||!context.membershipLifecycleActions?.includes(action))throw new Error("ROLE_DENIED");
  return {action,targetId:body.targetId.toLowerCase(),tenantId,reason:body.reason.trim(),payload:patch};
 }
 if(action === "archive_membership"){
  if(context.scope!=="tenant"||context.authoritySource==="platform_superadmin"||body.targetId.toLowerCase()===context.actorId)throw new Error("ROLE_DENIED");
  return {action,targetId:body.targetId.toLowerCase(),tenantId,reason:body.reason.trim(),payload:patch};
 }
 if(action === "set_membership_expiry"){
  if(context.scope!=="tenant"||!context.membershipLifecycleActions?.includes(action))throw new Error("ROLE_DENIED");
  if(typeof patch.ends_at!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(patch.ends_at)||
     !Number.isFinite(Date.parse(patch.ends_at)))throw new Error("VALIDATION_ERROR");
  return {action,targetId:body.targetId.toLowerCase(),tenantId,reason:body.reason.trim(),payload:patch};
 }
 if(action === "change_plan" && (typeof patch.plan_version_id!=="string" || !uuid.test(patch.plan_version_id) || !["monthly","annual"].includes(String(patch.billing_cycle))))throw new Error("VALIDATION_ERROR");
 if(action === "modify_profile" && (typeof patch.full_name!=="string" || patch.full_name.trim().length<2 || patch.full_name.length>160))throw new Error("VALIDATION_ERROR");
 if(action === "set_membership_modules" && (!Array.isArray(patch.module_keys) || patch.module_keys.length>20 || patch.module_keys.some(value=>typeof value!=="string")))throw new Error("VALIDATION_ERROR");
 if(action === "create_project_grant" && (typeof patch.project_id!=="string" || !uuid.test(patch.project_id) || !["allow","deny"].includes(String(patch.effect))))throw new Error("VALIDATION_ERROR");
 if(action === "create_invitation" && (typeof patch.email!=="string" || !/^\S+@\S+\.\S+$/.test(patch.email) || !["admin","manager","member"].includes(String(patch.role)) || !Array.isArray(patch.module_keys) || patch.module_keys.some(value=>typeof value!=="string")))throw new Error("VALIDATION_ERROR");
 if(action === "create_invitation" && patch.ends_at!==undefined){
  if(context.scope!=="tenant"||context.supportsInvitationMembershipExpiry!==true)throw new Error("ROLE_DENIED");
  if(!isInvitationExpiry(patch.ends_at)||Date.parse(patch.ends_at)<=Date.now())throw new Error("VALIDATION_ERROR");
 }
 if(["attach_resource","detach_resource"].includes(action) && (typeof patch.user_id!=="string" || !uuid.test(patch.user_id) || patch.confirmed!==true))throw new Error("VALIDATION_ERROR");
 if(action === "attach_resource" && (typeof patch.expected_email!=="string" || !/^\S+@\S+\.\S+$/.test(patch.expected_email)))throw new Error("VALIDATION_ERROR");
 if(action === "create_privacy_request" && !["export","rectification","erasure","anonymization"].includes(String(patch.request_type)))throw new Error("VALIDATION_ERROR");

 if(isAdminAccessDelegationAction(action)){
  if(context.scope!=="tenant" || context.authoritySource==="platform_superadmin")throw new Error("ROLE_DENIED");
  if(body.reason.trim().length<8 || !validAdminAccessDelegationPayload(action,patch))throw new Error("VALIDATION_ERROR");
  return {action,targetId:body.targetId.toLowerCase(),tenantId,reason:body.reason.trim(),payload:patch};
 }
 if(action === "create_audit_delegation" || action === "revoke_audit_delegation"){
  if(context.scope!=="tenant" || context.authoritySource==="platform_superadmin")throw new Error("ROLE_DENIED");
  if(body.reason.trim().length<8 || (patch.ends_at!==undefined && patch.ends_at!==null &&
     (typeof patch.ends_at!=="string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+(?:Z|[+-][0-9]{2}:[0-9]{2})$/i.test(patch.ends_at) ||
       !Number.isFinite(Date.parse(patch.ends_at)))))throw new Error("VALIDATION_ERROR");
  return {action,targetId:body.targetId.toLowerCase(),tenantId,reason:body.reason.trim(),payload:patch};
 }
 return {action,targetId:body.targetId,tenantId,reason:body.reason.trim(),payload:patch};
}
