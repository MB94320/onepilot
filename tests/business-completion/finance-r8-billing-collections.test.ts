import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {financeInvoiceCollectionsHref, financeInvoiceScopeMatches, readFinanceInvoiceScope} from "../../src/lib/business/financePeriods.ts";

const page = readFileSync("src/components/finance/FinanceOperationsPage.tsx", "utf8");
const projectId = "11111111-1111-4111-8111-111111111111";
const periodId = "22222222-2222-4222-8222-222222222222";
const row = {id: periodId, projectId, periodStart: "2026-02-01", reference: "INV-1"};

test("billing builds a tenant-safe read route to the canonical collections page", () => {
  const href = financeInvoiceCollectionsHref("Asteria Industries", projectId, periodId, row.periodStart);
  assert.equal(href, '/Asteria%20Industries/finance/recouvrement?finance_view=pilotage&finance_layout=table&finance_project=' + projectId + '&finance_period=' + periodId + '&finance_year=2026');
  assert.equal(financeInvoiceCollectionsHref("Asteria Industries", projectId, periodId, "2026-02-30"), null);
  assert.equal(financeInvoiceCollectionsHref("Asteria Industries", projectId, "INV-1", row.periodStart), null);
  assert.match(page, /mode === 'billing' && selected\?\.kind === 'period' && selected\.project_id/);
  assert.match(page, /active\?\.id === organizationId && allowedModules\.includes\('finance'\)/);
  assert.match(page, /!\['collected', 'written_off'\]\.includes\(txt\(selected\.period\.collection_status\)\)/);
  assert.match(page, /collectionsCopy\.invoiceScope\.open/);

  const route = readFileSync("src/app/[orgId]/(protected)/finance/recouvrement/page.tsx", "utf8");
  assert.match(route, /mode="collections"/);
});

test("collections consumes and clears the invoice context without widening data access", () => {
  const url = new URL(financeInvoiceCollectionsHref("asteria", projectId, periodId, row.periodStart)!, "http://localhost:3000");
  const scope = readFinanceInvoiceScope(url.searchParams)!;
  assert.equal(financeInvoiceScopeMatches(scope, row), true);
  assert.equal(financeInvoiceScopeMatches(scope, {...row, id: projectId}), false);
  assert.equal(financeInvoiceScopeMatches(scope, {...row, projectId: periodId}), false);
  assert.equal(financeInvoiceScopeMatches(scope, {...row, periodStart: "2025-02-01"}), false);
  const legacyScope = readFinanceInvoiceScope(new URLSearchParams("finance_invoice=INV-1"))!;
  assert.equal(financeInvoiceScopeMatches(legacyScope, row), true);
  assert.equal(financeInvoiceScopeMatches(legacyScope, {...row, reference: "INV-10"}), false);
  for (const query of [
    "finance_invoice=INV-1&finance_invoice=INV-10",
    "finance_period=" + periodId,
    url.search.slice(1) + "&finance_year=2026",
    url.search.slice(1) + "&finance_invoice=INV-1",
  ]) assert.equal(financeInvoiceScopeMatches(readFinanceInvoiceScope(new URLSearchParams(query))!, row), false);

  assert.match(page, /finance_invoice:""/);
  assert.match(page, /readFinanceInvoiceScope\(searchParams\)/);
  assert.match(page, /setWorkspace\(\{finance_period:"",finance_invoice:"",finance_record:"",finance_origin:"",finance_report_origin:"",finance_report_project:"",finance_report_filters:"",finance_billing_period:"",finance_billing_filters:""\}\)/);
  assert.match(page, /setWorkspace\(\{finance_search:"",finance_status:"",finance_project:"",finance_invoice:"",finance_period:"",finance_year:"",finance_month:"",finance_client:"",finance_aging:"",finance_alert:"",finance_cash_check:"",finance_record:"",finance_origin:"",finance_report_origin:"",finance_report_project:"",finance_report_filters:"",finance_billing_period:"",finance_billing_filters:""\}\)/);
  assert.match(page, /row\.period\?\.invoice_reference/);
  assert.match(page, /matchesRequestedInvoice\(row\)&&\(!requestedProject\|\|row\.project_id===requestedProject\.id\)/);
});
