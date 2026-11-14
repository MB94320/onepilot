export type FinanceCollectionCurrencyCoverage = Readonly<{
  state: "empty" | "single" | "mixed" | "partial";
  currency: string | null;
  currencies: readonly string[];
  total: number;
  known: number;
  unknown: number;
}>;

export function financeCollectionCurrencyCode(value: unknown) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(normalized) ? normalized : null;
}

/**
 * Qualifies whether monetary rows can be consolidated without an FX contract.
 * A missing or invalid currency makes the whole aggregate partial; it is never
 * treated as EUR and no conversion rate is inferred.
 */
export function financeCollectionCurrencyCoverage(
  values: readonly unknown[],
): FinanceCollectionCurrencyCoverage {
  const normalized = values.map(financeCollectionCurrencyCode);
  const currencies = [...new Set(normalized.filter((value): value is string => value !== null))].sort();
  const total = normalized.length;
  const known = normalized.filter((value) => value !== null).length;
  const unknown = total - known;

  if (total === 0) return { state: "empty", currency: null, currencies, total, known, unknown };
  if (unknown > 0) return { state: "partial", currency: null, currencies, total, known, unknown };
  if (currencies.length === 1) return { state: "single", currency: currencies[0], currencies, total, known, unknown };
  return { state: "mixed", currency: null, currencies, total, known, unknown };
}
