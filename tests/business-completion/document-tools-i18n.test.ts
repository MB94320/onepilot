import { test } from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {catalogueColumnFilterValue,matchesCatalogueColumnFilter} from "../../src/components/platform/documentCatalogueFilters.ts";
import {mergeWorkspaceQuery,readWorkspaceQuery,readWorkspaceSelections} from "../../src/lib/p6-ui/workspaceQuery.ts";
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
  assert.equal(en.states.missingTitle,"Untitled document");
  assert.equal(fr.states.missingTitle,"Document sans titre");
  assert.equal(en.analysis.documentsTitle, "Documents by module");
  assert.equal(en.alerts.documents.missingFiles, "Missing files");
  assert.equal(en.drawer.triggerValues.event, "On event");
  assert.notEqual(fr.states.noResult, en.states.noResult);
  assert.notEqual(fr.drawer.autonomyValues.supervised, en.drawer.autonomyValues.supervised);
});

test("GED filters retain the same file reference, status and exact catalogue values across FR/EN and F5",()=>{
  const rows=[
    {status:'published',fileReferenced:true,file_format:'pdf'},
    {status:'published',fileReferenced:false,file_format:'PDF'},
    {status:'draft',fileReferenced:false,file_format:'DOCX'},
  ];
  const defaults={ged_columns:'',ged_q:'',ged_document:''};
  const start=new URLSearchParams('ged_q=Atlas&ged_document=doc-42');
  const filters=JSON.stringify({status:[catalogueColumnFilterValue(rows[0],'status')],format:['PDF']});
  const rebuilt=new URLSearchParams(mergeWorkspaceQuery(start,defaults,{ged_columns:filters}));
  const workspace=readWorkspaceQuery(rebuilt,defaults);
  const selected=readWorkspaceSelections(workspace.ged_columns,['status','format']);
  assert.equal(workspace.ged_q,'Atlas');
  assert.equal(workspace.ged_document,'doc-42');
  assert.deepEqual(rows.filter(row=>Object.entries(selected).every(([key,values])=>matchesCatalogueColumnFilter(row,key,values))),[rows[0]]);
  assert.equal(catalogueColumnFilterValue(rows[1],'status'),'published-without-file');
  assert.equal(catalogueColumnFilterValue(rows[2],'download'),'without-file');
  assert.equal(catalogueColumnFilterValue({success_rate_percent:0,last_run_at:'invalid'},'successRate'),'—');
  assert.equal(catalogueColumnFilterValue({success_rate_percent:0,last_run_at:'2026-11-13T08:00:00Z'},'successRate'),'0');
});

test("GED library uses shared keyboard-accessible cards, table and bilingual filters on its authorized scope",()=>{
  const page=readFileSync("src/components/platform/DocumentToolsPage.tsx","utf8");
  assert.doesNotMatch(page,/HrColumnFilterMenu|sticky right-0|reviewQuery\.error\.message/);
  assert.match(page,/<P6ColumnFilter label=\{column\.label\} filter=\{\{kind:'status',options\}\}/);
  assert.match(page,/<GoldenTable\s+label=\{config\.title\} rows=\{filteredRows\} columns=\{tableColumns\} onSelect=\{setSelected\}/);
  assert.match(page,/<P6EntityCard[\s\S]*?onView=\{\(\)=>setSelected\(row\)\}/);
  assert.match(page,/className="grid min-w-0 gap-3 \[overflow-wrap:anywhere\] md:hidden"/);
  assert.match(page,/<P6Drawer[^>]+size="large" expandable/);
  assert.match(page,/allowed:exportAuthority\.data===true,authorize,copy:\{allowed:readAuthority\.data===true/);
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
