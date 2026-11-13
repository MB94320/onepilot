import "server-only";

import { requireOrganizationAccess } from "./requireOrganizationAccess";
import type {
  AuthorizationDecision,
  OrganizationAction,
  OrganizationModule,
  OrganizationResourceType,
  OrganizationRole,
} from "./requireOrganizationAccessCore";

export type ServerMutationOperation = "create" | "modify" | "archive" | "reactivate";

const ACTION_BY_OPERATION: Record<ServerMutationOperation, OrganizationAction> = {
  create: "create",
  modify: "edit",
  archive: "archive",
  reactivate: "archive",
};

export type ServerMutationRequest = {
  orgId: string;
  module: OrganizationModule;
  submodule?: string | null;
  operation: ServerMutationOperation;
  allowedRoles?: readonly OrganizationRole[];
  authorizeMembershipRoles?: boolean;
  allowPlatformSuperadmin?: boolean;
  resource?: { type: OrganizationResourceType; id: string };
};

/**
 * Canonical defense-in-depth gate for writes performed with the caller's
 * Supabase session. It never trusts a client capability flag and always keeps
 * tenant membership mandatory, including for Platform Superadmins. Database
 * RLS remains the final enforcement boundary after this guard succeeds.
 */
export function requireServerMutation(request: ServerMutationRequest): Promise<AuthorizationDecision> {
  return requireOrganizationAccess({
    orgId: request.orgId,
    module: request.module,
    submodule: request.submodule,
    action: ACTION_BY_OPERATION[request.operation],
    allowedRoles: request.allowedRoles,
    authorizeMembershipRoles: request.authorizeMembershipRoles ?? false,
    allowPlatformSuperadmin: request.allowPlatformSuperadmin,
    requireMembership: true,
    resource: request.resource,
  });
}
