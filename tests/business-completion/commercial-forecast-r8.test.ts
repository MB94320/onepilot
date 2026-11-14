import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { getCommercialForecastCopy } from "../../src/components/commerce/commercialForecastCopy.ts";
import { commercialForecast, commercialForecastDateMatches, commercialForecastDateScope, type ForecastOpportunity } from "../../src/lib/business/commercialForecast.ts";
import { p6CommerceAnalysisStage } from "../../src/lib/p6-ui/commerceAnalysisCopy.ts";
import { commerceForecastOpportunityHref, commerceForecastReturnHref, commerceOpportunityAvvHref } from "../../src/lib/business/commerceContinuity.ts";
import { getP6CommerceCockpitCopy } from "../../src/lib/p6-ui/commerceCockpitCopy.ts";
import { commerceExportAuthority, requestCommerceExportAuthority } from "../../src/lib/business/commerceExportAuthority.ts";
import { authorizeP6Copy, authorizeP6Export } from "../../src/lib/p6-ui/exportAuthorization.ts";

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

test("one inclusive target date scope supplies the register, totals, monthly data and missing-field alerts", () => {
  const candidates = [
    opportunity("before", { target_date: "2026-10-31", estimated_revenue: 500, probability_percent: 20 }),
    opportunity("first", { target_date: "2026-11-01", estimated_revenue: 400, probability_percent: 25 }),
    opportunity("last", { target_date: "2026-11-30", estimated_revenue: 0, probability_percent: 0 }),
    opportunity("missing-probability", { estimated_revenue: 25 }),
    opportunity("after", { target_date: "2026-12-01", estimated_revenue: 500, probability_percent: 20 }),
    opportunity("undated", { target_date: null, estimated_revenue: 125, probability_percent: 20 }),
    opportunity("invalid-date", { target_date: "2026-11-31", estimated_revenue: 25 }),
  ];
  const scope = commercialForecastDateScope({ forecastFrom: "2026-11-01", forecastTo: "2026-11-30" });
  const selected = commercialForecast(candidates.filter((row) => commercialForecastDateMatches(row.target_date, scope)), []);
  assert.deepEqual(selected.rows.map((row) => row.id), ["first", "last", "missing-probability"]);
  assert.equal(selected.pipeline, 425);
  assert.equal(selected.weighted, 100);
  assert.equal(selected.metrics.alerts.missingDate, 0);
  assert.equal(selected.metrics.alerts.missingProbability, 1);
  assert.deepEqual(selected.forecast, [{ month: "2026-11", gross: 425, weighted: 100 }]);
  const undated = commercialForecastDateScope({ forecastDateMode: "undated", forecastFrom: "2026-11-01" });
  const unscheduled = commercialForecast(candidates.filter((row) => commercialForecastDateMatches(row.target_date, undated)), []);
  assert.deepEqual(unscheduled.rows.map((row) => [row.id, row.target_date]), [["undated", null], ["invalid-date", null]]);
  assert.equal(unscheduled.metrics.alerts.missingDate, 2);
  assert.deepEqual(unscheduled.forecast, []);
  assert.ok(commercialForecastDateMatches("2026-10-31", commercialForecastDateScope({ forecastTo: "2026-11-30" })));
  for (const invalid of [{ forecastFrom: "2026-11-31" }, { forecastFrom: "2026-12-01", forecastTo: "2026-11-30" }]) {
    const invalidScope = commercialForecastDateScope(invalid);
    assert.ok(invalidScope.invalid);
    assert.ok(!commercialForecastDateMatches("2026-11-30", invalidScope));
  }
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
  assert.match(route, /const canExport=!exportDecision.error&&exportDecision.data===true/);
  assert.match(route, /<CommerceExportPolicy orgId=\{tenantId\} allowed=\{canExport\}>/);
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
  assert.match(route, /const canExport=!exportDecision.error&&exportDecision.data===true/);
  assert.match(route, /<CommerceExportPolicy orgId=\{organization.id\} allowed=\{canExport\}>/);
  assert.match(cockpit, /commercialForecast\(visible,organizations\)/);
  for (const table of cockpit.matchAll(/<P6DataTable[^\n]+/g)) {
    assert.match(table[0], /canExport=\{canExport\} canCopy=\{canExport\}/);
  }
  assert.match(cockpit, /<ProjectChartPanel[^\n]+canExport=\{canExport\} canCopy=\{canExport\}/);
  assert.equal([...analysis.matchAll(/canExport=\{canExport\} canCopy=\{canExport\}/g)].length, 4);
  assert.match(analysis, /<P6CommerceChoropleth[^>]+canExport=\{canExport\}/);
  assert.match(map, /<P6WorldChoropleth[\s\S]+canExport=\{canExport\}/);
});

