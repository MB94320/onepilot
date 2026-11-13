import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  formatPilotageReportDate,
  formatPilotageReportPercent,
  getPilotageReportsCopy,
  pilotageReportFormError,
  pilotageReportFrequencyLabel,
  pilotageReportStatusLabel,
  pilotageReportTypeLabel,
} from "../../src/components/pilotage/pilotageReportsCopy.ts";
import {readPilotageReportSelection} from "../../src/lib/pilotage/projectScope.ts";
import {getPilotageSignalsCopy} from "../../src/components/pilotage/pilotageSignalsCopy.ts";

test("Rapports Pilotage has a complete FR/EN visible contract without changing technical values", () => {
  const fr = getPilotageReportsCopy("FR");
  const en = getPilotageReportsCopy("EN");
  assert.equal(fr.page.title, "Rapports & tableaux de bord");
  assert.equal(en.page.title, "Reports & dashboards");
  assert.equal(en.page.preview, "Preview");
  assert.equal(en.kpis.activeObjectives, "Active objectives");
  assert.equal(en.tutorial.analysisTitle, "How to read");
  assert.equal(en.sources.pipeline, "Pipeline source · Commerce");
  assert.equal(en.finality.title, "Business purpose of reports");
  assert.equal(en.analysis.objectivesTitle, "Objective progress and confidence");
  assert.match(en.analysis.financeDescription, /^Source:/);
  assert.match(en.analysis.portfolioDescription, /^Source:/);
  assert.equal(en.alerts.title, "Pilotage alerts");
  assert.match(en.alerts.description, /^Sources:/);
  assert.equal(en.form.executiveSummary, "Executive summary");
  assert.equal(en.form.save, "Save");
  assert.deepEqual(Object.keys(fr.form.reportTypes), Object.keys(en.form.reportTypes));
  assert.deepEqual(Object.keys(fr.form.frequencies), Object.keys(en.form.frequencies));
  assert.deepEqual(Object.keys(fr.form.statuses), Object.keys(en.form.statuses));
});

test("report details restore only an unambiguous report ID from the current scoped rows",()=>{
 const id="f5100000-0000-4000-8000-000000000001";
 assert.deepEqual(readPilotageReportSelection(new URLSearchParams()),{requested:false,id:null});
 assert.deepEqual(readPilotageReportSelection(new URLSearchParams("pilotage_report="+id.toUpperCase())),{requested:true,id});
 assert.deepEqual(readPilotageReportSelection(new URLSearchParams("pilotage_report="+id+"&pilotage_report="+id)),{requested:true,id:null});
 assert.deepEqual(readPilotageReportSelection(new URLSearchParams("pilotage_report=external")), {requested:true,id:null});
 const source=readFileSync("src/components/pilotage/PilotageModulePage.tsx","utf8");
 assert.match(source,/rows\.find\(row => row\.id === selectedId\)/);
 assert.match(source,/setWorkspace\(\{pilotage_report:""\}\)/);
 assert.match(source,/reportSelection\?\.requested && !selectedInScope/);
 assert.equal(getPilotageReportsCopy("EN").recordSelection.back,"Back to the reports register");
});

test("report type, frequency, status, dates and measured percentages are localized", () => {
  assert.equal(pilotageReportTypeLabel("executive", "FR"), "Exécutif");
  assert.equal(pilotageReportTypeLabel("executive", "EN"), "Executive");
  assert.equal(pilotageReportFrequencyLabel("on_demand", "EN"), "On demand");
  assert.equal(pilotageReportStatusLabel("in_progress", "EN"), "In progress");
  assert.equal(pilotageReportStatusLabel("published", "FR"), "Publié");
  assert.equal(formatPilotageReportPercent(0, "EN"), "0 %");
  assert.equal(formatPilotageReportPercent(null, "EN"), "Unavailable");
  assert.equal(formatPilotageReportDate("2026-11-13", "FR"), "13/11/2026");
  assert.equal(formatPilotageReportDate("2026-11-13", "EN"), "11/13/2026");
  assert.equal(pilotageReportFormError("Renseignez le titre.", "EN"), "Enter a title.");
  assert.equal(pilotageReportFormError("Saisissez une date valide.", "EN"), "Enter a valid date.");
  assert.equal(pilotageReportFormError("Saisissez un pourcentage entre 0 et 100.", "EN"), "Enter a percentage from 0 to 100.");
  assert.equal(pilotageReportFormError("La fin de période doit suivre son début.", "EN"), "The period end must be after its start.");
});

