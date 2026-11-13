import { createClient, type SupabaseClient, type User } from "https://esm.sh/@supabase/supabase-js@2.57.4";

type Operation = "LIST_USERS" | "LIST_AUDIT" | "PREVIEW_INVITATION" | "INVITE_USER" | "PROVISION_RESOURCE_ACCOUNT" | "COMPLETE_MY_INVITATION" | "RECONCILE_ACCOUNT_LIFECYCLE" | "UPDATE_USER_PROFILE" | "RESEND_INVITATION" | "CANCEL_INVITATION" | "SEND_PASSWORD_RESET";
type Payload = {
  operation?: Operation;
  organizationId?: string;
  targetUserId?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  displayName?: string;
  role?: string;
  accessType?: string;
  moduleKeys?: string[];
  entitlementKeys?: string[];
  scopeKeys?: string[];
  startsAt?: string | null;
  endsAt?: string | null;
  reason?: string;
  redirectTo?: string;
  resourceId?: string | null;
  accessRecordId?: string | null;
  invitationId?: string | null;
};

const jsonHeaders = { "content-type": "application/json; charset=utf-8" };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const emailDeliveryConfigured =
  (Deno.env.get("ADMIN_EMAIL_DELIVERY_ENABLED") || "").trim().toLowerCase() === "true";

function response(request: Request, status: number, body: unknown) {
  const origin = request.headers.get("origin") || "";
  const allowed = (Deno.env.get("ONEPILOT_ALLOWED_ORIGINS") || "")
    .split(",").map((value) => value.trim()).filter(Boolean);
  const headers: Record<string, string> = { ...jsonHeaders, "vary": "origin" };
  if (origin && allowed.includes(origin)) headers["access-control-allow-origin"] = origin;
  return new Response(JSON.stringify(body), { status, headers });
}

function requiredText(value: unknown, minimum = 1) {
  return typeof value === "string" && value.trim().length >= minimum ? value.trim() : null;
}

async function authorize(userClient: SupabaseClient, organizationId: string) {
  const [platform, tenant] = await Promise.all([
    userClient.rpc("is_platform_superadmin"),
    userClient.rpc("has_organization_role", { target_organization_id: organizationId, allowed_roles: ["owner", "admin"] }),
  ]);
  if (platform.error) throw platform.error;
  if (tenant.error) throw tenant.error;
  return platform.data === true || tenant.data === true;
}

