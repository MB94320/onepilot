import { invitationClaimToken, invitationReferencePath, readInvitationReference } from "../admin/adminInvitationClaim.ts";

import { ovhPublicDemoOrigin } from "./ovhDemoDeployment.ts";

export const invitationAdmissionPath = "/api/auth/invitation-admission";
const referenceOrigin = "http://invitation.invalid";
const attachmentPath = "/invitation-rattachement";

export function invitationSignupDestination(next: string | null) {
  if (!next?.startsWith(`${attachmentPath}?`) || /[\\\u0000-\u0020\u007f#]/.test(next)) return null;
  try {
    const url = new URL(next, referenceOrigin);
    if (url.pathname !== attachmentPath) return null;
    const reference = readInvitationReference(url.searchParams);
    return reference && invitationReferencePath(reference.organizationId, reference.invitationId);
  } catch {
    return null;
  }
}

export function localInvitationSignupEnabled(appOrigin: string, backend = process.env.NEXT_PUBLIC_SUPABASE_URL,
  enabled = process.env.NEXT_PUBLIC_P6ONE_LOCAL_INVITATION_SIGNUP, environment = process.env.NODE_ENV) {
  const appPort = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})$/.exec(appOrigin)?.[1];
  const backendPort = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})\/?$/.exec(backend ?? "")?.[1];
  return environment === "development" && enabled === "1" && Boolean(appPort && backendPort &&
    Number(appPort) <= 65535 && Number(backendPort) <= 65535);
}

export function localInvitationSignupCallbackOrigin(url: URL, host: string | null) {
  // Next's development server can normalize its request origin to localhost.
  // Accept its 127.0.0.1 Host only when the exact protocol and port agree.
  if (localInvitationSignupEnabled(url.origin)) return url.origin;
  if (url.protocol !== "http:" || url.hostname !== "localhost" || host !== "127.0.0.1:" + url.port) return null;
  const origin = "http://" + host;
  return localInvitationSignupEnabled(origin) ? origin : null;
}

export function syntheticInvitationEmail(email: string | undefined) {
  return /^[a-z0-9][a-z0-9._+-]{0,62}@p6one\.invalid$/i.test(email ?? "");
}

export function invitationSignupCallback(origin: string, destination: string) {
  const url = new URL("/auth/callback", origin);
  url.searchParams.set("intent", "invitation-signup");
  url.searchParams.set("next", destination);
  return url.href;
}

export function invitationSignupLogin(destination: string) {
  return "/login?" + new URLSearchParams({ next: destination });
}

export async function demoInvitationSignupAvailable(origin: string, signal?: AbortSignal, request: typeof fetch = fetch) {
  if (origin !== ovhPublicDemoOrigin || signal?.aborted) return false;
  try {
    const response = await request(invitationAdmissionPath, {
      method: "HEAD", credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer", signal,
    });
    return !signal?.aborted && response.status === 204;
  } catch { return false; }
}

export async function submitDemoInvitationSignup(
  origin: string, destination: string, credentials: { email: string; password: string; code: string }, request: typeof fetch = fetch,
): Promise<"attachment_required" | "unavailable"> {
  if (origin !== ovhPublicDemoOrigin || invitationSignupDestination(destination) !== destination) return "unavailable";
  const reference = readInvitationReference(new URL(destination, origin).searchParams);
  const email = credentials.email.trim().toLowerCase();
  const code = credentials.code.trim().toLowerCase();
  if (!reference || !syntheticInvitationEmail(email) || !invitationClaimToken.test(code) ||
    credentials.password.length < 16 || credentials.password.length > 128) return "unavailable";
  try {
    const response = await request(invitationAdmissionPath, {
      method: "POST", credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...reference, email, password: credentials.password, code }),
    });
    if (response.status !== 202) return "unavailable";
    const receipt: unknown = await response.json();
    return receipt && typeof receipt === "object" && "state" in receipt && receipt.state === "attachment_required"
      ? "attachment_required" : "unavailable";
  } catch { return "unavailable"; }
}
