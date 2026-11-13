import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { planningProgress } from "../../src/lib/projects/planningProgress.ts";
import { filterTableRows } from "../../src/lib/projects/tableFilters.ts";
import { buildOnepilotPdf } from "../../src/lib/projects/onepilotPdf.ts";
const source=(p:string)=>readFileSync(new URL("../../src/"+p,import.meta.url),"utf8");
const management=source("components/projects/ProjectManagementPage.tsx");
const detail=source("components/projects/ProjectDetailPage.tsx");
const overview=source("components/golden/GoldenProjectPage.tsx");
const exporter=source("components/ui/DataExportMenu.tsx");

test("planning: future, first day, midpoint, overdue and completion",()=>{
 assert.equal(planningProgress("2026-09-10","2026-09-20","planned","2026-09-04"),0);
 assert.equal(planningProgress("2026-09-10","2026-09-20","active","2026-09-10"),0);
 assert.equal(planningProgress("2026-09-10","2026-09-20","active","2026-09-15"),50);
 assert.equal(planningProgress("2026-09-10","2026-09-20","active","2026-10-01"),100);
 assert.equal(planningProgress(null,null,"completed"),100);
});
test("planning: missing/reversed/invalid dates are unknown; zero-day case defined",()=>{
 assert.equal(planningProgress(null,"2026-09-20"),null);
 assert.equal(planningProgress("bad","2026-09-20"),null);
 assert.equal(planningProgress("2026-09-20","2026-09-10"),null);
 assert.equal(planningProgress("2026-09-10","2026-09-10","active","2026-09-10"),100);
});
test("filters: AND across columns, actual distinct values, no input mutation",()=>{
 const rows=[{id:"a",priority:"high",progress:25},{id:"b",priority:"high",progress:50},{id:"c",priority:"low",progress:25}];
 const columns=[{key:"priority",value:(r:typeof rows[number])=>r.priority},{key:"progress",value:(r:typeof rows[number])=>r.progress}];
 assert.deepEqual(filterTableRows(rows,columns,{priority:["high"],progress:["25"]}),[rows[0]]);
 assert.equal(rows.length,3);
 assert.equal(filterTableRows(rows,columns,{}).length,3);
 assert.equal(filterTableRows(rows,columns,{priority:["nonexistent"]}).length,0);
});
test("Overview: canonical filter button, filtered Excel/CSV dataset",()=>{
 assert.match(overview,/GoldenColumnFilter/); assert.match(overview,/data=\{tableRows\}/);
 const filter=source("components/golden/GoldenColumnFilter.tsx");
 assert.match(filter,/<Filter className=/);assert.match(filter,/new Set\(values/);
 assert.match(exporter,/XLSX\.writeFile/);assert.match(exporter,/exportCsv/);
});
test("menus: native fullscreen portal plus fallback overlay priority",()=>{
 const menu=source("components/ui/ActionMenu.tsx");
 assert.match(menu,/document\.fullscreenElement \|\| document\.body/);assert.match(menu,/400/);
 assert.match(source("components/golden/GoldenPage.tsx"),/z-\[500\]/);
});
test("Portfolio: original full creation form retained and permission gated",()=>{
 assert.match(management,/export function Form/);assert.match(management,/mode !== "timeline" && \(canManage \|\| mode === "portfolio"\)/);assert.match(management,/if \(!canSave\) return/);assert.match(management,/canSave=\{canManage\}/);
 for(const field of ["sector_name","business_unit_name","project_type","source_id","client_id","manager_id","description"])assert.ok(management.includes(field));
});
test("Portfolio: same card primitive; status/priority/progress filter values",()=>{
 assert.match(management,/<GoldenProjectCard/);assert.match(overview,/<GoldenProjectCard/);
 assert.match(management,/value\.type === PriorityCell/);assert.match(management,/value\.type === StatusCell/);
 assert.match(management,/planningProgress\(row.start_date, row.end_date, row.status\)/);
});
test("Portfolio: toolbar on block title line; count numeric",()=>{
 assert.match(management,/counter=\{canonicalRows.length\}[^\n]*right=\{/);
 assert.match(management,/canArchive && !archived/);assert.match(management,/canArchive && archived/);
});
test("all generic detail exports share local filtered rows and numeric count",()=>{
 assert.match(detail,/counter=\{visibleRows.length\}/);assert.match(detail,/data=\{visibleRows\}/);
 assert.match(detail,/columns=\{exportColumns\}/);assert.match(detail,/HrColumnFilterMenu/);
});
test("three competency tables remain individually exportable",()=>{
 for(const title of ["Équipe et plan de charge","Besoins en compétences","Écarts et plan de développement"])assert.ok(detail.includes('title="'+title+'"'));
 assert.match(detail,/rows=\{scopedSkills\}/);
});
test("five quality tables remain individually exportable",()=>{
 for(const title of ["Livrables et critères d’acceptation","Registre des risques","Qualité et efficacité","Audit et conformité projet","Référentiel et résultats détaillés de l’audit"])assert.ok(detail.includes('title="'+title+'"'));
 assert.doesNotMatch(source("components/projects/ProjectRiskMatrix.tsx"),/DataExportMenu/);
});
test("competency: full form, validation, scoped updates, callback",()=>{
 const form=source("components/projects/ProjectSkillRequirementsForm.tsx");
 for(const field of ["skill_id","required_level","minimum_people","importance","planned_hours","justification"])assert.ok(form.includes(field));
 assert.match(form,/Sélectionnez au moins une compétence/);assert.match(form,/mutateProjectRecord\(\{orgId:organizationId,projectId/);
 assert.match(form,/onSaved\(\)/);assert.match(form,/onClose\(\)/);
});
test("Finance history uses the shared ProjectTable and export pipeline",()=>{
 assert.match(detail,/<ProjectTable\s+title="Historique satisfaction"/);
 assert.ok(detail.indexOf('title="Définitions des indicateurs"')>detail.indexOf("Synthèse financière"));
});
test("WBS uses canonical table, filtered export, same selection and actions",()=>{
 const wbs=source("components/projects/ProjectWbsBoard.tsx");
 for(const required of ["GoldenTable","GoldenColumnFilter","visibleRows","ActionMenu","goldenSelectedButtonClassName","ProjectVisualActions"])assert.ok(wbs.includes(required),required);
});
test("PDF header excludes Excel and print; retains semantic PDF button",()=>{
 assert.doesNotMatch(source("components/projects/OnepilotPdfButton.tsx"),/window.print/);
 assert.match(source("components/projects/OnepilotPdfButton.tsx"),/Export PDF/);
 assert.match(exporter,/OnepilotPdfButton/);
});
test("PDF scope: Portfolio and Detail publish exact table datasets including local filters",()=>{
 for(const p of [management,detail]){assert.match(p,/ProjectPdfScopeContext.Provider/);assert.match(p,/useProjectPdfScope/);assert.match(p,/Object.values\(pdfScopes\)|buildProjectReportConfig/);}
 assert.match(overview,/rows:tableRows.map/);
 const scope=source("components/projects/ProjectPdfScope.tsx");assert.match(scope,/delete next\[key\]/);
});
test("PDF engine generates a branded A4 document with real pages",async()=>{
 const bytes=await buildOnepilotPdf({title:"Revue TEST",subtitle:"Périmètre local",context:"Organisation TEST",generatedAt:"2026-09-04T10:00:00Z",filters:{Projet:["TEST-P-1"]},kpis:[{label:"Projets",value:1}],tables:[{title:"Projets",columns:["Code","Libellé"],rows:[["TEST-P-1","Projet filtré"]]}],charts:[{title:"Avancement",legend:"Pourcentage",values:[{label:"TEST-P-1",value:25}]}]});
 assert.ok(bytes.length>1000); const pdf=await PDFDocument.load(bytes);
 assert.equal(pdf.getTitle(),"Revue TEST");assert.equal(pdf.getAuthor(),"ONEPILOT");
 assert.equal(pdf.getPageCount(),3);assert.ok(Math.abs(pdf.getPage(0).getWidth()-595.28)<.1);
});
test("PDF long tables paginate and empty datasets remain valid",async()=>{
 const bytes=await buildOnepilotPdf({title:"Longue table",subtitle:"TEST",context:"TEST",filters:{},kpis:[],tables:[{title:"Table",columns:["Code","Texte"],rows:Array.from({length:120},(_,i)=>[i,"Texte métier ".repeat(12)])},{title:"Vide",columns:[],rows:[]}]});
 const pdf=await PDFDocument.load(bytes);assert.ok(pdf.getPageCount()>4);
});


test("health: preserve project identity after metric merges; default Voir opens a drawer",()=>{
  assert.match(detail,/\.\.\.latestFinance,\s+id: project\.id,\s+code: project\.code,\s+name: project\.name/);
  const health=source("components/projects/ProjectReferenceUi.tsx");
  assert.match(health,/setSelectedId\(row\.id\)/);
  assert.match(health,/<GoldenDrawer title=\{title\}/);
  assert.doesNotMatch(health,/window\.location\.assign/);
});
