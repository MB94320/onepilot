export const closureReviewStatuses = ["planned", "in_review", "reviewed"] as const;
export type ClosureReviewStatus = typeof closureReviewStatuses[number];
export type ClosureReviewKind = "month" | "year";
export type ClosureReviewAssignment = "keep" | "self" | "release";

type ClosureReviewHistoryEntry = {
  revision: number;
  status: ClosureReviewStatus;
  updatedAt: string;
  updatedBySelf: boolean;
};

export type ClosureReviewState = {
  canWrite: boolean;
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

export function parseClosureReviewState(value: unknown): ClosureReviewState {
  if (!isRecord(value) || typeof value.canWrite !== "boolean" || !Array.isArray(value.history) ||
      value.history.length > 12) throw new Error("FINANCE_CLOSURE_REVIEW_UNAVAILABLE");
  const history = value.history.map((entry: unknown): ClosureReviewHistoryEntry => {
    if (!isRecord(entry) || !isRevision(entry.revision) || !isStatus(entry.status) ||
        typeof entry.updatedAt !== "string" || !Number.isFinite(Date.parse(entry.updatedAt)) ||
        typeof entry.updatedBySelf !== "boolean") throw new Error("FINANCE_CLOSURE_REVIEW_UNAVAILABLE");
    return {revision: entry.revision, status: entry.status, updatedAt: entry.updatedAt, updatedBySelf: entry.updatedBySelf};
  });
  const review = value.review;
  if (review === null && history.length === 0) return {canWrite: value.canWrite, review: null, history};
  if (!isRecord(review) || !isRevision(review.revision) || !isStatus(review.status) ||
      (review.assignment !== "none" && review.assignment !== "self" && review.assignment !== "other") ||
      (review.dueDate !== null && (typeof review.dueDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(review.dueDate))) ||
      typeof review.memo !== "string" || review.memo.length > 2000 ||
      history[0]?.revision !== review.revision || history[0].status !== review.status) {
    throw new Error("FINANCE_CLOSURE_REVIEW_UNAVAILABLE");
  }
  return {canWrite: value.canWrite, history, review: {
    revision: review.revision, status: review.status, assignment: review.assignment,
    dueDate: review.dueDate, memo: review.memo,
  }};
}
