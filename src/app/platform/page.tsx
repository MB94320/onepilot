import { redirect } from "next/navigation";
import { headers } from "next/headers";
import AppShell from "@/components/layout/AppShell";
import { PlatformHome } from "@/components/platform/PlatformHome";
import { getUiContext } from "@/lib/server/auth/uiContext";
import { founderDemoLink } from "@/lib/ui/demoEnvironment";
import { canOpenPrivateDemo, privateDemoForHost } from "@/lib/server/auth/privateDemo";

export default async function PlatformPage() {
  const context = await getUiContext();
  if (!context) redirect("/login");
  if (!context.isFounder) redirect("/access-denied?code=ROLE_DENIED");
  const tenants = context.tenants.map(({ id, name }) => ({ id, name }));
  const host = (await headers()).get("host");
  const privateDeployment = privateDemoForHost(process.env, host);
  const demoLink = canOpenPrivateDemo(privateDeployment, context)
    ? "/demo"
    : founderDemoLink(process.env.P6ONE_FOUNDER_DEMO_ORIGIN, host);
  return <AppShell title="P6ONE SaaS"><PlatformHome tenants={tenants} demoLink={demoLink} /></AppShell>;
}
