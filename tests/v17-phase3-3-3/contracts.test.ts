import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const goldenPage = source("src/components/golden/GoldenPage.tsx");
const goldenProject = source("src/components/golden/GoldenProjectPage.tsx");
const goldenTable = source("src/components/golden/GoldenTable.tsx");
const goldenCharts = source("src/components/golden/GoldenProjectCharts.tsx");
const management = source("src/components/projects/ProjectManagementPage.tsx");
const detail = source("src/components/projects/ProjectDetailPage.tsx");

test("compteur, reset, tabs et vues sont des contrats Golden partagés", () => {
  assert.match(goldenPage, /formatGoldenResultCount/);
  assert.match(goldenPage, /return `\$\{count\} résultats sur \$\{total\}`/);
  assert.doesNotMatch(goldenPage, /résultat\(s\)/);
  assert.match(goldenProject, /<GoldenTabs items=\{goldenProjectTabs\}/);
  assert.match(goldenProject, /<GoldenViewSwitch value=\{view\}/);
  assert.match(management, /<GoldenFilterBlock/);
  assert.match(management, /<GoldenControlRow/);
});

test("Portfolio et Detail utilisent le moteur GoldenTable", () => {
  assert.match(management, /<GoldenTable\s+rows=\{canonicalRows\}/);
  assert.match(detail, /<GoldenTable\s+rows=\{canonicalRows\}/);
  assert.doesNotMatch(management, /function LegacyDataTable/);
  for (const behavior of ["aria-sort", "ArrowUpDown", "ArrowDown", "ArrowUp", "onKeyDown", "data-sticky-actions", "dark:bg-slate-800"]) assert.ok(goldenTable.includes(behavior));
});

test("drawers et menus réels ne sont plus réimplémentés dans les tables principales", () => {
  assert.match(management, /<GoldenDrawer\s+title=\{rowTitle/);
  assert.match(detail, /<GoldenDrawer\s+title=\{title \|\| "Détail"\}/);
  assert.match(management, /<ActionMenu\s+label=\{rowTitle/);
  assert.match(detail, /<ActionMenu\s+label=\{title \|\| "Détail"\}/);
});

test("les renderers canoniques sont consommés par Overview", () => {
  const cells = source("src/components/golden/GoldenCells.tsx");
  for (const name of ["ProjectNumberCell", "PrimaryLabelCell", "StatusCell", "PriorityCell", "PersonCell", "MoneyCell", "ProgressCell", "CountSignalCell", "AuditScoreCell", "CommentCell"]) assert.match(cells, new RegExp(`export function ${name}`));
  for (const name of ["ProjectNumberCell", "PrimaryLabelCell", "StatusCell", "PersonCell", "MoneyCell", "ProgressCell", "CountSignalCell", "AuditScoreCell", "CommentCell"]) assert.ok(goldenProject.includes(`<${name}`));
});

test("les graphiques Golden, Portfolio et Detail partagent ProjectChartPanel", () => {
  assert.match(goldenCharts, /ProjectChartPanel/);
  assert.match(goldenCharts, /innerRadius="38%" outerRadius="72%"/);
  assert.match(source("src/components/projects/ProjectAnalyticsPanel.tsx"), /ProjectChartPanel as HrChartCard/);
  assert.match(detail, /ProjectChartPanel as HrChartCard/);
  assert.match(source("src/app/globals.css"), /project-visual-expanded \.project-chart-content/);
});

test("matrice, WBS et visuels spécialisés gardent les actions partagées", () => {
  assert.match(goldenCharts, /ProjectRiskMatrixGrid/);
  assert.match(detail, /<ProjectRiskMatrix\s+risks=\{scopedRisks\}/);
  assert.match(source("src/components/projects/ProjectWbsBoard.tsx"), /ProjectVisualActions/);
  assert.match(source("src/components/projects/ProjectVisualActions.tsx"), /ClipboardItem/);
});

test("sidebar mobile et tablette est un drawer accessible", () => {
  const sidebar = source("src/components/layout/Sidebar.tsx");
  const topbar = source("src/components/layout/Topbar.tsx");
  const shell = source("src/components/layout/AppShell.tsx");
  for (const token of ["mobileOpen", "aria-modal", "Fermer la navigation", "Escape", "translate-x-0", "-translate-x-full", "lg:translate-x-0"]) assert.ok(sidebar.includes(token));
  assert.match(sidebar,/key\s*!==\s*['"]Tab['"]/);
  assert.match(topbar, /aria-label="Ouvrir la navigation"/);
  assert.match(topbar, /lg:hidden/);
  assert.match(shell, /onMobileClose/);
  assert.match(shell, /setIsMobileSidebarOpen\(false\)/);
});

test("surface Golden sombre conserve en-tête, première colonne, actions et survol", () => {
  const css = source("src/components/golden/golden.css");
  for (const token of ["--golden-row: var(--p6-table-background)", "--golden-head: var(--p6-table-header)", "tbody tr:hover td", "th:first-child", "td:first-child"]) assert.ok(css.includes(token));
  assert.match(goldenTable, /stickyActions = false/);
  assert.match(css, /thead \[data-sticky-actions="true"\] \{ z-index: 30/);
  assert.match(css, /\[data-sticky-actions="true"\] \{ position: sticky; right: 0; z-index: 10/);
});
