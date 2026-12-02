export class AccessRegistryReadError extends Error {
  readonly reason: "session" | "permission" | "source";

  constructor(reason: AccessRegistryReadError["reason"]) {
    super("ACCESS_REGISTRY_READ_FAILED");
    this.reason = reason;
  }
}

export function readAccessRegistryPage<T>({
  data, count, error, status,
}: {data: T[] | null; count: number | null; error: {code: string} | null; status: number}) {
  if (status === 401) throw new AccessRegistryReadError("session");
  if (status === 403 || error?.code === "42501") throw new AccessRegistryReadError("permission");
  if (error || data === null) throw new AccessRegistryReadError("source");
  return {rows: data, complete: count === data.length};
}

export function accessRegistryResultState(rowCount: number, visibleCount: number, complete: boolean) {
  if (visibleCount > 0) return "populated";
  if (!complete) return "incomplete";
  return rowCount === 0 ? "empty" : "filtered";
}
