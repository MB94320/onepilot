import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync("src/components/finance/FinanceOperationsPage.tsx", "utf8");

test("billing builds a tenant-safe read route to the canonical collections page", () => {
  assert.match(page, /new URLSearchParams\(\{finance_view:"pilotage",finance_layout:"table",finance_project:projectId,finance_invoice:invoiceReference\}\)/);
  assert.match(page, /`\/\$\{encodeURIComponent\(orgId\)\}\/finance\/recouvrement\?\$\{query\.toString\(\)\}`/);
  assert.match(page, /mode==="billing"&&selected\.kind==="period"&&selected\.project_id&&selected\.period\.invoice_reference&&active\?\.id===organizationId/);
  assert.match(page, /!\['collected','written_off'\]\.includes\(txt\(selected\.period\.collection_status\)\)/);
  assert.match(page, /Suivre dans Recouvrement/);

  const route = readFileSync("src/app/[orgId]/(protected)/finance/recouvrement/page.tsx", "utf8");
  assert.match(route, /mode="collections"/);
});

test("collections consumes and clears the invoice context without widening data access", () => {
  assert.match(page, /finance_invoice:""/);
  assert.match(page, /useState\(workspace\.finance_invoice\)/);
  assert.match(page, /if\(workspace\.finance_invoice\)setWorkspace\(\{finance_invoice:""\}\)/);
  assert.match(page, /setWorkspace\(\{finance_project:"",finance_invoice:"",finance_year:"",finance_alert:""\}\)/);
  assert.match(page, /row\.period\?\.invoice_reference/);
  assert.match(page, /!projectFilter \|\| row\.project_id === projectFilter/);
});
