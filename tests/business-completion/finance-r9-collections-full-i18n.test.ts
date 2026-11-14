import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { getFinanceCollectionsCopy } from "../../src/components/finance/financeCollectionsCopy.ts";

const page = readFileSync("src/components/finance/FinanceOperationsPage.tsx", "utf8");

test("collections help and form expose complete English contracts", () => {
  const copy = getFinanceCollectionsCopy("EN");
  assert.equal(copy.help.objective, "Track overdue receivables, disputes, payment promises and upcoming reminders.");
  assert.equal(copy.form.save, "Save");
  assert.equal(copy.form.fields.actual_cost, "Actual total cost for the period");
  assert.equal(copy.form.collectionStatus, "Collection status");
  assert.equal(copy.errors.revoked, "You no longer have permission to save this period.");
  assert.match(page, /collectionsCopy\.form\.fields\[field\.key\]/);
  assert.match(page, /Object\.entries\(localizedRegister\|\|isValuation\?collectionsCopy\.statuses:collectionLabels\)/);
  assert.match(page, /localizedRegister\?collectionsCopy\.errors\.revoked/);
});

test("collections analysis localizes series, units, missing-data states and tooltips", () => {
  const copy = getFinanceCollectionsCopy("EN");
  assert.equal(copy.analysis.chartTitle, "Invoicing, collections and receivables");
  assert.equal(copy.analysis.description.startsWith("Amounts in EUR"), true);
  assert.equal(copy.analysis.descriptionForCurrency("USD").startsWith("Amounts in USD"), true);
  assert.equal(copy.analysis.notComputable, "Chart unavailable");
  assert.match(page, /collectionsCopy\.analysis\.trendTitle/);
  assert.match(page, /collectionsCopy\.analysis\.undated\(financeSummary\.undatedPeriodCount\)/);
  assert.match(page, /projectCurrencyMeasures\?consolidatedMoney\(value\):euro\(value\)/);
  assert.match(page, /financeChartCoverage\.hasValues&&!currencyBlocksAggregation/);
});

test("collections alerts are actionable and do not reuse margin or billing advice", () => {
  const copy = getFinanceCollectionsCopy("EN");
  assert.equal(copy.alerts.title, "Collections alerts and recommendations");
  assert.match(page, /\(collectionMode \|\| isBilling\) && <HrSectionCard[^>]+title=\{isBilling\?billingCopy\.alertsTitle:collectionsCopy\.alerts\.title\}/);
  for(const alert of ['outstanding','overdue','undated','followup','promise','reconcile','closure'] as const){
    assert.ok(copy.alerts.items[alert].title,alert);
    assert.ok(copy.alerts.items[alert].recommendation,alert);
  }
  assert.match(page, /const measured=alert==='followup'\?followUpSummary\.amount:alert==='promise'\|\|alert==='closure'\?null:alert==='reconcile'\?reconciliationSummary\.amount:totals\[alert\]/);
  assert.match(page, /const observed=alert==='closure'\?collectionsCopy\.alerts\.closureObserved\(matchingRows\.length\)/);
  assert.match(page, /:alert==='promise'\?collectionsCopy\.alerts\.promiseObserved\(promiseSummary\.count,promiseSummary\.measured,promiseSummary\.unavailable,promiseSummary\.total\)/);
  assert.match(page, /alertCurrencyCoverage\.state!=='single'\?collectionsCopy\.currencyCoverage\.amountUnavailable\(matchingRows\.length\)/);
  assert.match(page, /<P6BusinessAlert key=\{alert\} title=\{item\.title\} observed=\{observed\}/);
  assert.match(page, /setWorkspace\(\{finance_view:'pilotage',finance_alert:alert\}\)/);
  assert.match(page, /!collectionMode && !isCash && !isBilling && <HrSectionCard[^>]+title=\{isValuation\?valuationCopy\.alerts\.title:"Alertes et recommandations financières"\}/);
});
