/** Required audit reason: no arbitrary minimum; retain the bounded audit payload. */
export function validAuditReason(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 2000;
}
