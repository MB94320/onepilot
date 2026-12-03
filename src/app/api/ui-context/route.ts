import { NextResponse } from "next/server";
import { readScopedProjectNavigation } from "@/lib/business/navigation";
import { createClient } from "@/lib/supabase/server";
import { UiContextUnavailable } from "@/lib/server/auth/uiContextErrors";
import { pilotageRegistryAccess } from "@/lib/server/authorization/pilotageRegistryAccess";
import { getUiContext } from "@/lib/server/auth/uiContext";
import { getDelegatedAuditCapability } from "@/lib/server/admin/delegatedAudit";
import { canOpenPrivateDemo, privateDemoForHost } from "@/lib/server/auth/privateDemo";

export async function GET(request: Request) {
  try {
    const reference = new URL(request.url).searchParams.get("reference") || undefined;
    const context = await getUiContext(reference);
    const deployment = privateDemoForHost(process.env, request.headers.get('host'));
    const tenant = reference ? context?.tenants.find(item => item.id === reference || item.slug === reference) : undefined;
    const projectScope = tenant ? (async()=>{
      const db=await createClient();
      const {error,data}=await db.rpc("p6_scoped_navigation" as never,{p_tenant:tenant.id} as never);
      return error?null:readScopedProjectNavigation(data,tenant.id);
    })().catch(()=>null) : null;
    const registryAccess = tenant && context ? await pilotageRegistryAccess({
      organizationId: tenant.id,
      hasPilotageRead: context.allowedModules.includes("pilotage"),
    }) : null;
    const canReadDelegatedAdminAudit = Boolean(tenant && context && !context.canAdmin && (await getDelegatedAuditCapability(tenant.id)).canRead);
    const payload = context ? { ...context, canAccessPilotageRegistry: registryAccess === "standard" || registryAccess === "delegated", canReadDelegatedAdminAudit, scopedProjectNavigation:await projectScope, canOpenDemo: canOpenPrivateDemo(deployment, context) } : { error: 'FORBIDDEN' };
    return NextResponse.json(payload, { status: context ? 200 : 401, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "TENANT_DENIED") {
      return NextResponse.json({ error: "Organisation inaccessible." }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
    }
    console.error("[ui-context-unavailable]", { source: error instanceof UiContextUnavailable ? error.source : "unexpected" });
    return NextResponse.json({ error: "Contexte d’accès indisponible." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
