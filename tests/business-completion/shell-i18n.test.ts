import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

type ShellModule = typeof import("../../src/lib/p6-ui/shellCopy.ts");

const fallback = createRequire(import.meta.url);
const shellSource = ts.transpileModule(
  readFileSync(new URL("../../src/lib/p6-ui/shellCopy.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;
const shellExports: Record<string, unknown> = {};
new Function("require", "exports", shellSource)(
  (name: string) => name.includes("p6SelectorLanguage")
    ? { useP6SelectorLanguage: () => "FR" }
    : fallback(name),
  shellExports,
);

const {
  APP_NAV_ROUTES,
  SHELL_LOCAL_ROUTE_KEYS,
  SHELL_MODULE_KEYS,
  getResourcePrimaryLabel,
  getResourceSecondaryLabel,
  getShellCopy,
  getShellModuleLabel,
  getShellRouteLabel,
  resolveShellLanguage,
} = shellExports as unknown as ShellModule;

const source = (path: string) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("global shell copy covers the same modules in French and English", () => {
  const fr = getShellCopy("FR");
  const en = getShellCopy("EN");

  assert.deepEqual(Object.keys(fr.modules), [...SHELL_MODULE_KEYS]);
  assert.deepEqual(Object.keys(en.modules), [...SHELL_MODULE_KEYS]);
  for (const key of SHELL_MODULE_KEYS) {
    assert.ok(fr.modules[key].length > 0, `FR module ${key}`);
    assert.ok(en.modules[key].length > 0, `EN module ${key}`);
  }
  assert.equal(fr.modules.ai, "P6ONE AI");
  assert.equal(en.modules.ai, "P6ONE AI");
  assert.equal(en.modules.commerce, "Sales");
  assert.equal(en.modules.pilotage, "Management");
});

test("local navigation labels change language without changing route values", () => {
  const fr = getShellCopy("FR");
  const en = getShellCopy("EN");

  assert.deepEqual(Object.keys(fr.localNavigation.routeLabels), [...SHELL_LOCAL_ROUTE_KEYS]);
  assert.deepEqual(Object.keys(en.localNavigation.routeLabels), [...SHELL_LOCAL_ROUTE_KEYS]);
  assert.equal(getShellRouteLabel(fr, "/avant-vente", "fallback"), "Offres & devis");
  assert.equal(getShellRouteLabel(en, "/avant-vente", "fallback"), "Offers & quotes");
  assert.equal(getShellRouteLabel(en, "/documents/modeles", "fallback"), "Templates");
  assert.equal(getShellRouteLabel(en, "/documents/bibliotheque", "fallback"), "Library & PDF");
  assert.equal(getShellRouteLabel(en, "/not-registered", "fallback"), "fallback");
  assert.equal(getShellModuleLabel(en, "unknown", "fallback"), "fallback");
});

test("resource workspace primary and secondary labels are fully localized", () => {
  const fr = getShellCopy("FR");
  const en = getShellCopy("EN");

  assert.equal(getResourcePrimaryLabel(fr, "/rh/onboarding", "fallback"), "Parcours RH");
  assert.equal(getResourcePrimaryLabel(en, "/rh/onboarding", "fallback"), "HR journey");
  assert.equal(getResourceSecondaryLabel(fr, "/rh/architecture", "fallback"), "Référentiels & organisation");
  assert.equal(getResourceSecondaryLabel(en, "/rh/architecture", "fallback"), "References & organization");
});

test("unsupported shell locales retain the French product default", () => {
  assert.equal(resolveShellLanguage("ES"), "FR");
  assert.equal(getShellCopy("ES").language, "FR");
  assert.equal(getShellCopy("ES").sidebar.help, "Aide");
});

test("legacy AppNav routes are invariant while their labels are localized", () => {
  assert.deepEqual(APP_NAV_ROUTES, [
    "/",
    "/dashboard",
    "/projects",
    "/tasks",
    "/access-denied",
  ]);
  assert.equal(getShellCopy("FR").appNav.routeLabels["/tasks"], "Tâches");
  assert.equal(getShellCopy("EN").appNav.routeLabels["/tasks"], "Tasks");
});

test("tenant switcher status, labels and access failure are localized", () => {
  const fr = getShellCopy("FR").tenantSwitcher;
  const en = getShellCopy("EN").tenantSwitcher;

  assert.equal(fr.platformView, "Vue plateforme");
  assert.equal(en.platformView, "Platform view");
  assert.equal(en.activeOrganization, "Active organization");
  assert.equal(en.chooseOrganization, "Choose an organization");
  assert.equal(en.contextUnavailable, "Context unavailable");
  assert.equal(en.inaccessibleOrganization, "This organization is not accessible.");
});

test("the Founder home shares shell locale and keeps the guarded organization projection", () => {
  const page = source("src/app/platform/page.tsx");
  const home = source("src/components/platform/PlatformHome.tsx");
  const fr = getShellCopy("FR").platformHome;
  const en = getShellCopy("EN").platformHome;

  assert.deepEqual(Object.keys(fr), Object.keys(en));
  for (const key of Object.keys(fr) as (keyof typeof fr)[]) {
    assert.ok(fr[key].length > 0 && en[key].length > 0);
    assert.notEqual(fr[key], en[key]);
  }
  assert.match(home, /getShellCopy\(useShellLanguage\(\)\)/);
  assert.match(home, /tenantId=\{tenant.id\}/);
  assert.match(page, /if \(!context.isFounder\) redirect/);
  assert.match(page, /context.tenants.map\(\(\{ id, name \}\) => \(\{ id, name \}\)\)/);
});

test("shell consumers keep their existing authorization and routing guards", () => {
  const sidebar = source("src/components/layout/Sidebar.tsx");
  const topbar = source("src/components/layout/Topbar.tsx");
  const localNavigation = source("src/components/layout/BusinessLocalNav.tsx");
  const appNavigation = source("src/components/layout/AppNav.tsx");
  const tenantContext = source("src/components/p6/P6TenantContext.tsx");

  for (const text of [sidebar, topbar, localNavigation, appNavigation]) {
    assert.match(text, /useShellLanguage/);
    assert.match(text, /getShellCopy/);
  }
  assert.match(sidebar, /context\.allowedModules\.includes/);
  assert.match(sidebar, /!simulation\.active&&context\.canAdmin/);
  assert.match(sidebar, /navigationSectionsForPersona/);
  assert.match(topbar, /tenantContext\.allowedModules\.includes/);
  assert.match(topbar, /canOpenAdministration = tenantContext\.canAdmin/);
  assert.equal(topbar.match(/getShellRouteLabel\(shellCopy, chapter\.href,/g)?.length, 2);
  assert.match(localNavigation, /ctx\.allowedModules\.includes/);
  assert.match(localNavigation, /links\.some/);
  assert.match(localNavigation, /router\.push/);
  assert.match(appNavigation, /APP_NAV_ROUTES\.map/);
  assert.match(tenantContext, /useShellLanguage/);
  assert.match(tenantContext, /copy\.tenantSwitcher/);
  assert.match(tenantContext, /contextDestination\(tenants, query\.data\?\.isFounder === true, id\)/);
  assert.match(tenantContext, /clearContextCache\(cache\)/);
  assert.match(tenantContext, /router\.push\(destination\)/);
});
