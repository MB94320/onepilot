import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { getCommercialForecastCopy } from "../../src/components/commerce/commercialForecastCopy.ts";
import { commercialForecast, type ForecastOpportunity } from "../../src/lib/business/commercialForecast.ts";
import { p6CommerceAnalysisStage } from "../../src/lib/p6-ui/commerceAnalysisCopy.ts";
import { getP6CommerceCockpitCopy } from "../../src/lib/p6-ui/commerceCockpitCopy.ts";

const opportunity = (id: string, fields: Partial<ForecastOpportunity> = {}): ForecastOpportunity => ({
  id,
  code: id,
  title: id,
  stage: "proposal",
  status: "ACTIVE",
  third_party_id: null,
  estimated_revenue: null,
  probability_percent: null,
  target_date: "2026-11-15",
  created_at: "2026-09-15",
  ...fields,
});

test("forecasts retain measured zeroes and leave unknown amounts unknown", () => {
  const missing = commercialForecast([opportunity("missing")], []);
  assert.equal(missing.pipeline, null);
  assert.equal(missing.weighted, null);
  assert.deepEqual(missing.forecast, [{ month: "2026-11", gross: null, weighted: null }]);
  assert.equal(missing.hasMissingAmounts, true);

  const observed = commercialForecast([
    opportunity("zero", { estimated_revenue: "0", probability_percent: 0 }),
    opportunity("missing-probability", { estimated_revenue: 125 }),
    opportunity("missing-amount", { probability_percent: 25, target_date: "2026-12-15" }),
  ], []);
  assert.equal(observed.pipeline, 125);
  assert.equal(observed.weighted, 0);
  assert.deepEqual(observed.rows.map(({ amount, weighted }) => [amount, weighted]), [[0, 0], [125, null], [null, null]]);
  assert.deepEqual(observed.forecast, [
    { month: "2026-11", gross: 125, weighted: 0 },
    { month: "2026-12", gross: null, weighted: null },
  ]);
  assert.equal(observed.metrics.alerts.missingProbability, 1);
  assert.equal(observed.metrics.alerts.missingRevenue, 1);
});

test("sales forecast totals use only open EUR opportunities and omit undated values from monthly buckets", () => {
  const included = { estimated_revenue: 500, probability_percent: 40 };
  const result = commercialForecast([
    opportunity("dated", included),
    opportunity("undated", { ...included, target_date: null }),
    opportunity("non-EUR", { ...included, currency: "USD" }),
    opportunity("closed", { ...included, commercial_outcome: "won" }),
    opportunity("historical-close", { ...included, stage: "perdu" }),
    opportunity("archived", { ...included, status: "ARCHIVED" }),
  ], []);
  assert.deepEqual(result.rows.map(({ id }) => id), ["dated", "undated"]);
  assert.equal(result.pipeline, 1000);
  assert.equal(result.weighted, 400);
  assert.deepEqual(result.forecast, [{ month: "2026-11", gross: 500, weighted: 200 }]);
  assert.equal(result.metrics.alerts.missingDate, 1);
  assert.equal(result.hasMissingAmounts, false);
});

test("forecast includes bilingual source, measurement, help and authorization states", () => {
  const fr = getCommercialForecastCopy("FR");
  const en = getCommercialForecastCopy("EN");
  assert.deepEqual(Object.keys(fr), Object.keys(en));
  assert.equal(getCommercialForecastCopy(""), fr);
  assert.equal(en.weightedForecast, "Weighted forecast");
  assert.equal(en.sourceUnavailable, "Forecasts unavailable");
  assert.equal(en.accessDenied, "Access denied");
  assert.match(en.help.practicalExample, /€20,000/);
  assert.equal(p6CommerceAnalysisStage("Proposition", "EN"), "Proposal");
});

test("active forecast route keeps tenant reads and validates export permission independently", () => {
  const route = readFileSync("src/app/[orgId]/(protected)/commerce/previsions/page.tsx", "utf8");
  const page = readFileSync("src/components/commerce/CommercialForecastPage.tsx", "utf8");
  assert.match(route, /getUiContext\(orgId\)/);
  assert.match(route, /allowedModules.includes\('commerce'\)/);
  assert.match(route, /p_organization_id:tenantId,p_module_key:'commerce',p_permission_key:'EXPORT'/);
  assert.match(route, /canExport=\{!exportDecision.error&&exportDecision.data===true\}/);
  assert.equal([...page.matchAll(/canExport=\{canExport\} canCopy=\{canExport\}/g)].length, 2);
  assert.match(page, /encodeURIComponent\(orgId\)\}\/commerce\/workflow/);
});

test("cockpit localizes workflow and unavailable states and applies tenant export permission to reports and map", () => {
  const fr = getP6CommerceCockpitCopy("FR");
  const en = getP6CommerceCockpitCopy("EN");
  assert.deepEqual(Object.keys(fr), Object.keys(en));
  assert.equal(en.summary, "Summary");
  assert.equal(en.emptyForecast, "No dated forecast");
  assert.equal(en.sourceUnavailable, "Sales data unavailable");
  assert.equal(en.unlinkedOrganization, "Not linked");
  const route = readFileSync("src/app/[orgId]/(protected)/commerce/page.tsx", "utf8");
  const cockpit = readFileSync("src/components/p6/P6CommerceCockpit.tsx", "utf8");
  const analysis = readFileSync("src/components/p6/P6CommerceAnalysis.tsx", "utf8");
  const map = readFileSync("src/components/p6/P6CommerceChoropleth.tsx", "utf8");
  assert.match(route, /p_organization_id:organization.id,p_module_key:'commerce',p_permission_key:'EXPORT'/);
  assert.match(route, /canExport=\{!exportDecision.error&&exportDecision.data===true\}/);
  assert.match(cockpit, /commercialForecast\(visible,organizations\)/);
  assert.equal([...cockpit.matchAll(/canExport=\{canExport\} canCopy=\{canExport\}/g)].length, 4);
  assert.equal([...analysis.matchAll(/canExport=\{canExport\} canCopy=\{canExport\}/g)].length, 4);
  assert.match(analysis, /<P6CommerceChoropleth[^>]+canExport=\{canExport\}/);
  assert.match(map, /<P6WorldChoropleth[\s\S]+canExport=\{canExport\}/);
});
