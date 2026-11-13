import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

import { projectActionMenuLabels } from "../../src/lib/projects/actionMenuContract.ts";

const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const projectFiles = readdirSync(new URL("../../src/components/projects/", import.meta.url)).filter((name) => name.endsWith(".tsx"));
const projects = projectFiles.map((name) => source(`src/components/projects/${name}`)).join("\n");
const goldenTable = source("src/components/golden/GoldenTable.tsx");
const dataTable = source("src/components/p6/P6DataTable.tsx");
const specializedGrid = source("src/components/golden/GoldenSpecializedGrid.tsx");
const detail = source("src/components/projects/ProjectDetailPage.tsx");
const management = source("src/components/projects/ProjectManagementPage.tsx");

test("les 12 tables Projet sont classées sans table HTML locale", () => {
  assert.equal((projects.match(/<table\b/g) || []).length, 0);
  assert.match(specializedGrid, /data-business-variant=\{variant\}/);
  assert.match(specializedGrid, /<table aria-label=\{label\}/);
});

test("les vraies tables de données réutilisent GoldenTable", () => {
  assert.match(source("src/components/projects/ProjectAccessPanel.tsx"), /<P6DataTable/);
  assert.match(management, /<P6DataTable\s+label="Synthèse exécutive"/);
  assert.match(management, /<P6DataTable\s+label="Historique et audit"/);
  assert.match(dataTable, /<GoldenTable label=\{label\}[^]*?rows=\{pageRows\}[^]*?actions=\{actions\}/);
  for (const token of ["aria-sort", "ArrowUpDown", "onKeyDown", "data-sticky-actions", "dark:bg-slate-800"]) assert.ok(goldenTable.includes(token));
});

test("les matrices et grilles éditables héritent de la primitive spécialisée", () => {
  for (const label of ["Matrice de performance portefeuille", "Tableau WBS multi-projets", "Besoins en compétences du projet", "Grille de création WBS en série"]) assert.ok(projects.includes(label));
  assert.match(source("src/components/projects/ProjectReferenceUi.tsx"), /<P6DataTable contextKey="project-health" label="Santé du portefeuille projets"/);
  assert.equal((projects.match(/variant="editable-grid"/g) || []).length, 3);
  for (const token of ["golden-table", "focus-within:border-indigo-400", "overflow-auto"]) assert.ok(specializedGrid.includes(token));
});

test("Golden et Projet consomment le même shell Alertes", () => {
  assert.match(source("src/components/golden/GoldenProjectAlerts.tsx"), /<GoldenAlertsShell>/);
  assert.match(source("src/components/projects/ProjectReferenceUi.tsx"), /<GoldenAlertsShell>/);
  const shell = source("src/components/golden/GoldenAlertsShell.tsx");
  for (const token of ["xl:grid-cols-3", "items-stretch", "overflow-y-auto", "alert-summary", "recommendation"]) assert.ok(shell.includes(token));
});

test("tous les drawers Projet passent par GoldenDrawer", () => {
  assert.doesNotMatch(projects, /fixed inset-0/);
  for (const file of ["ProjectDetailPage.tsx", "ProjectManagementPage.tsx", "ProjectSkillRequirementsForm.tsx", "ProjectSpecializedUi.tsx", "ProjectTaskEditDrawer.tsx"]) assert.match(source(`src/components/projects/${file}`), /<GoldenDrawer/);
  const drawer = source("src/components/golden/GoldenPage.tsx");
  for (const token of ["Escape", "aria-modal", "document.body.style.overflow", "previous?.focus", "maxWidthClassName", "footer"]) assert.ok(drawer.includes(token));
});

test("les formulaires Projet réutilisent les actions canoniques", () => {
  for (const file of ["ProjectDetailPage.tsx", "ProjectManagementPage.tsx", "ProjectSkillRequirementsForm.tsx", "ProjectSpecializedUi.tsx", "ProjectTaskEditDrawer.tsx"]) assert.match(source(`src/components/projects/${file}`), /<GoldenFormActions/);
  const forms = source("src/components/golden/GoldenForms.tsx");
  assert.match(forms, /<P6FormFooter onCancel=\{onCancel\} onSave=\{onSave\} busy=\{saving\} disabled=\{disabled\}/);
  const footer = source("src/components/p6/P6FormFooter.tsx");
  for (const token of ["Annuler", "Enregistrer", "onClick={onCancel}", "disabled={disabled||busy}", "!readOnly", "reportValidity()", "createPortal(footer,outlet)"]) assert.ok(footer.includes(token));
});

