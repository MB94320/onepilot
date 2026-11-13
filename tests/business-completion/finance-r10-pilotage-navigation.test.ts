import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { pilotageProjectRegisterHref, readPilotageProjectScope } from "../../src/lib/pilotage/projectScope.ts";

const projectId = "11111111-1111-4111-8111-111111111111";
const page = readFileSync("src/components/finance/FinanceOperationsPage.tsx", "utf8");
const copy = readFileSync("src/components/finance/financeCollectionsCopy.ts", "utf8");
const pilotage = readFileSync("src/components/pilotage/PilotageModulePage.tsx", "utf8");

test("collections opens the active project-scoped Pilotage reports route", () => {
  const href = pilotageProjectRegisterHref("asteria industries", "reports", projectId);
  assert.equal(href, `/asteria%20industries/pilotage/rapports?pilotage_project=${projectId}`);
  const reloaded = new URL(href!, "http://localhost:3000");
  assert.deepEqual(readPilotageProjectScope(reloaded.searchParams), { projectId });

  assert.match(page, /collectionMode && selected\?\.kind === "period" && selected\.project_id/);
  assert.match(page, /active\?\.id === organizationId && allowedModules\.includes\("projects"\) && allowedModules\.includes\("pilotage"\)/);
  assert.match(page, /pilotageProjectRegisterHref\(orgId, "reports", selected\.project_id\)/);
  assert.match(page, /selectedPilotageHref&&<div/);
});

test("the target revalidates tenant and Project scope instead of trusting Finance query data", () => {
  assert.match(pilotage, /allowedOrganizationId = allowedModules\.includes\("projects"\) \? active\?\.id \?\? null : null/);
  assert.match(pilotage, /focus\.allowedOrganizationId === organization\.id/);
  assert.match(pilotage, /\.eq\("organization_id", organization\.id\)\.eq\("id", focus\.scope\.projectId\)\.maybeSingle\(\)/);
  assert.match(pilotage, /reports: pilotageRowsForProject\(reports, "reports", project\?\.id\)/);
});

test("the cross-module action is bilingual and names the actual reports destination", () => {
  assert.match(copy, /openProjectReports:'Ouvrir les rapports Pilotage du projet'/);
  assert.match(copy, /openProjectReports:'Open project management reports'/);
  assert.match(page, /collectionsCopy\.actions\.openProjectReports/);
});