function sanitizeUser(user: User, mfaFactorCount: number | null) {
  return {
    id: user.id,
    email: user.email || null,
    displayName: user.user_metadata?.display_name || user.user_metadata?.full_name || null,
    firstName: user.user_metadata?.first_name || null,
    lastName: user.user_metadata?.last_name || null,
    createdAt: user.created_at,
    lastSignInAt: user.last_sign_in_at || null,
    emailConfirmedAt: user.email_confirmed_at || null,
    invitedAt: user.invited_at || null,
    bannedUntil: user.banned_until || null,
    mfaFactorCount,
  };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    const origin = request.headers.get("origin") || "";
    const allowed = (Deno.env.get("ONEPILOT_ALLOWED_ORIGINS") || "").split(",").map((value) => value.trim());
    if (!allowed.includes(origin)) return response(request, 403, { error: "ORIGIN_NOT_ALLOWED" });
    return new Response(null, { status: 204, headers: {
      "access-control-allow-origin": origin,
      "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
      "access-control-allow-methods": "POST, OPTIONS",
      "vary": "origin",
    } });
  }
  if (request.method !== "POST") return response(request, 405, { error: "METHOD_NOT_ALLOWED" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("authorization");
  if (!supabaseUrl || !anonKey || !serviceKey || !authorization) {
    return response(request, 401, { error: "AUTH_CONFIGURATION_REQUIRED" });
  }

  const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const adminClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const current = await userClient.auth.getUser();
  if (current.error || !current.data.user) return response(request, 401, { error: "AUTH_REQUIRED" });

  let payload: Payload;
  try { payload = await request.json(); } catch { return response(request, 400, { error: "INVALID_JSON" }); }
  const operation = payload.operation;
  const organizationId = requiredText(payload.organizationId);
  if (!operation) return response(request, 400, { error: "INVALID_REQUEST" });

  try {
    if (operation === "COMPLETE_MY_INVITATION") {
      const email = current.data.user.email?.trim().toLowerCase();
      if (!email || !current.data.user.email_confirmed_at) {
        return response(request, 403, { error: "VERIFIED_AUTH_REQUIRED" });
      }
      const completed = await userClient.rpc("reconcile_admin_account_lifecycle", {
        p_invitation_id: null,
        p_target_user_id: current.data.user.id,
        p_reason: "Verified user completed the canonical ONEPILOT account lifecycle",
      });
      if (completed.error) throw completed.error;
      return response(request, 200, {
        status: "complete",
        organizationId: completed.data?.organization_id || null,
        lifecycle: completed.data,
      });
    }

    if (!organizationId || !uuidPattern.test(organizationId)) return response(request, 400, { error: "INVALID_REQUEST" });
    if (!await authorize(userClient, organizationId)) return response(request, 403, { error: "FORBIDDEN" });
    const memberships = await userClient.from("organization_members").select("user_id").eq("organization_id", organizationId).limit(5000);
    if (memberships.error) throw memberships.error;
    const memberIds = new Set((memberships.data || []).map((row) => row.user_id));

    if (operation === "LIST_USERS") {
      const users: User[] = [];
      for (let page = 1; page <= 50; page += 1) {
        const result = await adminClient.auth.admin.listUsers({ page, perPage: 200 });
        if (result.error) throw result.error;
        users.push(...result.data.users);
        if (result.data.users.length < 200) break;
      }
      const visible = users.filter((user) => memberIds.has(user.id));
      const safeUsers = await Promise.all(visible.map(async (user) => {
        try {
          const factors = await adminClient.auth.admin.mfa.listFactors({ userId: user.id });
          return sanitizeUser(user, factors.error ? null : factors.data.factors.length);
        } catch { return sanitizeUser(user, null); }
      }));
      await userClient.rpc("record_admin_auth_event", {
        p_organization_id: organizationId, p_target_user_id: null,
        p_action: "user_directory_read", p_reason: "Admin V1 directory authorized read",
        p_metadata: { count: safeUsers.length },
      });
      // The invitation registry deliberately grants no table privilege to the
      // service_role. Read it through the authenticated actor so the existing
      // tenant-scoped RLS policy remains the authorization boundary.
      const invitationRows = await userClient
        .from("admin_user_invitations")
        .select("id,organization_id,email,status,resource_id,access_record_id,invited_user_id,created_at,updated_at,expires_at,revoked_at")
        .eq("organization_id", organizationId)
        .in("status", ["pending", "sent"])
        .is("revoked_at", null)
        .order("created_at", { ascending: false })
        .limit(500);
      if (invitationRows.error) throw invitationRows.error;
      return response(request, 200, {
        users: safeUsers,
        invitations: invitationRows.data || [],
        capabilities: {
          emailDeliveryConfigured,
          updateUserProfile: true,
        },
      });
    }

    if (operation === "LIST_AUDIT") {
      const audit = await adminClient
        .from("authorization_audit_logs")
        .select("id,occurred_at,user_id,target_user_id,organization_id,module_key,submodule_key,action_key,resource_type,resource_id,decision,reason,decision_source")
        .eq("organization_id", organizationId)
        .order("occurred_at", { ascending: false })
        .limit(500);
      if (audit.error) throw audit.error;
      return response(request, 200, { audits: audit.data || [] });
    }

    if (operation === "RECONCILE_ACCOUNT_LIFECYCLE") {
      const invitationId = requiredText(payload.invitationId);
      const targetUserId = requiredText(payload.targetUserId);
      const reason = requiredText(payload.reason, 12);
      if (!invitationId || !uuidPattern.test(invitationId) || !targetUserId || !uuidPattern.test(targetUserId) || !reason) {
        return response(request, 400, { error: "ACCOUNT_LIFECYCLE_FIELDS_REQUIRED" });
      }
      const completed = await userClient.rpc("reconcile_admin_account_lifecycle", {
        p_invitation_id: invitationId,
        p_target_user_id: targetUserId,
        p_reason: reason,
      });
      if (completed.error) throw completed.error;
      if (completed.data?.organization_id !== organizationId) {
        return response(request, 409, { error: "ACCOUNT_LIFECYCLE_TENANT_MISMATCH" });
      }
      return response(request, 200, { status: "complete", lifecycle: completed.data });
    }

    const reason = requiredText(payload.reason, 12);
    if (!reason) return response(request, 400, { error: "REASON_REQUIRED" });

    if (operation === "UPDATE_USER_PROFILE") {
      const targetUserId = requiredText(payload.targetUserId);
      const displayName = requiredText(payload.displayName, 2);
      if (!targetUserId || !uuidPattern.test(targetUserId) || !memberIds.has(targetUserId)) {
        return response(request, 404, { error: "TARGET_NOT_IN_ORGANIZATION" });
      }
      if (!displayName || displayName.length > 120) {
        return response(request, 400, { error: "DISPLAY_NAME_INVALID" });
      }
      const listed = await adminClient.auth.admin.getUserById(targetUserId);
      if (listed.error || !listed.data.user) {
        return response(request, 404, { error: "AUTH_USER_NOT_FOUND" });
      }
      const previousName = listed.data.user.user_metadata?.display_name ||
        listed.data.user.user_metadata?.full_name || null;
      const metadata = {
        ...listed.data.user.user_metadata,
        display_name: displayName,
        full_name: displayName,
      };
      const updatedAuth = await adminClient.auth.admin.updateUserById(targetUserId, {
        user_metadata: metadata,
      });
      if (updatedAuth.error) throw updatedAuth.error;
      const updatedProfile = await adminClient
        .from("profiles")
        .update({ full_name: displayName, name: displayName })
        .eq("id", targetUserId)
        .select("id,full_name,name")
        .maybeSingle();
      if (updatedProfile.error || !updatedProfile.data) {
        await adminClient.auth.admin.updateUserById(targetUserId, {
          user_metadata: listed.data.user.user_metadata || {},
        });
        throw updatedProfile.error || new Error("PROFILE_NOT_FOUND");
      }
      const recorded = await userClient.rpc("record_admin_auth_event", {
        p_organization_id: organizationId,
        p_target_user_id: targetUserId,
        p_action: "user_profile_updated",
        p_reason: reason,
        p_metadata: {
          before: { display_name: previousName },
          after: { display_name: displayName },
          fields: ["display_name"],
        },
      });
      if (recorded.error) throw recorded.error;
      return response(request, 200, {
        status: "updated",
        user: { id: targetUserId, displayName },
      });
    }

    if (operation === "PREVIEW_INVITATION") {
      const email = requiredText(payload.email)?.toLowerCase();
      const role = requiredText(payload.role);
      const accessType = requiredText(payload.accessType);
      if (!email || !email.includes("@") || !role || !accessType) {
        return response(request, 400, { error: "INVITATION_FIELDS_REQUIRED" });
      }
      const resourceId = requiredText(payload.resourceId);
      const accessRecordId = requiredText(payload.accessRecordId);
      if ((resourceId && !uuidPattern.test(resourceId)) || (accessRecordId && !uuidPattern.test(accessRecordId))) {
        return response(request, 400, { error: "RESOURCE_OR_ACCESS_INVALID" });
      }
      const pending = await userClient
        .from("admin_user_invitations")
        .select("id,status,created_at,expires_at")
        .eq("organization_id", organizationId)
        .eq("email", email)
        .in("status", ["pending", "sent"])
        .limit(2);
      if (pending.error) throw pending.error;
      if ((pending.data || []).length > 0) {
        const invitation = pending.data![0];
        return response(request, 200, {
          status: "pending_invitation",
          invitation: {
            id: invitation.id,
            status: invitation.status,
            createdAt: invitation.created_at,
            expiresAt: invitation.expires_at,
          },
        });
      }
      const matches: User[] = [];
      for (let page = 1; page <= 50; page += 1) {
        const result = await adminClient.auth.admin.listUsers({ page, perPage: 200 });
        if (result.error) throw result.error;
        matches.push(...result.data.users.filter((user) => user.email?.trim().toLowerCase() === email));
        if (result.data.users.length < 200) break;
      }
      if (matches.length > 1) return response(request, 409, { error: "AMBIGUOUS_AUTH_IDENTITY" });
      if (matches.length === 1 && !matches[0].email_confirmed_at) {
        return response(request, 409, { error: "AUTH_EMAIL_NOT_VERIFIED" });
      }
      if (matches.length === 1) {
        return response(request, 200, {
          status: "existing_account",
          account: {
            id: matches[0].id,
            email: matches[0].email || email,
            name: matches[0].user_metadata?.display_name || matches[0].user_metadata?.full_name ||
              [matches[0].user_metadata?.first_name, matches[0].user_metadata?.last_name].filter(Boolean).join(" ") || null,
            accountStatus: matches[0].banned_until && Date.parse(matches[0].banned_until) > Date.now() ? "suspended" : "active",
            alreadyInOrganization: memberIds.has(matches[0].id),
          },
        });
      }
      return response(request, 200, { status: "ready_to_send" });
    }

    if (operation === "INVITE_USER" || operation === "PROVISION_RESOURCE_ACCOUNT") {
      const email = requiredText(payload.email)?.toLowerCase();
      const role = requiredText(payload.role);
      const accessType = requiredText(payload.accessType);
      if (!email || !email.includes("@") || !role || !accessType) return response(request, 400, { error: "INVITATION_FIELDS_REQUIRED" });
      const resourceId = requiredText(payload.resourceId);
      const accessRecordId = requiredText(payload.accessRecordId);
      if (operation === "PROVISION_RESOURCE_ACCOUNT" &&
          (!resourceId || !uuidPattern.test(resourceId)) &&
          (!accessRecordId || !uuidPattern.test(accessRecordId))) {
        return response(request, 400, { error: "RESOURCE_OR_ACCESS_REQUIRED" });
      }

      if (operation === "PROVISION_RESOURCE_ACCOUNT") {
        const matches: User[] = [];
        for (let page = 1; page <= 50; page += 1) {
          const result = await adminClient.auth.admin.listUsers({ page, perPage: 200 });
          if (result.error) throw result.error;
          matches.push(...result.data.users.filter((user) => user.email?.trim().toLowerCase() === email));
          if (result.data.users.length < 200) break;
        }
        if (matches.length > 1) return response(request, 409, { error: "AMBIGUOUS_AUTH_IDENTITY" });
        if (matches.length === 1 && matches[0].email_confirmed_at) {
          const linked = await userClient.rpc("provision_admin_resource_account_v2", {
            p_organization_id: organizationId, p_target_user_id: matches[0].id,
            p_expected_email: email,
            p_invitation_id: null, p_resource_id: resourceId, p_access_record_id: accessRecordId,
            p_role: role, p_access_type: accessType, p_module_keys: payload.moduleKeys || [],
            p_entitlement_keys: payload.entitlementKeys || [], p_scope_keys: payload.scopeKeys || [],
            p_starts_at: payload.startsAt || null, p_ends_at: payload.endsAt || null, p_reason: reason,
          });
          if (linked.error) throw linked.error;
          return response(request, 200, { status: "linked", userId: matches[0].id });
        }
        if (matches.length === 1) return response(request, 409, { error: "AUTH_EMAIL_NOT_VERIFIED" });
      }

      if (!emailDeliveryConfigured) {
        return response(request, 503, { error: "EMAIL_DELIVERY_NOT_CONFIGURED" });
      }

      const prepared = await userClient.rpc("prepare_admin_user_invitation", {
        p_organization_id: organizationId, p_email: email, p_first_name: payload.firstName || null,
        p_last_name: payload.lastName || null, p_role: role, p_access_type: accessType,
        p_module_keys: payload.moduleKeys || [], p_entitlement_keys: payload.entitlementKeys || [],
        p_scope_keys: payload.scopeKeys || [], p_starts_at: payload.startsAt || null,
        p_ends_at: payload.endsAt || null, p_reason: reason,
      });
      if (prepared.error) throw prepared.error;
      const invited = await adminClient.auth.admin.inviteUserByEmail(email, {
        redirectTo: payload.redirectTo,
        data: { first_name: payload.firstName || null, last_name: payload.lastName || null },
      });
      if (invited.error) {
        await userClient.rpc("finalize_admin_user_invitation", {
          p_invitation_id: prepared.data, p_invited_user_id: null, p_outcome: "failed",
          p_reason: "Supabase Auth invitation delivery failed",
        });
        throw invited.error;
      }
      if (operation === "PROVISION_RESOURCE_ACCOUNT") {
        const pending = await userClient.rpc("provision_admin_resource_account_v2", {
          p_organization_id: organizationId, p_target_user_id: invited.data.user?.id || null,
          p_expected_email: email,
          p_invitation_id: prepared.data, p_resource_id: resourceId, p_access_record_id: accessRecordId,
          p_role: role, p_access_type: accessType, p_module_keys: payload.moduleKeys || [],
          p_entitlement_keys: payload.entitlementKeys || [], p_scope_keys: payload.scopeKeys || [],
          p_starts_at: payload.startsAt || null, p_ends_at: payload.endsAt || null, p_reason: reason,
        });
        if (pending.error) throw pending.error;
        return response(request, 200, { invitationId: prepared.data, status: "verification_pending" });
      }
      const finalized = await userClient.rpc("finalize_admin_user_invitation", {
        p_invitation_id: prepared.data, p_invited_user_id: invited.data.user?.id || null,
        p_outcome: "sent", p_reason: reason,
      });
      if (finalized.error) throw finalized.error;
      return response(request, 200, { invitationId: prepared.data, status: "sent" });
    }

    if (operation === "RESEND_INVITATION" || operation === "CANCEL_INVITATION") {
      const invitationId = requiredText(payload.invitationId);
      if (invitationId) {
        if (!uuidPattern.test(invitationId)) return response(request, 400, { error: "INVITATION_ID_INVALID" });
        const invitation = await userClient
          .from("admin_user_invitations")
          .select("id,organization_id,email,status,expires_at,revoked_at,invited_user_id")
          .eq("id", invitationId)
          .eq("organization_id", organizationId)
          .maybeSingle();
        if (invitation.error) throw invitation.error;
        if (!invitation.data) return response(request, 404, { error: "INVITATION_NOT_FOUND" });
        if (!["pending", "sent"].includes(invitation.data.status) || invitation.data.revoked_at) {
          return response(request, 409, { error: "INVITATION_NOT_ACTIONABLE" });
        }
        if (Date.parse(invitation.data.expires_at) <= Date.now()) {
          return response(request, 409, { error: "INVITATION_EXPIRED" });
        }
        if (operation === "CANCEL_INVITATION") {
          const cancelled = await userClient.rpc("finalize_admin_user_invitation", {
            p_invitation_id: invitationId,
            p_invited_user_id: invitation.data.invited_user_id || null,
            p_outcome: "revoked",
            p_reason: reason,
          });
          if (cancelled.error) throw cancelled.error;
          return response(request, 200, { status: "revoked", invitationId });
        }
        if (!emailDeliveryConfigured) {
          return response(request, 503, { error: "EMAIL_DELIVERY_NOT_CONFIGURED" });
        }
        const resent = await adminClient.auth.resend({
          type: "signup",
          email: invitation.data.email,
          options: { emailRedirectTo: payload.redirectTo },
        });
        if (resent.error) throw resent.error;
        const delivery = await userClient.rpc("finalize_admin_user_invitation", {
          p_invitation_id: invitationId,
          p_invited_user_id: invitation.data.invited_user_id || null,
          p_outcome: "sent",
          p_reason: reason,
        });
        if (delivery.error) throw delivery.error;
        const recorded = await userClient.rpc("record_admin_auth_event", {
          p_organization_id: organizationId,
          p_target_user_id: invitation.data.invited_user_id || null,
          p_action: "invitation_resent",
          p_reason: reason,
          p_metadata: { invitation_id: invitationId },
        });
        if (recorded.error) throw recorded.error;
        return response(request, 200, { status: "resent", invitationId });
      }
    }

    const targetUserId = requiredText(payload.targetUserId);
    if (!targetUserId || !uuidPattern.test(targetUserId) || !memberIds.has(targetUserId)) {
      return response(request, 404, { error: "TARGET_NOT_IN_ORGANIZATION" });
    }
    const listed = await adminClient.auth.admin.getUserById(targetUserId);
    if (listed.error || !listed.data.user?.email) return response(request, 404, { error: "AUTH_USER_NOT_FOUND" });
    const email = listed.data.user.email;

    if (operation === "RESEND_INVITATION") {
      const resent = await adminClient.auth.resend({ type: "signup", email, options: { emailRedirectTo: payload.redirectTo } });
      if (resent.error) throw resent.error;
      await userClient.rpc("record_admin_auth_event", { p_organization_id: organizationId, p_target_user_id: targetUserId, p_action: "invitation_resent", p_reason: reason, p_metadata: {} });
      return response(request, 200, { status: "resent" });
    }
    if (operation === "SEND_PASSWORD_RESET") {
      const reset = await adminClient.auth.resetPasswordForEmail(email, { redirectTo: payload.redirectTo });
      if (reset.error) throw reset.error;
      await userClient.rpc("record_admin_auth_event", { p_organization_id: organizationId, p_target_user_id: targetUserId, p_action: "password_reset_initiated", p_reason: reason, p_metadata: {} });
      return response(request, 200, { status: "reset_sent" });
    }
    return response(request, 400, { error: "UNSUPPORTED_OPERATION" });
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : error && typeof error === "object" && "message" in error && typeof error.message === "string"
        ? error.message
        : "ADMIN_USER_LIFECYCLE_FAILED";
    return response(request, 400, { error: message.replace(/[\r\n]/g, " ").slice(0, 240) });
  }
});
