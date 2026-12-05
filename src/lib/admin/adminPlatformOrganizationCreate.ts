
import {invitationClaimRecord,normalizeInvitationClaimId} from "./adminInvitationClaim";

const reservedOrganizationSlugs = new Set([
 "access-denied", "api", "auth", "brand", "demo", "forgot-password", "help", "internal",
 "invitation-rattachement", "login", "logout", "p6-geography", "platform", "profile",
 "reset-password", "select-organization", "templates",
]);

export function parsePlatformOrganizationCreate(value: unknown) {
 const row = invitationClaimRecord(value);
 if (!row || Object.keys(row).some(key => !["id", "name", "slug", "ownerId", "reason"].includes(key))) return null;
 const id = normalizeInvitationClaimId(row.id);
 const ownerId = normalizeInvitationClaimId(row.ownerId);
 const name = typeof row.name === "string" ? row.name.trim() : "";
 const slug = typeof row.slug === "string" ? row.slug.trim() : "";
 const reason = typeof row.reason === "string" ? row.reason.trim() : "";
 if (!id || !ownerId || name.length < 3 || name.length > 120 || slug.length < 3 || slug.length > 63 ||
     !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || reservedOrganizationSlugs.has(slug) || reason.length < 12 || reason.length > 500) return null;
 return {id, ownerId, name, slug, reason};
}

export function projectPlatformOrganizationCreated(value: unknown, submitted: NonNullable<ReturnType<typeof parsePlatformOrganizationCreate>>) {
 const row = invitationClaimRecord(value);
 const {id, ownerId, name, slug} = submitted;
 if (!row || row.id !== id || row.ownerId !== ownerId || row.name !== name || row.slug !== slug) return null;
 return {id, name, slug};
}

export type PlatformOrganizationCreation = NonNullable<ReturnType<typeof parsePlatformOrganizationCreate>>;
export type PlatformOrganizationCreationReference = {id:string;fingerprint:string};

export function parsePlatformOrganizationCreationReference(raw:string|null):PlatformOrganizationCreationReference|null{
 if(!raw||raw.length>150)return null;
 try{
  const record=invitationClaimRecord(JSON.parse(raw));
  const id=normalizeInvitationClaimId(record?.id);
  const fingerprint=record?.fingerprint;
  if(!id||typeof fingerprint!=="string"||!/^[a-f0-9]{64}$/.test(fingerprint))return null;
  return {id,fingerprint};
 }catch{return null;}
}

export async function platformOrganizationCreationFingerprint(input:PlatformOrganizationCreation){
 const encoded=new TextEncoder().encode(JSON.stringify([input.name,input.slug,input.ownerId,input.reason]));
 const hash=await globalThis.crypto.subtle.digest("SHA-256",encoded);
 return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,"0")).join("");
}

export function platformOrganizationCreationId(input:PlatformOrganizationCreation,fingerprint:string|null,
 saved:PlatformOrganizationCreationReference|null){
 return saved&&saved.fingerprint===fingerprint?saved.id:input.id;
}
