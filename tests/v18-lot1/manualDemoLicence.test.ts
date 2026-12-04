import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  assignableManualLicencePlans,
  assignableManualLicenceVersion,
  customManualLicenceOptions,
  customManualLicenceFeatureAvailable,
  customQualityAdvancedEntitlement,
  customManualLicencePlanKind,
  customManualLicenceReceipt,
  validCustomManualLicence,
  manualDemoLicenceEnvironment,
  manualLicenceTargets,
  manualLicenceOrganizations,
  manualLicenceActions,
  manualLicenceCapabilityCoverage,
  manualLicenceExtension,
  manualLicenceFailure,
  manualLicenceHistoryPage,
  manualLicenceLifecycleIds,
  manualLicenceModulePreview,
  manualLicencePlanAllocations,
  missingSubscriptionCapacity,
  permanentManualLicenceReceipt,
  readCurrentManualLicencePages,
  readManualLicenceOrganization,
  validManualLicence,
} from "../../src/lib/subscription/manualDemoLicence.ts";

const now = Date.parse("2026-12-03T13:00:00Z");
const base = {
  status: "trialing", cycle: "manual", startsAt: "2026-12-03",
  endsAt: "2026-12-04", renewsAt: "", reason: "Synthetic pilot licence",
};

test("a current manual pilot or complimentary licence requires a reason and a future UTC expiry", () => {
  assert.equal(validManualLicence(base, now), true);
  assert.equal(validManualLicence({ ...base, status: "active" }, now), true);
  for (const patch of [
    { status: "past_due" }, { cycle: "monthly" }, { renewsAt: "2026-12-04" },
    { startsAt: "2026-12-04" }, { endsAt: "" }, { endsAt: "2026-12-03" }, { reason: "short" },
  ]) assert.equal(validManualLicence({ ...base, ...patch }, now), false);
  assert.equal(validManualLicence(base, Date.parse("2026-12-04T00:00:00Z")), false);
});

test("permanent access requires explicit consent on a complimentary existing plan and a matching receipt", () => {
  const draft={...base,kind:"plan",status:"active",endsAt:"",permanentOffered:true};
  assert.ok(validManualLicence(draft,now));
  for(const changes of [{permanentOffered:false},{kind:"pilot"},{kind:"partner"},{kind:"offered"},{status:"trialing"},{endsAt:base.endsAt}]){
    assert.ok(!validManualLicence({...draft,...changes},now));
  }
  const receipt={manual_offer_duration:"permanent",ends_at:null,plan_version_id:"plan-v2"};
  assert.ok(permanentManualLicenceReceipt(receipt,"plan-v2"));
  assert.ok(!permanentManualLicenceReceipt(receipt,"plan-v3"));
  assert.ok(!permanentManualLicenceReceipt({...receipt,ends_at:base.endsAt},"plan-v2"));
  const active={id:"permanent",status:"active",ends_at:null};
  assert.deepEqual(manualLicenceActions(active,[],now),[]);
  assert.deepEqual(manualLicenceActions(active,[active.id],now),["suspend","revoke"]);
  assert.deepEqual(manualLicenceActions({...active,status:"suspended"},[active.id],now),["reactivate","revoke"]);
  assert.deepEqual(manualLicenceActions({...active,status:"trialing"},[active.id],now),[]);
});

test("only effective versions of active plans are offered", () => {
  const active = { effective_from: "2026-12-03", effective_to: null };
  assert.equal(assignableManualLicenceVersion("active", active, now), true);
  assert.equal(assignableManualLicenceVersion("active", null, now), false);
  assert.equal(assignableManualLicenceVersion("inactive", active, now), false);
  assert.equal(assignableManualLicenceVersion("active", { ...active, effective_to: "2026-12-03" }, now), false);
  assert.equal(assignableManualLicenceVersion("active", { ...active, effective_from: "2026-12-04" }, now), false);
});

