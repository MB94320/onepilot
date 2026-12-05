import { dateDay } from "../business/calendar.ts";
import { financeCollectionCurrencyCode } from "./collectionCurrencyCoverage.ts";

export type WorkingCapitalScope = Readonly<{
  organizationId: string;
  legalEntityId: string | null;
  asOf: string;
  currency: string;
}>;

// Map reconciled closing balances once. "Other" excludes the separately mapped
// balances, cash and financing. The signed result can be negative.
export const workingCapitalOperatingAssets = [
  "inventoryAndWorkInProgress", "tradeReceivables", "supplierAdvances", "otherOperatingReceivables",
] as const;
export const workingCapitalOperatingLiabilities = [
  "tradePayables", "customerAdvances", "otherOperatingPayables",
] as const;
export const workingCapitalNonOperating = ["nonOperatingReceivables", "nonOperatingPayables"] as const;

const operating = [...workingCapitalOperatingAssets, ...workingCapitalOperatingLiabilities] as const;
const categories = [...operating, ...workingCapitalNonOperating] as const;
type Category = typeof categories[number];

type SourceBalance = Readonly<{
  category: Category;
  sourceLine: string;
  amountMinor: number;
  treatment: "reconciled" | "not_applicable";
  explanation?: string;
}>;

type Turnover = Readonly<{
  amountMinor: number;
  from: string;
  to: string;
  sourceLine: string;
}>;

export const cashConversionSources = [
  "averageInventory", "averageTradeReceivables", "averageTradePayables",
  "costOfSales", "creditSales", "creditPurchases",
] as const;
type CashConversionSource = (typeof cashConversionSources)[number];
type CashConversionAmount = Readonly<{amountMinor: number; sourceLine: string}>;
type CashConversion = Readonly<{from: string; to: string} & Record<CashConversionSource, CashConversionAmount>>;

export type WorkingCapitalSnapshot = Readonly<{
  version: 1;
  scope: WorkingCapitalScope;
  sourceDocument: string;
  balances: readonly SourceBalance[];
  turnover: Turnover | null;
  cashConversion?: CashConversion;
}>;

export class WorkingCapitalImportError extends Error {
  readonly field: string;

  constructor(field: string) {
    super(`FINANCE_WORKING_CAPITAL_INVALID:${field}`);
    this.name = "WorkingCapitalImportError";
    this.field = field;
  }
}

function importObject(value: unknown, path: string, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some(key => !keys.includes(key))) throw new WorkingCapitalImportError(path);
  return value as Record<string, unknown>;
}

function importText(value: unknown, path: string, maxLength = 128): string {
  if (typeof value !== "string" || !value.trim() || value.length > maxLength || /[\u0000-\u001f]/u.test(value)) {
    throw new WorkingCapitalImportError(path);
  }
  return value.trim();
}

function importAmount(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new WorkingCapitalImportError(path);
  }
  return value;
}

function importDate(value: unknown, path: string): string {
  if (typeof value === "string") {
    try {
      dateDay(value);
      return value;
    } catch { /* dateDay rejects impossible business dates */ }
  }
  throw new WorkingCapitalImportError(path);
}

function importCashConversion(value: unknown, reportingDate: string, consumedLines: Set<string>): CashConversion | undefined {
  if (value === null || value === undefined) return undefined;
  const fields = importObject(value, "cashConversion", ["from", "to", ...cashConversionSources]);
  const from = importDate(fields.from, "cashConversion.from");
  const to = importDate(fields.to, "cashConversion.to");
  const days = dateDay(to) - dateDay(from) + 1;
  if (to !== reportingDate || days < 1 || days > 366) throw new WorkingCapitalImportError("cashConversion.period");

  const amounts = Object.fromEntries(cashConversionSources.map(key => {
    const path = `cashConversion.${key}`;
    const amount = importObject(fields[key], path, ["amountMinor", "sourceLine"]);
    const sourceLine = importText(amount.sourceLine, `${path}.sourceLine`);
    const lineKey = sourceLine.toLowerCase();
    if (consumedLines.has(lineKey)) throw new WorkingCapitalImportError(`${path}.sourceLine`);
    consumedLines.add(lineKey);
    return [key, {amountMinor: importAmount(amount.amountMinor, `${path}.amountMinor`), sourceLine}];
  })) as Record<CashConversionSource, CashConversionAmount>;
  return {from, to, ...amounts};
}

/** Parse an import supplied for a scope already resolved and authorised by the
 * caller. Source references are identifiers for reconciliation, not proof of
 * approval or permission to write an accounting record. */
