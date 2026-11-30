import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {financeReceivable,financeReceivableAlert,financeReceivableAlertMatches,summarizeFinancePeriods} from "../../src/lib/business/financePeriods.ts";
import {mergeWorkspaceQuery} from "../../src/lib/p6-ui/workspaceQuery.ts";

const page = readFileSync("src/components/finance/FinanceOperationsPage.tsx", "utf8");

test("collections search covers the canonical recovery fields", () => {
  for (const field of [
    "row.displayStatus",
    "row.period?.invoice_reference",
    "row.period?.collection_owner_name",
    "row.period?.next_reminder_date",
    "row.period?.dispute_reason",
    "row.period?.comment",
  ]) assert.match(page, new RegExp(field.replace(/[?.]/g, match => `\\${match}`)));
  assert.match(page, /searchText\.includes\(search\.toLocaleLowerCase\("fr"\)\)/);
});

test("collections has a dedicated read-only operational register", () => {
  const collections = page.match(/mode === "collections" \? \[[\s\S]*?\] : mode === "billing" \? \[/)?.[0] ?? "";
  assert.match(collections, /label: collectionsCopy\.columns\.outstanding/);
  assert.match(collections, /label: collectionsCopy\.columns\.due/);
  assert.match(collections, /label: collectionsCopy\.columns\.status/);
  assert.match(collections, /label: collectionsCopy\.columns\.owner/);
  assert.match(collections, /label: collectionsCopy\.columns\.reminder/);
  assert.match(collections, /collection_owner_name/);
  assert.match(collections, /next_reminder_date/);
  assert.doesNotMatch(collections, /forecast_invoice_amount/);
});

test("alert drill-down uses real positive receivables and the register due-date boundary", () => {
  const today='2026-11-13';
  const rows=[
    {invoice_due_date:'2026-11-12',outstanding_amount:100},
    {invoice_due_date:today,outstanding_amount:150},
    {invoice_due_date:null,outstanding_amount:200},
    {invoice_due_date:'2026-11-10',outstanding_amount:99,collection_status:'collected',invoice_reference:'INV-PAID',invoiced_amount:99,collected_amount:99},
    {invoice_due_date:'2026-11-10',outstanding_amount:55,collection_status:'written_off',invoice_reference:'INV-WO',invoiced_amount:100,collected_amount:45,comment:'Solde abandonné et attesté'},
    {invoice_due_date:'2026-11-10',outstanding_amount:null},
    {invoice_due_date:'2026-11-01',outstanding_amount:0},
  ];
  for(const [key,expected] of [['outstanding',[100,150,200]],['overdue',[100]],['undated',[200]]] as const) {
    assert.equal(financeReceivableAlert(key),key);
    assert.deepEqual(rows.map(financeReceivable).filter(row=>financeReceivableAlertMatches(row,key,today)).map(row=>row.outstanding),expected);
  }
  assert.equal(financeReceivableAlert('arbitrary'),null);
  const {totals}=summarizeFinancePeriods(rows.slice(0,5),today);
  assert.equal(totals.overdue,100);
  assert.equal(totals.undated,200);
  assert.equal(summarizeFinancePeriods(rows,today).totals.overdue,null);
});

test("alert drill-down intersects the active scope and clears only its own filter on return", () => {
  assert.match(page,/const visible = cashCheckActive\?cashReconciliationRows:cashReceiptCheckActive\?cashReceiptReconciliationRows:collectionAlert\?scopedRows\.filter\(row=>matchesCollectionAlert\(row,collectionAlert\)\)\s*:aging\?scopedRows\.filter/);
  assert.match(page,/hasRows&&<P6Button[^>]+onClick=\{\(\)=>setWorkspace\(\{finance_view:'pilotage',finance_alert:alert\}\)\}/);
  assert.match(page,/onClick=\{\(\)=>setWorkspace\(\{finance_view:'alerts',finance_alert:''\}\)\}/);
  const defaults={finance_view:'pilotage',finance_alert:'',finance_project:'',finance_year:'',finance_invoice:''};
  const source=new URLSearchParams('finance_view=alerts&finance_project=project-a&finance_year=2026&finance_invoice=INV-42');
  const drill=new URLSearchParams(mergeWorkspaceQuery(source,defaults,{finance_view:'pilotage',finance_alert:'overdue'}));
  assert.equal(drill.get('finance_alert'),'overdue');
  assert.equal(drill.get('finance_project'),'project-a');
  assert.equal(drill.get('finance_year'),'2026');
  assert.equal(drill.get('finance_invoice'),'INV-42');
  const back=new URLSearchParams(mergeWorkspaceQuery(drill,defaults,{finance_view:'alerts',finance_alert:''}));
  assert.deepEqual(Object.fromEntries(back),Object.fromEntries(source));
});
