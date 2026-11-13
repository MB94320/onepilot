import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { parseProfilePreferences } from "@/lib/profile/preferences";
import { parsePersonalProfile } from "@/lib/profile/profileContract";

const text = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";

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
  if (body.kind === "preferences" && Object.keys(body).some(key => !["kind", "language", "timezone", "dateFormat", "numberFormat", "notificationsApp", "notificationsEmail"].includes(key))) {
    return NextResponse.json({ error: "SELF_SCOPE_DENIED" }, { status: 403 });
  }
  if (body.kind !== "preferences") {
    let personal;
    try { personal = parsePersonalProfile(body); } catch { return NextResponse.json({ error: "INVALID_PROFILE", message: "Les informations sont invalides ou ne concernent pas votre profil." }, { status: 400 }); }
    const { data, error } = await supabase.rpc("p6_save_self_profile" as never, { p_payload: personal } as never);
    if (error) return NextResponse.json({ error: "PROFILE_SAVE_UNAVAILABLE", message: "L’enregistrement canonique du profil est indisponible." }, { status: 503 });
    const second = await supabase.from("profiles").select("full_name").eq("id", auth.user.id).maybeSingle();
    const verified = !second.error && second.data?.full_name === personal.displayName;
    return NextResponse.json({ updated: verified, verified, result: data }, { status: verified ? 200 : 409 });
  }
  const firstName = text(body.firstName, 100);
  const lastName = text(body.lastName, 100);
  const phone = text(body.phone, 50);
  const displayName = text(body.displayName, 160) || [firstName, lastName].filter(Boolean).join(" ");
  const language = text(body.language, 10);
  const timezone = text(body.timezone, 80);
  const dateFormat = text(body.dateFormat, 20);
  const numberFormat = text(body.numberFormat, 20);
  const allowedLanguages = new Set(["fr-FR", "en-US"]);
  const allowedDateFormats = new Set(["dd/MM/yyyy", "MM/dd/yyyy", "yyyy-MM-dd"]);
  const allowedNumberFormats = new Set(["fr-FR", "en-US"]);
  const preferencesOnly = body.kind === "preferences";
  if (preferencesOnly && (
    (language && !allowedLanguages.has(language)) ||
    (dateFormat && !allowedDateFormats.has(dateFormat)) ||
    (numberFormat && !allowedNumberFormats.has(numberFormat)) ||
    typeof body.notificationsApp !== "boolean" ||
    typeof body.notificationsEmail !== "boolean"
  )) {
    return NextResponse.json({ error: "INVALID_PREFERENCES" }, { status: 400 });
  }
  if (!preferencesOnly && !displayName) {
    return NextResponse.json({ error: "PROFILE_FIELDS_REQUIRED" }, { status: 400 });
  }

  const current = auth.user.user_metadata ?? {};
  const nextMetadata = preferencesOnly
    ? {
        ...current,
        ...(language ? { language } : {}),
        ...(timezone ? { timezone } : {}),
        ...(dateFormat ? { date_format: dateFormat } : {}),
        ...(numberFormat ? { number_format: numberFormat } : {}),
        notifications_app: body.notificationsApp,
        notifications_email: body.notificationsEmail,
      }
    : {
        ...current,
    first_name: firstName,
    last_name: lastName,
    phone,
        full_name: displayName,
        display_name: displayName,
      };
  const { data, error } = await supabase.auth.updateUser({
    data: nextMetadata,
  });
  if (error) return NextResponse.json({ error: "PROFILE_UPDATE_FAILED" }, { status: 400 });
  return NextResponse.json({ updated: true, updatedAt: data.user.updated_at });
}
