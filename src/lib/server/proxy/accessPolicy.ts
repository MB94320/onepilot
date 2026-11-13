export type ProxyAccessDecision =
  | { kind: "next" }
  | { kind: "redirect_login"; nextPath: string }
  | { kind: "redirect_organization_selection" }
  | { kind: "api_unauthorized" };

const PUBLIC_PATHS = new Set(["/", "/login", "/logout", "/forgot-password", "/auth/callback"]);
export const PROXY_MATCHER = "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff|woff2|ttf)$).*)";
const STATIC_ASSET_PATTERN = /\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff|woff2|ttf)$/i;

export function shouldProxyPath(pathname: string) {
  return !pathname.startsWith("/_next/static") && !pathname.startsWith("/_next/image")
    && !["/favicon.ico", "/sitemap.xml", "/robots.txt"].includes(pathname)
    && !STATIC_ASSET_PATTERN.test(pathname);
}

export function isPublicPath(pathname: string) {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return PUBLIC_PATHS.has(normalized);
}

export async function refreshProxySession(refresh: () => Promise<{ userId: string | null }>) {
  const result = await refresh();
  return result.userId !== null;
}

export function decideProxyAccess(input: { pathname: string; search: string; authenticated: boolean }): ProxyAccessDecision {
  const { pathname, search, authenticated } = input;
  if (pathname === "/login" && authenticated) return { kind: "redirect_organization_selection" };
  if (pathname === "/") return { kind: "next" };
  if (isPublicPath(pathname)) return { kind: "next" };
  if (authenticated) return { kind: "next" };
  if (pathname.startsWith("/api/")) return { kind: "api_unauthorized" };
  return { kind: "redirect_login", nextPath: `${pathname}${search}` };
}
