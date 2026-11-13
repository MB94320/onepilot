import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { projectDocumentCatalogueHref } from "../../src/lib/business/documentContextLinks.ts";

test("Project 360 opens the tenant GED with the only supported canonical scope", () => {
  const href = new URL(projectDocumentCatalogueHref("org / one"), "http://localhost");

  assert.equal(href.pathname, "/org%20%2F%20one/documents/bibliotheque");
  assert.deepEqual(Object.fromEntries(href.searchParams), { ged_module: "projects" });
  assert.equal(href.searchParams.has("projectId"), false);
  assert.equal(href.searchParams.has("folder"), false);
});

test("Project 360 exposes the generic GED link only through current tenant capabilities", () => {
  const source = readFileSync("src/components/projects/ProjectDetailPage.tsx", "utf8");

  assert.match(source, /active\?\.id === data\.organization\.id/);
  assert.match(source, /allowedModules\.includes\("projects"\)/);
  assert.match(source, /allowedModules\.includes\("documents"\)/);
  assert.match(source, /projectDocumentCatalogueHref\(orgId\)/);
  assert.match(source, /Bibliothèque documentaire Projet/);
  assert.doesNotMatch(source, /projectDocumentCatalogueHref\([^)]*,\s*id\)/);
});