test("Pilotage Reports consumes the typed dictionary across the reported browser gaps", () => {
  const source = readFileSync("src/components/pilotage/PilotageModulePage.tsx", "utf8");
  assert.match(source, /const language=useP6SelectorLanguage\(\)/);
  assert.match(source, /mode === "reports" \? reportCopy\.page : mode === "objectives" \? objectiveCopy\.objectivePage/);
  assert.match(source, /const tutorial = mode === "objectives" \? objectiveCopy\.objectiveTutorial : reportCopy\.tutorial/);
  assert.match(source, /reportCopy\.kpis\.activeObjectives/);
  assert.match(source, /reportCopy\.form\.executiveSummary/);
  assert.match(source, /reportCopy\.sources\.pipeline/);
  assert.match(source, /reportCopy\.finality\.title/);
  assert.match(source, /reportCopy\.analysis\.financeDescription/);
  assert.match(source, /reportCopy\.analysis\.portfolioDescription/);
  assert.match(source, /reportCopy\.alerts\.unavailableDescription/);
  assert.match(source, /<P6ChartGrid>/);
  assert.doesNotMatch(source, /className="p6-analytics-grid"/);
  assert.match(source, /pilotageReportStatusLabel\(row\.status,language\)/);
  assert.match(source, /formatPilotageReportPercent\(row\.reliability_percent,language\)/);
  assert.match(source, /selectedInScope && !canShowForm && <P6Drawer/);
  assert.match(source, /reportCopy\.form\.decisions.*reportCopy\.form\.recommendedActions/);
});

test("Objectifs connects localised actions, filters, form, cards, alerts and source links", () => {
  const fr = getPilotageSignalsCopy("FR");
  const en = getPilotageSignalsCopy("EN");
  assert.equal(en.objectivePage.title, "Strategic objectives");
  assert.equal(en.objectiveRegisterUi.view, "View objective");
  assert.equal(en.fields.unit, "Measurement unit");
  assert.equal(en.objectiveFinality.title, "Tracking objectives");
  assert.deepEqual(Object.keys(fr.axes), Object.keys(en.axes));
  assert.deepEqual(Object.keys(fr.statuses), Object.keys(en.statuses));
  assert.equal(pilotageReportFormError("L’échéance doit suivre le début de l’objectif.", "EN", en.objectiveValidation), en.objectiveValidation.dateOrder);
  assert.equal(pilotageReportFormError("Renseignez une valeur numérique pour chaque mesure.", "EN", en.objectiveValidation), en.objectiveValidation.measure);
  assert.equal(pilotageReportFormError("PILOTAGE_WRITE_DENIED", "EN"), getPilotageReportsCopy("EN").form.validation.denied);
  assert.doesNotMatch(pilotageReportFormError("internal schema error", "EN"), /schema/);
  const source = readFileSync("src/components/pilotage/PilotageModulePage.tsx", "utf8");
  const route = readFileSync("src/app/[orgId]/(protected)/pilotage/objectifs/page.tsx", "utf8");
  assert.match(route, /mode="objectives"/);
  assert.match(source, /objectiveCopy\.objectiveRegisterUi\.title/);
  assert.match(source, /objectiveCopy\.statuses\[value as keyof/);
  assert.match(source, /objectiveCopy\.fields\.unit/);
  assert.match(source, /String\(row\.baseline_value \?\? ""\)/);
  assert.match(source, /<P6ColumnFilter/);
  assert.match(source, /<P6CardGrid/);
  assert.match(source, /<P6EntityCard/);
  assert.match(source, /<P6BusinessAlert/);
  assert.match(source, /active\?\.id===data\.organization\.id && allowedModules\.includes\(item\.module\)/);
  const kpis = source.split('kpis: !focus && <P6KpiGrid>')[1]?.split('</P6KpiGrid>')[0];
  assert.equal(kpis?.match(/<P6KpiCard/g)?.length, 4);
  assert.doesNotMatch(source, /<ResponsiveContainer/);
});

