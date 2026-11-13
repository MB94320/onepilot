import type { Database } from "../supabase/database.types";

type Tables = Database["public"]["Tables"];
type Membership = Pick<Tables["organization_members"]["Row"], "user_id" | "organization_id" | "role" | "status" | "created_at">;
type Profile = Pick<Tables["profiles"]["Row"], "id" | "full_name" | "email" | "created_at" | "updated_at">;

// Memberships remain the source of role/status even if profile RLS denies a row.
// Missing profile information is explicit, never replaced by another tenant.
export function membershipProfiles(memberships: readonly Membership[], profiles: readonly Profile[]) {
  const byId = new Map(profiles.map((profile) => [profile.id, profile]));
  return memberships.map((membership) => {
    const profile = byId.get(membership.user_id);
    return {
      id: membership.user_id,
      user_id: membership.user_id,
      organization_id: membership.organization_id,
      name: profile?.full_name || "Identité non accessible",
      email: profile?.email || null,
      role: membership.role,
      organization_role: membership.role,
      status: membership.status,
      created_at: profile?.created_at || membership.created_at,
      updated_at: profile?.updated_at,
      profile_available: Boolean(profile),
    };
  });
}
