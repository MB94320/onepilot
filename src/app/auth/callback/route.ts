import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeLoginDestination } from "@/lib/auth/loginDestination";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const intent = url.searchParams.get("intent");
  const safeNext = safeLoginDestination(url.searchParams.get("next"));
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(
        new URL(intent === "recovery" ? "/reset-password" : safeNext, url.origin),
      );
    }
  }
  const errorPath = intent === "recovery"
    ? "/forgot-password?error=invalid_link"
    : "/login?error=invalid_link";
  return NextResponse.redirect(new URL(errorPath, url.origin));
}