export function importWorkingCapitalSnapshot(input: unknown, expected: WorkingCapitalScope): WorkingCapitalSnapshot {
  const snapshot = importObject(input, "snapshot", ["version", "scope", "sourceDocument", "balances", "turnover", "cashConversion"]);
  if (snapshot.version !== 1) throw new WorkingCapitalImportError("version");
  const importedScope = importObject(snapshot.scope, "scope", ["organizationId", "legalEntityId", "asOf", "currency"]);
  const scope = {
    organizationId: importText(importedScope.organizationId, "scope.organizationId"),
    legalEntityId: importedScope.legalEntityId === null ? null : importText(importedScope.legalEntityId, "scope.legalEntityId"),
    asOf: importDate(importedScope.asOf, "scope.asOf"),
    currency: financeCollectionCurrencyCode(importedScope.currency),
  };
  if (!scope.currency || scope.currency !== expected.currency || scope.asOf !== expected.asOf ||
      scope.organizationId !== expected.organizationId || scope.legalEntityId !== expected.legalEntityId) {
    throw new WorkingCapitalImportError("scope");
  }

  const sourceDocument = importText(snapshot.sourceDocument, "sourceDocument");
  if (!Array.isArray(snapshot.balances) || snapshot.balances.length > categories.length) {
    throw new WorkingCapitalImportError("balances");
  }
  const consumedCategories = new Set<Category>();
  const consumedLines = new Set<string>();
  const balances = snapshot.balances.map((value, index): SourceBalance => {
    const path = `balances[${index}]`;
    const item = importObject(value, path, ["category", "sourceLine", "amountMinor", "treatment", "explanation"]);
    const category = categories.find(candidate => candidate === item.category);
    if (!category || consumedCategories.has(category)) throw new WorkingCapitalImportError(`${path}.category`);
    const sourceLine = importText(item.sourceLine, `${path}.sourceLine`);
    if (consumedLines.has(sourceLine.toLowerCase())) throw new WorkingCapitalImportError(`${path}.sourceLine`);
    const amountMinor = importAmount(item.amountMinor, `${path}.amountMinor`);
    const treatment = item.treatment;
    if (treatment !== "reconciled" && treatment !== "not_applicable") {
      throw new WorkingCapitalImportError(`${path}.treatment`);
    }
    const explanation = item.explanation === undefined ? undefined : importText(item.explanation, `${path}.explanation`, 500);
    if (treatment === "not_applicable" && (amountMinor !== 0 || !explanation)) {
      throw new WorkingCapitalImportError(`${path}.explanation`);
    }
    consumedCategories.add(category);
    consumedLines.add(sourceLine.toLowerCase());
    return {category, sourceLine, amountMinor, treatment, ...(explanation === undefined ? {} : {explanation})};
  });

  let turnover: Turnover | null = null;
  if (snapshot.turnover !== null && snapshot.turnover !== undefined) {
    const item = importObject(snapshot.turnover, "turnover", ["amountMinor", "from", "to", "sourceLine"]);
    const from = importDate(item.from, "turnover.from");
    const to = importDate(item.to, "turnover.to");
    const coverageDays = dateDay(to) - dateDay(from) + 1;
    if (to !== scope.asOf || coverageDays < 1 || coverageDays > 366) throw new WorkingCapitalImportError("turnover.period");
    const sourceLine = importText(item.sourceLine, "turnover.sourceLine");
    if (consumedLines.has(sourceLine.toLowerCase())) throw new WorkingCapitalImportError("turnover.sourceLine");
    consumedLines.add(sourceLine.toLowerCase());
    turnover = {amountMinor: importAmount(item.amountMinor, "turnover.amountMinor"), from, to, sourceLine};
  }
  const cashConversion = importCashConversion(snapshot.cashConversion, scope.asOf, consumedLines);
  return {version: 1, scope: {...scope, currency: scope.currency}, sourceDocument, balances, turnover,
    ...(cashConversion ? {cashConversion} : {})};
}

function measureCashConversion(source: CashConversion) {
  const periodDays = dateDay(source.to) - dateDay(source.from) + 1;
  const days = (balance: CashConversionAmount, flow: CashConversionAmount) =>
    flow.amountMinor > 0 ? balance.amountMinor / flow.amountMinor * periodDays : null;
  const inventoryDays = days(source.averageInventory, source.costOfSales);
  const receivableDays = days(source.averageTradeReceivables, source.creditSales);
  const payableDays = days(source.averageTradePayables, source.creditPurchases);
  return {
    periodDays, inventoryDays, receivableDays, payableDays,
    cycleDays: inventoryDays !== null && receivableDays !== null && payableDays !== null
      ? inventoryDays + receivableDays - payableDays : null,
  };
}

function signedBalance(ledger: ReadonlyMap<Category, number>, additions: readonly Category[], deductions: readonly Category[]) {
  return additions.reduce((sum, category) => sum + BigInt(ledger.get(category) ?? 0), BigInt(0)) -
    deductions.reduce((sum, category) => sum + BigInt(ledger.get(category) ?? 0), BigInt(0));
}

function safeMinor(value: bigint) {
  const amount = Number(value);
  return Number.isSafeInteger(amount) ? amount : null;
}

/** Calculate the BFR at the selected cut-off, never from an ageing balance or
 * indicative PCA/FAE alone. Missing balance categories remain unavailable. */
