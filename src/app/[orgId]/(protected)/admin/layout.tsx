import { getAdminContext } from "@/lib/server/admin/context";
import { adminDenial } from "@/lib/admin/adminContext";
import { redirect } from "next/navigation";
import { guardOrganizationRoute } from "@/lib/server/authorization/guardOrganizationRoute";
import { PILOT_ROUTE_POLICIES } from "@/lib/server/authorization/pilotRoutes";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";

export default async function AdminLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ orgId: string }>;
}>) {
  const { orgId } = await params;
  let denial:ReturnType<typeof adminDenial>=null;
  try { await getAdminContext("tenant",orgId); }
  catch(error){denial=adminDenial(error);if(!denial)throw error;}
  if(denial?.status===401)redirect("/login");
  if(denial)return <AdminAccessDenied code={denial.code} reference={orgId}/>;
  // Preserve the historical server guard (including trusted simulation restrictions).
  await guardOrganizationRoute({orgId,...PILOT_ROUTE_POLICIES.administration});
  return children;
}
