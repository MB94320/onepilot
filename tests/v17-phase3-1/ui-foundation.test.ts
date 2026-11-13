import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { legacyCommerceRedirect } from "../../src/lib/business/legacyCommerceRedirect.ts";

const read = (...parts: string[]) => readFileSync(join(process.cwd(), ...parts), "utf8");

test("commerce legacy routes redirect to the canonical Tiers surface", async () => {
  for (const [route, filter] of [["clients", "role=client"], ["prospects", "role=prospect"], ["fournisseurs", "role=supplier"], ["contacts", "tab=contacts"]] as const) {
    const source = read("src", "app", "[orgId]", "(protected)", route, "route.ts");
    assert.ok(source.includes(`export const GET = legacyCommerceRedirect("${route}")`));
    const response = await legacyCommerceRedirect(route)(new Request("http://localhost/?next=https://example.invalid"), {
      params: Promise.resolve({ orgId: "test/tenant" }),
    });
    assert.equal(response.status, 307);
    assert.equal(response.headers.get("location"), `/test%2Ftenant/commerce/tiers?${filter}`);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  }
  const navigation = read("src", "config", "navigation.ts");
  assert.doesNotMatch(navigation, /href: "\/clients"|href: "\/prospects"/);
});

test("PageHelp exposes the complete pedagogical schema", () => {
  const source = read("src", "components", "ui", "PageHelp.tsx");
  for (const field of ["objective", "audience", "whenToUse", "requiredInputs", "whyItMatters", "howToRead", "howToAnalyze", "recommendedActions", "crossModuleLinks", "commonMistakes", "practicalExample", "glossary"]) assert.match(source, new RegExp(field));
  assert.match(source, /<P6HeaderHelp/);
  const helpPrimitive = read("src", "components", "p6", "P6Primitives.tsx");
  assert.match(helpPrimitive, /function P6HeaderHelp[\s\S]*?<P6Drawer/);
  const dialog = read("src", "components", "ui", "Modal.tsx");
  assert.match(dialog, /role="dialog"/);
  assert.match(dialog, /aria-modal="true"/);
});

test("shared table supports dark mode, keyboard rows, sticky header and states", () => {
  const source = read("src", "components", "ui", "FoundationTable.tsx");
  for (const signal of ["dark:bg-slate-900", "sticky top-0", "aria-selected", "tabIndex={0}", 'event.key === "Enter"', 'event.key === " "', "isLoading", "error", "isEmpty"]) assert.match(source, new RegExp(signal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});

test("theme toggle is class-driven instead of operating-system-only", () => {
  const css = read("src", "app", "globals.css");
  assert.match(css, /@custom-variant dark/);
  assert.match(css, /\.dark\s*\{/);
  assert.doesNotMatch(css, /@media \(prefers-color-scheme: dark\)/);
});

test("profile menu keeps profile as primary path and account as a profile cross-link", () => {
  const topbar = read("src", "components", "layout", "Topbar.tsx");
  for (const route of ["/profil", "/preferences", "/security"]) assert.ok(topbar.includes(route));
  assert.ok(topbar.indexOf('href="/profile"') >= 0 && topbar.indexOf('href="/profile"') < topbar.lastIndexOf('getHref("/account")'));
  assert.ok(read("src", "components", "profile", "ProfileFoundationPage.tsx").includes("/account"));
  assert.match(topbar, /canOpenAdministration/);
});

test("sidebar has no founder email, metadata bypass or development allow-all", () => {
  const sidebar = read("src", "components", "layout", "Sidebar.tsx");
  assert.doesNotMatch(sidebar, /PLATFORM_OWNER_EMAILS|is_super_admin|NODE_ENV|@gmail\.com/);
  assert.match(sidebar, /useP6Tenant/);
  assert.match(read("src", "lib", "server", "auth", "uiContext.ts"), /is_platform_superadmin/);
  assert.match(sidebar, /\/admin/);
});

test("Tiers rows are actionable and Project navigation keeps a server-guarded detail route", () => {
  const tiers = read("src", "components", "commerce", "ThirdPartiesWorkspace.tsx");
  assert.match(tiers, /P6DataTable/);
  assert.match(tiers, /onSelect=\{setSelectedParty\}/);
  assert.match(tiers, /!capabilities.error/);
  assert.match(tiers, /Service d’écriture non activé/);
  assert.match(tiers, /await onChanged\(\)/);
  const project = read("src", "components", "projects", "ProjectManagementPage.tsx");
  assert.match(project, /router\.push\(`\/\$\{encodeURIComponent\(orgId\)\}\/projects\/\$\{row\.id\}`\)/);
});

test("activation candidates are parameterized, time-bounded and roll back", () => {
  const founder = read("docs", "v17-phase3-1", "candidates", "V17_FOUNDER_SUPERADMIN_LOCAL_ACTIVATION_CANDIDATE.sql");
  assert.match(founder, /:'founder_user_id'/);
  assert.match(founder, /access_ends_at/);
  assert.match(founder, /Independent approval is required/);
  assert.match(founder, /ROLLBACK;/);
  assert.doesNotMatch(founder, /@/);
});
