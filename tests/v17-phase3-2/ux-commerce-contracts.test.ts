import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

test("Organisations uses the related-object selector, shared table toolbar, actions and postal lookup", () => {
  const source = read("src/components/commerce/ThirdPartiesWorkspace.tsx");
  assert.match(source, /filter:\{kind:/);
  assert.match(source, /selector:<P6WorkflowSelector/);
  assert.match(source, /<P6DataTable/);
  assert.match(source, /<P6ActionMenu/);
  assert.match(read("src/components/p6/P6OrganizationContactForm.tsx"), /suggestPostalAddress/);
  assert.match(read("src/lib/geo/addressProvider.ts"), /searchFrenchCitiesByPostalCode/);
  assert.match(source, /label:copy\.organizations[\s\S]+label:copy\.contacts/);
  for (const label of ["Organisations", "Organizations", "Contacts"]) assert.match(read("src/components/commerce/thirdPartyWorkspaceCopy.ts"), new RegExp(label));
  assert.match(read("src/components/p6/P6DataTable.tsx"), /(?:renderCard && <P6ViewToggle|setView[^;]+cards|view === "cards" && renderCard)/);
  assert.doesNotMatch(source, /PageModeTabs/);
});

test("Commercial analysis lives in the canonical cockpit, without frontend mock rows", () => {
  const source = read("src/components/p6/P6CommerceCockpit.tsx");
  for(const title of ['Pipeline par étape','Prévision par mois cible','Concentration du pipeline','Alertes'])assert.match(source,new RegExp(title));
  assert.doesNotMatch(source, /mockData|fakeData|sampleParties/);
});

test("AVV exposes contextual views; choropleth belongs to analysis, not another toolbar pill", () => {
  const source = read("src/components/commerce/CommerceEntityPage.tsx");
  for (const label of ["Cartes", "Tableau", "Kanban"]) assert.match(source, new RegExp(label));
  assert.match(source, /tab === "analyses" && mode === "offers" && <P6CommerceChoropleth/);
  assert.match(read("src/components/p6/P6CommerceChoropleth.tsx"), /choroplèthe mondiale/);
  assert.doesNotMatch(source, /view === "map"/);
  assert.doesNotMatch(source, /FranceCommercialMap|inferFrenchRegion/);
  assert.match(source, /P6ViewSwitcher/);
  assert.match(source, /Données|Aucun élément/);
});

test("numbering candidate is tenant-scoped, concurrent and audited", () => {
  const sql = read("docs/v17-phase3-2/candidates/V17_TENANT_BUSINESS_NUMBERING_LOCAL_CANDIDATE.sql");
  assert.match(sql, /PRIMARY KEY \(organization_id, object_type, sequence_year\)/);
  assert.match(sql, /ON CONFLICT \(organization_id, object_type, sequence_year\) DO UPDATE/);
  assert.match(sql, /BUSINESS_NUMBER_ALLOCATED/);
  assert.match(sql, /ROLLBACK;\s*$/);
});

test("won AVV conversion is idempotent and maps real source references", () => {
  const sql = read("docs/v17-phase3-2/candidates/V17_AVV_TO_PROJECT_LOCAL_CANDIDATE.sql");
  assert.match(sql, /UNIQUE \(organization_id, offer_id\)/);
  assert.match(sql, /convert_won_avv_to_project/);
  assert.match(sql, /source_snapshot/);
  assert.match(sql, /is_projet_genere = true/);
  assert.match(sql, /WON_AVV_CONVERTED_TO_PROJECT/);
});

test("commerce fixtures are deterministic, tagged, tenant-scoped and removable", () => {
  const sql = read("docs/v17-phase3-2/fixtures/V17_COMMERCE_DEV_FIXTURES.sql");
  assert.match(sql, /YES_LOCAL_DEV/);
  assert.match(sql, /V17-DEMO-PHASE3-2/);
  assert.match(sql, /fixture_organization_id/g);
  assert.match(sql, /Removal, exact targets only/);
  assert.doesNotMatch(sql, /TRUNCATE|DELETE\s+FROM\s+\w+\s*;/i);
});

test("shared table and touched commerce surfaces keep dark, keyboard and sticky behavior", () => {
  const table = read("src/components/ui/FoundationTable.tsx");
  const commerce = read("src/components/commerce/ThirdPartiesWorkspace.tsx") + read("src/components/commerce/CommerceEntityPage.tsx");
  assert.match(table, /sticky top-0/);
  assert.match(table, /event.key === "Enter"/);
  assert.match(table, /aria-selected/);
  assert.match(commerce, /dark:bg-slate-9/);
  assert.match(commerce, /dark:border-slate-7/);
});

test("user-facing Tiers glossary does not expose migration or authorization vocabulary", () => {
  const source = read("src/components/commerce/ThirdPartiesPage.tsx");
  const glossary = source.match(/glossary:\s*\{([^}]+)\}/)?.[1] ?? "";
  assert.doesNotMatch(glossary, /bridge|adapter|RLS|ABAC|canonical/i);
});
