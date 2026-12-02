import assert from "node:assert/strict";
import test from "node:test";
import {PDFDocument} from "pdf-lib";
import {financeClosureReport} from "../../src/lib/finance/closureReport.ts";
import {financeClosureReview, type FinanceClosureSourceRow} from "../../src/lib/finance/closureReview.ts";
import {buildOnepilotPdf} from "../../src/lib/projects/onepilotPdf.ts";

const source: FinanceClosureSourceRow = {
  id: "p1", projectId: "orion", projectCode: "PRJ-2026-003", projectLabel: "ORION",
  currency: "EUR", period: {period_start: "2026-12-01", production_amount: 1800,
    invoiced_amount: 0, unbilled_revenue_amount: 1800, pca_amount: 0},
};

const other = {
  ...source, id: "outside", projectCode: "OUTSIDE-FILTER", invoiceDate: "2026-11-25",
  period: {...source.period, period_start: "2026-11-01", invoice_reference: "LEAD-NOT-EXPORTED", invoiced_amount: 4800},
};

test("closure report keeps incomplete sources and the original currencies within the filtered scope", () => {
  const review = financeClosureReview([source, {...source, id: "p2", currency: "USD",
    period: {...source.period, production_amount: null, unbilled_revenue_amount: 0}}], [other]);
  const report = financeClosureReport(review, "FR");
  assert.deepEqual(report.filters.Devise, ["EUR", "USD"]);
  assert.equal(report.filters.Période, "2026-12");
  assert.equal(report.kpis[0].value, 2);
  assert.equal(report.kpis.find(kpi => kpi.label === "Sources incomplètes")?.value, 1);
  assert.equal(report.tables[1].rows[1][3], "Indisponible");
  assert.equal(report.tables[1].rows[1][4], "0,00");
  assert.doesNotMatch(JSON.stringify(report), /OUTSIDE-FILTER|LEAD-NOT-EXPORTED/);
});

test("Golden PDF renders the management report in both languages", async () => {
  for (const language of ["FR", "EN"] as const) {
    const report = financeClosureReport(financeClosureReview([source], [other]), language);
    const bytes = await buildOnepilotPdf({...report, generatedAt: "2026-12-01T12:00:00.000Z"});
    const pdf = await PDFDocument.load(bytes);
    assert.equal(pdf.getTitle(), report.title);
    assert.equal(pdf.getAuthor(), "P6ONE SaaS");
    assert.ok(pdf.getPageCount() >= 1);
    assert.ok(pdf.getPages().every(page => page.getWidth() > page.getHeight()));
  }
});
