
import {invitationClaimRecord,normalizeInvitationClaimId} from "./adminInvitationClaim";

export function parsePlatformOrganizationCreate(value: unknown) {
 const row = invitationClaimRecord(value);
 if (!row || Object.keys(row).some(key => !["id", "name", "slug", "ownerId", "reason"].includes(key))) return null;
 const id = normalizeInvitationClaimId(row.id);
 const ownerId = normalizeInvitationClaimId(row.ownerId);
 const name = typeof row.name === "string" ? row.name.trim() : "";
 const slug = typeof row.slug === "string" ? row.slug.trim() : "";
 const reason = typeof row.reason === "string" ? row.reason.trim() : "";
 if (!id || !ownerId || name.length < 3 || name.length > 120 || slug.length < 7 || slug.length > 63 ||
     !/^qa-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || reason.length < 12 || reason.length > 500) return null;
 return {id, ownerId, name, slug, reason};
}

export function projectPlatformOrganizationCreated(value: unknown, submitted: NonNullable<ReturnType<typeof parsePlatformOrganizationCreate>>) {
 const row = invitationClaimRecord(value);
 const {id, ownerId, name, slug} = submitted;
 if (!row || row.id !== id || row.ownerId !== ownerId || row.name !== name || row.slug !== slug) return null;
 return {id, name, slug};
}
