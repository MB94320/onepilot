import assert from "node:assert/strict";
import { test } from "node:test";
import { pilotageProjectDetailHref, pilotageProjectRegisterHref, pilotageRecordProjectIds, pilotageRowsForProject, readPilotageProjectScope } from "../../src/lib/pilotage/projectScope.ts";

const project = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";

test("Projet 360 round trip uses the canonical routes and the query survives reloading", () => {
  assert.equal(pilotageProjectDetailHref("nova demo", project), "/nova%20demo/projects/" + project);
  for (const [register, route] of [["reports", "rapports"], ["objectives", "objectifs"]] as const) {
    const href = pilotageProjectRegisterHref("nova demo", register, project);
    assert.ok(href);
    const reloaded = new URL(href, "http://localhost:3000");
    assert.equal(reloaded.pathname, "/nova%20demo/pilotage/" + route);
    assert.deepEqual(readPilotageProjectScope(reloaded.searchParams), { projectId: project });
  }
  assert.equal(pilotageProjectDetailHref("nova demo", "../commerce"), null);
  assert.equal(pilotageProjectRegisterHref("nova demo", "reports", ""), null);
});

test("empty, malformed and repeated scope values never select an unscoped registry", () => {
  assert.equal(readPilotageProjectScope(new URLSearchParams("pilotage_view=analyses")), null);
  const rows = [{ scope_filter: { project_id: project } }];
  for (const query of ["pilotage_project=", "pilotage_project=../commerce", "pilotage_project=%20" + project, "pilotage_project=" + project + "&pilotage_project=" + other]) {
    const scope = readPilotageProjectScope(new URLSearchParams(query));
    assert.deepEqual(scope, { projectId: null });
    assert.deepEqual(pilotageRowsForProject(rows, "reports", scope?.projectId), []);
  }
  assert.deepEqual(pilotageRowsForProject(rows, "reports", undefined), []);
});

test("reports keep single and multiple persisted project references with no text inference", () => {
  const single = { scope_filter: { project_id: project } };
  const multiple = { scope_filter: { project_id: other, project_ids: [project, other, "not-a-project", 4] } };
  const different = { scope_filter: { project_ids: [other] } };
  const unrelated = { title: project, source_entity_id: project, scope_filter: [project] };
  assert.deepEqual(pilotageRowsForProject([single, multiple, different, unrelated], "reports", project), [single, multiple]);
  assert.deepEqual(pilotageRecordProjectIds("reports", multiple), [other, project]);
});

test("objectives use the persisted Project module and source ID together", () => {
  const projects = { source_module: "projects", source_entity_id: project };
  const aliases = ["project", "projets"].map((source_module) => ({ source_module, source_entity_id: project }));
  const commerce = { source_module: "commerce", source_entity_id: project, strategic_axis: "projects" };
  const unrelated = { source_module: "projects", source_entity_id: other };
  const axisOnly = { strategic_axis: "projects", source_entity_id: project };
  assert.deepEqual(pilotageRowsForProject([projects, ...aliases, commerce, unrelated, axisOnly], "objectives", project), [projects, ...aliases]);
});
