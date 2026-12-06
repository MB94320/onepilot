import assert from "node:assert/strict";
import test from "node:test";
import {financeClosurePeriodCoverage, financeClosureReview, financeExpectedReceipts, financeExpectedReceiptSchedule, financeReceiptDelayScenario, type FinanceClosureSourceRow} from "../../src/lib/finance/closureReview.ts";

const december: FinanceClosureSourceRow = {
  id: "december", projectId: "orion", projectCode: "PRJ-2026-003", projectLabel: "ORION",
  currency: "EUR", period: {period_start: "2026-12-01", production_amount: 1800,
    invoiced_amount: 0, unbilled_revenue_amount: 1800, pca_amount: 0},
};

const november: FinanceClosureSourceRow = {
  ...december, id: "november", invoiceDate: "2026-11-25",
  period: {period_start: "2026-11-01", production_amount: 0, invoice_reference: "ORION-DEMO",
    invoiced_amount: 4800, unbilled_revenue_amount: 0, pca_amount: 4800},
};

test("cross-month invoice candidates never validate cut-off or reduce indicative FAE", () => {
  const [review] = financeClosureReview([december], [november, december,
    {...november, id: "cross-project", projectId: "other"},
    {...november, id: "cross-currency", currency: "USD"},
    {...november, id: "same-month", invoiceDate: "2026-12-01"},
    {...november, id: "unposted", period: {...november.period, invoice_reference: "UNPOSTED", invoiced_amount: 0}},
    {...november, id: "invalid-date", invoiceDate: "2026-11-31",
      period: {...november.period, invoice_reference: "INVALID"}},
  ]);
  assert.equal(review.status, "review");
  assert.equal(review.fae, 1800);
  assert.deepEqual(review.candidates, [{rowId: "november", reference: "ORION-DEMO", date: "2026-11-25", amount: 4800}]);
});

test("absent sources remain unavailable and explicit zero stays indicative", () => {
  const review = financeClosureReview([{
    ...december, id: "missing", currency: null,
    period: {...december.period, production_amount: null},
  }, {
    ...december, id: "balanced",
    period: {...december.period, invoiced_amount: 1800, unbilled_revenue_amount: 0},
  }], []);
  assert.equal(review[0].status, "missing");
  assert.equal(review[0].production, null);
  assert.deepEqual(review[0].missingSources, ["currency", "production"]);
  assert.equal(review[1].status, "indicative");
  assert.equal(review[1].fae, 0);
});

test("monthly and annual review counts the filtered source rows without creating missing months", () => {
  const coverage = financeClosurePeriodCoverage(financeClosureReview([
    december,
    {...november, id: "incomplete", period: {...november.period, invoiced_amount: null}},
    {...december, id: "without-gap", period: {...december.period, unbilled_revenue_amount: 0}},
    {...december, id: "prior", period: {...december.period, period_start: "2025-11-01"}},
    {...december, id: "undated", period: {...december.period, period_start: "2026-02-31"}},
  ], [november, december]));
  assert.equal(coverage.undated, 1);
  assert.deepEqual(coverage.entries.map(({period, total, missing, review, indicative}) => [period, total, missing, review, indicative]), [
    ["2026", 3, 1, 1, 1], ["2026-12", 2, 0, 1, 1], ["2026-11", 1, 1, 0, 0], ["2025", 1, 0, 1, 0], ["2025-11", 1, 0, 1, 0],
  ]);
});

const cashSource: FinanceClosureSourceRow = {
  id: "p1", projectId: "project-one", projectCode: "PRJ-1", projectLabel: "Project 1", currency: "EUR", invoiceDate: "2026-11-08",
  period: {
    period_start: "2026-11-01", invoice_reference: "FAC-01", invoiced_amount: 400, collected_amount: 100,
    outstanding_amount: 300, invoice_due_date: "2026-12-10", forecast_collection_date: "2026-12-15",
  },
};

test("expected receipts use reconciled open amount and keep due date distinct from the forecast", () => {
  const projection = financeExpectedReceipts([
    cashSource,
    {...cashSource, id: "p2", currency: "USD", period: {...cashSource.period, invoice_reference: "FAC-02",
      forecast_collection_date: "2026-12-09", collected_amount: 360, outstanding_amount: 40}},
    {...cashSource, id: "p3", period: {...cashSource.period, invoice_reference: "FAC-03", forecast_collection_date: null}},
    {...cashSource, id: "p4", period: {...cashSource.period, invoice_reference: "FAC-04",
      collected_amount: 400, outstanding_amount: 0}},
  ]);
  assert.deepEqual(projection.scheduled.map(({reference, amount, currency, dueDate, expectedDate}) =>
    [reference, amount, currency, dueDate, expectedDate]), [
    ["FAC-02", 40, "USD", "2026-12-10", "2026-12-09"],
    ["FAC-01", 300, "EUR", "2026-12-10", "2026-12-15"],
  ]);
  assert.equal(projection.unscheduled, 1);
  assert.deepEqual(projection.dueWithoutForecast.map(({reference, dueDate, expectedDate}) => [reference, dueDate, expectedDate]),
    [["FAC-03", "2026-12-10", null]]);
  assert.equal(projection.unavailable, 0);
});

