import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { projectPrioritySemantic, projectStatusSemantic } from "../../src/lib/projects/projectSemantics.ts";

const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const golden = source("src/components/golden/GoldenProjectPage.tsx");
const goldenPage = source("src/components/golden/GoldenPage.tsx");
const actions = source("src/components/ui/ActionMenu.tsx");
const management = source("src/components/projects/ProjectManagementPage.tsx");
const detail = source("src/components/projects/ProjectDetailPage.tsx");
const matrix = source("src/components/projects/ProjectRiskMatrix.tsx");
const charts = source("src/components/projects/ProjectVisualActions.tsx") + source("src/components/p6/P6FullscreenSurface.tsx");
const profile = source("src/components/profile/ProfileFoundationPage.tsx");

test("statuts canoniques et libellés français", () => {
  assert.deepEqual(["open", "planned"].map((value) => projectStatusSemantic(value).tone), ["sky", "sky"]);
  assert.deepEqual(["active", "in_progress"].map((value) => projectStatusSemantic(value).tone), ["emerald", "amber"]);
  assert.deepEqual(["closed", "done", "validated"].map((value) => projectStatusSemantic(value).tone), ["emerald", "emerald", "emerald"]);
  assert.equal(projectStatusSemantic("blocked").label, "Bloqué");
  assert.equal(projectStatusSemantic("archived").tone, "slate");
});

test("priorités canoniques et libellés français", () => {
  assert.deepEqual(["low", "medium", "high"].map((value) => projectPrioritySemantic(value).tone), ["sky", "amber", "rose"]);
  assert.deepEqual(["low", "medium", "high"].map((value) => projectPrioritySemantic(value).label), ["Faible", "Moyenne", "Haute"]);
});

test("carte Projet entière ouvrable et menu indépendant", () => {
  const card = source("src/components/golden/GoldenProjectCard.tsx");
  assert.match(card, /role="button" aria-label=\{`Voir le projet/);
  assert.match(card, /tabIndex=\{0\} onClick=\{\(\) => onView\(\)\}/);
  assert.match(card, /onClick=\{\(event\) => event\.stopPropagation\(\)\}/);
});

test("ActionMenu canonique sur Projet réel", () => {
  assert.match(management, /import ActionMenu from "@\/components\/ui\/ActionMenu"/);
  for (const label of ["Voir", "Modifier", "Réactiver", "Supprimer"]) assert.match(actions, new RegExp(`label: "${label}"`));
  assert.match(actions, /archiveLabel = "Archiver"/);
});

test("archivage et réactivation suivent l'état réel", () => {
  assert.match(management, /archived=\{archived\}/);
  assert.match(
    management,
    /onReactivate=\{canArchive && archived \? onRestore : undefined\}/,
  );
  assert.match(golden, /archived=\{Boolean\(row\.archived_at\)\}/);
});

test("drawer Projet couvre le contrat de lecture", () => {
  for (const label of ["Identité et pilotage", "Dates", "Finance", "Risques, actions et qualité", "Audit et métadonnées métier", "Liens métier"]) assert.ok(golden.includes(label));
});

test("édition Projet préremplie et persistée par le flux existant", () => {
  assert.match(management, /row\?\.name \|\| row\?\.title/);
  assert.match(management, /await mutateProjectRecord\(/);
  assert.match(source("src/lib/projects/projectMutations.ts"), /\/api\/organizations\//);
});

test("activité récente repliable", () => {
  assert.match(golden, /activityOpen/);
  assert.match(golden, /aria-expanded=\{activityOpen\}/);
});

test("table Overview conforme à la décision finale", () => {
  for (const label of ["N° Projet", "Projet", "Client", "Statut", "Pilote", "Budget", "Consommé", "Avancement", "Risques", "Actions", "Livrables", "NC", "Dernier audit", "Commentaires"]) assert.ok(golden.includes(`label: "${label}"`));
});

test("matrice de risques unique et réutilisée", () => {
  assert.ok(matrix.includes("Matrice des risques 4 × 4"));
  assert.match(detail, /<ProjectRiskMatrix\s+risks=\{scopedRisks\}/);
  assert.match(source("src/components/projects/ProjectAnalyticsPanel.tsx"), /<ProjectRiskMatrixGrid risks=\{risks\}/);
  assert.match(source("src/components/platform/OperationalModulePage.tsx"), /<ProjectRiskMatrix risks=\{risks\}/);
});

test("légendes, copie et agrandissement de secours", () => {
  assert.match(charts, /recharts-legend-item-text/);
  assert.match(charts, /project-visual-expanded/);
  assert.match(charts, /Plein écran refusé · panneau agrandi/);
});

test("Portfolio conserve métier et adopte les fondations Golden", () => {
  assert.match(management, /GoldenHeader as PageHeader,[\s\S]*GoldenKpi as HrMetricCard/);
  assert.match(management, /ActionMenu/);
  assert.match(goldenPage, /priority-shortcuts/);
});

test("libellés métier visibles restent français", () => {
  for (const forbidden of [">High<", ">Medium<", ">Low<", ">Open<", ">Closed<", ">Blocked<"]) assert.ok(!`${golden}${management}${detail}`.includes(forbidden));
});

test("profil: aperçu photo et édition selon permission", () => {
  assert.match(profile, /image\/png,image\/jpeg,image\/webp/);
  assert.match(source("src/app/api/account/avatar/route.ts"), /5 \* 1024 \* 1024/);
  assert.match(profile, /\/api\/account\/avatar/);
  for (const label of ["Modifier", "Remplacer", "Retirer"]) assert.ok(profile.includes(label));
  assert.match(profile, /<GoldenFormActions/);
  const formActions = source("src/components/golden/GoldenForms.tsx");
  for (const label of ["Enregistrer", "Annuler"]) assert.ok(formActions.includes(label));
  assert.match(profile, /\/api\/account\/profile/);
});

test("les surfaces responsive utilisent des paliers mobile, tablette et desktop", () => {
  assert.match(golden, /sm:grid-cols-2/);
  assert.match(golden, /md:grid-cols-2/);
  assert.match(golden, /xl:grid-cols-3/);
});