test("Commerce EXPORT verifies canonical tenant and READ before asking for the current EXPORT decision", async () => {
  const tenant = { id: "canonical", slug: "asteria" };
  const decisionCalls: string[] = [];
  const decide = async (organizationId: string) => {
    decisionCalls.push(organizationId);
    return { data: true, error: null };
  };
  await assert.rejects(commerceExportAuthority("asteria", { context: async () => null, decide }), /AUTH_REQUIRED/);
  await assert.rejects(commerceExportAuthority("nexa", { context: async () => ({ tenants: [tenant], allowedModules: ["commerce"] }), decide }), /COMMERCE_READ_DENIED/);
  await assert.rejects(commerceExportAuthority("asteria", { context: async () => ({ tenants: [tenant], allowedModules: ["documents"] }), decide }), /COMMERCE_READ_DENIED/);
  assert.deepEqual(decisionCalls, []);

  const context = async (reference: string) => {
    assert.equal(reference, "asteria");
    return { tenants: [tenant], allowedModules: ["commerce"] };
  };
  assert.deepEqual(await commerceExportAuthority("asteria", { context, decide }), { canRead: true, canExport: true });
  assert.deepEqual(decisionCalls, ["canonical"]);
  await assert.rejects(commerceExportAuthority("asteria", { context, decide: async () => ({ data: false, error: null }) }), /COMMERCE_EXPORT_DENIED/);
  await assert.rejects(commerceExportAuthority("asteria", { context, decide: async () => ({ data: true, error: Error("database unavailable") }) }), /COMMERCE_AUTHORITY_UNAVAILABLE/);
  await assert.rejects(commerceExportAuthority("asteria", { context, decide: async () => ({ data: "true", error: null }) }), /COMMERCE_AUTHORITY_UNAVAILABLE/);
});

test("Commerce copy and export independently recheck at click time and fail closed on stale authority", async () => {
  let allowed = true;
  let requests = 0;
  const request: typeof fetch = async (input, options) => {
    assert.equal(input, "/api/organizations/tenant%20ref/commerce/export-authority");
    assert.equal(options?.cache, "no-store");
    assert.equal(options?.credentials, "same-origin");
    requests++;
    return allowed
      ? Response.json({ canRead: true, canExport: true })
      : Response.json({ canExport: false }, { status: 403 });
  };
  const policy = { allowed: true, authorize: () => requestCommerceExportAuthority("tenant ref", request) };
  await authorizeP6Export(policy);
  allowed = false;
  await assert.rejects(authorizeP6Copy(policy), /Export non autorisé/);
  await assert.rejects(authorizeP6Export(policy), /Export non autorisé/);
  assert.equal(requests, 3);
  await assert.rejects(authorizeP6Export({ ...policy, allowed: false }), /Export non autorisé/);
  assert.equal(requests, 3);
  await assert.rejects(requestCommerceExportAuthority("asteria", async () => Response.json({ canRead: true, canExport: "true" })), /Vérification des droits indisponible/);
  await assert.rejects(requestCommerceExportAuthority("asteria", async () => new Response("html")), /Vérification des droits indisponible/);
  await assert.rejects(requestCommerceExportAuthority("asteria", async () => Response.json({}, { status: 401 })), /Connexion requise/);
});

test("Commerce authority route wires an uncached session decision and emits no business payload", () => {
  const route = readFileSync("src/app/api/organizations/[orgId]/commerce/export-authority/route.ts", "utf8");
  const provider = readFileSync("src/components/commerce/CommerceExportPolicy.tsx", "utf8");
  assert.match(route, /"Cache-Control": "private, no-store", Vary: "Cookie"/);
  assert.match(route, /context: getUiContext/);
  assert.match(route, /p_organization_id: organizationId,\s+p_module_key: "commerce",\s+p_permission_key: "EXPORT"/);
  assert.match(route, /NextResponse.json\(\{ canExport: false \}, \{ status, headers \}\)/);
  assert.doesNotMatch(route, /\.from\(|export async function POST/);
  assert.match(provider, /P6ExportPolicyProvider value=\{\{ allowed, authorize: \(\) => requestCommerceExportAuthority\(orgId\) \}\}/);
});

test("forecast alerts open the affected register and a validated same-tenant opportunity return", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const href = commerceForecastOpportunityHref("nexa-conseil", id, "Atelier & Nord", "missingDate");
  assert.ok(href);
  const url = new URL(href, "http://local.invalid");
  assert.equal(url.pathname, "/nexa-conseil/commerce/workflow");
  assert.equal(url.searchParams.get("opportunityId"), id);
  const back = commerceForecastReturnHref("nexa-conseil", url.searchParams);
  assert.equal(back, "/nexa-conseil/commerce/previsions?forecastSearch=Atelier+%26+Nord&forecastIssue=missingDate");
  assert.equal(commerceForecastOpportunityHref("nexa-conseil", "legacy-row", "", "missingDate"), null);
  assert.equal(commerceForecastReturnHref("nexa-conseil", new URLSearchParams("forecastIssue=missingDate")), null);
  assert.equal(commerceForecastReturnHref("nexa-conseil", new URLSearchParams("forecastOrigin=1&forecastIssue=admin&return=https://example.com")), "/nexa-conseil/commerce/previsions");
  const page = readFileSync("src/components/commerce/CommercialForecastPage.tsx", "utf8");
  assert.match(page, /commerceAlertRows\(rows, organizationNames, issue\)/);
  assert.match(page, /updateContext\(\{ view: "summary", forecastIssue: key \}\)/);
  assert.match(page, /rows=\{registerRows\}/);
});

