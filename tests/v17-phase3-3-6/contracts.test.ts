import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { projectActionMenuLabels } from "../../src/lib/projects/actionMenuContract.ts";
const source = (file: string) => readFileSync(new URL("../../"+file, import.meta.url), "utf8");
const management=source("src/components/projects/ProjectManagementPage.tsx");
const detail=source("src/components/projects/ProjectDetailPage.tsx");
const golden=source("src/components/golden/GoldenProjectPage.tsx");
const table=source("src/components/golden/GoldenTable.tsx");
const filter=source("src/components/hr/HrReferenceUi.tsx");
const exportsUi=source("src/components/ui/DataExportMenu.tsx");
const css=source("src/components/golden/golden.css");
test("le formulaire Projet original reste relié au bouton et à la persistance",()=>{
 assert.match(management,/onClick=\{\(\) => setEditing\(null\)\}/);
 assert.match(management,/export function Form/);
 for(const field of ["project_type","sector_name","business_unit_name","opportunity_number","ordered_budget"]) assert.ok(management.includes(field));
 assert.match(management,/next_project_code/); assert.match(management,/source_type: values.source_id \? "opportunity" : "manual"/);
});
test("le formulaire Compétences complet reste utilisé, sans substitut réduit",()=>{
 assert.match(detail,/skillsEditing/);
 assert.match(detail,/<ProjectSkillRequirementsForm/);
 const form=source("src/components/projects/ProjectSkillRequirementsForm.tsx");
 for(const field of ["initialRows","required_level","minimum_people","planned_hours","justification","removedIds"])assert.ok(form.includes(field));
 assert.match(form,/Sélectionnez au moins une compétence/);
});
test("le header export est PDF uniquement",()=>{
 const header=exportsUi.slice(exportsUi.indexOf('if (presentation === "golden-header")'),exportsUi.indexOf("return (",exportsUi.indexOf('if (presentation === "golden-header")')));
 assert.match(header,/OnepilotPdfButton/); assert.match(source("src/components/projects/OnepilotPdfButton.tsx"),/Export PDF/); assert.doesNotMatch(header,/Export Excel/); assert.doesNotMatch(golden,/Export Excel/);
});
test("PDF et Exporter utilisent le même socle Golden",()=>{
 assert.match(exportsUi,/goldenExcelButtonClassName/); assert.match(source("src/components/projects/OnepilotPdfButton.tsx"),/goldenPdfButtonClassName/);
 const page=source("src/components/golden/GoldenPage.tsx");
 assert.match(page,/goldenPdfButtonClassName = \x60\$\{goldenButtonClassName\}/);
 assert.match(page,/goldenExcelButtonClassName = \x60\$\{goldenButtonClassName\}/);
});
test("les exports locaux utilisent les lignes visibles du tableau propriétaire",()=>{
 assert.match(detail,/data=\{visibleRows\}/); assert.match(management,/data=\{canonicalRows\} columns=\{canonicalColumns\}/);
 assert.match(golden,/data=\{tableRows\} columns=\{columns\}/);
 assert.match(exportsUi,/exportExcel/); assert.match(exportsUi,/exportCsv/);
});
test("les valeurs de badges ne sont plus perdues et les nombres restent numériques",()=>{
 assert.match(detail,/value.type === BusinessBadge/);
 assert.match(detail,/businessBadgeLabel/);
 assert.match(detail,/typeof column.value\(row\) === "number"/);
});
test("menus autorisé, archivé, refusé : contrat exhaustif",()=>{
 assert.deepEqual(projectActionMenuLabels({canEdit:true,canChangeLifecycle:true}),["Voir","Modifier","Archiver"]);
 assert.deepEqual(projectActionMenuLabels({canEdit:true,canChangeLifecycle:true,archived:true}),["Voir","Modifier","Réactiver"]);
 assert.deepEqual(projectActionMenuLabels({}),["Voir"]);
});
test("aucune garde serveur assouplie pour la recette",()=>{
 const capabilities=source("src/lib/server/authorization/goldenCapabilities.ts");
 assert.match(capabilities,/authorizeMembershipRoles: action === "export"/);assert.match(capabilities,/catch \{ return false; \}/);
 assert.match(management,/canManage = false/);assert.match(detail,/canManage = false/);
});
test("les filtres compacts ne réimpriment pas le libellé visible",()=>{
 assert.match(filter,/compact = false/);assert.match(filter,/!compact && <span>\{label\}<\/span>/);
 assert.match(management,/<HrColumnFilterMenu\s+compact/);assert.match(detail,/<HrColumnFilterMenu\s+compact/);
});
test("les options sont dédupliquées à partir des vraies valeurs de colonne",()=>{
 assert.match(filter,/new Set\(values.map/);assert.match(detail,/values=\{rows.map\(\(row\) => textFor\(column, row\)\)\}/);
});
test("activité Portfolio réductible via paire canonique",()=>{
 assert.match(management,/<GoldenCollapseButton open=\{activityOpen\}/);
 assert.match(management,/activityOpen && \(data.audit.length/);
 const summary=source("src/components/golden/GoldenSummary.tsx");assert.match(summary,/Minimize2/);assert.match(summary,/Expand/);
});
test("Recharts garde sa hauteur calculée au lieu du parent technique nul",()=>{
 assert.doesNotMatch(css,/\.recharts-wrapper[^{}]*\{[^}]*height: 100%/);
 assert.match(source("src/app/globals.css"),/recharts-wrapper:not\(:is\(\.golden-page, \.project-module\) \*\)/);
});
test("radar et graphiques de détail utilisent une hauteur responsive",()=>{
 assert.doesNotMatch(detail,/<ResponsiveContainer[^>]+height=\{300\}/);
 assert.match(detail,/title="Radar compétences besoin \/ équipe"[\s\S]*height="100%"/);
});
test("table canonique conserve viewport et sticky header",()=>{
 assert.match(table,/h-\[316px\]/);assert.match(table,/sticky top-0/);
});
test("Portfolio et Overview réutilisent le renderer de synthèse",()=>{
 assert.match(management,/<GoldenSummaryValues/);assert.match(golden,/<GoldenSummaryValues/);
 for(const label of ["Risques","Actions","Livrables","NC","Audit"])assert.ok(management.includes('["'+label+'",'));
 assert.match(management,/table\("project_audits"\)/);
});