export function workingCapitalFromSnapshot(input: unknown, expected: WorkingCapitalScope) {
  const snapshot = importWorkingCapitalSnapshot(input, expected);
  const ledger = new Map(snapshot.balances.map(balance => [balance.category, balance.amountMinor]));
  const missingOperating = operating.filter(category => !ledger.has(category));
  const missingNonOperating = workingCapitalNonOperating.filter(category => !ledger.has(category));

  const operatingAmount = missingOperating.length === 0
    ? signedBalance(ledger, workingCapitalOperatingAssets, workingCapitalOperatingLiabilities) : null;
  const totalAmount = operatingAmount !== null && missingNonOperating.length === 0
    ? operatingAmount + signedBalance(ledger, ["nonOperatingReceivables"], ["nonOperatingPayables"]) : null;
  const operatingMinor = operatingAmount === null ? null : safeMinor(operatingAmount);
  const overallMinor = totalAmount === null ? null : safeMinor(totalAmount);
  const turnover = snapshot.turnover;
  const turnoverDays = turnover ? dateDay(turnover.to) - dateDay(turnover.from) + 1 : null;
  const operatingDays = operatingMinor !== null && turnover && turnover.amountMinor > 0 && turnoverDays !== null
    ? operatingMinor / turnover.amountMinor * turnoverDays : null;

  return {
    scope: snapshot.scope, sourceDocument: snapshot.sourceDocument,
    operatingMinor, overallMinor, operatingDays, turnoverDays,
    cashConversion: snapshot.cashConversion ? measureCashConversion(snapshot.cashConversion) : null,
    missingOperating, missingNonOperating,
    overflow: (operatingAmount !== null && operatingMinor === null) || (totalAmount !== null && overallMinor === null),
  };
}


/** Review the mapped evidence for one date and currency. Comparing revisions
 * never combines them or treats an absent category as a zero balance. */
export function workingCapitalBalanceReview(input: unknown, expected: WorkingCapitalScope, latestInput?: unknown) {
  const snapshot = importWorkingCapitalSnapshot(input, expected);
  const latest = latestInput === undefined ? null : importWorkingCapitalSnapshot(latestInput, expected);
  const selectedBalances = new Map(snapshot.balances.map(balance => [balance.category, balance]));
  const latestBalances = new Map(latest?.balances.map(balance => [balance.category, balance]));
  return categories.flatMap(category => {
    const selected = selectedBalances.get(category) ?? null;
    const comparison = latestBalances.get(category) ?? null;
    if (!selected && !comparison) return [];
    return [{
      category, selected, comparison,
      deltaMinor: selected && comparison ? comparison.amountMinor - selected.amountMinor : null,
    }];
  });
}

/** Compare balances at two cut-offs. The snapshots remain independent; missing
 * balances or an unmatched turnover horizon never produce a variation. */
export function workingCapitalSnapshotComparison(
  currentInput: unknown,
  earlierInput: unknown,
  scope: WorkingCapitalScope,
  earlierDate: string,
) {
  importDate(earlierDate, "comparison.asOf");
  if (dateDay(earlierDate) >= dateDay(scope.asOf)) throw new WorkingCapitalImportError("comparison.asOf");
  const current = workingCapitalFromSnapshot(currentInput, scope);
  const earlier = workingCapitalFromSnapshot(earlierInput, {...scope, asOf: earlierDate});
  const amountDelta = (currentMinor: number | null, earlierMinor: number | null) =>
    currentMinor === null || earlierMinor === null ? null : safeMinor(BigInt(currentMinor) - BigInt(earlierMinor));
  return {
    earlier,
    current,
    operatingDeltaMinor: amountDelta(current.operatingMinor, earlier.operatingMinor),
    overallDeltaMinor: amountDelta(current.overallMinor, earlier.overallMinor),
    operatingDaysDelta: current.operatingDays !== null && earlier.operatingDays !== null && current.turnoverDays === earlier.turnoverDays
      ? current.operatingDays - earlier.operatingDays : null,
  };
}

export const WORKING_CAPITAL_FILE_LIMIT = 32 * 1024;

export function readWorkingCapitalSnapshotFile(content: string, byteLength: number, expected: WorkingCapitalScope) {
  if (!Number.isSafeInteger(byteLength) || byteLength <= 0 || byteLength > WORKING_CAPITAL_FILE_LIMIT ||
      content.length === 0 || content.length > byteLength || new TextEncoder().encode(content).byteLength > byteLength) throw new WorkingCapitalImportError("file.size");
  let value: unknown;
  try {
    value = JSON.parse(content.replace(/^\uFEFF/u, ""));
  } catch {
    throw new WorkingCapitalImportError("file.json");
  }
  return importWorkingCapitalSnapshot(value, expected);
}

export function parseWorkingCapitalFile(content: string, byteLength: number, expected: WorkingCapitalScope) {
  return workingCapitalFromSnapshot(readWorkingCapitalSnapshotFile(content, byteLength, expected), expected);
}

export function workingCapitalTemplate(scope: WorkingCapitalScope) {
  return JSON.stringify({
    version: 1,
    scope,
    sourceDocument: "",
    balances: categories.map(category => ({category, sourceLine: "", amountMinor: null, treatment: "reconciled"})),
    turnover: null,
    cashConversion: null,
  }, null, 2);
}
