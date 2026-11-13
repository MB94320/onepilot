import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readFinanceProjectScope } from "../../src/lib/business/financePeriods.ts";
import { legacyFinanceRedirect } from "../../src/lib/business/legacyFinanceRedirect.ts";

const sections = ["facturation", "marges", "notes-de-frais", "recouvrement", "tresorerie"] as const;

test("all five legacy pages keep the tenant and documented presentation parameters", async () => {
  for (const section of sections) {
    const route = readFileSync(`src/app/[orgId]/(protected)/documents/${section}/route.ts`, "utf8");
    assert.ok(route.includes(`export const GET = legacyFinanceRedirect("${section}")`));
    const response = await legacyFinanceRedirect(section)(
      new Request("http://localhost/legacy?finance_view=alerts&finance_layout=cards&next=https%3A%2F%2Fexample.invalid"),
      { params: Promise.resolve({ orgId: "test/tenant" }) },
    );
    assert.equal(response.status, 307);
    assert.equal(response.headers.get("Location"), `/test%2Ftenant/finance/${section}?finance_view=alerts&finance_layout=cards`);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  }
});

test("collection links preserve the invoice and cannot silently widen an invalid project scope", async () => {
  const project = "00000000-0000-4000-8000-000000000001";
  for (const scope of [project, "invalid", [project, project]]) {
    const search = new URLSearchParams({ finance_invoice: "INV 1/2", finance_view: "invalid" });
    for (const id of [scope].flat()) search.append("finance_project", id);
    const response = await legacyFinanceRedirect("recouvrement")(
      new Request(`http://localhost/legacy?${search}`),
      { params: Promise.resolve({ orgId: "asteria-industries" }) },
    );
    const target = response.headers.get("Location");
    assert.ok(target);
    const url = new URL(target, "http://localhost");
    assert.equal(url.pathname, "/asteria-industries/finance/recouvrement");
    assert.equal(url.searchParams.get("finance_invoice"), "INV 1/2");
    assert.equal(url.searchParams.has("finance_view"), false);
    assert.deepEqual(readFinanceProjectScope(url.searchParams), { id: scope === project ? project : null });
  }
});
