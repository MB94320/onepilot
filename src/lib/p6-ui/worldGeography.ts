import countriesSource from "world-countries";

export type P6Country = Readonly<{
  alpha2: string;
  alpha3: string;
  numeric: string;
  name: string;
  continent: string;
  center: readonly [number, number];
}>;

type WorldCountrySource = Readonly<{
  cca2: string;
  cca3: string;
  ccn3?: string;
  region: string;
  latlng?: readonly number[];
  name: Readonly<{ common: string }>;
  translations?: Readonly<Record<string, Readonly<{ common?: string }>>>;
}>;

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

export const P6Countries: readonly P6Country[] = (countriesSource as readonly WorldCountrySource[])
  .filter((country) => country.cca2 && country.cca3 && country.ccn3)
  .map((country) => ({
    alpha2: country.cca2,
    alpha3: country.cca3,
    numeric: String(country.ccn3).padStart(3, "0"),
    name: country.translations?.fra?.common || country.name.common,
    continent: country.region || "Autre",
    center: [Number(country.latlng?.[1] ?? 0), Number(country.latlng?.[0] ?? 0)] as const,
  }));

export function p6CountrySearch(value: unknown) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120) : '';
}

export function p6CountrySort(value: unknown) {
  return value === 'value' ? 'value' : 'name';
}

const countryIndex = new Map<string, P6Country>();
const countryNamesEn = new Map((countriesSource as readonly WorldCountrySource[]).map(country => [country.cca2, country.name.common]));
for (const country of P6Countries) {
  for (const key of [country.alpha2, country.alpha3, country.numeric, country.name, countryNamesEn.get(country.alpha2) ?? country.name]) {
    countryIndex.set(normalize(key), country);
  }
}

const aliases: Readonly<Record<string, string>> = {
  FRANCE: "FRA",
  UNITEDSTATES: "USA",
  USA: "USA",
  UNITEDKINGDOM: "GBR",
  GREATBRITAIN: "GBR",
  UK: "GBR",
  SPAIN: "ESP",
  GERMANY: "DEU",
  ITALY: "ITA",
  BELGIUM: "BEL",
  SWITZERLAND: "CHE",
  CANADA: "CAN",
};

export function resolveP6Country(value: string | null | undefined) {
  if (!value?.trim()) return null;
  const key = normalize(value);
  return countryIndex.get(key) ?? countryIndex.get(normalize(aliases[key] ?? "")) ?? null;
}

export type P6GeographicMeasure = Readonly<{
  country: string;
  region?: string;
  count: number;
  value: number | null;
  /** Recorded subtotal only. A missing value still prevents a complete total. */
  knownValue?: number;
}>;

export type P6CountryMeasure = P6Country & Readonly<{
  count: number;
  value: number | null;
  knownValue?: number;
}>;

export function p6CountryLabel(country: P6Country, language = 'FR') {
  return language === 'EN' ? countryNamesEn.get(country.alpha2) ?? country.name : country.name;
}

/** A matched record without a usable value differs from an area with no records. */
export function p6GeographicValueState(measure: Readonly<{ value: number | null; knownValue?: number }> | null | undefined) {
  if (!measure) return 'absent';
  if (measure.value === null || !Number.isFinite(measure.value)) {
    return Number.isFinite(measure.knownValue) ? 'partial' : 'unavailable';
  }
  return 'measured';
}

type GeographicTotal = { count: number; value: number | null; knownValue?: number };
function addGeographicMeasure(total: GeographicTotal, measure: P6GeographicMeasure) {
  const value = measure.value !== null && Number.isFinite(measure.value) ? measure.value : null;
  const left = total.count > 0 ? total.value ?? total.knownValue : total.knownValue;
  const right = value ?? (Number.isFinite(measure.knownValue) ? measure.knownValue : undefined);
  total.count += measure.count;
  total.value = total.value === null || value === null ? null : total.value + value;
  if (total.value === null && (left !== undefined || right !== undefined)) {
    total.knownValue = (left ?? 0) + (right ?? 0);
  }
}

export type P6RegionBoundary = Readonly<{code: string; name: string}>;
export const P6FranceOverseasRegionCodes= ['01','02','03','04','06'] as const;
const franceRegionAliases: Readonly<Record<string,string>> = {IDF:"11",ILEDEFRANCE:"11",AURA:"84",AUVERGNERHONEALPES:"84",PACA:"93",PROVENCEALPESCOTEDAZUR:"93"};
export function p6RegionResolver(alpha3:string,boundaries:readonly P6RegionBoundary[]) {
  const codes = new Set(boundaries.map(region => region.code));
  const index = new Map(boundaries.flatMap(region => [[normalize(region.code),region.code], [normalize(region.name),region.code]]));
  return (value:string|undefined) => {
    const key = normalize(value ?? '');
    const candidate = index.get(key) ?? (alpha3 === 'FRA' ? franceRegionAliases[key] : undefined);
    return candidate && codes.has(candidate) ? candidate : null;
  };
}

