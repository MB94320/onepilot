import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeLoginDestination } from "@/lib/auth/loginDestination";
import { invitationSignupDestination, invitationSignupLogin, localInvitationSignupCallbackOrigin } from "@/lib/auth/invitationSignup";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const intent = url.searchParams.get("intent");
  const signup = intent === "invitation-signup";
  const destinations = url.searchParams.getAll("next");
  const signupOrigin = signup ? localInvitationSignupCallbackOrigin(url, request.headers.get("host")) : null;
  const signupNext = signupOrigin && destinations.length === 1 ? invitationSignupDestination(destinations[0]) : null;
  if (signup && !signupNext) return NextResponse.redirect(new URL("/login?error=invalid_link", url.origin));
  const safeNext = signupNext ?? safeLoginDestination(url.searchParams.get("next"));
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(
        new URL(intent === "recovery" ? "/reset-password" : safeNext, signupOrigin ?? url.origin),
      );
    }
  }
  const errorPath = intent === "recovery"
    ? "/forgot-password?error=invalid_link"
    : signupNext ? `${invitationSignupLogin(signupNext)}&error=invalid_link` : "/login?error=invalid_link";
  return NextResponse.redirect(new URL(errorPath, signupOrigin ?? url.origin));
}
