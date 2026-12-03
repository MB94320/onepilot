import {NextResponse} from "next/server";
import {AccessRegistryReadError} from "@/lib/pilotage/accessRegistryRead";
import {readPilotageAccessRegistry} from "@/lib/server/authorization/readPilotageAccessRegistry";

const headers = {"Cache-Control": "private, no-store", Vary: "Cookie"};

export async function GET(_request: Request, {params}: {params: Promise<{orgId: string}>}) {
  try {
    const {orgId} = await params;
    return NextResponse.json(await readPilotageAccessRegistry(orgId), {headers});
  } catch (error) {
    const reason = error instanceof AccessRegistryReadError ? error.reason : "source";
    const status = reason === "session" ? 401 : reason === "permission" ? 403 : 503;
    return NextResponse.json({error: "ACCESS_REGISTRY_READ_FAILED"}, {headers, status});
  }
}
