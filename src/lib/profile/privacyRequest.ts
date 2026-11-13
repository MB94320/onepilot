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

const privacyRequestIdPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Resolve a deep link only against the signed-in account's loaded history. */
export function selectedPrivacyRequest<T extends {id:string}>(id:string,requests:readonly T[]):T|null {
  if(!privacyRequestIdPattern.test(id))return null;
  return requests.find(request=>request.id===id.toLowerCase())??null;
}

export function privacySubmissionRequestId(data: unknown, requestType: PrivacyRequestType) {
  if(!data||typeof data!=="object"||!("request_id" in data)||typeof data.request_id!=="string"||
    !privacyRequestIdPattern.test(data.request_id)||!("status" in data)||data.status!=="submitted"||
    !("request_type" in data)||data.request_type!==requestType)return null;
  return data.request_id.toLowerCase();
}

export function hasPrivacySubmissionReceipt(data: unknown, requestType: PrivacyRequestType) {
  return privacySubmissionRequestId(data,requestType)!==null;
}
