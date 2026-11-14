import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { checkGoldenConformance, inspectGoldenSource } from "../../scripts/check-golden-conformance.mjs";

test("Golden conformance rejects parallel primitives, header exports and light leaks", () => {
  const invalid = `
    import FoundationTable from "@/components/ui/FoundationTable";
    export function Example(){ return <><GoldenHeader actions={<DataExportMenu />} /><div className="bg-white">x</div><GoldenTable rows={[]} columns={[]} /><Pie data={[]} /></>; }
  `;
  const errors = inspectGoldenSource(invalid, "invalid.tsx");
  assert.ok(errors.some((error) => error.includes("primitive parallèle")));
  assert.ok(errors.some((error) => error.includes("export de table")));
  assert.ok(errors.some((error) => error.includes("bg-white")));
  assert.ok(errors.some((error) => error.includes("camembert plein")));
  assert.ok(errors.some((error) => error.includes("ActionMenu")));
  assert.ok(errors.some((error) => error.includes("Copier/Agrandir")));
  assert.ok(errors.some((error) => error.includes("filtres de colonnes")));
  assert.ok(errors.some((error) => error.includes("renderer sémantique")));
});

test("current Admin and account surfaces use the canonical Golden contract", () => {
  assert.deepEqual(checkGoldenConformance(["admin", "profile"]), []);
});

test("global Golden contract keeps document scroll stable across account navigation", () => {
  const layout = readFileSync(new URL("../../src/components/layout/AppShell.tsx", import.meta.url), "utf8");
  const globals = readFileSync(new URL("../../src/app/globals.css", import.meta.url), "utf8");
  const semantics = readFileSync(new URL("../../src/lib/projects/projectSemantics.ts", import.meta.url), "utf8");
  assert.match(layout, /data-onepilot-scroll-shell/);
  assert.match(layout, /className="flex min-h-screen/);
  assert.match(layout, /data-page-content/);
  assert.doesNotMatch(layout, /data-onepilot-scroll-shell[^>]*(?:fixed inset-0|overflow-hidden)/);
  assert.doesNotMatch(layout, /data-page-(?:scroll-owner|content)[^>]*overflow-yD?y-auto/);
  assert.doesNotMatch(globals, /html:has\(\[data-onepilot-scroll-shell\]\)[\s\S]{0,180}overflow:\s*hidden/);
  assert.match(globals, /\.dark :fullscreen[\s\S]*color-scheme:\s*dark/);
  assert.doesNotMatch(globals, /:fullscreen \.dark\\:bg-[\s\S]{0,180}background-color:\s*#ffffff/);
  for (const tone of ["emerald", "amber", "rose", "sky", "slate"]) {
    assert.match(globals, new RegExp(`\\.dark :fullscreen \\[data-golden-semantic-cell\\]\\[data-tone="${tone}"\\]`));
  }
  assert.match(readFileSync(new URL("../../src/components/golden/GoldenCells.tsx", import.meta.url), "utf8"), /data-golden-semantic-cell data-tone=\{semantic\.tone\}/);
  assert.match(semantics, /active:\s*\{[^}]*tone:\s*"emerald"/);
});

test("Account conformance rejects nested page scroll and non-search-first filters", () => {
  const nested = `<div className="min-h-screen overflow-y-auto"><GoldenFilterBlock><select /></GoldenFilterBlock></div>`;
  const errors = inspectGoldenSource(nested, "src/components/profile/InvalidAccountPage.tsx");
  assert.ok(errors.some((error) => error.includes("scroll ou hauteur de page imbriqué")));
  assert.ok(errors.some((error) => error.includes("recherche pleine largeur")));
});

test("Account conformance recognizes a translated search and four live controls, not similarly named JSX or inert helpers", () => {
  const path="src/components/profile/AccountSubscriptionPage.tsx";
  const search='<label className="relative block"><Search /><input type="search" aria-label={copy.search} onChange={updateSearch} className={`${goldenInputClassName} pl-10`}/></label>';
  const controls='{control("org")}{control("type")}{control("status")}{control("expiry")}';
  const helper='const control=(key)=><select aria-label={key} onChange={updateFilter}/>;';
  const block=(first:string,rest=controls,prepare=helper)=>`${prepare}\n<GoldenFilterBlock subtitle={copy.subtitle}>{/* translated */}${first}${rest}</GoldenFilterBlock>`;
  assert.deepEqual(inspectGoldenSource(block(search),path),[]);
  assert.deepEqual(inspectGoldenSource(block(search.replace('relative block','flex w-full').replace('`${goldenInputClassName} pl-10`','"flex-1"')),path),[]);
  for(const invalid of [block('<p>Before search</p>'+search),block(search.replace('type="search"','type="checkbox"')),block('<label><Search /></label>'),
    block(search.replace('relative block','inline-block')),block(search.replace('`${goldenInputClassName} pl-10`','"w-fit"'))]){
    assert.ok(inspectGoldenSource(invalid,path).some(error=>error.includes('premier contrôle')));
  }
  for(const invalid of [block(search,'{control("org")}{control("type")}{control("status")}'),block(search,controls,helper.replace(' onChange={updateFilter}',''))]){
    assert.ok(inspectGoldenSource(invalid,path).some(error=>error.includes('quatre filtres réels')));
  }
});

test("a live shared column filter is accepted in the header but rejected when disconnected from that header", () => {
  const check=(source:string)=>inspectGoldenSource(source,'columns.tsx').some(error=>error.includes('filtres de colonnes'));
  const filter='<P6ColumnFilter label="Status" onChange={update} />';
  const source=(columns:string,extra='')=>`${extra}\nconst cols=[${columns}];\n<GoldenTable rows={[]} columns={cols} />`;
  assert.equal(check(source(`{headerAddon:${filter}}`)),false);
  assert.equal(check(source('{}',`const unused=${filter};`)),true);
  assert.equal(check(source(`{headerAddon:${filter.replace(' onChange={update}','')}}`)),true);
});

test("future module targets resolve directories into source files", () => {
  const errors = checkGoldenConformance(["commerce"]);
  assert.ok(errors.every((error) => !error.includes("EISDIR")), errors.join("\n"));
});

test("an unavailable future module is reported without crashing the gate", () => {
  const errors = checkGoldenConformance(["avv"]);
  assert.ok(errors.some((error) => error.includes("lecture impossible")), errors.join("\n"));
});
