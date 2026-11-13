import AuthGuard from "@/components/auth/AuthGuard";
import AppShell from "@/components/layout/AppShell";
import { redirect } from "next/navigation";
import { OrganizationContextUnavailable } from "@/components/layout/OrganizationContextUnavailable";
import { getUiContext } from "@/lib/server/auth/uiContext";

export default async function OrganizationLayout({
  children, params,
}: {
  children: React.ReactNode;
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = await params;
  let context: Awaited<ReturnType<typeof getUiContext>>;
  try {
    context = await getUiContext();
  } catch (error) {
    if (typeof error === "object" && error !== null &&
        "code" in error && error.code === "PGRST303" &&
        "message" in error && error.message === "JWT issued at future") {
      return <OrganizationContextUnavailable />;
    }
    throw error;
  }
  if (!context) redirect("/login");
  if (!context.tenants.some(t => t.id === orgId || t.slug === orgId)) redirect("/access-denied?code=TENANT_DENIED");
  return (
    <AuthGuard><AppShell title="P6ONE SaaS">{children}</AppShell></AuthGuard>
  );
}
