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
  assert.match(source, /mode === "reports" \? reportCopy\.page : config\[mode\]/);
  assert.match(source, /reportCopy\.tutorial\.description/);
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
});

