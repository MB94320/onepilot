import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

const BUCKET = "account-avatars";
const MAX_BYTES = 5 * 1024 * 1024;
const extensions = new Map([["image/jpeg", "jpg"], ["image/png", "png"], ["image/webp", "webp"]]);

function ownPath(userId: string, value: unknown): value is string {
  return typeof value === "string" && value.startsWith(`${userId}/`) && !value.includes("..") && !value.includes("\\");
}

async function authenticated() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  return { supabase, user: error ? null : data.user };
}

export async function GET() {
  const { supabase, user } = await authenticated();
  if (!user) return NextResponse.json({ error: "AUTHENTICATION_REQUIRED" }, { status: 401 });
  const path = user.user_metadata?.avatar_path;
  if (!ownPath(user.id, path)) return NextResponse.json({ url: null });
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60);
  if (error) return NextResponse.json({ error: "AVATAR_STORAGE_UNAVAILABLE" }, { status: 503 });
  return NextResponse.json({ url: data.signedUrl });
}

export async function POST(request: Request) {
  const { supabase, user } = await authenticated();
  if (!user) return NextResponse.json({ error: "AUTHENTICATION_REQUIRED" }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("avatar");
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_BYTES || !extensions.has(file.type)) return NextResponse.json({ error: "INVALID_AVATAR" }, { status: 400 });
  const previous = user.user_metadata?.avatar_path;
  const path = `${user.id}/avatar-${crypto.randomUUID()}.${extensions.get(file.type)}`;
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, cacheControl: "3600", upsert: false });
  if (uploadError) return NextResponse.json({ error: "AVATAR_STORAGE_UNAVAILABLE" }, { status: 503 });
  const { data: updated, error: updateError } = await supabase.auth.updateUser({ data: { avatar_path: path, avatar_url: null } });
  if (updateError) {
    await supabase.storage.from(BUCKET).remove([path]);
    return NextResponse.json({ error: "AVATAR_PROFILE_UPDATE_FAILED" }, { status: 400 });
  }
  if (updated.user?.user_metadata?.avatar_path !== path || updated.user?.user_metadata?.avatar_url != null) {
    return NextResponse.json({ error: "AVATAR_PROFILE_UPDATE_UNVERIFIED" }, { status: 409 });
  }
  if (ownPath(user.id, previous)) await supabase.storage.from(BUCKET).remove([previous]);
  return NextResponse.json({ updated: true });
}

export async function DELETE() {
  const { supabase, user } = await authenticated();
  if (!user) return NextResponse.json({ error: "AUTHENTICATION_REQUIRED" }, { status: 401 });
  const previous = user.user_metadata?.avatar_path;
  const { data: updated, error: updateError } = await supabase.auth.updateUser({ data: { avatar_path: null, avatar_url: null } });
  if (updateError) return NextResponse.json({ error: "AVATAR_PROFILE_UPDATE_FAILED" }, { status: 400 });
  if (!updated.user || updated.user.user_metadata?.avatar_path != null || updated.user.user_metadata?.avatar_url != null) {
    return NextResponse.json({ error: "AVATAR_PROFILE_UPDATE_UNVERIFIED" }, { status: 409 });
  }
  if (ownPath(user.id, previous)) {
    const { error } = await supabase.storage.from(BUCKET).remove([previous]);
    if (error) return NextResponse.json({ error: "AVATAR_REMOVE_FAILED" }, { status: 409 });
  }
  return NextResponse.json({ removed: true });
}
