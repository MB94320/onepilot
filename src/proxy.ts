import {demoCookieOptions} from "@/lib/ui/demoEnvironment";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decideProxyAccess, refreshProxySession } from "@/lib/server/proxy/accessPolicy";
import { isRecoveryPath } from "@/lib/auth/mfaRecoveryContract";
import { recoveryControl, recoveryGateRequired, verifiedSessionClaims } from "@/lib/server/auth/mfaRecoveryRuntime";

function copyResponseCookies(source: NextResponse, target: NextResponse) {
  source.cookies.getAll().forEach((cookie) => target.cookies.set(cookie));
  return target;
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return new NextResponse("Authentication configuration unavailable", { status: 503 });

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookieOptions: demoCookieOptions(supabaseUrl, process.env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  let authenticatedUserId: string | null = null;
  const authenticated = await refreshProxySession(async () => {
    const { data, error } = await supabase.auth.getUser();
    authenticatedUserId = error ? null : data.user?.id ?? null;
    return { userId: error ? null : data.user?.id ?? null };
  });
  if (authenticated) {
    if (recoveryGateRequired() && !isRecoveryPath(request.nextUrl.pathname)) {
      try {
        const session = await supabase.auth.getSession();
        if (!session.data.session || !authenticatedUserId) throw new Error("Session unavailable");
        const claims = verifiedSessionClaims(session.data.session.access_token, authenticatedUserId);
        const gate = await recoveryControl("gate", authenticatedUserId, claims.sessionId);
        if (gate.blocked !== false) {
          return copyResponseCookies(response, request.nextUrl.pathname.startsWith("/api/")
            ? NextResponse.json({ error: "Accès suspendu pendant la récupération sécurisée." }, { status: 403 })
            : NextResponse.redirect(new URL("/auth/recovery", request.url)));
        }
      } catch {
        return copyResponseCookies(response, NextResponse.json({ error: "Vérification de récupération indisponible." }, { status: 503 }));
      }
    }
    if (request.nextUrl.pathname === "/auth/recovery" || request.nextUrl.pathname.startsWith("/api/mfa-recovery/")) return response;
    const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance.error || !assurance.data) {
      return copyResponseCookies(response, NextResponse.json({ error: "AUTH_ASSURANCE_UNAVAILABLE" }, { status: 503 }));
    }
    if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2") {
      const path = request.nextUrl.pathname;
      if (!["/login", "/logout", "/forgot-password", "/auth/callback"].includes(path)) {
        if (path.startsWith("/api/")) return copyResponseCookies(response, NextResponse.json({ error: "MFA_REQUIRED" }, { status: 403 }));
        return copyResponseCookies(response, NextResponse.redirect(new URL("/login?mfa=required", request.url)));
      }
      return response;
    }
  }
  const decision = decideProxyAccess({
    pathname: request.nextUrl.pathname,
    search: request.nextUrl.search,
    authenticated,
  });
  if (decision.kind === "next") return response;
  if (decision.kind === "api_unauthorized") {
    return copyResponseCookies(response, NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 }));
  }
  const redirectUrl = request.nextUrl.clone();
  if (decision.kind === "redirect_organization_selection") {
    redirectUrl.pathname = "/";
    redirectUrl.search = "";
  } else {
    redirectUrl.pathname = "/login";
    redirectUrl.search = "";
    redirectUrl.searchParams.set("next", decision.nextPath);
  }
  return copyResponseCookies(response, NextResponse.redirect(redirectUrl));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff|woff2|ttf)$).*)"],
};
