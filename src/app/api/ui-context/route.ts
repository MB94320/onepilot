import { NextResponse } from "next/server";
import { UiContextUnavailable } from "@/lib/server/auth/uiContextErrors";
import { getUiContext } from "@/lib/server/auth/uiContext";
import { canOpenPrivateDemo, privateDemoForHost } from "@/lib/server/auth/privateDemo";

export async function GET(request: Request) {
  try {
    const context = await getUiContext(new URL(request.url).searchParams.get("reference") || undefined);
    const deployment = privateDemoForHost(process.env, request.headers.get('host'));
    const payload = context ? { ...context, canOpenDemo: canOpenPrivateDemo(deployment, context) } : { error: 'FORBIDDEN' };
    return NextResponse.json(payload, { status: context ? 200 : 401, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "TENANT_DENIED") {
      return NextResponse.json({ error: "Organisation inaccessible." }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
    }
    console.error("[ui-context-unavailable]", { source: error instanceof UiContextUnavailable ? error.source : "unexpected" });
    return NextResponse.json({ error: "Contexte d’accès indisponible." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
