import { invitationReferencePath, readInvitationReference } from "../admin/adminInvitationClaim.ts";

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