test("an exact opportunity keeps the forecast target scope when returning directly or after presales", () => {
  const org = "nexa-conseil";
  const id = "11111111-1111-4111-8111-111111111111";
  const period = { forecastFrom: "2026-11-01", forecastTo: "2026-11-30" };
  const entry = commerceForecastOpportunityHref(org, id, "Nord", "missingRevenue", period);
  assert.ok(entry);
  const selected = new URL(entry, "http://local.invalid");
  const avv = commerceOpportunityAvvHref(org, id, selected.searchParams);
  assert.ok(avv);
  assert.equal(selected.searchParams.get("opportunityId"), id);
  for (const href of [entry, avv]) {
    const detail = new URL(href, "http://local.invalid");
    const back = commerceForecastReturnHref(org, detail.searchParams);
    assert.equal(back, "/nexa-conseil/commerce/previsions?forecastSearch=Nord&forecastIssue=missingRevenue&forecastFrom=2026-11-01&forecastTo=2026-11-30");
    const returnParams = new URL(back!, "http://local.invalid").searchParams;
    assert.deepEqual(commercialForecastDateScope({ forecastFrom: returnParams.get("forecastFrom"), forecastTo: returnParams.get("forecastTo") }), commercialForecastDateScope(period));
  }
  assert.equal(commerceForecastReturnHref(org, new URLSearchParams("forecastOrigin=1&forecastDateMode=undated&forecastFrom=2026-11-01")), "/nexa-conseil/commerce/previsions?forecastDateMode=undated");
  assert.equal(commerceForecastReturnHref(org, new URLSearchParams("forecastOrigin=1&forecastFrom=2026-11-31")), "/nexa-conseil/commerce/previsions");
});

test("invalid probabilities never inflate a forecast and missing estimates never create chart zeroes",()=>{
 const model=commercialForecast([
  opportunity('missing',{estimated_revenue:null,estimated_cost:'',created_at:'2026-08-02'}),
  opportunity('high',{estimated_revenue:125,estimated_cost:'',probability_percent:150}),
  opportunity('negative',{estimated_revenue:75,probability_percent:-1}),
  opportunity('zero',{estimated_revenue:0,probability_percent:0,created_at:'2026-10-02'}),
 ],[]);
 assert.equal(model.metrics.alerts.missingProbability,3);
 assert.equal(model.weighted,0);
 assert.equal(model.hasMissingAmounts,true);
 assert.deepEqual(model.rows.map(row=>row.weighted),[null,null,null,0]);
 assert.deepEqual(model.metrics.trend.map(({month,volume,amount,measured})=>[month,volume,amount,measured]),[
  ['2026-08',1,null,0],['2026-09',2,200,2],['2026-10',1,0,1],
 ]);
 assert.deepEqual(model.metrics.margins,[]);
});

test("monthly forecast drill-down intersects the month with the original dates and preserves it through AVV", () => {
  const org = "nexa-conseil";
  const id = "11111111-1111-4111-8111-111111111111";
  const period = { forecastMonth: "2026-11", forecastFrom: "2026-11-12", forecastTo: "2026-12-10" };
  const scope = commercialForecastDateScope(period);
  for (const value of ["2026-11-12", "2026-11-30"]) assert.ok(commercialForecastDateMatches(value, scope));
  for (const value of ["2026-11-11", "2026-12-01", null]) assert.equal(commercialForecastDateMatches(value, scope), false);

  const detailHref = commerceForecastOpportunityHref(org, id, "Nord", "", period);
  assert.ok(detailHref);
  const detail = new URL(detailHref, "http://local.invalid");
  const avvHref = commerceOpportunityAvvHref(org, id, detail.searchParams);
  assert.ok(avvHref);
  for (const url of [detail, new URL(avvHref, "http://local.invalid")]) {
    const back = commerceForecastReturnHref(org, url.searchParams);
    assert.ok(back);
    const returned = new URL(back, "http://local.invalid");
    assert.equal(returned.pathname, "/nexa-conseil/commerce/previsions");
    assert.equal(returned.searchParams.get("forecastSearch"), "Nord");
    assert.equal(returned.searchParams.get("forecastMonth"), "2026-11");
    assert.equal(returned.searchParams.get("forecastFrom"), "2026-11-12");
    assert.equal(returned.searchParams.get("forecastTo"), "2026-12-10");
  }
  for (const forecastMonth of ["2026-13", "2026-1", "2026-11-01"]) {
    assert.ok(commercialForecastDateScope({ forecastMonth }).invalid);
  }
  assert.equal(commercialForecastDateScope({ forecastDateMode: "undated", forecastMonth: "2026-11" }).month, "");
  const page = readFileSync("src/components/commerce/CommercialForecastPage.tsx", "utf8");
  assert.ok(page.includes('view: "summary", forecastMonth: row.month, forecastIssue: ""'));
  assert.ok(page.includes('updateContext({ forecastMonth: "" })'));
  assert.ok(page.includes('<P6ChartReadout config={chartConfig}'));
});
