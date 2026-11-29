const localOrigin = "https://p6one.invalid";
const controlOrBackslash = /[\\\u0000-\u001f\u007f]/;
const authOrInternalPath = /^\/(?:login|logout|forgot-password|reset-password|auth|api|_next)(?:\/|$)/i;

export function safeLoginDestination(value: string | null): string {
  if (!value?.startsWith("/") || value.startsWith("//") || controlOrBackslash.test(value)) return "/";
  try {
    const destination = new URL(value, localOrigin);
    const pathname = decodeURIComponent(destination.pathname);
    if (destination.origin !== localOrigin || pathname.startsWith("//") ||
        controlOrBackslash.test(pathname) || authOrInternalPath.test(pathname)) return "/";
    return destination.pathname + destination.search + destination.hash;
  } catch {
    return "/";
  }
}
