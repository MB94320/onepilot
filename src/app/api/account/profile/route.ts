import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { parseProfilePreferences } from "@/lib/profile/preferences";
import { parsePersonalProfile } from "@/lib/profile/profileContract";
import { parseSettingsPreferencesMutation, settingsPreferencesMutationVerified } from "@/lib/profile/settingsPreferences";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return NextResponse.json({ error: "AUTHENTICATION_REQUIRED" }, { status: 401 });

  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "INVALID_PROFILE" }, { status: 400 });
  if (body.kind === "profile_preferences") {
    let prefs;
    try { prefs = parseProfilePreferences(body); } catch { return NextResponse.json({ error: "INVALID_PREFERENCES" }, { status: 400 }); }
    const { error } = await supabase.rpc("p6_save_self_profile" as never, { p_payload: { kind: "profile_preferences", ...prefs } } as never);
    if (error) return NextResponse.json({ error: "PROFILE_SAVE_UNAVAILABLE" }, { status: 503 });
    const second = await supabase.auth.getUser();
    const meta = second.data.user?.user_metadata;
    const verified = !second.error && meta?.language === prefs.language && meta?.theme === prefs.theme && meta?.date_format === prefs.dateFormat && meta?.timezone === prefs.timezone;
    return NextResponse.json({ updated: verified, verified }, { status: verified ? 200 : 409 });
  }
  if (body.kind === "preferences") {
    let preferences;
    try {
      preferences = parseSettingsPreferencesMutation(body);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error && error.message === "SELF_SCOPE_DENIED" ? "SELF_SCOPE_DENIED" : "INVALID_PREFERENCES" },
        { status: error instanceof Error && error.message === "SELF_SCOPE_DENIED" ? 403 : 400 },
      );
    }
    const current = auth.user.user_metadata ?? {};
    const nextMetadata = {
      ...current,
      ...(preferences.language ? { language: preferences.language } : {}),
      timezone: preferences.timezone,
      date_format: preferences.dateFormat,
      number_format: preferences.numberFormat,
      notifications_app: preferences.notificationsApp,
      notifications_email: preferences.notificationsEmail,
    };
    const { data, error } = await supabase.auth.updateUser({ data: nextMetadata });
    if (error) return NextResponse.json({ error: "PROFILE_UPDATE_FAILED" }, { status: 400 });
    const verified = settingsPreferencesMutationVerified(data.user.user_metadata, preferences);
    return NextResponse.json({ updated: verified, verified, updatedAt: data.user.updated_at }, { status: verified ? 200 : 409 });
  }
  let personal;
  try { personal = parsePersonalProfile(body); } catch { return NextResponse.json({ error: "INVALID_PROFILE", message: "Les informations sont invalides ou ne concernent pas votre profil." }, { status: 400 }); }
  const { data, error } = await supabase.rpc("p6_save_self_profile" as never, { p_payload: personal } as never);
  if (error) return NextResponse.json({ error: "PROFILE_SAVE_UNAVAILABLE", message: "L’enregistrement canonique du profil est indisponible." }, { status: 503 });
  const second = await supabase.from("profiles").select("full_name").eq("id", auth.user.id).maybeSingle();
  const verified = !second.error && second.data?.full_name === personal.displayName;
  return NextResponse.json({ updated: verified, verified, result: data }, { status: verified ? 200 : 409 });
}