test("assignment distinguishes verified tenants, denied tenants, missing RPC and unavailable responses", () => {
  assert.deepEqual(manualLicenceTargets({ data: ["tenant-a"], error: null }), { state: "available", ids: ["tenant-a"] });
  assert.equal(manualLicenceTargets({ data: [], error: null }).state, "restricted");
  assert.equal(manualLicenceTargets({ data: null, error: { code: "PGRST202", message: "Missing public.p6_admin_manual_subscription_targets" } }).state, "not_deployed");
  assert.equal(manualLicenceTargets({ data: null, error: { code: "42501", message: "permission denied" } }).state, "unavailable");
  assert.equal(manualLicenceTargets({ data: ["tenant-a", null], error: null }).state, "unavailable");
});

test("the licence selector keeps authoritative targets outside the membership register", () => {
  const listed = [{ id: "orion", name: "ORION" }, { id: "nexa", name: "NEXA" }];
  assert.deepEqual(manualLicenceOrganizations(listed, ["orion", "synthetic", "synthetic"], "Référence"), [
    { id: "orion", name: "ORION" },
    { id: "synthetic", name: "Référence synthetic" },
  ]);
  assert.deepEqual(manualLicenceOrganizations(listed, [], "Référence"), []);
});

test("the licence catalogue keeps parent module and feature allocation separate", () => {
  const moduleFeature = { id: "quality.actions", feature_key: "quality.actions", category: "Qualité", fr_label: "Actions",
    description: "", entitlement_key: "module.quality", availability: "AVAILABLE" as const, display_order: 1,
    scope_note: "", module_key: "quality", module_label: "Qualité", module_active: true };
  const separateFeature = { ...moduleFeature, id: "quality.capa", feature_key: "quality.capa", entitlement_key: "feature.quality_advanced" };
  const sibling = { ...separateFeature, id: "quality.audit", feature_key: "quality.audit", availability: "PLANNED" as const };
  const unrelated = { ...moduleFeature, id: "finance.billing", feature_key: "finance.billing", module_key: "finance", entitlement_key: "module.finance" };
  const catalogue = [moduleFeature, separateFeature, sibling, unrelated];
  const report = (rows: ReturnType<typeof manualLicenceCapabilityCoverage>) =>
    rows.map(({ feature, basis, state }) => [feature.feature_key, basis, state]);
  assert.deepEqual(report(manualLicenceCapabilityCoverage(catalogue, { modules: ["quality"] })), [
    ["quality.actions", "module", "included"], ["quality.capa", "feature", "excluded"], ["quality.audit", "feature", "excluded"],
  ]);
  assert.deepEqual(report(manualLicenceCapabilityCoverage(catalogue, { modules: ["quality"], includeQualityAdvanced: true })), [
    ["quality.actions", "module", "included"], ["quality.capa", "feature", "included"], ["quality.audit", "feature", "planned"],
  ]);
  const allocation = { plan_version_id: "target", entitlement_key: "module.quality", enabled: true, quota: {} };
  const allocations = [allocation, { ...allocation, entitlement_key: "feature.quality_advanced" }];
  const response = { data: allocations, count: allocations.length, error: null };
  const plan = manualLicencePlanAllocations(response, "target");
  assert.ok(plan);
  assert.deepEqual(report(manualLicenceCapabilityCoverage(catalogue, plan)), [
    ["quality.actions", "module", "included"], ["quality.capa", "feature", "included"], ["quality.audit", "feature", "planned"],
  ]);
  assert.equal(manualLicencePlanAllocations(response, "other"), null);
  assert.equal(manualLicencePlanAllocations({ ...response, count: 3 }, "target"), null);
  assert.equal(manualLicencePlanAllocations({ ...response, data: [allocation, allocation] }, "target"), null);
  assert.equal(manualLicencePlanAllocations({ ...response, data: [allocation, { ...allocation, entitlement_key: "feature.quality_advanced",
    quota: { execution_enabled: "true" } }] }, "target"), null);
});

