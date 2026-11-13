function requiredSegment(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${label} is required`);
  return encodeURIComponent(normalized);
}

/** Return to the active portfolio with one explicit, tenant-scoped project filter. */
export function projectPortfolioHref(orgId: string, projectId: string): string {
  const organization = requiredSegment(orgId, "Organization");
  requiredSegment(projectId, "Project");
  const query = new URLSearchParams({ projectId: projectId.trim() });
  return `/${organization}/projects?${query.toString()}`;
}
