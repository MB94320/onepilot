import { getAdminContext, hasExternalFounderAdminEntry } from "@/lib/server/admin/context";
import { adminDenial } from "@/lib/admin/adminContext";
import { redirect } from "next/navigation";

import { OrganizationAuthorizationError, requireOrganizationAccess } from "@/lib/server/authorization/requireOrganizationAccess";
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
  let platformEntry = false;
  try {
    platformEntry = await hasExternalFounderAdminEntry(orgId);
    if (!platformEntry) await getAdminContext("tenant",orgId);
  } catch(error){denial=adminDenial(error);if(!denial)throw error;}
  if(denial?.status===401)redirect("/login");
  if(denial)return <AdminAccessDenied code={denial.code} reference={orgId}/>;
  if(platformEntry)redirect("/platform/admin");
  // Preserve the historical server guard (including trusted simulation restrictions).
  try {
    await requireOrganizationAccess({orgId,...PILOT_ROUTE_POLICIES.administration});
  } catch (error) {
    if (!(error instanceof OrganizationAuthorizationError)) throw error;
    if (error.code === "NO_SESSION") redirect("/login");
    return <AdminAccessDenied code={error.code} reference={orgId}/>;
  }
  return children;
}
