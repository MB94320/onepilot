import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const route = "src/app/[orgId]/(protected)";
test("golden reference is inside guarded administration", () => {
  assert.match(read(`${route}/admin/layout.tsx`), /guardOrganizationRoute/);
  assert.match(read(`${route}/admin/design-system/page-reference/page.tsx`), /GoldenProjectPage/);
});
test("overview and nested Project routes retain server authorization", () => {
  assert.match(read(`${route}/projects/overview/page.tsx`), /PILOT_ROUTE_POLICIES.projectDetail/);
  assert.match(read(`${route}/projects/[id]/layout.tsx`), /resource: \{ type: "project", id \}/);
});
test("business routes use the rich detail or actual scoped pilotage records", () => {
  const source = read(`${route}/projects/[id]/[section]/page.tsx`);
  for (const section of ["overview", "detail", "reports", "objectives", "architecture", "resources", "planning", "finance", "quality", "risks", "actions", "deliverables", "access"]) assert.ok(source.includes(section), section);
  assert.match(source, /ProjectPilotagePage/); assert.match(source, /notFound/);
});
test("legacy access is read only and independently server guarded", () => {
  const api = read("src/app/api/organizations/[orgId]/projects/[id]/access-history/route.ts");
  assert.match(api, /PILOT_ROUTE_POLICIES.accessSharing/); assert.match(api, /eq\("organization_id", access.organizationId\)/);
  assert.doesNotMatch(api, /\.insert\(|\.update\(|\.delete\(/);
  assert.doesNotMatch(read("src/components/projects/ProjectDetailPage.tsx"), /<ProjectAccessPanel/);
});
test("avatar uses distinct pages and the canonical subscription account link", () => {
  const topbar = read("src/components/layout/Topbar.tsx");
  for (const suffix of ["/profile", "/preferences", "/security"]) assert.ok(topbar.includes(suffix));
  assert.match(topbar, /getHref\("\/account"\)/);
  assert.match(read("src/components/profile/ProfileFoundationPage.tsx"), /\/account/);
  assert.doesNotMatch(topbar, /\/profil\?section=/);
  for (const suffix of ["preferences", "security", "account"]) assert.ok(fs.existsSync(path.join(process.cwd(), route, suffix, "page.tsx")));
});
test("login has real validation, password reveal, recovery and no demo credentials", () => {
  const source = read("src/app/login/page.tsx");
  for (const feature of ["login(email.trim(), password)", 'type={visible ? "text" : "password"}', "forgot-password", "autoComplete", "required"]) assert.ok(source.includes(feature), feature);
  assert.match(read("src/lib/AuthContext.tsx"), /signInWithPassword/);
  assert.doesNotMatch(source, /demo@|admin@|password123/);
  const callback = read("src/app/auth/callback/route.ts");
  assert.match(callback, /exchangeCodeForSession/);
  assert.match(callback, /intent === "recovery"/);
  assert.match(callback, /!requestedNext\.startsWith\("\/\/"\)/);
});
test("table supports sorting, action menu, arrows, selection and dark sticky cells", () => {
  const source = read("src/components/golden/GoldenTable.tsx");
  for (const token of ["aria-sort", "aria-selected", "ArrowDown", "ArrowUp", "Home", "End", "ActionMenu", "dark:bg-slate-800", "bg-inherit"]) assert.ok(source.includes(token), token);
  const menu = read("src/components/ui/ActionMenu.tsx");
  for (const token of ["Voir", "Modifier", "Archiver", "Réactiver", "Supprimer", "createPortal"]) assert.ok(menu.includes(token), token);
});
test("Golden layout has 4 primary KPI, 4 decision KPI, shared charts and no remote writes", () => {
  const page = read("src/components/golden/GoldenProjectPage.tsx");
  assert.equal((page.match(/<GoldenKpi /g) || []).length, 8);
  assert.match(page, /filterGoldenProjects/); assert.match(page, /buildGoldenAlerts/);
  assert.doesNotMatch(page, /\.insert\(|\.update\(|\.delete\(/);
  const charts = read("src/components/golden/GoldenProjectCharts.tsx");
  for (const type of ["BarChart", "LineChart", "PieChart", "ProjectRiskMatrixGrid"]) assert.ok(charts.includes(type));
});
test("drawer has light backdrop, escape, focus trapping and restoration", () => {
  const source = read("src/components/golden/GoldenPage.tsx");
  for (const token of ["bg-slate-950/20", "Escape", "Tab", "previous?.focus", 'aria-modal="true"']) assert.ok(source.includes(token));
});
test("admin never reads profiles with wildcard or writes profile role", () => {
  const source = read("src/components/admin/AdministrationModulePage.tsx");
  assert.doesNotMatch(source, /from\("profiles"[^\n]*select\("\*"\)/);
  assert.doesNotMatch(source, /email: form.email, role: form.role/);
  assert.doesNotMatch(source, /\|\| "Essentiel"/);
});

test("Golden CSS overrides historical sticky and hover rules only in the intended scope", () => {
  const css = read("src/components/golden/golden.css");
  for (const token of ["main table.golden-table", "--golden-selected", 'tr[aria-selected="true"]', ".dark main .project-module", ".admin-recovery"]) assert.ok(css.includes(token), token);
  assert.match(read("src/components/golden/GoldenTable.tsx"), /className="golden-table/);
});

test("export and management capabilities require server grants and verified organization context", () => {
  const capabilities = read("src/lib/server/authorization/goldenCapabilities.ts");
  assert.match(capabilities, /authorizeMembershipRoles: action === "export"/);
  assert.match(capabilities, /catch \{ return false; \}/);
  assert.match(read(`${route}/admin/design-system/page-reference/page.tsx`), /getGoldenCapabilities/);
  for (const file of ["src/components/layout/Topbar.tsx", "src/components/profile/AccountSubscriptionPage.tsx"]) {
    assert.match(read(file), /fetchCanonicalSubscription/);
    assert.doesNotMatch(read(file), /user_metadata\s*\?\.subscription_plan/);
  }
});
