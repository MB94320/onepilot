import assert from "node:assert/strict";
import { test } from "node:test";
import {
  importWorkingCapitalSnapshot, parseWorkingCapitalFile, workingCapitalBalanceReview, workingCapitalFromSnapshot, workingCapitalSnapshotComparison, workingCapitalTemplate,
  WorkingCapitalImportError, WORKING_CAPITAL_FILE_LIMIT,
} from "../../src/lib/finance/workingCapitalSnapshot.ts";

const scope = {organizationId: "demo-org", legalEntityId: "demo-legal-entity", asOf: "2026-03-31", currency: "EUR"};
const row = (category: string, amountMinor: number) => ({
  category, amountMinor, treatment: "reconciled", sourceLine: `journal/${category}`,
});
const operating = [
  row("inventoryAndWorkInProgress", 700), row("tradeReceivables", 500),
  row("supplierAdvances", 100), row("otherOperatingReceivables", 40),
  row("tradePayables", 300), row("customerAdvances", 200), row("otherOperatingPayables", 40),
];
const nonOperating = [row("nonOperatingReceivables", 45), row("nonOperatingPayables", 65)];
const turnover = {amountMinor: 2400, from: "2026-01-01", to: scope.asOf, sourceLine: "journal/net-revenue"};
const snapshot = {version: 1, scope, sourceDocument: "reconciled-balance", balances: [...operating, ...nonOperating], turnover};
const cashConversion = {
  from: "2026-01-01", to: scope.asOf,
  averageInventory: {amountMinor: 1000, sourceLine: "cash/average-stock"},
  averageTradeReceivables: {amountMinor: 500, sourceLine: "cash/average-receivables"},
  averageTradePayables: {amountMinor: 300, sourceLine: "cash/average-payables"},
  costOfSales: {amountMinor: 3000, sourceLine: "cash/cost-of-sales"},
  creditSales: {amountMinor: 2250, sourceLine: "cash/credit-sales"},
  creditPurchases: {amountMinor: 2700, sourceLine: "cash/credit-purchases"},
};

test("cash conversion uses documented averages and credit flows over one cut-off period", () => {
  assert.equal(workingCapitalFromSnapshot(snapshot, scope).cashConversion, null);
  const result = workingCapitalFromSnapshot({...snapshot, cashConversion}, scope);
  assert.deepEqual(result.cashConversion, {periodDays: 90, inventoryDays: 30, receivableDays: 20, payableDays: 10, cycleDays: 40});
  const partial = workingCapitalFromSnapshot({...snapshot, cashConversion: {
    ...cashConversion, creditPurchases: {...cashConversion.creditPurchases, amountMinor: 0},
  }}, scope);
  assert.equal(partial.cashConversion?.payableDays, null);
  assert.equal(partial.cashConversion?.cycleDays, null);
});

test("cash conversion refuses duplicate evidence and mismatched reporting dates", () => {
  assert.throws(() => importWorkingCapitalSnapshot({...snapshot, cashConversion: {...cashConversion, to: "2026-03-30"}}, scope),
    /cashConversion\.period$/);
  assert.throws(() => importWorkingCapitalSnapshot({...snapshot, cashConversion: {
    ...cashConversion, creditSales: {...cashConversion.creditSales, sourceLine: turnover.sourceLine.toUpperCase()},
  }}, scope), /cashConversion\.creditSales\.sourceLine$/);
});

test("BFR at cut-off uses classified balances and turnover on the same perimeter", () => {
  const result = workingCapitalFromSnapshot(snapshot, scope);
  assert.equal(result.operatingMinor, 800);
  assert.equal(result.overallMinor, 780);
  assert.equal(result.turnoverDays, 90);
  assert.equal(result.operatingDays, 30);
  assert.deepEqual(result.missingOperating, []);
  assert.deepEqual(result.missingNonOperating, []);
});

test("customer receivables alone cannot establish BFR, and the source reference is required", () => {
  const result = workingCapitalFromSnapshot({...snapshot, balances: [operating[1]]}, scope);
  assert.equal(result.operatingMinor, null);
  assert.equal(result.overallMinor, null);
  assert.equal(result.operatingDays, null);
  assert.ok(result.missingOperating.includes("tradePayables"));
  assert.throws(() => importWorkingCapitalSnapshot({...snapshot, sourceDocument: " "}, scope), WorkingCapitalImportError);
});

