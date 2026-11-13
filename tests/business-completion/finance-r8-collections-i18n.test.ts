import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { getFinanceCollectionsCopy } from "../../src/components/finance/financeCollectionsCopy.ts";

const page = readFileSync("src/components/finance/FinanceOperationsPage.tsx", "utf8");

test("collections dictionary covers the active Golden register in FR and EN", () => {
  const fr = getFinanceCollectionsCopy("FR");
  const en = getFinanceCollectionsCopy("EN");
  assert.equal(fr.page.title, "Recouvrement");
  assert.equal(en.page.title, "Collections");
  assert.equal(en.actions.returnProject, "Back to project");
  assert.equal(en.register.title, "Collections — operational detail");
  assert.equal(en.columns.reminder, "Next reminder");
  assert.equal(en.kpis.overdue, "Overdue receivables");
  assert.equal(en.statuses.promise_received, "Promise received");
  assert.equal(en.states.projectUnavailable, "Project unavailable");
});

test("collections binds locale to header, actions, filters, KPI, register and drawer columns", () => {
  assert.match(page, /useP6SelectorLanguage\(\)/);
  assert.match(page, /collectionMode\?collectionsCopy\.page:basePage/);
  assert.match(page, /collectionsCopy\.actions\.returnProject/);
  assert.match(page, /collectionsCopy\.filters\.allProjects/);
  assert.match(page, /collectionsCopy\.workspace\.label/);
  assert.match(page, /collectionsCopy\.register\.title/);
  assert.match(page, /collectionsCopy\.kpis\.overdue/);
  assert.match(page, /label: collectionsCopy\.columns\.reminder/);
  assert.match(page, /collectionStatusLabels\[row\.collection_status\]/);
  assert.match(page, /labels=\{registerActionLabels\}/);
});

test("collections uses locale-aware currency, month and date and binds its remaining surfaces", () => {
  assert.match(page, /formatP6Currency\(p6MeasuredNumber\(value\),\{locale:collectionsLocale/);
  assert.match(page, /formatP6Month\(txt\(value\),\{locale:collectionsLocale/);
  assert.match(page, /formatP6Date\(txt\(value\),\{locale:collectionsLocale/);
  assert.match(page, /collectionMode\?\(financeForm\.id\?collectionsCopy\.form\.editTitle:collectionsCopy\.form\.createTitle\)/);
  assert.match(page, /collectionMode\?collectionsCopy\.help:financeHelp\(mode\)/);
});
