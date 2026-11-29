export const projectTimeCostStates = ['submitted', 'approved', 'rejected'] as const;
export type ProjectTimeCostState = (typeof projectTimeCostStates)[number];
export type ProjectTimeCostBucket = {
  state: ProjectTimeCostState;
  currency: string | null;
  amount: number | null;
  hours: number | null;
  entry_count: number;
};

export function projectTimeCostMonth(value: string) {
  return /^(?:19\d\d|[2-9]\d{3})-(?:0[1-9]|1[0-2])$/.test(value) ? value : null;
}

export function defaultProjectTimeCostMonth(year: string | null, today: string) {
  const month = today.slice(0, 7);
  return year && year !== month.slice(0, 4) ? `${year}-01` : month;
}

function measure(value: unknown): value is number | null {
  return value === null || typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isBucket(value: unknown): value is ProjectTimeCostBucket {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return projectTimeCostStates.some(state => row.state === state)
    && (row.currency === null || typeof row.currency === 'string' && /^[A-Z]{3}$/.test(row.currency))
    && measure(row.amount) && (row.currency !== null || row.amount === null) && measure(row.hours)
    && typeof row.entry_count === 'number' && Number.isSafeInteger(row.entry_count) && row.entry_count > 0;
}

export function readProjectTimeCostBuckets(value: unknown): ProjectTimeCostBucket[] {
  if (typeof value !== 'object' || value === null || !('buckets' in value) || !Array.isArray(value.buckets)) {
    throw new Error('PROJECT_TIME_COST_SOURCE_UNAVAILABLE');
  }
  const keys = new Set<string>();
  return value.buckets.map((row: unknown) => {
    if (!isBucket(row)) throw new Error('PROJECT_TIME_COST_SOURCE_UNAVAILABLE');
    const key = `${row.state}:${row.currency ?? ''}`;
    if (keys.has(key)) throw new Error('PROJECT_TIME_COST_DUPLICATE_BUCKET');
    keys.add(key);
    return {state: row.state, currency: row.currency, amount: row.amount, hours: row.hours, entry_count: row.entry_count};
  });
}

export function projectTimeCostHours(buckets: readonly ProjectTimeCostBucket[], state: ProjectTimeCostState): number | null {
  const rows = buckets.filter(row => row.state === state);
  if (!rows.length || rows.some(row => row.hours === null)) return null;
  return rows.reduce((sum, row) => sum + (row.hours ?? 0), 0);
}

export function projectTimeCostProjection(buckets: readonly ProjectTimeCostBucket[]) {
  const inScope = buckets.filter(row => row.state !== 'rejected');
  const byCurrency = new Map<string, number | null>();
  for (const {currency, amount} of inScope) {
    if (currency === null) continue;
    const previous = byCurrency.has(currency) ? byCurrency.get(currency) : 0;
    byCurrency.set(currency, previous == null || amount === null ? null : previous + amount);
  }
  return {amounts: [...byCurrency].map(([currency, amount]) => ({currency, amount})),
    incomplete: inScope.some(row => row.amount === null), lineCount: inScope.reduce((count, row) => count + row.entry_count, 0)};
}
