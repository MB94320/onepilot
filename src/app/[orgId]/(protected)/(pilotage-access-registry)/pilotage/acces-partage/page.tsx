import { redirect } from "next/navigation";
import PlatformAccessPage from "@/components/access/PlatformAccessPage";
import { P6ModuleDenied } from "@/components/p6/P6ModuleDenied";
import { pilotageRegistryAccess } from "@/lib/server/authorization/pilotageRegistryAccess";
import { getUiContext } from "@/lib/server/auth/uiContext";

export default async function AccessSharingPage({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  let context: Awaited<ReturnType<typeof getUiContext>>;
  try {
    context = await getUiContext(orgId);
  } catch (error) {
    if (error instanceof Error && error.message === "TENANT_DENIED") redirect("/access-denied?code=TENANT_DENIED");
    return <P6ModuleDenied orgId={orgId} reason="unavailable" />;
  }
  if (!context) redirect("/login");
  const tenant = context.tenants.find(value => value.id === orgId || value.slug === orgId);
  if (!tenant) redirect("/access-denied?code=TENANT_DENIED");

  const access = await pilotageRegistryAccess({
    organizationId: tenant.id,
    hasPilotageRead: context.allowedModules.includes("pilotage"),
  });
  if (access === "no-session") redirect("/login");
  if (access === "tenant-denied") redirect("/access-denied?code=TENANT_DENIED");
  if (access === "standard" || access === "delegated") {
    return <PlatformAccessPage params={params} delegated={access === "delegated"} />;
  }
  return <P6ModuleDenied orgId={orgId} reason={access} />;
}