test("the CAPA offer is available only for the exact tenant, current contract and reviewed key", () => {
  const feature = { feature_key: "quality.capa", module_key: "quality", entitlement_key: customQualityAdvancedEntitlement };
  const data = { organization_id: "tenant-a", current_subscription_id: "contract-a", features: [feature] };
  assert.equal(customManualLicenceFeatureAvailable({ data, error: null }, "tenant-a", "contract-a"), true);
  assert.equal(customManualLicenceFeatureAvailable({ data, error: null }, "tenant-b", "contract-a"), false);
  assert.equal(customManualLicenceFeatureAvailable({ data, error: null }, "tenant-a", "stale"), false);
  assert.equal(customManualLicenceFeatureAvailable({ data, error: { code: "PGRST202" } }, "tenant-a", "contract-a"), false);
  for (const features of [[], [feature, feature], [{ ...feature, module_key: "finance" }], [{ ...feature, feature_key: "quality.other" }]]) {
    assert.equal(customManualLicenceFeatureAvailable({ data: { ...data, features }, error: null }, "tenant-a", "contract-a"), false);
  }
  const operations = readFileSync("src/components/admin/AdminSaasControlPlane.tsx", "utf8");
  assert.match(operations, /\(canIncludeQualityAdvanced \|\| assignment\.includeQualityAdvanced\) &&/);
  assert.match(operations, /await supabase.rpc\("p6_admin_assign_custom_manual_licence_features" as never,\s*\{ \.\.\.customArguments, p_features: \[customQualityAdvancedEntitlement\] \} as never\)/);
});

test("an exact platform registry result labels an eligible licence target without replacing its UUID", async () => {
  const id = "10000000-0000-4000-8000-000000000001";
  const other = "10000000-0000-4000-8000-000000000002";
  const row = { id, name: "Synthetic company", slug: "qa-synthetic", type: "company", created_at: "2026-12-03T10:00:00Z" };
  const page = { scope: "platform", offset: 0, limit: 50, total: 1, rows: [row] };
  const lookups: string[] = [];
  const named = await readManualLicenceOrganization(id, async (field, reference) => {
    lookups.push(field);
    assert.equal(reference, id);
    return field === "registry_reference"
      ? { data: null, error: { code: "22023", message: "VALIDATION_ERROR" } }
      : { data: page, error: null };
  });
  assert.deepEqual(lookups, ["registry_reference", "reference"]);
  assert.deepEqual(named, { id, name: row.name });
  assert.deepEqual(manualLicenceOrganizations(named ? [named] : [], [id], "Référence"), [named]);
  assert.deepEqual(manualLicenceOrganizations(named ? [named] : [], [], "Référence"), []);
  for (const invalid of [{ ...page, scope: "tenant" }, { ...page, rows: [{ ...row, id: other }] }]) {
    const result = await readManualLicenceOrganization(id, async () => ({ data: invalid, error: null }));
    assert.equal(result, null);
    assert.deepEqual(manualLicenceOrganizations([], [id], "Référence"), [{ id, name: `Référence ${id}` }]);
  }
  const denied = await readManualLicenceOrganization(id, async (field) => {
    assert.equal(field, "registry_reference");
    return { data: null, error: { code: "42501", message: "ROLE_DENIED" } };
  });
  assert.equal(denied, null);
});

