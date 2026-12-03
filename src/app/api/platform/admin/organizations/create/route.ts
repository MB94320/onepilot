import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {AdminDenied,requireAdminSection} from "@/lib/admin/adminContext";
import {parsePlatformOrganizationCreate,projectPlatformOrganizationCreated} from "@/lib/admin/adminPlatformOrganizationCreate";
import {sameOriginBusinessRequest} from "@/lib/business/requestSecurity";
import {getAdminContext} from "@/lib/server/admin/context";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";
import {createClient} from "@/lib/supabase/server";

const headers = {"Cache-Control":"private, no-store"};
const error = (code: string, status: number) => NextResponse.json({error:code}, {status,headers});

export async function POST(request: Request) {
 if (!sameOriginBusinessRequest(request) || (await cookies()).has(ROLE_SIMULATION_COOKIE)) return error("FORBIDDEN",403);
 try {
  const context = await getAdminContext("platform");
  requireAdminSection(context,"organizations");
  if (context.authoritySource !== "platform_superadmin" || context.activeTenantId !== null) return error("FORBIDDEN",403);
  const db = await createClient();
  const assurance = await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || assurance.data?.currentLevel !== "aal2") return error("MFA_REQUIRED",403);
  let requestData: unknown;
  try {
   const text = await request.text();
   if (text.length > 4096) return error("VALIDATION_ERROR",400);
   requestData = JSON.parse(text);
  } catch {
   return error("VALIDATION_ERROR",400);
  }
  const input = parsePlatformOrganizationCreate(requestData);
  if (!input) return error("VALIDATION_ERROR",400);
  const result = await db.rpc("p6_admin_create_organization" as never, {
   p_organization:input.id,p_name:input.name,p_slug:input.slug,p_owner:input.ownerId,p_reason:input.reason,
  } as never);
  if (result.error) {
   if (result.error.message === "OWNER_NOT_ELIGIBLE") return error("OWNER_NOT_ELIGIBLE",403);
   if (result.error.code === "23505") return error("ORGANIZATION_CONFLICT",409);
   if (result.error.code === "22023") return error("VALIDATION_ERROR",400);
   if (result.error.code === "42501") return error("FORBIDDEN",403);
   return error("CREATE_UNAVAILABLE",503);
  }
  const receipt = projectPlatformOrganizationCreated(result.data,input);
  return receipt ? NextResponse.json(receipt,{headers}) : error("CREATE_UNAVAILABLE",503);
 } catch (cause) {
  return cause instanceof AdminDenied ? error(cause.code,cause.status) : error("CREATE_UNAVAILABLE",503);
 }
}
