import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { getDelegatedAuditCapability } from "./delegatedAudit";
import { adminSupportsInvitationExpiry, adminTenantInvitationActions } from "@/lib/admin/adminInvitationCommandReceipt";
import { adminAccessDelegationOptions } from "@/lib/admin/adminAccessDelegation";
import { ROLE_SIMULATION_COOKIE } from "@/lib/server/authorization/requireOrganizationAccess";
import { createClient } from "@/lib/supabase/server";
import { AdminDenied, activeAdminMembership, adminMembershipLifecycleActions, adminRole, resolveAdminContext, type AdminContext, type AdminMembership, type AdminScope } from "@/lib/admin/adminContext";

async function readMembershipCapabilities(db:Awaited<ReturnType<typeof createClient>>,tenant:string) {
  const args={p_tenant:tenant};
  const versioned=await db.rpc("p6_admin_membership_capabilities_v2" as never,args as never);
  if(versioned.error?.code==="PGRST202"&&versioned.error.message.includes("p6_admin_membership_capabilities_v2"))
    return db.rpc("p6_admin_membership_capabilities" as never,args as never);
  return versioned;
}

const adminIdentity = cache(async () => {
  const db = await createClient();
  const {data:{user}, error:authError} = await db.auth.getUser();
  if (authError || !user) throw new AdminDenied("FORBIDDEN",401);
  const founder = await db.rpc("is_platform_superadmin");
  if (founder.error) throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  return { db, user, founder: founder.data === true };
});

const adminTenantIdentity = cache(async (reference: string) => {
  const {db, user} = await adminIdentity();
  const query = db.from("organizations").select("id,name,slug");
  const org = await (/^[0-9a-f-]{36}$/i.test(reference) ? query.eq("id",reference) : query.eq("slug",reference)).maybeSingle();
  if (org.error || !org.data) throw new AdminDenied("TENANT_DENIED");
  const member = await db.from("organization_members").select("organization_id,role,status,starts_at,ends_at,suspended_at,revoked_at").eq("organization_id",org.data.id).eq("user_id",user.id).maybeSingle();
  if (member.error) throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  return {org: org.data, membership: member.data as AdminMembership | null};
});

/** Entry routing uses only verified identity and membership. */
export const hasExternalFounderAdminEntry = cache(async (reference: string) => {
  if ((await cookies()).has(ROLE_SIMULATION_COOKIE)) return false;
  const {founder} = await adminIdentity();
  if (!founder) return false;
  const {membership} = await adminTenantIdentity(reference);
  return membership?.role === "external" && activeAdminMembership(membership);
});

