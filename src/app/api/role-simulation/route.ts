import { NextResponse, type NextRequest } from "next/server";

import { requireOrganizationAccess, ROLE_SIMULATION_COOKIE } from "@/lib/server/authorization/requireOrganizationAccess";
import { ORGANIZATION_ROLES, type OrganizationRole } from "@/lib/server/authorization/requireOrganizationAccessCore";
import { createClient } from "@/lib/supabase/server";
import { ROLE_SIMULATION_PERSONAS } from "@/lib/admin/adminDirectory";

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60,
};
const PERSONA_COOKIE = "onepilot_role_simulation_persona";

type SimulationRow = {
  session_id?: string;
  session_token?: string;
  organization_id?: string;
  simulated_role?: string;
  expires_at?: string;
};

async function isSuperadmin() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("is_platform_superadmin");
  return !error && data === true;
}

export async function GET(request: NextRequest) {
  const available = await isSuperadmin();
  if (!available) return NextResponse.json({ available: false, active: false });
  const token = request.cookies.get(ROLE_SIMULATION_COOKIE)?.value;
  if (!token) return NextResponse.json({ available: true, active: false });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("resolve_platform_role_simulation" as never, { session_token: token } as never);
  const row = (Array.isArray(data) ? data[0] : data) as unknown as SimulationRow | null;
  if (error || !row?.session_id) {
    const response = NextResponse.json({ available: true, active: false, foundationReady: false });
    response.cookies.delete(ROLE_SIMULATION_COOKIE);
    response.cookies.delete(PERSONA_COOKIE);
    return response;
  }
  const requestedPersona = request.cookies.get(PERSONA_COOKIE)?.value;
  const persona = ROLE_SIMULATION_PERSONAS.find((item) => item.id === requestedPersona && item.canonicalRole === row.simulated_role && !("realView" in item));
  return NextResponse.json({ available: true, active: true, foundationReady: true, sessionId: row.session_id, organizationId: row.organization_id, role: row.simulated_role, personaId: persona?.id, expiresAt: row.expires_at });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { organization?: string; role?: string; personaId?: string } | null;
  const role = body?.role as OrganizationRole | undefined;
  const persona = ROLE_SIMULATION_PERSONAS.find((item) => item.id === body?.personaId && item.canonicalRole === role && !("realView" in item));
  if (!body?.organization || !role || !ORGANIZATION_ROLES.includes(role) || !persona) {
    return NextResponse.json({ error: "INVALID_SIMULATION_REQUEST" }, { status: 400 });
  }
  const access = await requireOrganizationAccess({
    orgId: body.organization,
    module: "workspace",
    submodule: "role simulation",
    action: "admin",
    requirePlatformSuperadmin: true,
  });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_platform_role_simulation" as never, {
    target_organization_id: access.organizationId,
    target_role: role,
  } as never);
  const row = (Array.isArray(data) ? data[0] : data) as unknown as SimulationRow | null;
  if (error || !row?.session_token) {
    return NextResponse.json({ error: "ROLE_SIMULATION_SERVICE_UNAVAILABLE", foundationStatus: "unavailable" }, { status: 503 });
  }
  const response = NextResponse.json({ active: true, role, personaId: persona.id, organizationId: access.organizationId, expiresAt: row.expires_at });
  response.cookies.set(ROLE_SIMULATION_COOKIE, row.session_token, COOKIE_OPTIONS);
  response.cookies.set(PERSONA_COOKIE, persona.id, COOKIE_OPTIONS);
  return response;
}

export async function DELETE(request: NextRequest) {
  const token = request.cookies.get(ROLE_SIMULATION_COOKIE)?.value;
  if (token) {
    const supabase = await createClient();
    await supabase.rpc("stop_platform_role_simulation" as never, { session_token: token } as never);
  }
  const response = NextResponse.json({ active: false });
  response.cookies.delete(ROLE_SIMULATION_COOKIE);
  response.cookies.delete(PERSONA_COOKIE);
  return response;
}
