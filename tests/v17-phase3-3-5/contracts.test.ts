import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const overview = source("src/app/[orgId]/(protected)/projects/overview/page.tsx");
const goldenPage = source("src/components/golden/GoldenPage.tsx");
const goldenTable = source("src/components/golden/GoldenTable.tsx");
const goldenCss = source("src/components/golden/golden.css");
const specialized = source("src/components/golden/GoldenSpecializedGrid.tsx");
const management = source("src/components/projects/ProjectManagementPage.tsx");
const analytics = source("src/components/projects/ProjectAnalyticsPanel.tsx");
const detail = source("src/components/projects/ProjectDetailPage.tsx");
const exportsUi = source("src/components/ui/DataExportMenu.tsx");
const referenceUi = source("src/components/projects/ProjectReferenceUi.tsx");
const wbs = source("src/components/projects/ProjectWbsBoard.tsx");
const visualActions = source("src/components/projects/ProjectVisualActions.tsx");

test("Overview conserve le guard et une dégradation locale plutôt qu’un crash de données", () => {
  assert.match(overview, /guardOrganizationRoute/);
  assert.match(overview, /getGoldenCapabilities/);
  assert.match(source("src/lib/server/authorization/goldenCapabilities.ts"), /catch \{ return false; \}/);
  assert.match(source("src/components/golden/GoldenProjectPage.tsx"), /query\.error[\s\S]*role="alert"[\s\S]*Réessayer/);
});

test("la table canonique verrouille typographie et viewport cinq lignes", () => {
  assert.match(goldenTable, /data-golden-table-viewport/);
  assert.match(goldenTable, /h-\[316px\]/);
  for (const token of ["font-family: inherit", "font-size: .75rem", "font-weight: 700", "line-height: 1.25rem"]) assert.ok(goldenCss.includes(token), token);
  assert.match(goldenTable, /sticky top-0/);
  assert.match(goldenTable, /stickyActions = false/);
  assert.match(goldenCss, /\[data-sticky-actions="true"\] \{ position: sticky; right: 0/);
});

test("les grilles spécialisées utilisent uniquement deux tailles canoniques", () => {
  assert.match(specialized, /variant === "editable-grid" \? "h-\[480px\]" : "h-\[360px\]"/);
  assert.doesNotMatch(`${management}\n${detail}\n${referenceUi}`, /maxHeightClassName=/);
});

test("KPI et blocs partagent dimensions et anatomie Golden", () => {
  assert.match(goldenPage, /data-golden-kpi/);
  assert.match(goldenPage, /flex h-24/);
  assert.ok((goldenPage.match(/min-h-16/g) || []).length >= 2);
});

test("les onglets Détail sont concis et non sécables", () => {
  for (const label of ["Cockpit", "WBS", "Planning", "Compétences", "Finance", "Qualité", "Historique"]) assert.ok(detail.includes(`label: "${label}"`), label);
  for (const forbidden of ["Architecture / WBS", "Équipe & compétences", "Finance & performance", "Historique des accès"]) assert.ok(!detail.includes(`label: "${forbidden}"`), forbidden);
  assert.match(goldenPage, /title=\{label\}[\s\S]*whitespace-nowrap/);
});

test("le header Golden expose PDF sans Excel ni CSV primaire (politique 3.3.6)", () => {
  const goldenHeaderPresentation = exportsUi.slice(exportsUi.indexOf('presentation === "golden-header"'), exportsUi.indexOf("return (", exportsUi.indexOf('presentation === "golden-header"')));
  assert.doesNotMatch(goldenHeaderPresentation, /Export Excel/);
  assert.match(goldenHeaderPresentation, /OnepilotPdfButton/);
  assert.match(source("src/components/projects/OnepilotPdfButton.tsx"), /Export PDF/);
  assert.doesNotMatch(goldenHeaderPresentation, />CSV</);
});

test("Portfolio Pilotage conserve le contenu puis les trois familles Golden", () => {
  const operational = management.indexOf('title={page.title}');
  const summary = management.indexOf('title="Synthèse opérationnelle"');
  const shortcuts = management.indexOf('title="Priorités & raccourcis"');
  const activity = management.indexOf('title="Activité récente"');
  assert.ok(operational >= 0 && operational < summary && summary < shortcuts && shortcuts < activity);
});

test("Analyse décisionnelle est autonome et contient exactement quatre GoldenKpi", () => {
  assert.match(analytics, /GoldenKpi as HrMetricCard/);
  const start = analytics.indexOf('title="Analyse décisionnelle"');
  const end = analytics.indexOf("</GoldenBlock>", start);
  assert.equal((analytics.slice(start, end).match(/<HrMetricCard/g) || []).length, 4);
});

test("l’action compétences est dans le header de page après le PDF", () => {
  assert.match(detail, /<OnepilotPdfButton[\s\S]*\{tab === "team" && \([\s\S]*Définir les besoins de compétences/);
  const tableStart = detail.indexOf('title="Besoins en compétences"');
  assert.doesNotMatch(detail.slice(tableStart, tableStart + 900), /Définir les besoins de compétences/);
});

test("le compteur canonique ne varie jamais au singulier", () => {
  assert.match(goldenPage, /return `\$\{count\} résultats sur \$\{total\}`/);
  assert.doesNotMatch(goldenPage, /résultat\$\{/);
  assert.match(analytics, /formatGoldenResultCount\(count, count\)/);
});

test("les graphiques ont une hauteur normale et étendue commune", () => {
  assert.match(goldenCss, /--golden-chart-height: 360px/);
  assert.match(goldenCss, /calc\(100vh - 9rem\)/);
  assert.match(goldenCss, /height: 100% !important; min-height: 0 !important/);
  assert.match(analytics, /innerRadius="28%"/);
  assert.match(analytics, /outerRadius="52%"/);
  assert.match(analytics, /layout="vertical" align="right" verticalAlign="middle"/);
});

test("la flèche Audit Projet réutilise le composant Qualité validé", () => {
  const projectArrow = source("src/components/projects/ProjectAuditArrow.tsx");
  const qualityArrow = source("src/components/quality/AuditComplianceBoard.tsx");
  assert.match(projectArrow, /import \{ AuditComplianceArrow \}/);
  assert.match(projectArrow, /return <AuditComplianceArrow/);
  assert.match(qualityArrow, /export function AuditComplianceArrow/);
  assert.doesNotMatch(detail, /export function AuditComplianceArrow/);
});

test("la copie WBS dispose d’un rendu sémantique indépendant du DOM graphique", () => {
  assert.match(wbs, /data-visual-kind="wbs"/);
  assert.match(wbs, /data-wbs-task/);
  assert.match(visualActions, /function semanticWbs/);
  assert.match(visualActions, /if \(kind === "wbs"\) return semanticWbs/);
});

test("la table basse Analyse Portfolio utilise le renderer GoldenTable", () => {
  const start = referenceUi.indexOf("export function ProjectHealthTable");
  const block = referenceUi.slice(start);
  assert.match(block, /<GoldenTable/);
  assert.doesNotMatch(block, /<GoldenSpecializedGrid/);
});