/** Explicit stored region only. Never infer a region from a city, client name or national total. */
export function aggregateP6RegionMeasures(measures: readonly P6GeographicMeasure[], alpha3: string, boundaries: readonly P6RegionBoundary[]) {
  const resolveRegion = p6RegionResolver(alpha3,boundaries);
  const sums = new Map<string,GeographicTotal>();
  const mappedTotal:GeographicTotal={count:0,value:0};
  const unmatchedTotal:GeographicTotal={count:0,value:0};
  let outsideCount = 0;
  for (const measure of measures) {
    if (resolveP6Country(measure.country)?.alpha3 !== alpha3) {outsideCount += Math.max(0,measure.count || 0); continue;}
    if (!Number.isFinite(measure.count) || measure.count < 0) continue;
    const code = resolveRegion(measure.region);
    if (!code) {addGeographicMeasure(unmatchedTotal,measure); continue;}
    const row = sums.get(code) ?? {count: 0,value: 0};
    addGeographicMeasure(row, measure);
    addGeographicMeasure(mappedTotal,measure);
    sums.set(code,row);
  }
  return {
    regions: boundaries.map(region => ({...region,measure: sums.get(region.code) ?? null})),
    mappedCount:mappedTotal.count,
    unmatchedCount:unmatchedTotal.count,
    mappedMeasure:mappedTotal.count?mappedTotal:null,
    unmatchedMeasure:unmatchedTotal.count?unmatchedTotal:null,
    outsideCount,
  };
}

/** Aggregate only explicit canonical country identifiers/names. Unknowns remain visible coverage gaps. */
export function aggregateP6WorldMeasures(measures: readonly P6GeographicMeasure[]) {
  const aggregated = new Map<string, GeographicTotal & { country: P6Country }>();
  let unmatchedCount = 0;
  for (const measure of measures) {
    const country = resolveP6Country(measure.country);
    if (!country || !Number.isFinite(measure.count) || measure.count < 0) {
      unmatchedCount += Math.max(0, Number(measure.count) || 0);
      continue;
    }
    const current = aggregated.get(country.alpha3) ?? { country, count: 0, value: 0 };
    addGeographicMeasure(current, measure);
    aggregated.set(country.alpha3, current);
  }
  const countries = [...aggregated.values()]
    .map(({ country, ...total }) => ({ ...country, ...total }))
    .sort((left, right) => left.name.localeCompare(right.name, "fr"));
  return {
    countries,
    mappedCount: countries.reduce((sum, country) => sum + country.count, 0),
    unmatchedCount,
  };
}

export type P6MapScope =
  | Readonly<{ level: "world" }>
  | Readonly<{ level: "continent"; continent: string }>
  | Readonly<{ level: "country"; continent: string; alpha3: string }>
  | Readonly<{ level: "region"; continent: string; alpha3: string; regionCode: string; regionName: string }>;

const continentLabels:Readonly<Record<string,string>>={
  Africa:"Afrique",
  Americas:"Amériques",
  Antarctic:"Antarctique",
  Asia:"Asie",
  Europe:"Europe",
  Oceania:"Océanie",
};

export function p6ContinentLabel(continent:string,language='FR'){
  if (language === 'EN') return continent === 'Autre' ? 'Other' : continent === 'Antarctic' ? 'Antarctica' : continent;
  return Object.hasOwn(continentLabels,continent)?continentLabels[continent]:continent;
}

const continentViewports: Readonly<Record<string, { center: readonly [number, number]; zoom: number }>> = {
  Africa: { center: [18, 3], zoom: 2.25 },
  Americas: { center: [-75, 12], zoom: 1.65 },
  Asia: { center: [88, 35], zoom: 1.8 },
  Europe: { center: [15, 52], zoom: 3.4 },
  Oceania: { center: [142, -20], zoom: 2.5 },
  Antarctic: { center: [0, -78], zoom: 2.2 },
};

const franceRegionViewports:Readonly<Record<string,{center:readonly[number,number];zoom:number}>>={
  "11":{center:[2.5,48.7],zoom:22},"24":{center:[1.7,47.5],zoom:16},"27":{center:[4.8,47.2],zoom:15},
  "28":{center:[0.1,49.1],zoom:17},"32":{center:[2.8,50.2],zoom:17},"44":{center:[6,48.7],zoom:14},
  "52":{center:[-0.8,47.5],zoom:16},"53":{center:[-3,48.2],zoom:17},"75":{center:[0.3,45.2],zoom:12},
  "76":{center:[2.2,43.8],zoom:13},"84":{center:[4.8,45.6],zoom:14},"93":{center:[6.1,43.9],zoom:17},
  "94":{center:[9,42.1],zoom:24},
};

export function p6MapViewport(scope: P6MapScope) {
  if (scope.level === "world") return { center: [0, 18] as const, zoom: 1 };
  if (scope.level === "continent") {
    return continentViewports[scope.continent] ?? { center: [0, 18] as const, zoom: 1 };
  }
  if(scope.level==="region" && scope.alpha3 === "FRA")return franceRegionViewports[scope.regionCode]??{center:[2.2,46.4] as const,zoom:9};
  const country = resolveP6Country(scope.alpha3);
  if(country?.alpha3==="FRA")return {center:[2.3,46.6] as const,zoom:12.5};
  return country ? { center: country.center, zoom: 5 } : { center: [0, 18] as const, zoom: 1 };
}
