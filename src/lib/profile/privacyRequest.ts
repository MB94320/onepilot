import type { MembershipBoundary } from "../p6-ui/contracts.ts";
import { validAuditReason } from "../p6-ui/reason.ts";

export const privacyRequestTypes = ["export", "rectification", "erasure", "anonymization"] as const;
export type PrivacyRequestType = typeof privacyRequestTypes[number];

export function canSubmitPrivacyRequest(tenantId: string, memberships: readonly MembershipBoundary[], now = Date.now()) {
  return memberships.some(member => member.organization_id === tenantId && member.status === "active" &&
    !member.suspended_at && !member.revoked_at && Boolean(member.starts_at && Date.parse(member.starts_at) <= now) &&
    (!member.ends_at || Date.parse(member.ends_at) > now));
}

export function validPrivacyReason(reason: string) {
  return validAuditReason(reason) && reason.trim().length >= 8;
}

export function hasPrivacySubmissionReceipt(data: unknown, requestType: PrivacyRequestType) {
  return Boolean(data && typeof data === "object" && "request_id" in data && typeof data.request_id === "string" &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(data.request_id) &&
    "status" in data && data.status === "submitted" && "request_type" in data && data.request_type === requestType);
}
