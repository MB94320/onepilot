import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

test("workflow navigation and dataset view switching stay separate", () => {
  const workflow = read("src/components/p6/P6LocalSectionSelect.tsx");
  const views = read("src/components/p6/P6ViewSwitcher.tsx");
  assert.match(workflow, /data-p6-workflow-selector/);
  assert.match(workflow, /Business sub-process navigation/);
  assert.match(views, /Representation of one dataset/);
  assert.doesNotMatch(workflow, /Tableau.*Cartes.*Kanban/);
});

test("Golden registry points to reusable implemented primitives", () => {
  const registry = read("src/lib/business/architecture.ts");
  for (const contract of [
    "P6MetricValue",
    "P6WorkflowSelector",
    "P6DataTable",
    "P6Kanban",
    "P6WorldChoropleth",
  ]) assert.match(registry, new RegExp(contract));
});

test("Admin, Commerce and Project adopt the shared header/workflow conventions", () => {
  const admin = read("src/components/admin/AdminWorkspace.tsx");
  const commerce = read("src/components/commerce/CommerceEntityPage.tsx");
  const forecast = read("src/components/commerce/CommercialForecastPage.tsx");
  const project = read("src/components/projects/ProjectDetailPage.tsx");
  assert.match(admin, /P6PageHeader[^\n]+help=/);
  assert.doesNotMatch(admin, /<P6Help/);
  assert.match(commerce, /P6PageHeader/);
  assert.match(commerce, /P6WorkflowSelector/);
  assert.match(forecast, /P6PageHeader[^\n]+helpAction=\{<PageHelp/);
  assert.match(project, /P6WorkflowSelector/);
  assert.match(read("src/components/p6/P6CommerceCockpit.tsx"), /P6WorkflowSelector/);
});

test("Commerce uses the embedded ISO world map and removes inferred city geography", () => {
  const commerce = read("src/components/commerce/CommerceEntityPage.tsx");
  const map = read("src/components/p6/P6WorldChoropleth.tsx");
  const copy = read("src/lib/p6-ui/geographyCopy.ts");
  assert.match(commerce, /P6CommerceChoropleth/);
  assert.doesNotMatch(commerce, /inferFrenchRegion|FranceCommercialMap|franceRegionTiles/);
  assert.match(map, /world-atlas\/countries-110m\.json/);
  assert.match(copy, /Monde/);
  assert.match(map, /continent/);
  assert.match(map, /alpha3/);
  assert.match(map, /france-regions-simplified\.json/);
  assert.match(copy, /Région/);
  assert.match(copy, /Licence Ouverte/);
  assert.match(map, /key=\{`\$\{scope\.level\}:\$\{selectedContinent\}:\$\{selectedCountry\}:\$\{selectedRegion\}`\}/);
  assert.doesNotMatch(map, /https?:\/\//);
});

test("opportunity stage uses the canonical semantic badge in table and detail",()=>{
  const workspace=read("src/components/p6/P6BusinessWorkspace.tsx");
  const badges=read("src/components/p6/P6BusinessBadge.tsx");
  assert.match(workspace,/P6OpportunityStageBadge/);
  assert.match(badges,/commercialStageKey/);
  assert.match(badges,/commercialStageLabel/);
});

test("formatting, help, fullscreen, actions and dirty form protections remain shared", () => {
  const formatters = read("src/lib/p6-ui/formatters.ts");
  const primitives = read("src/components/p6/P6Primitives.tsx");
  const form = read("src/components/p6/P6BusinessForm.tsx");
  const dirtyGuard = read("src/components/p6/useP6DirtyGuard.ts");
  const table = read("src/components/p6/P6DataTable.tsx");
  assert.match(formatters, /formatP6Date/);
  assert.match(formatters, /formatP6Metric/);
  assert.match(primitives, /P6ActionMenu/);
  assert.match(primitives, /P6Help/);
  assert.match(form, /useP6CanonicalDirtyGuard/);
  assert.match(dirtyGuard, /beforeunload/);
  assert.match(dirtyGuard, /useGoldenDiscardChanges/);
  assert.match(table, /P6FullscreenSurface/);
  assert.match(table, /ProjectVisualActions/);
});
