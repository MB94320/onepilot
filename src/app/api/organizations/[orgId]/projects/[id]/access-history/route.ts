import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { OrganizationAuthorizationError, requireOrganizationAccess } from "@/lib/server/authorization/requireOrganizationAccess";
import { PILOT_ROUTE_POLICIES } from "@/lib/server/authorization/pilotRoutes";
export async function GET(_request: Request, { params }: { params: Promise<{ orgId: string; id: string }> }) {
  const { orgId, id } = await params;
  try {
    const access = await requireOrganizationAccess({ orgId, ...PILOT_ROUTE_POLICIES.accessSharing, resource: { type: "project", id } });
    const supabase = await createClient();
    const result = await supabase.from("project_access_grants").select("id,external_name,access_level,scopes,starts_at,ends_at,archived_at").eq("organization_id", access.organizationId).eq("project_id", id).order("created_at", { ascending: false });
    if (result.error) return NextResponse.json({ error: "Registre historique indisponible. Les droits effectifs restent gérés dans Accès & partage." }, { status: 503 });
    return NextResponse.json({ grants: result.data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof OrganizationAuthorizationError ? `Accès au registre refusé : ${error.code}` : "Vérification des droits indisponible." }, { status: error instanceof OrganizationAuthorizationError ? 403 : 503 });
  }
}
