import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AuthBrandFrame from "@/components/auth/AuthBrandFrame";
import { isActiveRootMembership } from "@/lib/server/auth/rootRoute";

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
  return (
    <AuthBrandFrame title="Choisir une organisation" subtitle="Entrez dans l’un de vos espaces autorisés.">
      <section>
        {isPlatformFounder && <Link href="/platform" className="mb-4 inline-flex rounded-xl border border-indigo-300 bg-indigo-50 p-3 text-sm font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">Continuer en vue plateforme →</Link>}
        {organizations.length === 0 ? (
          <div className="mt-5 space-y-4 text-sm text-slate-600"><p>{lifecycleIssue ? `Provisionnement incomplet (${lifecycleIssue}). Contactez un administrateur P6ONE SaaS.` : "Aucune appartenance active n’est disponible pour ce compte."}</p><Link className="font-semibold text-teal-700 hover:text-teal-900" href="/logout">Se déconnecter</Link></div>
        ) : (
          <ul className="mt-6 space-y-3">{organizations.map((organization) => {
            const membership = memberships.find((row) => row.organization_id === organization.id);
            return <li key={organization.id}><Link className="flex items-center justify-between gap-3 rounded-xl border border-slate-300 px-4 py-3 hover:border-indigo-400 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-600 dark:hover:bg-indigo-950" href={`/${organization.slug ?? organization.id}/dashboard`}><span className="text-sm font-semibold">{organization.name}</span><span className="text-xs text-slate-600 dark:text-slate-300">{isPlatformFounder ? "Founder" : ({ tenant_owner: "Propriétaire", tenant_admin: "Administrateur", manager: "Manager", member: "Membre", external: "Externe", owner: "Propriétaire", admin: "Administrateur" }[membership?.role ?? ""] ?? "Membre")}</span></Link></li>;
          })}</ul>
        )}
      </section>
    </AuthBrandFrame>
  );
}