test("only the hosted DEMO tolerates a known missing historical capacity projection", () => {
  assert.equal(manualDemoLicenceEnvironment("https://rstazhtzkfftspusooqc.supabase.co"), true);
  assert.equal(manualDemoLicenceEnvironment("https://other.supabase.co"), false);
  assert.equal(missingSubscriptionCapacity({ code: "PGRST205", message: "Missing table public.organization_admin_capacity" }), true);
  assert.equal(missingSubscriptionCapacity({ code: "42501", message: "permission denied on organization_admin_capacity" }), false);
});
test("the lifecycle menu requires a verified current subscription and respects time and status", () => {
  const row = { id: "licence-a", status: "trialing", ends_at: "2026-12-04T00:00:00Z" };
  assert.deepEqual(manualLicenceActions(row, [], now), []);
  assert.deepEqual(manualLicenceActions(row, ["licence-a"], now), ["extend", "suspend", "revoke"]);
  assert.deepEqual(manualLicenceActions({ ...row, status: "suspended" }, ["licence-a"], now), ["reactivate", "revoke"]);
  assert.deepEqual(manualLicenceActions({ ...row, status: "cancelled" }, ["licence-a"], now), []);
  assert.deepEqual(manualLicenceActions(row, ["licence-a"], Date.parse(row.ends_at)), ["revoke"]);
  assert.deepEqual(manualLicenceLifecycleIds({ data: ["licence-a"], error: { code: "PGRST202" } }), []);
  assert.deepEqual(manualLicenceLifecycleIds({ data: ["licence-a", null], error: null }), []);
  assert.deepEqual(manualLicenceLifecycleIds({ data: ["licence-a"], error: null }), ["licence-a"]);
});

test("extension requires a valid UTC date after the exact previous deadline", () => {
  assert.equal(manualLicenceExtension("2026-12-04", "2026-12-04T12:00:00Z"), null);
  assert.equal(manualLicenceExtension("2026-12-05", "2026-12-04T12:00:00Z"), "2026-12-05T00:00:00.000Z");
  assert.equal(manualLicenceExtension("2026-02-31", "2026-02-01T00:00:00Z"), null);
  assert.equal(manualLicenceExtension("2026-12-05", null), null);
});

