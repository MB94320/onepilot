import "server-only";
import {cookies} from "next/headers";
import {readScopedProjectNavigation} from "@/lib/business/navigation";
import {getDelegatedAuditCapability} from "@/lib/server/admin/delegatedAudit";
import {createClient} from "@/lib/supabase/server";
import {pilotageRegistryAccess} from "./pilotageRegistryAccess";
import {ROLE_SIMULATION_COOKIE} from "./requireOrganizationAccess";

/** Project, Pilotage and Audit are independent. None changes the module projection. */
export async function readScopedWorkspaceNavigation(
  tenant: {id:string} | undefined,
  context: {allowedModules:readonly string[];canAdmin?:boolean;canReadSkillAssessments?:boolean} | null,
) {
  const empty = {scopedProjectNavigation:null,canAccessPilotageRegistry:false,canReadDelegatedAdminAudit:false,canReadSkillAssessments:false};
  if (!tenant || !context || (await cookies()).has(ROLE_SIMULATION_COOKIE)) return empty;
  const [planning,sharing,audit] = await Promise.allSettled([
    (async () => {
      const db = await createClient();
      const {error,data} = await db.rpc("p6_scoped_navigation" as never,{p_tenant:tenant.id} as never);
      return error ? null : readScopedProjectNavigation(data,tenant.id);
    })(),
    pilotageRegistryAccess({
      organizationId:tenant.id,
      hasPilotageRead:context.allowedModules.includes("pilotage"),
    }),
    context.canAdmin ? Promise.resolve(false) : getDelegatedAuditCapability(tenant.id).then(result => result.canRead),
  ]);
  return {
    canReadSkillAssessments:context.canReadSkillAssessments===true,
    scopedProjectNavigation:planning.status === "fulfilled" ? planning.value : null,
    canAccessPilotageRegistry:sharing.status === "fulfilled" && (sharing.value === "standard" || sharing.value === "delegated"),
    canReadDelegatedAdminAudit:audit.status === "fulfilled" && audit.value === true,
  };
}
