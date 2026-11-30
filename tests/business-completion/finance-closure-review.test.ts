import assert from "node:assert/strict";
import test from "node:test";
import {financeClosureReview, type FinanceClosureSourceRow} from "../../src/lib/finance/closureReview.ts";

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
  assert.equal(review[1].status, "indicative");
  assert.equal(review[1].fae, 0);
});
