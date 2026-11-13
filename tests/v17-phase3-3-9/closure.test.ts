import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { buildProjectReportConfig } from "../../src/lib/projects/projectReport.ts";
import { buildOnepilotPdf } from "../../src/lib/projects/onepilotPdf.ts";

const source = (file: string) =>
  readFileSync(new URL(`../../src/${file}`, import.meta.url), "utf8");

const reportInput = () => ({
  project: { code: "P-TEST", name: "Recette fonctionnelle" },
  context: "Filtres actifs",
  generatedAt: "2026-09-08T12:00:00Z",
  filters: {},
  scopes: {},
  tasks: [{ code: "T-1", name: "Lot réel", progress: 50, status: "in_progress" }],
  actions: [{ code: "A-1", title: "Action réelle", status: "open" }],
  milestones: [{ code: "M-1", name: "Jalon réel", due_date: "2026-09-30" }],
  deliverables: [{ code: "L-1", name: "Livrable réel", status: "open" }],
  risks: [{ code: "R-1", name: "Risque réel", probability: 4, impact: 4, status: "open" }],
  nonconformities: [{ code: "NC-1", title: "Écart réel", status: "open" }],
  skills: [{ skill_code: "SK-1", skill_name: "Compétence réelle", required_level: 3 }],
  gaps: [{ skill_name: "Compétence réelle", gap: 1 }],
  assignments: [{ employee_name: "Ressource réelle", allocation_percent: 50 }],
  financials: [{ period_month: "2026-09-01", bac: 100, ev: 50, ac: 45, pv: 55, spi: 0.91, cpi: 1.11 }],
  satisfaction: [{ survey_month: "2026-09-01", overall_score: 4 }],
  audit: [],
  auditResponses: [],
});

test("shared export capability allows trusted memberships without widening edit", () => {
  const code = source("lib/server/authorization/goldenCapabilities.ts");
  assert.match(code, /authorizeMembershipRoles: action === "export"/);
  assert.match(code, /allowed\("edit"\)/);
  assert.match(code, /Explicit deny still wins inside the server guard/);
});

test("Health uses split Golden identity columns and canonical toolbar order", () => {
  const code = source("components/projects/ProjectReferenceUi.tsx");
  assert.match(code, /label: "N° Projet"[^\n]*ProjectNumberCell[^\n]*\n\s*\{ key: "project", label: "Projet"[^\n]*PrimaryLabelCell/);
  assert.match(code, /<P6DataTable contextKey="project-health" label="Santé du portefeuille projets" rows=\{visibleRows\} columns=\{filteredColumns\} canExport=\{canExport\}[^\n]*exportConfig=/);
  const table = source("components/p6/P6DataTable.tsx");
  // Current product contract: Copy, App Expand, Export share the same action
  // group; export rights and engine are unchanged, only its ordered slot moves.
  assert.match(table, /<P6TableToolbar[^]*<ProjectVisualActions[^]*betweenActions=\{canExport[^]*<DataExportMenu/);
  const visual=source('components/projects/ProjectVisualActions.tsx');
  assert.ok(visual.indexOf('label={`Copier ${label}`}')<visual.indexOf('onClick={toggleFullscreen}'));
  assert.ok(visual.indexOf('onClick={toggleFullscreen}')<visual.indexOf('data-p6-consultation-export'));
});

test("timeline scopes filtered real projects instead of milestone-only ids", () => {
  const code = source("components/projects/ProjectManagementPage.tsx");
  const start = code.indexOf('const projectScope = mode === "timeline"');
  const branch = code.slice(start, code.indexOf("\n    :", start));
  assert.match(branch, /enriched\.projects\.filter/);
  assert.match(branch, /filters\.project === "all" \|\| row\.id === filters\.project/);
  assert.doesNotMatch(branch, /visibleProjectIds\.has/);
});

test("competency action is page-level and drawer footer stays outside the scroll body", () => {
  const detail = source("components/projects/ProjectDetailPage.tsx");
  const form = source("components/projects/ProjectSkillRequirementsForm.tsx");
  const golden = source("components/golden/GoldenPage.tsx");
  const pageHeader = detail.slice(detail.indexOf('<P6PageHeader'),detail.indexOf('<section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">'));
  assert.match(pageHeader, /actions=\{[^]*\{tab === "team" && \([^]*setSkillsEditing\(true\)[^]*Définir les besoins de compétences/);
  assert.equal((form.match(/sticky left-0/g) || []).length, 2);
  assert.match(form, /bodyClassName="overflow-x-hidden"/);
  assert.match(form, /footer=\{<GoldenFormActions/);
  assert.match(golden, /overflow-y-auto[^]*\{children\}[^]*\{footer && <div className="z-20 shrink-0 border-t/);
});

test("competency, deliverable, risk and NC identifiers are split", () => {
  const code = source("components/projects/ProjectDetailPage.tsx");
  assert.match(code, /title="Besoins en compétences"[^]*label: "Référence"[^]*label: "Compétence"/);
  assert.match(code, /title="Livrables et critères d’acceptation"[^]*label: "Référence"[^]*label: "Désignation"/);
  assert.match(code, /title="Registre des risques"[^]*label: "Référence"[^]*label: "Désignation"/);
  assert.match(code, /title="Non-conformités et actions correctives"[^]*label: "Référence"[^]*label: "Désignation"/);
  assert.match(code, /if\(index===0\)return <ProjectNumberCell value=\{text\}/);
});

test("Finance keeps satisfaction before the EVM summary", () => {
  const code = source("components/projects/ProjectDetailPage.tsx");
  const satisfaction = code.indexOf('title="Historique satisfaction"');
  const evm = code.indexOf('title="Synthèse financière et EVM"');
  assert.ok(satisfaction > 0 && evm > satisfaction);
});

test("expanded dark planning has explicit header and sticky surfaces", () => {
  const board = source("components/projects/ProjectGanttBoard.tsx");
  const css = source("components/golden/golden.css");
  assert.match(board, /data-project-planning-header/);
  assert.match(board, /data-project-planning-sticky/);
  assert.match(css, /\.dark \[data-project-planning\]:fullscreen \[data-project-planning-header\]/);
  assert.match(css, /\.dark \[data-project-planning\]:fullscreen \[data-project-planning-sticky\]/);
});

test("official project PDF contains eight chapters and semantic visuals", async () => {
  const config = buildProjectReportConfig(reportInput());
  assert.equal(config.chapters?.length, 8);
  const kinds = config.chapters?.flatMap((chapter) => chapter.charts || []).map((chart) => chart.kind) || [];
  for (const kind of ["donut", "matrix", "timeline", "arrow"] as const) assert.ok(kinds.includes(kind));
  const bytes = await buildOnepilotPdf(config);
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getAuthor(), "ONEPILOT");
  assert.ok(pdf.getPageCount() >= 9);
  const generator = source("lib/projects/onepilotPdf.ts");
  assert.match(generator, /logo_Onepilot_texte\.png/);
  assert.match(generator, /chart\.kind === "donut"/);
  assert.match(generator, /chart\.kind === "matrix"/);
  assert.match(generator, /chart\.kind === "timeline"/);
  assert.match(generator, /chart\.kind === "arrow"/);
});
