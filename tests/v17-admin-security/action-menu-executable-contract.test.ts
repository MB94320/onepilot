import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { isActionMenuItemVisible } from "../../src/lib/ui/actionMenuContract.ts";

const repoRoot = path.resolve(import.meta.dirname, "../..");
const sourceFiles = (directory: string): string[] => readdirSync(directory).flatMap((name) => {
  const file = path.join(directory, name);
  return statSync(file).isDirectory() ? sourceFiles(file) : /\.(ts|tsx)$/.test(name) ? [file] : [];
});

test("ActionMenu renders an action backed by a handler", () => {
  assert.equal(isActionMenuItemVisible({ hasHandler: true }), true);
});

test("ActionMenu renders an action backed by a valid navigation", () => {
  assert.equal(isActionMenuItemVisible({ href: "/onepilot/account" }), true);
});

test("ActionMenu removes a placeholder without handler or destination", () => {
  assert.equal(isActionMenuItemVisible({}), false);
});

test("ActionMenu exposes an unavailable action only by explicit justified design", () => {
  assert.equal(isActionMenuItemVisible({ allowUnavailable: true }), false);
  assert.equal(isActionMenuItemVisible({ allowUnavailable: true, unavailableReason: "Réservé au rôle Billing Admin." }), true);
});

test("ActionMenu mixed actions retain only executable or explicitly justified entries", () => {
  const actions = [
    { hasHandler: true },
    { href: "/onepilot/account" },
    {},
    { allowUnavailable: true, unavailableReason: "Configuration externe requise." },
    { allowUnavailable: true, unavailableReason: "" },
  ];
  assert.deepEqual(actions.map(isActionMenuItemVisible), [true, true, false, true, false]);
});

test("ActionMenu does not render an empty three-dot trigger", () => {
  const source = readFileSync(path.join(repoRoot, "src/components/ui/ActionMenu.tsx"), "utf8");
  assert.match(source, /if \(!items\.length\) return null/);
});

test("no ONEPILOT surface globally re-enables placeholder standard actions", () => {
  for (const file of sourceFiles(path.join(repoRoot, "src"))) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /showUnavailableStandardActions=\{true\}/, path.relative(repoRoot, file));
  }
});
