import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const read = (...parts: string[]) => fs.readFileSync(path.join(process.cwd(), ...parts), "utf8");

test("canonical ActionMenu exposes semantic lifecycle states", () => {
  const menu = read("src", "components", "ui", "ActionMenu.tsx");
  for (const token of ["Voir", "Modifier", "Archiver", "Réactiver", "Supprimer", "text-sky-800", "text-emerald-800", "text-amber-800", "text-rose-800"]) assert.ok(menu.includes(token), token);
  assert.match(read("src", "components", "golden", "GoldenTable.tsx"), /<ActionMenu/);
  assert.match(read("src", "components", "golden", "GoldenProjectPage.tsx"), /confirmation, autorisation et contrôle des dépendances/);
});

test("Golden table remains decision focused and drawer retains detail", () => {
  const page = read("src", "components", "golden", "GoldenProjectPage.tsx") + read("src", "components", "golden", "GoldenProjectCard.tsx");
  for (const label of ["CA prévu", "Coûts prévus", "Risques ouverts", "Actions ouvertes", "Livrables ouverts", "NC ouvertes", "Dernier audit", "Fin / échéance"]) assert.ok(page.includes(label), label);
  for (const token of ["forecast_revenue", "forecast_cost", "progress_percent", "overall_score", "executive_comment", "reporting_comment"]) assert.ok(page.includes(token), token);
});

test("semantic block system is stable in light and dark", () => {
  const source = read("src", "components", "golden", "GoldenPage.tsx");
  for (const semantic of ["analysis-scope", "operational", "decision-summary", "recent-activity", "chart", "alert-summary", "alert", "recommendation", "information", "finance", "quality", "risk"]) assert.ok(source.includes(`\"${semantic}\"`), semantic);
  assert.match(source, /dark:from-/);
  assert.match(source, /data-block-semantic/);
});

test("Golden and Project analyses start with four real decision signals", () => {
  const golden = read("src", "components", "golden", "GoldenProjectPage.tsx");
  for (const label of ["Projets à surveiller", "Prévisions à compléter", "Jalons en retard", "Risques critiques ouverts"]) assert.ok(golden.includes(label), label);
  assert.ok(golden.includes('row.forecast_revenue==null||row.forecast_cost==null'));
  const project = read("src", "components", "projects", "ProjectAnalyticsPanel.tsx");
  assert.match(project, /data-decision-indicators="portfolio"/);
  for (const label of ["Projets à surveiller", "Budgets dépassés", "Jalons en retard", "Risques critiques ouverts"]) assert.ok(project.includes(label), label);
});

test("chart actions resize, copy or provide explicit fallback feedback", () => {
  const component = read("src", "components", "projects", "ProjectVisualActions.tsx");
  assert.match(component, /useP6FullscreenSurface\(targetRef/);
  const actions = component + read("src", "components", "p6", "P6FullscreenSurface.tsx") + read("src", "lib", "p6-ui", "analyticsCopy.ts");
  for (const token of ["navigator.clipboard?.write", "ClipboardItem", "downloadPng", "Presse-papiers bloqué", "Copie impossible", "project-visual-expanded", "p6:fullscreen-exit", 'new Event("resize")']) assert.ok(actions.includes(token), token);
  assert.ok(!actions.includes('.requestFullscreen(') && !actions.includes('.exitFullscreen('));
  const charts = read("src", "components", "golden", "GoldenProjectCharts.tsx");
  for (const kind of ["BarChart", "LineChart", "PieChart", "ProjectRiskMatrixGrid"]) assert.ok(charts.includes(kind), kind);
});

test("alerts use three semantic desktop panels without invented rows", () => {
  const alerts = read("src", "components", "golden", "GoldenProjectAlerts.tsx");
  const shell = read("src", "components", "golden", "GoldenAlertsShell.tsx");
  assert.match(alerts, /<GoldenAlertsShell>/);
  assert.match(shell, /xl:grid-cols-3/);
  for (const title of ["Synthèse", "Alertes", "Recommandations"]) assert.ok(alerts.includes(title), title);
  assert.match(alerts, /Aucun signal inventé/);
});

test("profile avatar validates at the authenticated server boundary and profile remains primary", () => {
  const profile = read("src", "components", "profile", "ProfileFoundationPage.tsx");
  for (const token of ["image/jpeg", "image/png", "image/webp", "Remplacer", "Retirer", "AccountAvatar"]) assert.ok(profile.includes(token), token);
  assert.match(read("src", "components", "profile", "AccountAvatar.tsx"), /initials|initial/i);
  const avatarRoute = read("src", "app", "api", "account", "avatar", "route.ts");
  assert.match(avatarRoute, /5 \* 1024 \* 1024/);
  assert.match(avatarRoute, /auth.getUser/);
  assert.match(avatarRoute, /ownPath\(user.id/);
  const topbar = read("src", "components", "layout", "Topbar.tsx");
  assert.ok(topbar.indexOf('href="/profile"') >= 0 && topbar.indexOf('href="/profile"') < topbar.lastIndexOf('getHref("/account")'));
  assert.match(profile, /\/account/);
});

test("Project orders WBS before Planning and access remains transverse", () => {
  const detail = read("src", "components", "projects", "ProjectDetailPage.tsx");
  assert.ok(detail.indexOf('key: "architecture"') < detail.indexOf('key: "planning"'));
  assert.match(detail, /pilotage\/acces-partage\?project=/);
  assert.match(detail, /<PageHelp/);
  assert.doesNotMatch(detail, /<PageTutorial/);
});

test("Quality is contextual while Documents owns storage concerns", () => {
  const navigation = read("src", "config", "navigation.ts");
  assert.match(navigation, /Procédures & preuves/);
  const modulePage = read("src", "components", "platform", "UnifiedModulePage.tsx");
  for (const token of ["fichier", "version", "métadonnées", "ACL", "stockage", "module Documents"]) assert.ok(modulePage.includes(token), token);
});

test("Founder activation stays parameterized, auditable and reversible", () => {
  const sql = read("docs", "v17-phase3-3", "founder-superadmin-activation.sql");
  for (const token of [":'founder_uid'", ":'approver_uid'", ":'activation_reason'", "platform_superadmins", "DELETE FROM", ":'activation_t0'", "ON_ERROR_STOP"]) assert.ok(sql.includes(token), token);
  assert.doesNotMatch(sql, /@[a-z0-9.-]+\.[a-z]{2,}/i);
  assert.match(read("src", "lib", "server", "authorization", "requireOrganizationAccessCore.ts"), /platformSuperadmin/);
});

test("branding reuses existing assets through one component", () => {
  const brand = read("src", "components", "branding", "BrandMark.tsx");
  for (const token of ["/brand/p6one-saas/", "logo-saas", "icon", "light.png", "dark.png"]) assert.ok(brand.includes(token), token);
  assert.doesNotMatch(brand, /logo_Onepilot|MASTER BRAND AVATAR/);
  assert.match(read("src", "components", "auth", "AuthBrandFrame.tsx"), /BrandMark/);
  assert.match(read("src", "components", "layout", "Sidebar.tsx"), /BrandMark/);
});
