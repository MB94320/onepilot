import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatP6Currency,
  formatP6Date,
  formatP6Metric,
  formatP6Percent,
} from "../../src/lib/p6-ui/formatters.ts";

test("canonical dates are locale aware without changing stored values", () => {
  const source = "2026-10-08";
  assert.equal(formatP6Date(source, { locale: "fr" }), "08/10/2026");
  assert.equal(formatP6Date(source, { locale: "en" }), "2026/10/08");
  assert.equal(formatP6Date(source, { locale: "es" }), "2026/10/08");
  assert.equal(source, "2026-10-08");
});

test("units and currency are explicit and locale formatted", () => {
  assert.match(formatP6Currency(125000, { locale: "fr" }), /125[\s\u202f]000/);
  assert.equal(formatP6Percent(20.4, { locale: "fr", precision: 1 }), "20,4 %");
  assert.equal(formatP6Metric(24.5, { unit: "currencyPerHour", precision: 2 }), "24,50 €/h");
  assert.equal(formatP6Metric(18, { unit: "hours" }), "18 h");
  assert.equal(formatP6Metric(12, { unit: "months" }), "12 mois");
  assert.equal(formatP6Metric(37, { unit: "count" }), "37 unités");
});
