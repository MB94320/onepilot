import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { getFinanceCollectionsCopy } from "../../src/components/finance/financeCollectionsCopy.ts";
import {
  financeCollectionCurrencyCode,
  financeCollectionCurrencyCoverage,
} from "../../src/lib/finance/collectionCurrencyCoverage.ts";

const page = readFileSync("src/components/finance/FinanceOperationsPage.tsx", "utf8");

test("currency coverage permits only one fully attested ISO currency", () => {
  assert.equal(financeCollectionCurrencyCode(" usd "), "USD");
  assert.equal(financeCollectionCurrencyCode("EURO"), null);
  assert.deepEqual(financeCollectionCurrencyCoverage([]), {
    state: "empty", currency: null, currencies: [], total: 0, known: 0, unknown: 0,
  });
  assert.deepEqual(financeCollectionCurrencyCoverage(["usd", "USD"]), {
    state: "single", currency: "USD", currencies: ["USD"], total: 2, known: 2, unknown: 0,
  });
  assert.deepEqual(financeCollectionCurrencyCoverage(["EUR", "USD", "EUR"]), {
    state: "mixed", currency: null, currencies: ["EUR", "USD"], total: 3, known: 3, unknown: 0,
  });
  assert.deepEqual(financeCollectionCurrencyCoverage(["EUR", null, "invalid"]), {
    state: "partial", currency: null, currencies: ["EUR"], total: 3, known: 1, unknown: 2,
  });
});

test("Finance rows keep their project currency and aggregates fail closed", () => {
  assert.match(page, /currency:financeCollectionCurrencyCode\(project\?\.currency\)/);
  assert.match(page, /currency:financeCollectionCurrencyCode\(projectMap\.get\(row\.project_id \?\? ""\)\?\.currency\)/);
  assert.match(page, /const currencyCoverage=financeCollectionCurrencyCoverage\(visible\.flatMap\(row=>row\.kind==='period'\?\[row\.currency\]:\[\]\)\)/);
  assert.match(page, /const consolidatedCurrency=currencyCoverage\.state==='single'\?currencyCoverage\.currency:null/);
  assert.match(page, /value:consolidatedMoney\(totals\.outstanding\)/);
  assert.match(page, /financeChartCoverage\.hasValues&&!currencyBlocksAggregation/);
  assert.match(page, /collectionMoney\(row\.period\?\.outstanding,row\.currency\)/);
  assert.match(page, /collectionMoney\(selectedReconciliation\.amount,selected\.currency\)/);
  assert.match(page, /const projectCurrencyMeasures=localizedRegister\|\|isValuation/);
  assert.match(page, /const chartExportSeries=chartSeries\.map\(series=>\(\{\.\.\.series,label:projectCurrencyMeasures&&consolidatedCurrency\?`\$\{series\.label\} \(\$\{consolidatedCurrency\}\)`/);
  assert.match(page, /series:chartExportSeries/);
  assert.match(page, /series:trendExportSeries/);
  assert.doesNotMatch(page, /collectionMoney\([^,()]+\)/);
  assert.match(page, /const expenseMoney=/);
});

test("collection alerts retain counts and actions without inventing a converted total", () => {
  assert.match(page, /const matchingRows=scopedRows\.filter\(row=>matchesCollectionAlert\(row,alert\)\)/);
  assert.match(page, /financeCollectionCurrencyCoverage\(matchingRows\.map\(row=>row\.currency\)\)/);
  assert.match(page, /alertCurrencyCoverage\.state!=='single'\?collectionsCopy\.currencyCoverage\.amountUnavailable\(matchingRows\.length\)/);
  assert.match(page, /source=\{alert==='closure'\?[\s\S]*?:alert==='promise'\?[\s\S]*?alertCurrencySource/);
  assert.match(page, /action=\{hasRows&&<P6Button/);

  const fr = getFinanceCollectionsCopy("FR");
  const en = getFinanceCollectionsCopy("EN");
  assert.match(fr.currencyCoverage.mixed(["EUR", "USD"]), /aucun total multidevise/);
  assert.match(en.currencyCoverage.mixed(["EUR", "USD"]), /no multi-currency total/);
  assert.match(fr.currencyCoverage.amountUnavailable(2), /2 ligne\(s\)/);
  assert.match(en.currencyCoverage.amountUnavailable(2), /2 row\(s\)/);
  assert.equal(fr.analysis.descriptionForCurrency("USD").includes("USD"), true);
  assert.equal(en.analysis.descriptionForCurrency("USD").includes("USD"), true);
});
