import { mutateProjectRecord } from "@/lib/projects/projectMutations";

/** The UI flag is only a display hint; the server re-authorizes every lifecycle mutation. */
export async function setProjectArchived(organizationId:string,projectId:string,archived:boolean,canArchive:boolean) {
 if(!canArchive || !organizationId || !projectId)throw new Error("Action non autorisée.");
 await mutateProjectRecord({
  orgId:organizationId,
  projectId,
  recordId:projectId,
  table:"project_projects",
  operation:archived?"archive":"reactivate",
 });
}
