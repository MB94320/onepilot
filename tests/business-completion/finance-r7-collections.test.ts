import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync("src/components/finance/FinanceOperationsPage.tsx", "utf8");

test("collections search covers the canonical recovery fields", () => {
  for (const field of [
    "row.displayStatus",
    "row.period?.invoice_reference",
    "row.period?.collection_owner_name",
    "row.period?.next_reminder_date",
    "row.period?.dispute_reason",
    "row.period?.comment",
  ]) assert.match(page, new RegExp(field.replace(/[?.]/g, match => `\\${match}`)));
  assert.match(page, /searchText\.includes\(search\.toLocaleLowerCase\("fr"\)\)/);
});

test("collections has a dedicated read-only operational register", () => {
  const collections = page.match(/mode === "collections" \? \[[\s\S]*?\] : mode === "billing" \? \[/)?.[0] ?? "";
  assert.match(collections, /label: collectionsCopy\.columns\.outstanding/);
  assert.match(collections, /label: collectionsCopy\.columns\.due/);
  assert.match(collections, /label: collectionsCopy\.columns\.status/);
  assert.match(collections, /label: collectionsCopy\.columns\.owner/);
  assert.match(collections, /label: collectionsCopy\.columns\.reminder/);
  assert.match(collections, /collection_owner_name/);
  assert.match(collections, /next_reminder_date/);
  assert.doesNotMatch(collections, /forecast_invoice_amount/);
});
