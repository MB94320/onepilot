import { redirect } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import { PlatformHome } from "@/components/platform/PlatformHome";
import { getUiContext } from "@/lib/server/auth/uiContext";

export default async function PlatformPage() {
  const context = await getUiContext();
  if (!context) redirect("/login");
  if (!context.isFounder) redirect("/access-denied?code=ROLE_DENIED");
  const tenants = context.tenants.map(({ id, name }) => ({ id, name }));
  return <AppShell title="P6ONE SaaS"><PlatformHome tenants={tenants} /></AppShell>;
}
