import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import OrganizationSelection from "@/components/auth/OrganizationSelection";
import { isActiveRootMembership } from "@/lib/server/auth/rootRoute";
import { canOpenPrivateDemo, privateDemoForHost } from "@/lib/server/auth/privateDemo";

type MembershipRow = { organization_id: string; role: string; status?: string | null; starts_at?: string | null; ends_at?: string | null; suspended_at?: string | null; revoked_at?: string | null };
type OrganizationRow = { id: string; name: string; slug: string | null };

export default async function SelectOrganizationPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  let lifecycleIssue: string | null = null;
  const { data: { session } } = await supabase.auth.getSession();
  const { data: founderAccess, error: founderAccessError } = await supabase.rpc("is_platform_superadmin");
  if (founderAccessError) throw founderAccessError;
  const isPlatformFounder = founderAccess === true;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const completionResponse = !isPlatformFounder && session?.access_token && supabaseUrl && publicKey
    ? await fetch(`${supabaseUrl}/functions/v1/admin-user-lifecycle`, {
        method: "POST",
        headers: { authorization: `Bearer ${session.access_token}`, apikey: publicKey, "content-type": "application/json" },
        body: JSON.stringify({ operation: "COMPLETE_MY_INVITATION" }),
        cache: "no-store",
      })
    : null;
  const completionData = completionResponse ? await completionResponse.json().catch(() => ({ error: "INVALID_EDGE_RESPONSE" })) : null;
  const completionIssue = completionResponse?.ok && completionData?.status === "complete"
    ? null
    : String(completionData?.error ?? (completionResponse ? `HTTP_${completionResponse.status}` : "SESSION_NOT_AVAILABLE"));
  const membershipResult = await supabase.from("organization_members").select("organization_id,user_id,role,status,starts_at,ends_at,suspended_at,revoked_at").eq("user_id", user.id);
  if (!isPlatformFounder && !membershipResult.error && (membershipResult.data ?? []).length === 0 && completionIssue) {
    lifecycleIssue = completionIssue.replace(/[^A-Za-z0-9_ .:-]/g, "").slice(0, 160) || "PROVISIONING_INCOMPLETE";
  }
  const { data: rawMemberships, error: membershipError } = membershipResult;
  if (membershipError) throw membershipError;
  const memberships = ((rawMemberships ?? []) as MembershipRow[]).filter((row) => {
    return isActiveRootMembership({ organizationId: row.organization_id, status: row.status, startsAt: row.starts_at, endsAt: row.ends_at, suspendedAt: row.suspended_at, revokedAt: row.revoked_at });
  });
  if ((rawMemberships ?? []).length > 0 && memberships.length === 0) lifecycleIssue = "MEMBERSHIP_NOT_ACTIVE";
  let organizations: OrganizationRow[] = [];
  if (isPlatformFounder) {
    const { data, error } = await supabase.from("organizations").select("id,name,slug").order("name");
    if (error) throw error;
    organizations = (data ?? []) as OrganizationRow[];
  } else if (memberships.length > 0) {
    const { data, error } = await supabase.from("organizations").select("id,name,slug").in("id", memberships.map((row) => row.organization_id));
    if (error) throw error;
    organizations = (data ?? []) as OrganizationRow[];
    if (organizations.length === 0) lifecycleIssue = "MEMBERSHIP_PRESENT_ORGANIZATION_UNAVAILABLE";
  }
  if (!isPlatformFounder && organizations.length === 1) {
    const organization = organizations[0];
    redirect(`/${organization.slug ?? organization.id}/dashboard`);
  }
  const deployment = privateDemoForHost(process.env, (await headers()).get("host"));
  return <OrganizationSelection
    platformFounder={isPlatformFounder}
    demoAvailable={canOpenPrivateDemo(deployment, { isFounder: isPlatformFounder, tenants: organizations })}
    lifecycleIssue={lifecycleIssue}
    organizations={organizations.map(organization => ({
      id: organization.id,
      name: organization.name,
      destination: `/${organization.slug ?? organization.id}/dashboard`,
      role: memberships.find(row => row.organization_id === organization.id)?.role ?? null,
    }))}
  />;
}
