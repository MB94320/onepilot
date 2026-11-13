import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DOCUMENT_TOOLS_MODES,
  DOCUMENT_TOOLS_TECHNICAL_KEYS,
  formatAssistantMeasuredSuccessRate,
  formatAssistantSuccessRate,
  getDocumentToolsCopy,
  getDocumentToolsModeCopy,
  resolveDocumentToolsLanguage,
} from "../../src/components/platform/documentToolsCopy.ts";

test("DocumentTools exposes complete FR and EN copy for the same six modes", () => {
  const fr = getDocumentToolsCopy("FR");
  const en = getDocumentToolsCopy("EN");
  assert.deepEqual(Object.keys(fr.modes), [...DOCUMENT_TOOLS_MODES]);
  assert.deepEqual(Object.keys(en.modes), [...DOCUMENT_TOOLS_MODES]);
  assert.equal(fr.modes.library.title, "Bibliothèque documentaire");
  assert.equal(en.modes.library.title, "Document library");
  assert.equal(fr.modes.automations.title, "Assistants & agents IA");
  assert.equal(en.modes.automations.title, "AI assistants & agents");
});

test("every mode returns exhaustive PageHelp content in both languages", () => {
  for (const language of ["FR", "EN"] as const) {
    for (const mode of DOCUMENT_TOOLS_MODES) {
      const { help } = getDocumentToolsModeCopy(language, mode);
      assert.ok(help.objective.length > 10, `${language}/${mode} objective`);
      assert.ok(help.whyItMatters.length > 10, `${language}/${mode} why`);
      assert.ok(help.audience.length, `${language}/${mode} audience`);
      assert.ok(help.whenToUse.length, `${language}/${mode} use`);
      assert.ok(help.howToRead.length, `${language}/${mode} read`);
      assert.ok(help.howToFill?.length, `${language}/${mode} fill`);
      assert.ok(help.howToAnalyze?.length, `${language}/${mode} analyze`);
      assert.ok(help.recommendedActions.length, `${language}/${mode} actions`);
      assert.ok(help.expectedDecision?.length, `${language}/${mode} decision`);
      assert.ok(help.commonMistakes.length, `${language}/${mode} mistakes`);
      assert.ok(help.practicalExample.length > 10, `${language}/${mode} example`);
    }
  }
});

test("technical URL, workspace, layout and dataset keys are locale invariant", () => {
  assert.deepEqual(DOCUMENT_TOOLS_TECHNICAL_KEYS.tabs, ["pilotage", "analyses", "alerts"]);
  assert.deepEqual(DOCUMENT_TOOLS_TECHNICAL_KEYS.layouts, ["table", "cards"]);
  assert.deepEqual(DOCUMENT_TOOLS_TECHNICAL_KEYS.scope, ["ged_q", "ged_module", "ged_phase", "ged_format"]);
  assert.deepEqual(DOCUMENT_TOOLS_TECHNICAL_KEYS.workspace, ["ged_view", "ged_layout", "ged_document"]);
  assert.deepEqual(Object.keys(getDocumentToolsCopy("FR").columns.documents), [...DOCUMENT_TOOLS_TECHNICAL_KEYS.documentColumns]);
  assert.deepEqual(Object.keys(getDocumentToolsCopy("EN").columns.assistants), [...DOCUMENT_TOOLS_TECHNICAL_KEYS.assistantColumns]);
  assert.deepEqual(DOCUMENT_TOOLS_TECHNICAL_KEYS.assistantColumns.slice(-2), ["owner", "successRate"]);
});

test("shared chrome, KPI, filters, analysis, alerts and drawer have explicit English copy", () => {
  const fr = getDocumentToolsCopy("FR");
  const en = getDocumentToolsCopy("EN");
  assert.equal(en.navigation.documentSelector, "Document view");
  assert.equal(en.navigation.tabs.analyses, "Charts");
  assert.equal(en.kpis.documents.mandatory, "Mandatory");
  assert.equal(en.filters.allModules, "All modules");
  assert.equal(en.columns.documents.download, "Referenced file");
  assert.equal(fr.columns.assistants.successRate, "Taux de réussite mesuré");
  assert.equal(en.columns.assistants.successRate, "Measured success rate");
  assert.equal(en.actions.viewAssistant, "View assistant");
  assert.equal(en.states.conversationUnavailable, "Conversation unavailable");
  assert.equal(en.analysis.documentsTitle, "Documents by module");
  assert.equal(en.alerts.documents.missingFiles, "Missing files");
  assert.equal(en.drawer.triggerValues.event, "On event");
  assert.notEqual(fr.states.noResult, en.states.noResult);
  assert.notEqual(fr.drawer.autonomyValues.supervised, en.drawer.autonomyValues.supervised);
});

test("non-English unsupported locale falls back to the established French default", () => {
  assert.equal(resolveDocumentToolsLanguage("FR"), "FR");
  assert.equal(resolveDocumentToolsLanguage("EN"), "EN");
  assert.equal(resolveDocumentToolsLanguage("ES"), "FR");
  assert.equal(getDocumentToolsCopy("ES").modes.processes.title, "Processus & procédures");
});

test("dynamic summaries are localized without changing their numeric inputs", () => {
  const fr = getDocumentToolsCopy("FR").analysis;
  const en = getDocumentToolsCopy("EN").analysis;
  assert.match(fr.documentCoverage(3, 8), /3[\s\S]*8/);
  assert.match(en.documentCoverage(3, 8), /3[\s\S]*8/);
  assert.match(fr.autonomySummary(2), /^2 /);
  assert.match(en.autonomySummary(2), /^2 /);
});

test("assistant measured success rate keeps missing and zero distinct with localized decimals", () => {
  assert.equal(formatAssistantSuccessRate(null, "FR"), "Non mesuré");
  assert.equal(formatAssistantSuccessRate(undefined, "EN"), "Not measured");
  assert.equal(formatAssistantSuccessRate(0, "FR"), "0 %");
  assert.equal(formatAssistantSuccessRate(98.75, "FR"), "98,75 %");
  assert.equal(formatAssistantSuccessRate(98.75, "EN"), "98.75 %");
  assert.equal(formatAssistantSuccessRate(101, "EN"), "Not measured");
  assert.equal(formatAssistantSuccessRate(-1, "FR"), "Non mesuré");
});

test("assistant rate is measured only after a valid recorded run", () => {
  assert.equal(formatAssistantMeasuredSuccessRate(0, null, "FR"), "Non mesuré");
  assert.equal(formatAssistantMeasuredSuccessRate(0, "invalid", "EN"), "Not measured");
  assert.equal(formatAssistantMeasuredSuccessRate(0, "2026-11-13T08:00:00Z", "FR"), "0 %");
  assert.equal(formatAssistantMeasuredSuccessRate(98.75, "2026-11-13T08:00:00Z", "EN"), "98.75 %");
});
