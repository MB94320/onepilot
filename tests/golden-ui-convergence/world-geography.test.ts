import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aggregateP6WorldMeasures,
  p6ContinentLabel,
  p6CountryLabel,
  p6GeographicValueState,
  p6MapViewport,
  resolveP6Country,
} from "../../src/lib/p6-ui/worldGeography.ts";

test("country resolution accepts canonical ISO identifiers and explicit names", () => {
  assert.equal(resolveP6Country("FR")?.alpha3, "FRA");
  assert.equal(resolveP6Country("FRA")?.numeric, "250");
  assert.equal(resolveP6Country("France")?.continent, "Europe");
  assert.equal(resolveP6Country("not-a-country"), null);
});

test("world measures retain unknown coverage and never turn missing values into zero", () => {
  const result = aggregateP6WorldMeasures([
    { country: "FR", count: 2, value: 100 },
    { country: "FRA", count: 1, value: null },
    { country: "unknown", count: 4, value: 500 },
  ]);
  assert.equal(result.mappedCount, 3);
  assert.equal(result.unmatchedCount, 4);
  assert.equal(result.countries[0]?.value, null);
});

test("scope changes produce distinct world, continent and country viewports", () => {
  assert.deepEqual(p6MapViewport({ level: "world" }), { center: [0, 18], zoom: 1 });
  assert.ok(p6MapViewport({ level: "continent", continent: "Europe" }).zoom > 1);
  assert.ok(p6MapViewport({ level: "country", continent: "Europe", alpha3: "FRA" }).zoom >= 4);
  assert.ok(p6MapViewport({ level: "region", continent: "Europe", alpha3: "FRA", regionCode: "11", regionName: "Île-de-France" }).zoom > 10);
});

test("a measured zero stays distinct from an invalid monetary value", () => {
  const {countries} = aggregateP6WorldMeasures([
    {country: "FR", count: 1, value: 0},
    {country: "DE", count: 1, value: Number.POSITIVE_INFINITY},
  ]);
  const values = new Map(countries.map(({alpha3,value}) => [alpha3,value]));
  assert.equal(values.get("FRA"), 0);
  assert.equal(values.get("DEU"), null);
});

test("continent labels are localized without changing canonical keys",()=>{
  assert.equal(p6ContinentLabel("Africa"),"Afrique");
  assert.equal(p6ContinentLabel("Americas"),"Amériques");
  assert.equal(p6ContinentLabel("Antarctic"),"Antarctique");
  assert.equal(p6ContinentLabel("Oceania"),"Océanie");
  assert.equal(p6ContinentLabel("Antarctic","EN"),"Antarctica");
  const country=resolveP6Country('Germany');
  assert.ok(country);
  assert.equal(country.alpha3,'DEU');
  assert.equal(p6CountryLabel(country,'EN'),'Germany');
  assert.equal(p6CountryLabel(country,'FR'),'Allemagne');
});

test("only recorded numeric values participate in the quantitative legend",()=>{
  assert.equal(p6GeographicValueState(undefined),'absent');
  assert.equal(p6GeographicValueState({value:null}),'unavailable');
  assert.equal(p6GeographicValueState({value:NaN}),'unavailable');
  assert.equal(p6GeographicValueState({value:0}),'measured');
});