test("the mounted platform subscription register embeds manual operations on hosted DEMO only", () => {
  const page = readFileSync("src/app/platform/admin/[section]/page.tsx", "utf8");
  const route = readFileSync("src/components/admin/AdminRoute.tsx", "utf8");
  const workspace = readFileSync("src/components/admin/AdminWorkspace.tsx", "utf8");
  const operations = readFileSync("src/components/admin/AdminSaasControlPlane.tsx", "utf8");
  assert.match(page, /<AdminRoute scope="platform" section=\{section\}/);
  assert.match(route, /<AdminWorkspace\b[^>]*section=\{authorizedSection\}/);
  assert.match(workspace, /demoLicenceOperations=isSubscription&&context\.scope==="platform"&&context\.authoritySource==="platform_superadmin"&&\s*manualDemoLicenceEnvironment/);
  assert.match(workspace, /\{demoLicenceOperations&&<AdminSaasControlPlane[^>]*view="subscriptions" operationsOnly\s+actorId=\{context\.actorId\}\s+licenceContext=\{organizationLicenceContext\(search.getAll\(organizationLicenceContextKey\)\)\}\/>\}/);
  assert.match(workspace, /isSubscription && !demoLicenceOperations && "planChoices" in model/);
  const embedded = operations.slice(operations.indexOf("  if (operationsOnly) {"), operations.indexOf("  const planColumns:"));
  assert.match(embedded, /return <section/);
  assert.match(operations, /queryKey: \["admin-manual-subscription-lifecycle-targets", actorId\]/);
  assert.match(embedded, /disabled=\{pending \|\| Boolean\(licenceUnavailable\)/);
  assert.match(operations, /const lifecycleRows = lifecycleTargets\.isFetching \? \[\] : subscriptions\.filter\(\(row\) => lifecycleTargets\.data\?\.ids\.includes\(row\.id\)&&\s*\(licenceContext\.state==="all"\|\|licenceContext\.state==="target"&&row\.organization_id===licenceContext\.id\)\)/);
  assert.match(embedded, /lifecycleRows\.map\(\(row\) => <option key=\{row\.id\} value=\{row\.id\}>\{manualOrganizationLabel\(row\.organization_id\)\}/);
  assert.match(embedded, /lifecycleTargets\.isPending \|\| lifecycleTargets\.isFetching \|\| lifecycleTargets\.data\?\.unavailable/);
  assert.doesNotMatch(embedded, /GoldenTable|P6DataTable/);
  const assignment = operations.slice(operations.indexOf("  const saveAssignment"), operations.indexOf("  const licenceExtension"));
  assert.match(assignment, /rpc\("assign_platform_subscription"/);
  assert.match(assignment, /p_billing_cycle:\s*"manual"/);
  assert.match(assignment, /p_renews_at:\s*null/);
  assert.doesNotMatch(assignment, /monthly|annual|assignment\.cycle/);
  assert.match(assignment, /router\.refresh\(\)/);
  const legacy = readFileSync("src/components/admin/AdminSubscriptionActions.tsx", "utf8");
  assert.match(legacy, /action:"change_plan"/);
  assert.doesNotMatch(legacy, /assign_platform_subscription/);
});

test("an open future version does not hide the version currently assignable", () => {
  const plan = { id: "pro", status: "active", name: "Pro" };
  const versions = [
    { id: "pro-v3", plan_id: "pro", effective_from: "2026-12-05", effective_to: null },
    { id: "pro-v2", plan_id: "pro", effective_from: "2026-12-01", effective_to: "2026-12-05" },
    { id: "pro-v1", plan_id: "pro", effective_from: "2026-11-01", effective_to: "2026-12-01" },
    { id: "unknown", plan_id: "foreign", effective_from: "2026-12-01", effective_to: null },
  ];
  assert.deepEqual(assignableManualLicencePlans([plan], versions, now), [{ ...plan, version: versions[1] }]);
  assert.deepEqual(assignableManualLicencePlans([plan], versions, Date.parse("2026-12-05")), [{ ...plan, version: versions[0] }]);
  assert.deepEqual(assignableManualLicencePlans([{ ...plan, status: "archived" }], versions, now), []);
});

test("plan coverage reports only enabled canonical modules and warns about removals", () => {
  const data = [
    { plan_version_id: "target", entitlement_key: "module.projects", enabled: true },
    { plan_version_id: "target", entitlement_key: "module.finance", enabled: false },
    { plan_version_id: "target", entitlement_key: "module.hr", enabled: true },
    { plan_version_id: "current", entitlement_key: "module.projects", enabled: true },
    { plan_version_id: "current", entitlement_key: "module.finance", enabled: true },
  ];
  const preview = { data, error: null, count: data.length };
  assert.deepEqual(manualLicenceModulePreview(preview, "target", "current"),
    { target: ["hr", "projects"], current: ["finance", "projects"], added: ["hr"], removed: ["finance"] });
  assert.equal(manualLicenceModulePreview({ ...preview, count: data.length + 1 }, "target", "current"), null);
  assert.equal(manualLicenceModulePreview({ ...preview, error: { code: "42501" } }, "target", "current"), null);
  assert.equal(manualLicenceModulePreview({ ...preview, data: [...data.slice(1), data[1]] }, "target", "current"), null);
  assert.equal(manualLicenceModulePreview({ ...preview, data: [...data.slice(1), { ...data[0], plan_version_id: "foreign" }] }, "target", "current"), null);
  assert.equal(manualLicenceModulePreview({ data: [], error: null, count: 0 }, "target", null), null);
});

test("licence history keeps only complete manual pages for the exact authorized tenant", () => {
  const row = {
    id: "licence-1", organization_id: "tenant-a", plan_version_id: "plan-a",
    status: "trialing", created_at: "2026-12-01T10:00:00Z", starts_at: "2026-12-01T00:00:00Z",
    ends_at: "2026-12-10T00:00:00Z", is_current: false, reason: "Synthetic approved pilot",
    source: "manual_admin", billing_cycle: "manual",
  };
  const page = { data: [row], count: 11, error: null };
  assert.deepEqual(manualLicenceHistoryPage(page, "tenant-a", 1), { rows: [row], count: 11, hasNext: false });
  assert.equal(manualLicenceHistoryPage(page, "tenant-a", 0), null);
  assert.equal(manualLicenceHistoryPage(page, "tenant-b", 1), null);
  assert.equal(manualLicenceHistoryPage({ ...page, data: [{ ...row, source: "stripe_future" }] }, "tenant-a", 1), null);
  assert.equal(manualLicenceHistoryPage({ ...page, data: [{ ...row, billing_cycle: "annual" }] }, "tenant-a", 1), null);
  assert.equal(manualLicenceHistoryPage({ ...page, data: [{ ...row, ends_at: "invalid" }] }, "tenant-a", 1), null);
  assert.equal(manualLicenceHistoryPage({ ...page, data: [row, row], count: 2 }, "tenant-a", 0), null);
  assert.equal(manualLicenceHistoryPage({ data: [], count: 0, error: { code: "42501" } }, "tenant-a", 0), null);
  assert.deepEqual(manualLicenceHistoryPage({ data: [], count: 0, error: null }, "tenant-a", 0),
    { rows: [], count: 0, hasNext: false });
});

test("licence history opens only after scope validation and uses a bounded canonical read", () => {
  const workspace = readFileSync("src/components/admin/AdminSaasControlPlane.tsx", "utf8");
  const history = readFileSync("src/components/admin/AdminManualLicenceHistory.tsx", "utf8");
  assert.match(workspace, /const historyReady = !licenceTargets\.isFetching && licenceTargets\.data\?\.state === "available"/);
  assert.match(workspace, /\{historyReady && historyOpen && <AdminManualLicenceHistory actorId=\{actorId\}/);
  assert.match(history, /queryKey: \["admin-manual-licence-history", actorId, selected\?\.id, page\]/);
  assert.match(history, /\.eq\("organization_id", selected\.id\)\.eq\("source", "manual_admin"\)\.eq\("billing_cycle", "manual"\)/);
  assert.match(history, /\.range\(start, start \+ manualLicenceHistoryPageSize - 1\)/);
  assert.doesNotMatch(history, /\.insert\(|\.update\(|\.delete\(/);
});

test("licence failures explain seat limits and omit unrecognized database messages", () => {
  assert.match(manualLicenceFailure("SEAT_LIMIT_EXCEEDED", "fr"), /sièges occupés et réservés/);
  assert.match(manualLicenceFailure(new Error("SEAT_LIMIT_EXCEEDED"), "en"), /occupied and reserved seats/);
  assert.match(manualLicenceFailure("PROVIDER_SUBSCRIPTION_PROTECTED", "fr"), /fournisseur/);
  assert.equal(manualLicenceFailure("unknown database detail", "en"), "The licence could not be saved.");
});

test("custom licence options, request and receipt agree on the exact tenant, modules, kind and seats", () => {
  const options = { organization_id: "tenant-a", current_subscription_id: "contract-a", modules: ["projects", "quality"] };
  assert.deepEqual(customManualLicenceOptions({ data: options, error: null }, "tenant-a"), { modules: options.modules, currentSubscriptionId: "contract-a" });
  assert.equal(customManualLicenceOptions({ data: options, error: null }, "tenant-b"), null);
  assert.equal(customManualLicenceOptions({ data: { ...options, modules: ["projects", "projects"] }, error: null }, "tenant-a"), null);
  assert.equal(customManualLicenceOptions({ data: null, error: { code: "PGRST202" } }, "tenant-a"), null);
  assert.equal(validCustomManualLicence("partner", ["quality"], "2", options.modules), true);
  assert.equal(validCustomManualLicence("offered", ["finance"], "2", options.modules), false);
  assert.equal(validCustomManualLicence("pilot", ["quality"], "2.5", options.modules), false);
  assert.equal(validCustomManualLicence("pilot", ["quality", "quality"], "2", options.modules), false);
  assert.equal(validCustomManualLicence("unknown", ["quality"], "2", options.modules), false);
  assert.equal(customManualLicencePlanKind("qa-manual-partner-" + "a".repeat(32)), "partner");
  assert.equal(customManualLicencePlanKind("pro"), null);
  const draft = { kind: "partner", modules: ["quality", "projects"], seats: "2", endsAt: "2026-12-10" };
  const receipt = { kind: "partner", modules: ["projects", "quality"], seats_limit: 2, plan_version_id: "v3", ends_at: "2026-12-10T00:00:00Z" };
  assert.equal(customManualLicenceReceipt(receipt, draft), true);
  assert.equal(customManualLicenceReceipt({ ...receipt, modules: ["projects", "finance"] }, draft), false);
  assert.equal(customManualLicenceReceipt({ ...receipt, seats_limit: 3 }, draft), false);
  assert.equal(customManualLicenceReceipt({ ...receipt, kind: "pilot" }, draft), false);
  assert.equal(customManualLicenceReceipt({ ...receipt, ends_at: "2026-12-11T00:00:00Z" }, draft), false);
  const alongWithCapa = { ...draft, includeQualityAdvanced: true };
  const capaReceipt = { ...receipt, features: [customQualityAdvancedEntitlement] };
  assert.equal(customManualLicenceReceipt(capaReceipt, alongWithCapa), true);
  assert.equal(customManualLicenceReceipt(capaReceipt, draft), false);
  assert.equal(customManualLicenceReceipt(receipt, alongWithCapa), false);
});

test("licence operations cover all current contracts beyond the PostgREST page size", async () => {
  const contracts = Array.from({ length: 1_201 }, (_, index) => ({
    id: `licence-${index}`, organization_id: `tenant-${index}`, is_current: true,
  }));
  const offsets: number[] = [];
  assert.deepEqual(await readCurrentManualLicencePages((offset, limit) => {
    offsets.push(offset);
    return Promise.resolve({ data: contracts.slice(offset, offset + limit), count: contracts.length, error: null });
  }), contracts);
  assert.deepEqual(offsets, [0, 500, 1000]);
  assert.deepEqual(await readCurrentManualLicencePages(async () => ({ data: [], count: 0, error: null })), []);

  await assert.rejects(readCurrentManualLicencePages(async (offset, limit) => ({
    data: contracts.slice(offset, offset + limit), count: contracts.length + Number(offset > 0), error: null,
  })), /CURRENT_LICENCE_COVERAGE_UNAVAILABLE/);
  await assert.rejects(readCurrentManualLicencePages(async (offset, limit) => ({
    data: contracts.slice(offset, offset + limit - 1), count: contracts.length, error: null,
  })), /CURRENT_LICENCE_COVERAGE_UNAVAILABLE/);
  await assert.rejects(readCurrentManualLicencePages(async (offset, limit) => ({
    data: contracts.slice(offset, offset + limit).map((row, index) =>
      offset > 0 && index === 0 ? { ...row, organization_id: contracts[0].organization_id } : row),
    count: contracts.length, error: null,
  })), /CURRENT_LICENCE_COVERAGE_UNAVAILABLE/);
  await assert.rejects(readCurrentManualLicencePages(async () => ({
    data: [{ ...contracts[0], is_current: false }], count: 1, error: null,
  })), /CURRENT_LICENCE_COVERAGE_UNAVAILABLE/);

  const workspace = readFileSync("src/components/admin/AdminSaasControlPlane.tsx", "utf8");
  assert.match(workspace, /readCurrentManualLicencePages<Subscription>[\s\S]*?\.eq\("is_current", true\)[\s\S]*?\.order\("organization_id"\)[\s\S]*?\.range\(offset, offset\+limit-1\)/);
});