test("explicit zero and documented inapplicability differ from absence", () => {
  const zeroes = operating.map(balance => ({...balance, amountMinor: 0}));
  const explained = [...zeroes.slice(1), {...zeroes[0], treatment: "not_applicable", explanation: "Service operation"}];
  const result = workingCapitalFromSnapshot({...snapshot, balances: explained}, scope);
  assert.equal(result.operatingMinor, 0);
  assert.equal(result.overallMinor, null);
  assert.equal(result.operatingDays, 0);
  assert.throws(() => importWorkingCapitalSnapshot({...snapshot, balances: [
    {...zeroes[0], treatment: "not_applicable"},
  ]}, scope), WorkingCapitalImportError);
});

test("entity, currency, dates and double-counted source identifiers are rejected", () => {
  for (const wrong of [
    {...scope, legalEntityId: "another-entity"}, {...scope, organizationId: "another-organisation"},
    {...scope, currency: "USD"}, {...scope, asOf: "2026-04-30"}, {...scope, asOf: "2026-02-31"},
  ]) {
    assert.throws(() => importWorkingCapitalSnapshot({...snapshot, scope: wrong}, scope), WorkingCapitalImportError);
  }
  assert.throws(() => importWorkingCapitalSnapshot({...snapshot, balances: [operating[0], operating[0]]}, scope), WorkingCapitalImportError);
  assert.throws(() => importWorkingCapitalSnapshot({...snapshot, balances: [
    operating[0], {...operating[1], sourceLine: operating[0].sourceLine.toUpperCase()},
  ]}, scope), WorkingCapitalImportError);
  assert.throws(() => importWorkingCapitalSnapshot({...snapshot, balances: [
    {...operating[0], amountMinor: 3.14},
  ]}, scope), WorkingCapitalImportError);
});

test("negative BFR remains a signed result and cannot be divided by zero turnover", () => {
  const source = operating.map(balance => ({
    ...balance, amountMinor: balance.category === "tradePayables" ? 1000 : 0,
  }));
  const result = workingCapitalFromSnapshot({...snapshot, balances: source, turnover: {...turnover, amountMinor: 0}}, scope);
  assert.equal(result.operatingMinor, -1000);
  assert.equal(result.operatingDays, null);
});

test("scoped balances use precise minor units and guard overflow and mismatched turnover dates", () => {
  const huge = operating.map(balance => ({
    ...balance, amountMinor: balance.category === "tradePayables" ? 0 : Number.MAX_SAFE_INTEGER,
  }));
  const result = workingCapitalFromSnapshot({...snapshot, balances: huge, turnover: null}, scope);
  assert.equal(result.operatingMinor, null);
  assert.equal(result.overflow, true);
  assert.throws(() => importWorkingCapitalSnapshot({...snapshot, turnover: {...turnover, to: "2026-03-30"}}, scope), WorkingCapitalImportError);
});

test("local JSON file is size-bounded and must match the explicit organisation-wide scope", () => {
  const orgScope = {...scope, legalEntityId: null};
  const json = JSON.stringify({...snapshot, scope: orgScope});
  assert.equal(parseWorkingCapitalFile(json, Buffer.byteLength(json), orgScope).operatingMinor, 800);
  const bom = "\uFEFF" + json;
  assert.equal(parseWorkingCapitalFile(bom, Buffer.byteLength(bom), orgScope).overallMinor, 780);
  assert.throws(() => parseWorkingCapitalFile(json, Buffer.byteLength(json), scope), /:scope$/);
  assert.throws(() => parseWorkingCapitalFile(json, WORKING_CAPITAL_FILE_LIMIT + 1, orgScope), /:file.size$/);
  assert.throws(() => parseWorkingCapitalFile("{}".repeat(WORKING_CAPITAL_FILE_LIMIT / 2), 1, orgScope), /:file.size$/);
  assert.throws(() => parseWorkingCapitalFile("éé", 2, orgScope), /:file.size$/);
  assert.throws(() => parseWorkingCapitalFile("{", 1, orgScope), /:file.json$/);
});

