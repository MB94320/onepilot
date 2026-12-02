export const closureReviewStatuses = ["planned", "in_review", "reviewed"] as const;
export type ClosureReviewStatus = typeof closureReviewStatuses[number];
export type ClosureReviewKind = "month" | "year";
export type ClosureReviewAssignment = "keep" | "self" | "release";

export type ClosureReviewSelection = {organizationId: string; period: string} & (
  {scope: "organization"; kind: ClosureReviewKind} | {scope: "project"; projectId: string}
);
export type ClosureReviewChanges = {
  expectedRevision: number; status: ClosureReviewStatus; assignment: ClosureReviewAssignment;
  dueDate: string | null; memo: string;
};

export function closureReviewRequest(selection: ClosureReviewSelection, changes?: ClosureReviewChanges) {
  const values = {
    p_tenant: selection.organizationId, p_period: selection.period, p_action: changes ? "save" : "get",
    ...(changes && {
      p_expected_revision: changes.expectedRevision, p_status: changes.status,
      p_assignment: changes.assignment, p_due_date: changes.dueDate, p_memo: changes.memo,
    }),
  };
  return selection.scope === "project"
    ? {name: "p6one_finance_project_review" as const, args: {...values, p_project: selection.projectId}}
    : {name: "p6one_finance_closure_review" as const, args: {...values, p_kind: selection.kind}};
}

export type ClosureReviewProject = {id: string; label: string; months: string[]};
type ProjectReviewRow = {
  projectId: string; projectCode: string; projectLabel: string;
  period: {period_start?: unknown; period_end?: unknown};
};

export function closureReviewProjects(rows: readonly ProjectReviewRow[]): ClosureReviewProject[] {
  const projects = new Map<string, {label: string; months: Set<string>}>();
  for (const {projectId, projectCode, projectLabel, period} of rows) {
    if (!projectId || typeof period.period_start !== "string") continue;
    const month = period.period_start.slice(0, 7);
    if (closureReviewPeriod("month", month) !== period.period_start) continue;
    const [year, monthNumber] = month.split("-").map(Number);
    const lastDay = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
    if (period.period_end !== lastDay) continue;
    const item = projects.get(projectId) ?? {label: [projectCode, projectLabel].filter(Boolean).join(" · ") || projectId,
      months: new Set<string>()};
    item.months.add(month);
    projects.set(projectId, item);
  }
  return [...projects.entries()].map(([id, {label, months}]) => ({id, label, months: [...months].sort().reverse()}))
    .sort((left, right) => left.label.localeCompare(right.label));
}

type ClosureReviewHistoryEntry = {
  revision: number;
  status: ClosureReviewStatus;
  updatedAt: string;
  updatedBySelf: boolean;
};

export type ClosureReviewState = {
  canWrite: boolean;
  sourceReady?: boolean;
  review: null | {
    revision: number;
    status: ClosureReviewStatus;
    assignment: "none" | "self" | "other";
    dueDate: string | null;
    memo: string;
  };
  history: ClosureReviewHistoryEntry[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const isRevision = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const isStatus = (value: unknown): value is ClosureReviewStatus =>
  closureReviewStatuses.some(status => status === value);

export function closureReviewPeriod(kind: ClosureReviewKind, period: string) {
  const match = /^(19\d{2}|20\d{2}|21\d{2})(?:-(0[1-9]|1[0-2]))?$/.exec(period);
  if (!match || (kind === "month") !== Boolean(match[2])) return null;
  return `${match[1]}-${match[2] ?? "01"}-01`;
}

export function parseClosureReviewState(value: unknown, scope: ClosureReviewSelection["scope"] = "organization"): ClosureReviewState {
  if (!isRecord(value) || typeof value.canWrite !== "boolean" || !Array.isArray(value.history) ||
      value.history.length > 12) throw new Error("FINANCE_CLOSURE_REVIEW_UNAVAILABLE");
  const sourceReady = value.sourceReady;
  if (scope === "project" && (typeof sourceReady !== "boolean" || (!sourceReady && value.canWrite))) {
    throw new Error("FINANCE_CLOSURE_REVIEW_UNAVAILABLE");
  }
  const authority = {canWrite: value.canWrite, ...(scope === "project" && {sourceReady: sourceReady === true})};
  const history = value.history.map((entry: unknown): ClosureReviewHistoryEntry => {
    if (!isRecord(entry) || !isRevision(entry.revision) || !isStatus(entry.status) ||
        typeof entry.updatedAt !== "string" || !Number.isFinite(Date.parse(entry.updatedAt)) ||
        typeof entry.updatedBySelf !== "boolean") throw new Error("FINANCE_CLOSURE_REVIEW_UNAVAILABLE");
    return {revision: entry.revision, status: entry.status, updatedAt: entry.updatedAt, updatedBySelf: entry.updatedBySelf};
  });
  const review = value.review;
  if (review === null && history.length === 0) return {...authority, review: null, history};
  if (!isRecord(review) || !isRevision(review.revision) || !isStatus(review.status) ||
      (review.assignment !== "none" && review.assignment !== "self" && review.assignment !== "other") ||
      (review.dueDate !== null && (typeof review.dueDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(review.dueDate))) ||
      typeof review.memo !== "string" || review.memo.length > 2000 ||
      history[0]?.revision !== review.revision || history[0].status !== review.status) {
    throw new Error("FINANCE_CLOSURE_REVIEW_UNAVAILABLE");
  }
  return {...authority, history, review: {
    revision: review.revision, status: review.status, assignment: review.assignment,
    dueDate: review.dueDate, memo: review.memo,
  }};
}
