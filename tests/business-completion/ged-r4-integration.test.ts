import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { projectDocumentCatalogueHref } from "../../src/lib/business/documentContextLinks.ts";
import {
  documentCataloguePath,
  documentCatalogueStatus,
  documentReviewProjection,
} from "../../src/lib/business/documentReferences.ts";
import {
  documentExportAuthority,
  documentReadAuthority,
} from "../../src/lib/business/documentExportAuthority.ts";

const read = (path: string) => readFileSync(path, "utf8");

test("Project to GED keeps the canonical tenant and module scope without inventing a project folder", () => {
  const href = new URL(projectDocumentCatalogueHref("asteria / projects"), "http://localhost");
  assert.equal(href.pathname, "/asteria%20%2F%20projects/documents/bibliotheque");
  assert.deepEqual(Object.fromEntries(href.searchParams), { ged_module: "projects" });
  for (const unsupported of ["projectId", "folder", "folderId", "dossier"])
    assert.equal(href.searchParams.has(unsupported), false);

  const project = read("src/components/projects/ProjectDetailPage.tsx");
  assert.match(project, /active\?\.id === data\.organization\.id/);
  assert.match(project, /allowedModules\.includes\("projects"\)/);
  assert.match(project, /allowedModules\.includes\("documents"\)/);
  assert.match(project, /projectDocumentCatalogueHref\(orgId\)/);
});

test("Commerce generated documents open the exact canonical catalogue fiche", () => {
  const documentId = "f5700000-0000-4000-8000-000000000042";
  const href = new URL(documentCataloguePath("asteria-industries", documentId), "http://localhost");
  assert.equal(href.pathname, "/asteria-industries/documents/bibliotheque");
  assert.deepEqual(Object.fromEntries(href.searchParams), { ged_document: documentId });

  const generated = read("src/components/p6/P6GeneratedDocumentButton.tsx");
  assert.match(generated, /documentId&&<Link[^>]+href=\{catalogueHref\?\?documentCataloguePath\(orgId,documentId\)\}/);
  assert.match(generated, /\{copy.catalogue\}<\/Link>/);
  assert.doesNotMatch(generated, /documentCataloguePath\(orgId,costingId\)/);
});

test("the review queue remains tenant scoped and exposes only actual review statuses", () => {
  const rows = [
    { id: "mine-review", organization_id: "org-a", code: "DOC-A", title: "À relire", status: "review", archived_at: null },
    { id: "mine-pending", organization_id: "org-a", code: "DOC-B", title: "En attente", status: "pending", archived_at: null },
    { id: "foreign", organization_id: "org-b", code: "DOC-X", title: "Étranger", status: "review", archived_at: null },
    { id: "archived", organization_id: "org-a", code: "DOC-C", title: "Archivé", status: "review", archived_at: "2026-11-12" },
    { id: "approved", organization_id: "org-a", code: "DOC-D", title: "Approuvé", status: "approved", archived_at: null },
  ];
  assert.deepEqual(documentReviewProjection(rows, "org-a").map(row => row.id), ["mine-review", "mine-pending"]);

  const route = read("src/app/api/organizations/[orgId]/documents/review-queue/route.ts");
  assert.ok(route.indexOf("documentReadAuthority(orgId,getUiContext)") < route.indexOf("db.from('platform_document_catalog')"));
  assert.match(route, /\.eq\('organization_id',organizationId\)/);
  assert.match(route, /\.in\('status',documentReviewStatuses\)/);
});

test("READ and EXPORT stay separate decisions for the same canonical tenant", async () => {
  const context = async () => ({
    tenants: [{ id: "org-a", slug: "asteria-industries" }],
    allowedModules: ["documents"],
  });
  assert.deepEqual(await documentReadAuthority("asteria-industries", context), {
    canRead: true,
    organizationId: "org-a",
  });
  const exported = await documentExportAuthority("asteria-industries", {
    context,
    decide: async organizationId => ({ data: organizationId === "never", error: null }),
  });
  assert.deepEqual(exported, { canRead: true, canExport: false });

  const route = read("src/app/api/organizations/[orgId]/documents/export-authority/route.ts");
  assert.match(route, /action'\)==='read'[\s\S]*documentReadAuthority/);
  assert.match(route, /action:'export',authorizeMembershipRoles:false/);
  assert.match(route, /action'\)==='export'&&!decision\.canExport/);
});

test("R4 links and catalogue wording make no folder, publication or validation claim", () => {
  assert.equal(documentCatalogueStatus("published", false), "Publication sans fichier référencé");
  assert.equal(documentCatalogueStatus("published", true), "Publication déclarée");

  const projectLink = projectDocumentCatalogueHref("org-a");
  const commerceLink = documentCataloguePath("org-a", "f5700000-0000-4000-8000-000000000042");
  for (const href of [projectLink, commerceLink])
    assert.doesNotMatch(href, /folder|dossier|validated|approved|published|publication/i);

  const documents = read("src/components/platform/DocumentToolsPage.tsx");
  assert.match(documents, /Publication[^\n]+Déclarée dans le catalogue, non vérifiée/);
  assert.match(documents, /Fichier physique[^\n]+Référencé, contenu non vérifié/);
  assert.doesNotMatch(documents, /Créer un dossier|Valider le document|Publier le document/);
});