test("downloaded model carries the selected scope and contains no manufactured balances", () => {
  const orgScope = {...scope, legalEntityId: null};
  const text = workingCapitalTemplate(orgScope);
  const template = JSON.parse(text);
  assert.deepEqual(template.scope, orgScope);
  assert.equal(template.version, 1);
  assert.equal(new Set(template.balances.map((line: {category: string}) => line.category)).size, 9);
  assert.ok(template.balances.every((line: {amountMinor: unknown}) => line.amountMinor === null));
  assert.equal(template.turnover, null);
  assert.ok(Buffer.byteLength(text) < WORKING_CAPITAL_FILE_LIMIT);
  assert.throws(() => parseWorkingCapitalFile(text, Buffer.byteLength(text), orgScope), /:sourceDocument$/);
});

test("revisions compare documented categories at the same cut-off without merging or filling gaps", () => {
  const prior = {...snapshot, balances: [operating[0], {...operating[1], amountMinor: 0}]};
  const latest = {...snapshot, balances: [{...operating[1], amountMinor: 700, sourceLine: "ledger/revised-approved"}, operating[4]]};
  const review = workingCapitalBalanceReview(prior, scope, latest);
  assert.deepEqual(review.map(line => [line.category, line.deltaMinor]), [
    ["inventoryAndWorkInProgress", null], ["tradeReceivables", 700], ["tradePayables", null],
  ]);
  assert.equal(review[1].selected?.amountMinor, 0);
  assert.equal(review[1].comparison?.sourceLine, "ledger/revised-approved");
  assert.equal(review[2].selected, null);
  assert.equal(workingCapitalFromSnapshot(prior, scope).operatingMinor, null);
});

test("balance evidence distinguishes inapplicability and refuses another entity, date or currency", () => {
  const documented = {...snapshot, balances: [
    {...operating[0], amountMinor: 0, treatment: "not_applicable", explanation: "Service operation"},
  ]};
  const [detail] = workingCapitalBalanceReview(documented, scope);
  assert.equal(detail.selected?.treatment, "not_applicable");
  assert.equal(detail.selected?.explanation, "Service operation");
  assert.equal(detail.comparison, null);
  for (const change of [{legalEntityId: "another-entity"}, {organizationId: "other"}, {currency: "USD"}, {asOf: "2026-04-30"}]) {
    assert.throws(() => workingCapitalBalanceReview(documented, scope, {...snapshot, scope: {...scope, ...change}}), /:scope$/);
  }
});

test("working capital change compares two independent reconciled cut-offs of the same scope", () => {
  const earlierDate="2025-12-31";
  const earlier={...snapshot, scope:{...scope,asOf:earlierDate},sourceDocument:"closing-2025",
    balances:[...operating.map(balance=>balance.category==="tradeReceivables"?{...balance,amountMinor:400}:balance),...nonOperating],
    turnover:{...turnover,from:"2025-10-03",to:earlierDate}};
  const compared=workingCapitalSnapshotComparison(snapshot,earlier,scope,earlierDate);
  assert.equal(compared.earlier.sourceDocument,"closing-2025");
  assert.equal(compared.earlier.operatingMinor,700);
  assert.equal(compared.current.operatingMinor,800);
  assert.equal(compared.operatingDeltaMinor,100);
  assert.equal(compared.overallDeltaMinor,100);
  assert.ok(Math.abs((compared.operatingDaysDelta ?? 0)-3.75)<1e-8);
  const mismatch={...earlier,turnover:{...earlier.turnover,from:"2025-10-04"}};
  assert.equal(workingCapitalSnapshotComparison(snapshot,mismatch,scope,earlierDate).operatingDaysDelta,null);
  assert.equal(workingCapitalSnapshotComparison(snapshot,{...earlier,balances:operating},scope,earlierDate).overallDeltaMinor,null);
});

test("working capital change refuses future cut-offs and cross-scope statements", () => {
  const earlierDate="2025-12-31";
  for (const date of [scope.asOf,"2026-04-30","2026-02-31"]) {
    assert.throws(()=>workingCapitalSnapshotComparison(snapshot,snapshot,scope,date),/:comparison.asOf$/);
  }
  for(const delta of [{organizationId:"other-org"},{legalEntityId:null},{currency:"USD"},{asOf:"2025-11-30"}]) {
    const earlier={...snapshot,scope:{...scope,asOf:earlierDate,...delta},turnover:null};
    assert.throws(()=>workingCapitalSnapshotComparison(snapshot,earlier,scope,earlierDate),/:scope$/);
  }
});
