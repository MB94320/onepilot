export const pilotageProjectSourceModules = ["projects", "project", "projets"] as const;
const projectQueryParameter = "pilotage_project";
const projectIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

type Register = "reports" | "objectives";
export type PilotageProjectScope = { projectId: string | null };

function projectId(value: unknown) {
  return typeof value === "string" && projectIdPattern.test(value) ? value.toLowerCase() : null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

export function readPilotageReportSelection(search:Pick<URLSearchParams,"getAll">) {
  const values=search.getAll("pilotage_report");
  return {requested:values.length>0,id:values.length===1?projectId(values[0]):null};
}

/** A supplied but invalid value still requests a scope. */
export function readPilotageProjectScope(search: Pick<URLSearchParams, "getAll">): PilotageProjectScope | null {
  const requested = search.getAll(projectQueryParameter);
  if (requested.length === 0) return null;
  return { projectId: requested.length === 1 ? projectId(requested[0]) : null };
}

export function pilotageRecordProjectIds(register: Register, row: unknown): string[] {
  const record = asRecord(row);
  if (register === "objectives") {
    const id = projectId(record.source_entity_id);
    return id && pilotageProjectSourceModules.some((module) => module === record.source_module) ? [id] : [];
  }

  const scope = asRecord(record.scope_filter);
  const ids = [scope.project_id, ...(Array.isArray(scope.project_ids) ? scope.project_ids : [])];
  return [...new Set(ids.map(projectId).filter((id) => id !== null))];
}

export function pilotageRowsForProject<Row>(rows: readonly Row[], register: Register, visibleProjectId: unknown): Row[] {
  const id = projectId(visibleProjectId);
  return id ? rows.filter((row) => pilotageRecordProjectIds(register, row).includes(id)) : [];
}

export function pilotageProjectDetailHref(organization: string, value: unknown): string | null {
  const id = projectId(value);
  return id ? `/${encodeURIComponent(organization)}/projects/${id}` : null;
}

export function pilotageProjectRegisterHref(organization: string, register: Register, value: unknown): string | null {
  const id = projectId(value);
  if (!id) return null;
  const route = register === "reports" ? "rapports" : "objectifs";
  const query = new URLSearchParams({ [projectQueryParameter]: id });
  return `/${encodeURIComponent(organization)}/pilotage/${route}?${query}`;
}
