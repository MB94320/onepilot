type AccessFailure = "denied" | "unavailable";

export class ProjectPortfolioReadError extends Error {
  constructor(readonly kind: AccessFailure) {
    super(kind);
    this.name = "ProjectPortfolioReadError";
  }
}

export function requireProjectPortfolioRead(result: {
  data: unknown;
  error: { code?: string } | null;
}) {
  if (result.error?.code === "42501" || (!result.error && result.data === false)) {
    throw new ProjectPortfolioReadError("denied");
  }
  if (result.error || result.data !== true) {
    throw new ProjectPortfolioReadError("unavailable");
  }
}

export function verifyProjectPortfolioRows(rows: unknown, organizationId: string) {
  if (!Array.isArray(rows) || rows.some((row) =>
    typeof row?.id !== "string" || row.organization_id !== organizationId
  )) {
    throw new ProjectPortfolioReadError("unavailable");
  }
}

export function projectPortfolioReadFailure(error: unknown) {
  const source = error instanceof Error && error.cause ? error.cause : error;
  const code = source && typeof source === "object" && "code" in source ? source.code : null;
  return new ProjectPortfolioReadError(code === "42501" ? "denied" : "unavailable");
}

export function rowsInProjectPortfolio<T extends Record<string, unknown>>(
  rows: T[],
  projectIds: ReadonlySet<string>,
) {
  return rows.filter((row) => typeof row.project_id === "string" && projectIds.has(row.project_id));
}

export function countProjectPortfolioStatuses(rows: ReadonlyArray<Record<string, unknown>>) {
  const counts = { total: rows.length, draft: 0, planned: 0, active: 0, completed: 0 };
  for (const row of rows) {
    if (row.archived_at) continue;
    if (row.status === "draft") counts.draft++;
    if (row.status === "planned") counts.planned++;
    if (row.status === "active" || row.status === "in_progress") counts.active++;
    if (row.status === "completed" || row.status === "closed") counts.completed++;
  }
  return counts;
}

export function projectPortfolioAccessCopy(kind: AccessFailure, english: boolean) {
  if (kind === "denied") {
    return english ? {
      title: "Project access denied",
      description: "Your current permissions do not allow you to open the project portfolio.",
    } : {
      title: "Accès aux projets refusé",
      description: "Vos droits actuels ne permettent pas d’ouvrir le portefeuille de projets.",
    };
  }
  return english ? {
    title: "Projects unavailable",
    description: "The project portfolio could not be verified. Try again.",
  } : {
    title: "Projets indisponibles",
    description: "Le portefeuille de projets n’a pas pu être vérifié. Réessayez.",
  };
}

export function projectPortfolioEmptyCopy(accessible: number, filtered: number, english: boolean) {
  if (accessible === 0) {
    return english ? {
      title: "No accessible projects in this scope",
      description: "Projects appear here once you have permission to view them.",
    } : {
      title: "Aucun projet accessible dans ce périmètre",
      description: "Les projets s’affichent ici lorsque vous disposez d’un droit de lecture.",
    };
  }
  if (filtered === 0) {
    return english ? {
      title: "No projects match the filters",
      description: "Adjust the filters to view projects in your scope.",
    } : {
      title: "Aucun projet ne correspond aux filtres",
      description: "Ajustez les filtres pour afficher les projets de votre périmètre.",
    };
  }
  return null;
}
