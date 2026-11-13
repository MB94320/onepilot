import "server-only";

import { redirect } from "next/navigation";
import { OrganizationAuthorizationError, requireOrganizationAccess, type OrganizationAccessRequest } from "./requireOrganizationAccess";

export async function guardOrganizationRoute(request: OrganizationAccessRequest) {
  try {
    return await requireOrganizationAccess(request);
  } catch (error) {
    if (error instanceof OrganizationAuthorizationError) {
      if (error.code === "NO_SESSION") redirect("/login");
      redirect(`/access-denied?code=${encodeURIComponent(error.code)}`);
    }
    redirect("/access-denied?code=AUTHORIZATION_BACKEND_ERROR");
  }
}
