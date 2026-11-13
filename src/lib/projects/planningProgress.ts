/** Elapsed calendar time / planned duration. Missing or invalid dates are unknown, never zero. */
export function planningProgress(start?: string | null, end?: string | null, status?: string | null, today = new Date().toISOString().slice(0, 10)): number | null {
  if (["completed", "closed", "done"].includes(status || "")) return 100;
  if (!start || !end) return null;
  const first = Date.parse(start.slice(0,10) + "T00:00:00Z");
  const last = Date.parse(end.slice(0,10) + "T00:00:00Z");
  const now = Date.parse(today.slice(0,10) + "T00:00:00Z");
  if (![first,last,now].every(Number.isFinite) || last < first) return null;
  if (now < first) return 0;
  if (last === first) return 100;
  return Math.round(Math.max(0,Math.min(100,(now-first)/(last-first)*100))*10)/10;
}
