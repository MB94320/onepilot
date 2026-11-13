import { NextResponse } from "next/server";
import { getUiContext } from "@/lib/server/auth/uiContext";

export async function GET(request: Request) {
  try {
    const context = await getUiContext(new URL(request.url).searchParams.get("reference") || undefined);
    return NextResponse.json(context ?? { error: "FORBIDDEN" }, { status: context ? 200 : 401, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "TENANT_DENIED") {
      return NextResponse.json({ error: "Organisation inaccessible." }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
    }
    return NextResponse.json({ error: "Contexte d’accès indisponible." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