export const getAdminContext = cache(async (scope: AdminScope, reference?: string) => {
  const {db, user, founder} = await adminIdentity();
  if (scope === "platform") return resolveAdminContext({scope, actorId:user.id, founder, tenant:null, membership:null, entitled:false, entitlements:[],entitlementPlanVersionId:null});
  if (!reference) throw new AdminDenied("TENANT_DENIED");
  const {org, membership} = await adminTenantIdentity(reference);
  // Reject non-admins BEFORE reading restricted subscription/entitlement sources.
  if(!founder){
    if(!activeAdminMembership(membership))throw new AdminDenied("TENANT_DENIED");
    if(!adminRole(membership?.role))throw new AdminDenied("ROLE_DENIED");
  }

  let entitled: boolean;
  let verifiedFounderTenantRole: ReturnType<typeof adminRole> | undefined;
  if (founder && adminRole(membership?.role)) {
    if (!activeAdminMembership(membership)) throw new AdminDenied("TENANT_DENIED");
    if ((await cookies()).has(ROLE_SIMULATION_COOKIE)) throw new AdminDenied("ROLE_DENIED");
    const verified = await db.rpc("p6_admin_verified_tenant_role" as never,{p_organization_id:org.id} as never);
    if (verified.error) throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
    if (verified.data === null) throw new AdminDenied("ROLE_DENIED");
    if (verified.data !== "tenant_owner" && verified.data !== "tenant_admin") {
      throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
    }
    if (verified.data !== adminRole(membership?.role)) throw new AdminDenied("ROLE_DENIED");
    verifiedFounderTenantRole = verified.data;
    // The tenant attestation already includes the plan and explicit-deny checks.
    entitled = true;
  } else {
    const permission = await db.rpc("p6one_authorize" as never,{p_organization_id:org.id,p_module_key:"admin",p_permission_key:"ADMIN"} as never);
    if (permission.error) {
      if (permission.error.code === "42501" || permission.error.message === "INVALID_ROLE") throw new AdminDenied("ROLE_DENIED");
      throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
    }
    entitled = permission.data === true;
  }
  const subscription = await db.from("platform_subscriptions").select("plan_version_id").eq("organization_id",org.id).eq("is_current",true).maybeSingle();
  if (subscription.error) throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  const entitlement = subscription.data ? await db.from("canonical_plan_entitlements" as never).select("entitlement_key,enabled").eq("plan_version_id",subscription.data.plan_version_id) : {data:[],error:null};
  if (entitlement.error) throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  const entitlementRows = entitlement.data as unknown as Array<{entitlement_key:string;enabled:boolean}> | null;
  const keys = (entitlementRows ?? []).filter(e=>e.enabled).map(e=>e.entitlement_key);
  // RLS can hide every row while the subscription remains visible.
  const entitlementPlanVersionId = entitlementRows?.length ? subscription.data?.plan_version_id ?? null : null;
  const context = resolveAdminContext({scope, actorId:user.id, founder, tenant:{id:org.id,name:org.name,reference:org.slug || org.id}, membership, verifiedFounderTenantRole, entitled, entitlements:keys,entitlementPlanVersionId});
  const mayReadTenantAccessCapabilities=context.authoritySource!=="platform_superadmin"&&!(await cookies()).has(ROLE_SIMULATION_COOKIE);
  const [capability,audit,invitation] = await Promise.all([
    readMembershipCapabilities(db,org.id),
    getDelegatedAuditCapability(org.id),
    mayReadTenantAccessCapabilities?db.rpc("p6_admin_invitation_capability" as never,{p_tenant:org.id} as never):null,
  ]);
  const invitationActions=invitation&&!invitation.error?adminTenantInvitationActions(invitation.data,org.id,context.authoritySource):[];
  const supportsInvitationMembershipExpiry=Boolean(invitation&&!invitation.error&&
    adminSupportsInvitationExpiry(invitation.data,org.id,context.authoritySource));
  const canManageAuditDelegations=context.authoritySource!=="platform_superadmin"&&audit.canManage;
  if (capability.error?.code === "PGRST202" && capability.error.message.includes("p6_admin_membership_capabilities")) return {...context,canManageAuditDelegations,invitationActions,supportsInvitationMembershipExpiry};
  const externalRoleTransition=!capability.error && (capability.data as {external_role_transition?:unknown}|null)?.external_role_transition===true;
  const executiveRoleTransition=!capability.error && (capability.data as {executive_role_transition?:unknown}|null)?.executive_role_transition===true;
  const canManageResourceLinks=mayReadTenantAccessCapabilities&&!capability.error
    && (capability.data as {authority?:unknown;resource_link_actions?:unknown}|null)?.authority===context.authoritySource
    && (capability.data as {resource_link_actions?:unknown}|null)?.resource_link_actions===true;
  return {...context,canManageAuditDelegations,canManageResourceLinks,invitationActions,supportsInvitationMembershipExpiry,
    canTransitionExecutiveMembership:mayReadTenantAccessCapabilities&&context.authoritySource==="tenant_owner"&&executiveRoleTransition,
    canTransitionExternalMembership:mayReadTenantAccessCapabilities&&externalRoleTransition,membershipLifecycleActions: capability.error ? [] : adminMembershipLifecycleActions(capability.data, context.authoritySource)};
});

const readAdminDelegationOptions = cache(async (tenantId:string) => {
  const {db}=await adminIdentity();
  const result=await db.rpc("p6_admin_access_delegation_options" as never,{p_tenant:tenantId} as never);
  return result.error?null:adminAccessDelegationOptions(result.data,tenantId);
});

/** Load the delegation catalogue only for a verified tenant consumer. React shares it within the request. */
export async function getAdminDelegationOptions(context:AdminContext) {
  if (context.scope!=="tenant"||!context.activeTenantId||context.authoritySource==="platform_superadmin"||
      (await cookies()).has(ROLE_SIMULATION_COOKIE)) return null;
  return readAdminDelegationOptions(context.activeTenantId);
}
