import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PDFDocument} from "pdf-lib";
import {buildProjectReportConfig} from "../../src/lib/projects/projectReport.ts";
import {buildOnepilotPdf} from "../../src/lib/projects/onepilotPdf.ts";
import {filterGoldenProjects,emptyProjectFilters,type GoldenProject} from "../../src/lib/projects/goldenModel.ts";
const source=(file:string)=>readFileSync(new URL("../../src/"+file,import.meta.url),"utf8");
const empty=()=>({project:{code:"P-TEST",name:"Recette"},context:"Local",generatedAt:"2026-09-04T12:00:00Z",filters:{},scopes:{},tasks:[],actions:[],milestones:[],deliverables:[],risks:[],nonconformities:[],skills:[],gaps:[],assignments:[],financials:[],satisfaction:[],audit:[],auditResponses:[]});

test("Project PDF includes all eight chapters even before visiting another tab",async()=>{
 const config=buildProjectReportConfig(empty());assert.equal(config.chapters?.length,8);
 for(const [i,title] of ["Synthèse projet","Cockpit / santé","WBS / planning","Compétences","Qualité / risques","Finance / EVM","Alertes","Recommandations"].entries())assert.equal(config.chapters?.[i].title,`${i+1}. ${title}`);
 const bytes=await buildOnepilotPdf(config);const pdf=await PDFDocument.load(bytes);assert.equal(pdf.getAuthor(),"ONEPILOT");assert.ok(pdf.getPageCount()>=9);
});
test("PDF narratives preserve unknown data and never report healthy missing metrics",()=>{
 const report=buildProjectReportConfig(empty());assert.equal(report.kpis[0].value,null);assert.match(report.chapters![1].summary!.join(" "),/non disponible/);assert.doesNotMatch(report.chapters![1].summary!.join(" "),/atteint la valeur/);
});
test("PDF signals follow recorded risks, open NC, overdue work and financial variance",()=>{
 const report=buildProjectReportConfig({...empty(),financials:[{spi:.8,cpi:.7,bac:100,ac:150}],risks:[{inherent_score:12,status:"open"},{inherent_score:0,probability:5,impact:5,status:"open"}],nonconformities:[{status:"open"},{status:"closed"}],deliverables:[{status:"open",planned_date:"2026-01-01"},{status:"delivered",planned_date:"2026-01-01"}],gaps:[{gap:2}]});
 const text=report.chapters![6].summary!.join(" ");assert.match(text,/1 risque/);assert.match(text,/1 non-conformité/);assert.match(text,/1 livrable/);assert.match(text,/dépassé de 50/);assert.ok(report.chapters![7].summary!.length>=4);
});
test("PDF reuses exact locally filtered tables, charts and named filters",()=>{
 const table={title:"Besoins en compétences",columns:["Compétence"],rows:[["Visible seulement"]]};
 const report=buildProjectReportConfig({...empty(),scopes:{"Besoins en compétences":{table,ids:["visible"],filters:{Compétence:["Visible seulement"]}}},skills:[{id:"visible",skill_name:"Visible seulement",required_level:3},{id:"hidden",skill_name:"Ne pas exporter",required_level:4}]});
 assert.deepEqual(report.chapters![3].tables![1],table);assert.deepEqual(report.filters["Besoins en compétences / Compétence"],["Visible seulement"]);
 assert.equal(report.chapters![3].charts![0].values.length,1);assert.match(report.chapters![3].summary![0],/^1 besoin/);
});
test("Portfolio PDF scope follows table filters while Timeline keeps every filtered real project",()=>{
 const management=source("components/projects/ProjectManagementPage.tsx");assert.match(management,/const visibleProjectIds = new Set\(/);assert.match(management,/const projectScope = mode === "timeline"/);assert.match(management,/filters\.project === "all" \|\| row\.id === filters\.project/);assert.match(management,/visibleProjectIds\.has\(String\(row\.id\)\)/);
});
test("archived project remains discoverable without overwriting its stored status",()=>{
 const project={id:"p",code:"P",name:"Projet",status:"completed",archived_at:"2026-09-04",client_label:"",manager_name:""} as GoldenProject;
 assert.equal(filterGoldenProjects([project],emptyProjectFilters).length,0);assert.equal(filterGoldenProjects([project],{...emptyProjectFilters,status:"archived"}).length,1);assert.equal(project.status,"completed");
});
test("restored full forms expose inspection while retaining save denial",()=>{
 const management=source("components/projects/ProjectManagementPage.tsx"),detail=source("components/projects/ProjectDetailPage.tsx"),skills=source("components/projects/ProjectSkillRequirementsForm.tsx");
 assert.match(management,/canManage \|\| mode === "portfolio"/);assert.match(management,/canSave=\{canManage\}/);assert.match(management,/if \(!canSave\) return/);
 assert.match(detail,/<OnepilotPdfButton[^]*\{tab === "team" && \([^]*Définir les besoins de compétences/);assert.match(detail,/\{skillsEditing &&/);assert.match(skills,/disabled=\{!canSave\}/);assert.match(skills,/if \(!canSave\) return/);
});
test("immutable journal has no mutation hooks and editable audit answers stay scoped",()=>{
 const detail=source("components/projects/ProjectDetailPage.tsx"),form=source("components/projects/ProjectEntityForm.tsx");const journal=detail.slice(detail.indexOf('title="Audit et conformité projet"'),detail.indexOf('title="Référentiel et résultats détaillés de l’audit"'));
 assert.doesNotMatch(journal,/onEdit=|onArchive=|onRestore=/);assert.doesNotMatch(form,/project_audit_events/);assert.match(form,/row.organization_id!==organizationId/);assert.match(form,/mutateProjectRecord\(\{orgId:organizationId,projectId/);
});
test("Finance final order is charts, satisfaction, EVM, definitions",()=>{
 const detail=source("components/projects/ProjectDetailPage.tsx");const markers=['title="Comparaison','title="Historique satisfaction"','title="Synthèse financière et EVM"','title="Définitions des indicateurs"'];
 const positions=markers.slice(1).map(x=>detail.indexOf(x));assert.ok(positions.every(x=>x>0));assert.ok(positions[0]<positions[1]&&positions[1]<positions[2]);assert.ok(detail.lastIndexOf('</HrChartCard>',positions[0])<positions[0]);
});
test("sticky edge fix targets canonical table headers; export and menu portals remain interactive",()=>{
 const css=source("components/golden/golden.css");assert.match(css,/main table.golden-table thead th:first-child, main table.golden-table thead th:last-child \{ background-color: var\(--golden-head\) !important/);
 for(const file of ["components/ui/ActionMenu.tsx","components/ui/DataExportMenu.tsx"]){const code=source(file);assert.match(code,/document.fullscreenElement \|\| document.body/);assert.match(code,/400/);}
});
test("Quality identifiers and semantic statuses use the Golden cell renderers",()=>{
 const detail=source("components/projects/ProjectDetailPage.tsx");assert.match(detail,/if\(index===0\)return <ProjectNumberCell/);assert.match(detail,/value.type === HrStatusBadge[^]*return <StatusCell/);assert.match(detail,/label: "Référence", value: \(row\) => row.question_code/);
});
