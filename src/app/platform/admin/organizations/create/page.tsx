import {cookies} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {AdminPlatformOrganizationCreate} from "@/components/admin/AdminPlatformOrganizationCreate";
import {AdminAccessDenied} from "@/components/admin/AdminAccessDenied";
import {adminDenial,requireAdminSection} from "@/lib/admin/adminContext";
import {getAdminContext} from "@/lib/server/admin/context";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";
import {createClient} from "@/lib/supabase/server";

export default async function PlatformAdminOrganizationCreatePage() {
 if ((await cookies()).has(ROLE_SIMULATION_COOKIE)) notFound();
 let context:Awaited<ReturnType<typeof getAdminContext>>;
 try {
  context = await getAdminContext("platform");
  requireAdminSection(context,"organizations");
 } catch (cause) {
  const denial = adminDenial(cause);
  if (!denial) throw cause;
  if (denial.status === 401) redirect("/login");
  return <AdminAccessDenied code={denial.code}/>;
 }
 const db = await createClient();
 const assurance = await db.auth.mfa.getAuthenticatorAssuranceLevel();
 return <AdminPlatformOrganizationCreate actorId={context.actorId} verified={!assurance.error && assurance.data?.currentLevel === "aal2"}/>;
}
