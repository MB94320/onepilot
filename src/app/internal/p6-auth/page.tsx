import { notFound, redirect } from "next/navigation";
import LoginPage from "@/app/login/page";
import { getUiContext } from "@/lib/server/auth/uiContext";

/** Exact login component, viewable without logging out the Founder's real session. */
export default async function AuthPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const context = await getUiContext();
  if (!context) redirect("/login");
  if (!context.isFounder) notFound();
  return <LoginPage />;
}