test("le filtre Détail délègue rendu compteur et reset à GoldenFilterBlock", () => {
  assert.match(detail, /<GoldenFilterBlock/);
  assert.match(detail, /resultCount=\{visibleObjectCount\}/);
  assert.match(detail, /totalCount=\{totalObjectCount\}/);
  assert.match(detail, /onReset=\{\(\) =>/);
  assert.doesNotMatch(detail, /objets visibles/);
});

test("ActionMenu distingue refus et fixture autorisée sans bypass", () => {
  assert.doesNotMatch(projects, /HrActionMenu/);
  assert.deepEqual(projectActionMenuLabels({}), ["Voir"]);
  assert.deepEqual(projectActionMenuLabels({ canEdit: true, canChangeLifecycle: true }), ["Voir", "Modifier", "Archiver"]);
  assert.deepEqual(projectActionMenuLabels({ archived: true, canEdit: true, canChangeLifecycle: true }), ["Voir", "Modifier", "Réactiver"]);
  assert.doesNotMatch(projects, /GRANT_DENIED.*(?:allow|bypass)|founder.*email/i);
  assert.match(source("src/components/ui/ActionMenu.tsx"), /projectActionMenuLabels/);
  assert.match(management, /<ActionMenu label=\{rowTitle\(mode, row\)\}[^\n]+onEdit=\{canManage \? \(\) => onEdit\(row\) : undefined\}[^\n]+onArchive=\{canArchive && !archived[^\n]+onReactivate=\{canArchive && archived/);
  assert.match(management, /actions=\{portfolioPdf && <OnepilotPdfButton disabled=\{!canExport\}[^\n]+config=\{portfolioPdf\}/);
  assert.match(management, /mode === "portfolio" && tab === "pilotage" && pdfScopes.main\?\.table.rows.length[^]*?tables: \[pdfScopes.main.table\]/);
  assert.match(management, /const matchingRows = canonicalRows.filter\(row => p6TableMatchesSearch\(row, searchableColumns, tableContext.search\)[^]*?matchesColumnFilter[^]*?rows:pdfRows.map/);
  assert.match(management, /canExport=\{canExport\}\s+exportConfig=\{\{[^\n]+sheetName: config\[mode\].title/);
  assert.match(dataTable, /<DataExportMenu data=\{visible\}[^\n]+disabled=\{!canExport\|\|!visible.length\}/);
  assert.match(source("src/app/[orgId]/(protected)/projects/page.tsx"), /getGoldenCapabilities/);
});

test("les surfaces spécialisées conservent le contrat sombre", () => {
  assert.match(specializedGrid, /background: "var\(--p6-table-background\)", borderColor: "var\(--p6-table-border\)"/);
  const styles = source("src/components/p6/p6.css");
  for (const token of ["--p6-table-background", "--p6-table-border"]) {
    const light = styles.match(new RegExp(`:root \\{[^\\n]*${token}: ([^;]+);`));
    const dark = styles.match(new RegExp(`\\.dark \\{[^\\n]*${token}: ([^;]+);`));
    assert.ok(light && dark, token);
    assert.notEqual(light[1], dark[1], token);
  }
  assert.match(source("src/components/p6/P6FormFooter.tsx"), /data-p6-form-footer[^\n]+dark:border-slate-700 dark:bg-slate-900/);
  assert.match(source("src/components/golden/GoldenAlertsShell.tsx"), /GoldenBlock/);
  assert.doesNotMatch(specializedGrid, /bg-white(?![^"\n]*dark:bg)/);
});

test("visualisations et responsive conservent leurs shells validés", () => {
  assert.match(source("src/components/projects/ProjectChartPanel.tsx"), /ProjectChartPanel/);
  for (const file of ["ProjectAnalyticsPanel.tsx", "ProjectDetailPage.tsx"]) assert.match(source(`src/components/projects/${file}`), /ProjectChartPanel as HrChartCard/);
  const sidebar = source("src/components/layout/Sidebar.tsx");
  for (const token of ["aria-modal", "Escape", "translate-x-0", "-translate-x-full", "lg:translate-x-0"]) assert.ok(sidebar.includes(token));
});
