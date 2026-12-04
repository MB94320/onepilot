import "server-only";
import {headers} from "next/headers";
import {AccessRegistryReadError, accessRegistryCoverage, accessRegistryFields, pilotageAccessRegistryLimit, pilotageOwnRegistryLimit, readAccessRegistryPage, readPilotageAccessProjection, readPilotageOwnRegistry, type AccessRegistryGrant, type AccessRegistryPage} from "@/lib/pilotage/accessRegistryRead";
import {isBoundDemoTenant, isOvhDemo} from "@/lib/server/auth/founderDemoReference";
import {getUiContext} from "@/lib/server/auth/uiContext";
import {createClient} from "@/lib/supabase/server";
import {pilotageRegistryAccess} from "./pilotageRegistryAccess";

export async function readPilotageAccessRegistry(orgId: string): Promise<AccessRegistryPage> {
  const context = await getUiContext(orgId).catch(error => {
    if (error instanceof Error && error.message === "TENANT_DENIED") {
      throw new AccessRegistryReadError("permission");
    }
    throw error;
  });
  if (!context) throw new AccessRegistryReadError("session");
  const tenant = context.tenants.find(value => value.id === orgId || value.slug === orgId);
  if (!tenant) throw new AccessRegistryReadError("permission");

  const organizationId = tenant.id;
  const access = await pilotageRegistryAccess({organizationId, hasPilotageRead: context.allowedModules.includes("pilotage")});
  if (access === "no-session") throw new AccessRegistryReadError("session");
  if (access === "unavailable") throw new AccessRegistryReadError("source");
  if (access !== "standard" && access !== "delegated") throw new AccessRegistryReadError("permission");

  const db = await createClient();
  if (access === "delegated") {
    const page = readPilotageOwnRegistry(await db.rpc("p6_pilotage_access_registry_self_service" as never, {
      p_tenant: organizationId, p_limit: pilotageOwnRegistryLimit,
    } as never), organizationId);
    return { ...page, organizationId, identities: {}, delegated: true };
  }
  const restrictedSource = tenant.slug !== null && isBoundDemoTenant({id: organizationId, slug: tenant.slug})
    && isOvhDemo(process.env,(await headers()).get("host"));
  const projected = restrictedSource && context.canAdmin
    ? readPilotageAccessProjection(await db.rpc("p6_pilotage_access_registry_projection", {
        p_tenant: organizationId, p_limit: pilotageAccessRegistryLimit,
      }), organizationId)
    : null;
  async function readVisibleRows() {
    const query = db.from("platform_access_grants")
      .select(accessRegistryFields.join(","),{count:"exact"})
      .eq("organization_id",organizationId);
    const page = readAccessRegistryPage(await query.order("created_at",{ascending:false}).order("id")
      .limit(pilotageAccessRegistryLimit).overrideTypes<AccessRegistryGrant[],{merge:false}>());
    return accessRegistryCoverage(page,restrictedSource);
  }
  const page = projected ?? await readVisibleRows();
  const {rows} = page;
  const identities: Record<string,{name:string|null;email:string|null}> = {};
  if (context.allowedModules.includes("resources")) {
    const employeeIds = [...new Set(rows.flatMap(row => row.employee_id ? [row.employee_id] : []))];
    for (let offset = 0; offset < employeeIds.length; offset += 100) {
      const {data} = await db.from("hr_employee_overview").select("id,full_name,professional_email")
        .eq("organization_id",organizationId).in("id",employeeIds.slice(offset,offset+100));
      for (const employee of data ?? []) {
        if (employee.id) identities[employee.id] = {name:employee.full_name,email:employee.professional_email};
      }
    }
  }
  return {...page, organizationId, identities, delegated:false};
}
