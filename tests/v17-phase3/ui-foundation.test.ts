import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const read = (...parts: string[]) => readFileSync(join(process.cwd(), ...parts), "utf8");

test("navigation LOT6A place Commerce et Projets avant Ressources et conserve Actions dans Qualité", () => {
  const navigation = read("src", "config", "navigation.ts");
  const order = navigation.match(/const navigationOrder = \[([\s\S]*?)\] as const/)?.[1] ?? "";
  assert.ok(order.indexOf('"commerce"') < order.indexOf('"projects"'));
  assert.ok(order.indexOf('"projects"') < order.indexOf('"hr"'));
  assert.match(navigation, /href: "\/qualite\/actions"/);
  assert.match(navigation, /href: "\/commerce\/tiers"/);
  assert.doesNotMatch(navigation, /href: "\/projects\/actions"/);
});

test("surface Tiers filtre tenant, borne les lectures et évite N+1", () => {
  const source = read("src", "components", "commerce", "ThirdPartiesPage.tsx");
  assert.match(source, /queryKey: \["canonical-third-parties", orgId\]/);
  assert.match(source, /\.eq\("organization_id", organization\.id\)/);
  assert.match(source, /\.limit\(250\)/);
  assert.match(source, /Promise\.all/);
  assert.doesNotMatch(source, /Record<string,\s*any>|\bas any\b/);
});

test("guide compact et profil foundation sont routés", () => {
  assert.match(read("src", "components", "ui", "CompactHelp.tsx"), /role="dialog"/);
  assert.match(read("src", "components", "layout", "Topbar.tsx"), /href="\/profile"/);
  assert.match(read("src", "app", "[orgId]", "(protected)", "profil", "page.tsx"), /redirect\("\/profile"\)/);
});