test("incomplete or duplicated invoice evidence cannot establish a collection forecast", () => {
  const projection = financeExpectedReceipts([
    cashSource,
    {...cashSource, id: "p2", period: {...cashSource.period, invoice_reference: " fac-01 "}},
    {...cashSource, id: "p3", period: {...cashSource.period, invoice_reference: "FAC-03", outstanding_amount: 320}},
    {...cashSource, id: "p4", invoiceDate: null, period: {...cashSource.period, invoice_reference: "FAC-04"}},
    {...cashSource, id: "p5", period: {...cashSource.period, invoice_reference: "FAC-05", forecast_collection_date: "2026-10-15"}},
    {...cashSource, id: "p6", period: {...cashSource.period, invoice_reference: "FAC-06", collection_status: "written_off",
      dispute_reason: "Written-off customer balance", forecast_collection_date: "2026-12-20"}},
  ]);
  assert.deepEqual(projection, {scheduled: [], unavailable: 5, unscheduled: 0, dueWithoutForecast: []});
});

test("cash forecast flags a duplicate reference outside the selected period", () => {
  const priorPeriod = {
    ...cashSource, id: "p0", period: {...cashSource.period, period_start: "2026-10-01", invoice_reference: " fac-01 "},
  };
  assert.deepEqual(financeExpectedReceipts([cashSource], [priorPeriod, cashSource]), {
    scheduled: [], unavailable: 1, unscheduled: 0, dueWithoutForecast: [],
  });
});

test("cash schedule groups recorded forecast months and currencies without moving overdue expectations", () => {
  const projection = financeExpectedReceipts([
    cashSource,
    {...cashSource, id: "p2", currency: "USD", period: {...cashSource.period, invoice_reference: "FAC-02",
      forecast_collection_date: "2026-12-09", collected_amount: 360, outstanding_amount: 40}},
    {...cashSource, id: "p3", period: {...cashSource.period, invoice_reference: "FAC-03",
      forecast_collection_date: "2027-01-03", invoice_due_date: "2026-12-11"}},
    {...cashSource, id: "p4", period: {...cashSource.period, invoice_reference: "FAC-04",
      forecast_collection_date: "2026-12-18", invoiced_amount: 10.37, collected_amount: 0.27, outstanding_amount: 10.10}},
    {...cashSource, id: "p5", period: {...cashSource.period, invoice_reference: "FAC-05", forecast_collection_date: null}},
  ]);
  assert.equal(projection.unscheduled, 1);
  assert.deepEqual(financeExpectedReceiptSchedule(projection.scheduled,"2026-12-18"),[
    {id:"2026-12:EUR",month:"2026-12",currency:"EUR",count:2,reviewCount:1,amount:310.1},
    {id:"2026-12:USD",month:"2026-12",currency:"USD",count:1,reviewCount:1,amount:40},
    {id:"2027-01:EUR",month:"2027-01",currency:"EUR",count:1,reviewCount:0,amount:300},
  ]);
});

test("delay scenarios retain amounts and currencies while shifting only projections", () => {
  const [baseline] = financeExpectedReceipts([cashSource]).scheduled;
  const rows = [
    {...baseline, expectedDate: "2026-12-29"},
    {...baseline, id: "p2", currency: "USD", amount: 40, expectedDate: "2026-12-29"},
  ];
  assert.deepEqual(financeReceiptDelayScenario(rows, 0), financeExpectedReceiptSchedule(rows));
  assert.deepEqual(financeReceiptDelayScenario(rows, 15, "2027-01-10"), [
    {id:"2027-01:EUR",month:"2027-01",currency:"EUR",count:1,reviewCount:0,amount:300},
    {id:"2027-01:USD",month:"2027-01",currency:"USD",count:1,reviewCount:0,amount:40},
  ]);
  assert.equal(rows[0].expectedDate, "2026-12-29");
  assert.equal(financeReceiptDelayScenario([{...baseline, expectedDate: "9999-12-31"}], 30), null);
});

test("cash schedule leaves counts or totals unavailable when the date or sum cannot be justified", () => {
  const [sample] = financeExpectedReceipts([cashSource]).scheduled;
  const amount=Number.MAX_SAFE_INTEGER / 100;
  const [large] = financeExpectedReceiptSchedule([
    {...sample,amount}, {...sample,id:"overflow",amount},
  ],"2026-02-31");
  assert.equal(large.amount,null);
  assert.equal(large.reviewCount,null);
  assert.equal(large.count,2);
  assert.deepEqual(financeExpectedReceiptSchedule([], "2026-12-18"), []);
});
