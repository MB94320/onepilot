import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QueryClient } from "@tanstack/react-query";
import { brandAsset, clearContextCache, contextDestination, formState, visibleTenants } from "../../src/lib/p6-ui/contracts.ts";
import { decideRootDestination } from "../../src/lib/server/auth/rootRoute.ts";
import { assertActionContract, StatusRegistry } from "../../src/lib/v18-core/index.ts";
import { isActionMenuItemVisible } from "../../src/lib/ui/actionMenuContract.ts";

const tenants = [{ id: "A", name: "ASTERIA INDUSTRIES", slug: "asteria-industries" }, { id: "B", name: "NEXA CONSEIL", slug: "nexa-conseil" }, { id: "C", name: "ORION FREELANCE", slug: "orion-freelance" }];
test("Login never falls back to GET credential submission", () => {
  const source = readFileSync("src/app/login/page.tsx", "utf8");
  assert.match(source, /method="post" onSubmit=\{handleLogin\}/);
  const mfa = readFileSync("src/components/auth/MfaChallengeForm.tsx", "utf8");
  assert.match(mfa, /method="post" onSubmit=\{onSubmit\}/);
  assert.match(source, /autoComplete="current-password"/);
  assert.match(mfa, /autoComplete="one-time-code"/);
});
test("MFA challenge precedes destination and protected routes reject insufficient AAL", () => {
  const login = readFileSync("src/app/login/page.tsx", "utf8");
  assert.match(login, /nextLevel === "aal2" && assurance.data.currentLevel !== "aal2"/);
  assert.match(login, /challengeAndVerify\(\{ factorId, code \}\)/);
  const proxy = readFileSync("src/proxy.ts", "utf8");
  assert.match(proxy, /MFA_REQUIRED/);
  assert.match(proxy, /AUTH_ASSURANCE_UNAVAILABLE/);
  assert.ok(proxy.indexOf("MFA_REQUIRED") < proxy.indexOf("const decision = decideProxyAccess"));
});
test("Scope panel has controlled fields, reset and count, not clickable status badges", () => {
  const panel = readFileSync("src/components/p6/P6ScopeFilterPanel.tsx", "utf8");
  assert.match(panel, /PÉRIMÈTRE/);
  assert.match(panel, /FILTRES/);
  assert.match(panel, /field.onChange\(event.target.value\)/);
  assert.match(panel, /<GoldenFilterPanel[\s\S]*onReset=\{onReset\}/);
  assert.match(readFileSync("src/components/golden/GoldenPage.tsx", "utf8"), /onClick=\{onReset\}/);
  assert.doesNotMatch(panel, /P6StatusBadge/);
});
test("Info KPI uses semantic blue in both themes", () => {
  const primitive = readFileSync("src/components/p6/P6Primitives.tsx", "utf8");
  const golden = readFileSync("src/components/golden/GoldenPage.tsx", "utf8");
  assert.match(primitive, /info: "sky"/);
  assert.match(golden, /sky: "bg-sky-50 text-sky-700 dark:bg-sky-950\/50 dark:text-sky-300"/);
});
test("Real QueryClient purge removes every previous tenant key including legacy keys", async () => {
  const cache = new QueryClient();
  cache.setQueryData(["projects", "A"], [{ id: "A-project" }]);
  cache.setQueryData(["legacy-resources"], [{ id: "A-resource" }]);
  await clearContextCache(cache);
  assert.equal(cache.getQueryCache().getAll().length, 0);
});
test("Context card, route guard and scoped presentation use the shared boundary", () => {
  assert.match(readFileSync("src/components/p6/P6TenantLink.tsx", "utf8"), /context.switchTo\(tenantId\)/);
  assert.match(readFileSync("src/app/[orgId]/layout.tsx", "utf8"), /TENANT_DENIED/);
  assert.match(readFileSync("src/components/layout/Sidebar.tsx", "utf8"), /m.organization_id===context.active\?\.id/);
  assert.match(readFileSync("src/components/layout/Sidebar.tsx", "utf8"), /context.canAdmin/);
});
test("Modal focus trap belongs to content, not backdrop; Golden tabs rove", () => {
  const modal = readFileSync("src/components/ui/Modal.tsx", "utf8");
  assert.match(modal, /aria-hidden="true"[\s\S]*ref=\{panel\} tabIndex=\{-1\} role="dialog"/);
  assert.match(readFileSync("src/components/golden/GoldenPage.tsx", "utf8"), /tabIndex=\{value === key \? 0 : -1\}/);
  assert.match(readFileSync("src/app/layout.tsx", "utf8"), /import "@\/components\/p6\/p6.css"/);
});
test("Founder root enters platform without a membership", () => {
  assert.equal(decideRootDestination({ authenticated: true, platformFounder: true, memberships: [] }), "/platform");
  assert.equal(decideRootDestination({ authenticated: false, platformFounder: true, memberships: [] }), "/login");
});
test("Non-Founder sees only active memberships, never neighbouring tenants", () => {
  for (const id of ["A", "B", "C"]) assert.deepEqual(visibleTenants(tenants, [{ organization_id: id, status: "active" }], false).map(t => t.id), [id]);
  assert.deepEqual(visibleTenants(tenants, [{ organization_id: "A", revoked_at: "2026-01-01" }, { organization_id: "B", ends_at: "2026-01-01" }, { organization_id: "C", starts_at: "2099-01-01" }], false), []);
});
test("Founder sees all tenants without synthetic membership", () => assert.deepEqual(visibleTenants(tenants, [], true), tenants));
test("Switcher denies forged platform or foreign choice", () => {
  const allowed = visibleTenants(tenants, [{ organization_id: "A" }], false);
  assert.equal(contextDestination(allowed, false, "B"), null);
  assert.equal(contextDestination(allowed, false, "platform"), null);
  assert.equal(contextDestination(allowed, false, "A"), "/asteria-industries/dashboard");
});
test("Cache cancellation completes before cache is cleared", async () => {
  const operations: string[] = [];
  await clearContextCache({ cancelQueries: async () => { await Promise.resolve(); operations.push("cancel"); }, clear: () => operations.push("clear") });
  assert.deepEqual(operations, ["cancel", "clear"]);
  const source = readFileSync("src/components/p6/P6TenantContext.tsx", "utf8");
  assert.match(source, /switching \? <div role="status"/);
  assert.match(source, /await clearContextCache\(cache\)/);
});
test("Form save requires dirty, valid, not submitting", () => {
  for (const dirty of [false, true]) for (const valid of [false, true]) for (const submitting of [false, true]) assert.equal(formState(dirty, valid, submitting).canSave, dirty && valid && !submitting);
  assert.ok(formState(false, true, false).reason);
});
test("Visible actions are executable; dead menu entries remain absent", () => {
  assert.throws(() => assertActionContract({ id: "dead", label: "Sans effet" }));
  assert.equal(isActionMenuItemVisible({}), false);
  assert.equal(isActionMenuItemVisible({ hasHandler: true }), true);
  assert.equal(isActionMenuItemVisible({ href: "/platform" }), true);
});
test("Canonical status labels and danger semantics are unique", () => {
  assert.equal(StatusRegistry.REVOKED.color, "danger");
  assert.equal(StatusRegistry.ACTIVE.fr, "Actif");
  assert.equal(new Set(Object.values(StatusRegistry).map(s => s.fr)).size, Object.keys(StatusRegistry).length);
  assert.match(readFileSync("src/components/p6/P6Primitives.tsx", "utf8"), /const entry = Object\.hasOwn\(StatusRegistry,status\) \? StatusRegistry\[status\] : undefined/);
});
test("Theme selects exact official SaaS assets", () => {
  for (const theme of ["light", "dark"] as const) for (const variant of ["logo-saas", "wallpaper", "icon"] as const) assert.equal(brandAsset(theme, variant), `/brand/p6one-saas/${variant}-${theme}.png`);
  assert.doesNotMatch(readFileSync("src/components/branding/BrandMark.tsx", "utf8"), /logo_Onepilot|MASTER BRAND|ON LIGHT|ON DARK/);
});
test("Fullscreen table removes standard height clamp and keeps scroll", () => {
  const css = readFileSync("src/components/p6/p6.css", "utf8");
  assert.match(css, /\.p6-data-table:fullscreen \[data-golden-table-viewport\], \.p6-data-table.project-visual-expanded \[data-golden-table-viewport\] \{ height: auto; min-height: 0; max-height: none; flex: 1 1 0; overflow: auto;/);
  assert.match(css, /height: 100dvh/);
});
test("Catalogue Golden disponible aussi en production mais réservé au Founder serveur", () => {
  const source = readFileSync("src/app/internal/p6-golden/page.tsx", "utf8");
  assert.doesNotMatch(source, /NODE_ENV === "production"\) notFound/);
  assert.match(source, /!context.isFounder\) notFound/);
});
test("Platform route denies non-Founder; context API is private no-store", () => {
  assert.match(readFileSync("src/app/platform/page.tsx", "utf8"), /!context.isFounder\) redirect\("\/access-denied/);
  assert.match(readFileSync("src/app/api/ui-context/route.ts", "utf8"), /private, no-store/);
  assert.match(readFileSync("src/app/api/ui-context/route.ts", "utf8"), /TENANT_DENIED[^]*?status: 403[^]*?status: 503/);
});
