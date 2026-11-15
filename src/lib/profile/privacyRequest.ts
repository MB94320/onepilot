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
  const matches=requests.filter(request=>request.id===id.toLowerCase());
  return matches.length===1?matches[0]:null;
}

export function profilePrivacyOrganizations<T extends {id:string}>(organizations:readonly T[],memberships:readonly MembershipBoundary[],now=Date.now()){
 return organizations.filter(organization=>privacyRequestIdPattern.test(organization.id)&&canSubmitPrivacyRequest(organization.id,memberships,now));
}

export function organizationPrivacyFromProfileHref(organizationId:string,requestId?:string){
 if(!privacyRequestIdPattern.test(organizationId))return null;
 const query=new URLSearchParams({privacyOrigin:'profile'});
 const hasRequest=Boolean(requestId&&privacyRequestIdPattern.test(requestId));
 if(hasRequest&&requestId)query.set('privacyRequest',requestId.toLowerCase());
 return `/${encodeURIComponent(organizationId)}/account/privacy?${query}${hasRequest?'':'#privacy-rights'}`;
}

export function privacyProfileReturnHref(origins:readonly string[],requestId?:unknown,organizationId?:unknown){
 if(origins.length!==1||origins[0]!=='profile')return null;
 const query=new URLSearchParams({profile_section:'privacy'});
 if(typeof requestId==='string'&&privacyRequestIdPattern.test(requestId)){
  query.set('profile_privacy_request',requestId.toLowerCase());
  if(typeof organizationId==='string'&&privacyRequestIdPattern.test(organizationId))query.set('profile_privacy_organization',organizationId.toLowerCase());
 }
 return `/profile?${query}`;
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

export type PrivacySubmissionAttempt = Readonly<{
  tenantId: string;
  userId: string;
  requestType: PrivacyRequestType;
  reason: string;
  priorIds: ReadonlySet<string> | null;
}>;

type PrivacySubmissionHistoryRow = Readonly<{
  id: string;
  user_id: string;
  organization_id: string;
  request_type: string;
  reason: string;
}>;

/** A candidate explains what is visible in history, without certifying an unacknowledged RPC. */
export function privacySubmissionCandidate(attempt: PrivacySubmissionAttempt, rows: readonly PrivacySubmissionHistoryRow[]) {
  const { priorIds, tenantId, userId, requestType, reason } = attempt;
  if (!priorIds) return null;
  const candidates = rows.filter(row => privacyRequestIdPattern.test(row.id) && !priorIds.has(row.id) &&
    row.organization_id === tenantId && row.user_id === userId &&
    row.request_type === requestType && row.reason === reason);
  return candidates.length === 1 ? candidates[0].id : null;
}
