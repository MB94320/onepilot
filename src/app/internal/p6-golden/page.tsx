import { notFound, redirect } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import P6GoldenHarness from "@/components/p6/P6GoldenHarness";
import { getUiContext } from "@/lib/server/auth/uiContext";

export default async function GoldenHarnessPage() {
  // Private Founder catalogue also available in the local production build.
  // Registry authority below remains mandatory; no NODE_ENV authorization bypass.
  const context = await getUiContext();
  if (!context) redirect("/login");
  if (!context.isFounder) notFound();
  return <AppShell title="Catalogue Golden"><P6GoldenHarness /></AppShell>;
}
