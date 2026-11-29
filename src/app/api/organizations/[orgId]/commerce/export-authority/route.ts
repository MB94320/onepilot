import { NextResponse } from "next/server";
import { commerceExportAuthority, commerceExportScope } from "@/lib/business/commerceExportAuthority";
import { getUiContext } from "@/lib/server/auth/uiContext";
import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

export async function GET(_request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  try {
    const { orgId } = await params;
    const decision = await commerceExportAuthority(orgId, {
      context: getUiContext,
      decide: async (organizationId) => {
        const db = await createClient();
        return db.rpc("p6one_authorize" as never, {
          p_organization_id: organizationId,
          p_module_key: "commerce",
          p_permission_key: "EXPORT",
          ...commerceExportScope(organizationId),
        } as never);
      },
    });
    return NextResponse.json(decision, { headers });
  } catch (cause) {
    const code = cause instanceof Error ? cause.message : "";
    const status = code === "AUTH_REQUIRED" ? 401 : ["TENANT_DENIED", "COMMERCE_READ_DENIED", "COMMERCE_EXPORT_DENIED"].includes(code) ? 403 : 503;
    return NextResponse.json({ canExport: false }, { status, headers });
  }
}
