import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { decideRootDestination } from "@/lib/server/auth/rootRoute";

type MembershipRow = {
  organization_id: string;
  status?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  suspended_at?: string | null;
  revoked_at?: string | null;
};

export default async function RootPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const founder = await supabase.rpc("is_platform_superadmin");
  if (founder.error) throw founder.error;
  if (founder.data === true) redirect("/platform");

  const { data, error } = await supabase
    .from("organization_members")
    .select("organization_id,status,starts_at,ends_at,suspended_at,revoked_at")
    .eq("user_id", user.id);
  if (error) redirect("/select-organization");

  const memberships = (data ?? []) as MembershipRow[];
  if (memberships.length === 0) redirect("/select-organization");

  const { data: organizations } = await supabase
    .from("organizations")
    .select("id,slug")
    .in("id", memberships.map((membership) => membership.organization_id));
  const destination = decideRootDestination({
    authenticated: true,
    memberships: memberships.map((membership) => {
      const match = (organizations ?? []).find((row) => row.id === membership.organization_id);
      return {
        organizationId: membership.organization_id,
        organizationSlug: match?.slug,
        status: membership.status,
        startsAt: membership.starts_at,
        endsAt: membership.ends_at,
        suspendedAt: membership.suspended_at,
        revokedAt: membership.revoked_at,
      };
    }),
  });
  redirect(destination);
}
