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
  assert.match(page, /collectionMode\?collectionsCopy\.page:isBilling\?billingCopy\.page:isValuation\?valuationCopy\.page:(?:expensesOnly\?expenseCopy\.page:)?basePage/);
  assert.match(page, /collectionsCopy\.actions\.returnProject/);
  assert.match(page, /collectionsCopy\.filters\.allProjects/);
  assert.match(page, /collectionsCopy\.workspace\.label/);
  assert.match(page, /collectionsCopy\.register\.title/);
  assert.match(page, /collectionsCopy\.kpis\.overdue/);
  assert.match(page, /label: collectionsCopy\.columns\.reminder/);
  assert.match(page, /financeReceivableStatus\(receivable,row\.collection_status,asOf\)/);
  assert.match(page, /labels=\{registerActionLabels\}/);
});

test("billing and collections export the same localized due date status rendered in their registers and drawers",()=>{
 const fr=getFinanceCollectionsCopy("FR"),en=getFinanceCollectionsCopy("EN");
 assert.equal(fr.dueState.undated,"Échéance manquante");
 assert.equal(en.dueState.undated,"Missing due date");
 assert.equal(en.dueState.due_today,"Due today");
 assert.equal([...page.matchAll(/key: "dueState", label: collectionsCopy\.dueState\.column/g)].length,2);
 assert.match(page,/const exportColumns: ExportColumn<RegisterRow>\[\] = columns\.map\(\(column\) => \(\{ key: column\.key, label: column\.label, value: column\.value \}\)\)/);
 assert.match(page,/<P6DataTable<RegisterRow>[\s\S]*?rows=\{visible\}[\s\S]*?columns:exportColumns/);
 assert.match(page,/<P6Drawer title=\{selected\.displayName\}[\s\S]*?column\.value\(selected\)/);
});

test("collections uses locale-aware currency, month and date and binds its remaining surfaces", () => {
  assert.match(page, /formatP6Currency\(p6MeasuredNumber\(value\),\{locale:collectionsLocale/);
  assert.match(page, /formatP6Month\(txt\(value\),\{locale:collectionsLocale/);
  assert.match(page, /formatP6Date\(txt\(value\),\{locale:collectionsLocale/);
  assert.match(page, /collectionMode\?\(financeForm\.id\?collectionsCopy\.form\.editTitle:collectionsCopy\.form\.createTitle\)/);
  assert.match(page, /collectionMode\?collectionsCopy\.help:isBilling\?billingCopy\.help:isValuation\?valuationCopy\.help:(?:expensesOnly\?expenseCopy\.help:)?financeHelp\(mode\)/);
});
