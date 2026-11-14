"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ComposableMap,
  Geographies,
  Geography,
  Graticule,
  Marker,
  Sphere,
  ZoomableGroup,
} from "react-simple-maps";
import {geoCentroid} from 'd3-geo';
import world from "world-atlas/countries-110m.json";
import {goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
import franceRegions from "@/lib/p6-ui/data/france-regions-simplified.json";
import regionManifest from "../../../public/p6-geography/admin1/manifest.json";
import { ProjectChartPanel } from "@/components/projects/ProjectChartPanel";
import {
  aggregateP6WorldMeasures,
  aggregateP6RegionMeasures,
  p6ContinentLabel,
  p6CountryLabel,
  p6CountrySearch,
  p6CountrySort,
  p6GeographicValueState,
  p6MapViewport,
  P6Countries,
  P6FranceOverseasRegionCodes,
  resolveP6Country,
  type P6GeographicMeasure,
  type P6MapScope,
  type P6RegionBoundary,
} from "@/lib/p6-ui/worldGeography";
import {
  formatP6Metric,
  formatP6Number,
  type P6MetricFormat,
} from "@/lib/p6-ui/formatters";
import { P6Button } from "./P6Primitives";
import { p6QuantitativeScale } from "@/lib/p6-ui/quantitativeScale";
import { p6ChartSeries } from "@/lib/p6-ui/chartStyle";
import { p6RegionViewport } from "@/lib/p6-ui/regionViewport";
import { useWorkspaceQuery } from "./useWorkspaceQuery";
import { useP6SelectorLanguage } from "./p6SelectorLanguage";
import { getP6GeographyCopy } from "@/lib/p6-ui/geographyCopy";
import {normalizeSearch} from '@/lib/p6-ui/search';
import {formatP6MapMarker} from '@/lib/p6-ui/geographyLabels';
import {P6GeographyReconciliation} from './P6GeographyReconciliation';

type FranceRegionFeature=Readonly<{type:"Feature";properties:Readonly<{code:string;nom:string}>;geometry:unknown}>;
const franceRegionFeatures=(franceRegions as Readonly<{features:readonly FranceRegionFeature[]}>).features;
const noRegionalFeatures:readonly FranceRegionFeature[]=[];
type RegionalCollection = Readonly<{type:"FeatureCollection";features:readonly FranceRegionFeature[]}>;
const regionalCountries:Readonly<Record<string,unknown>> = regionManifest.countries;
const geographicContext = {geoContinent:'',geoCountry:'',geoRegion:'',geoCountrySearch:'',geoCountrySort:''};

export function P6WorldChoropleth({
  title,
  description,
  measures,
  metricLabel,
  metricFormat,
  period,
  unlocated = 0,
  partialSource = false,
  indicatorControl,
  renderSelection,
  canExport = true,
}: Readonly<{
  title: string;
  description: string;
  measures: readonly P6GeographicMeasure[];
  metricLabel: string;
  metricFormat: P6MetricFormat;
  period?: string;
  unlocated?: number;
  partialSource?: boolean;
  indicatorControl?: ReactNode;
  renderSelection?: (scope:P6MapScope,boundaries:readonly P6RegionBoundary[])=>ReactNode;
  canExport?: boolean;
}>) {
  const language = useP6SelectorLanguage();
  const locale = language === 'EN' ? 'en' : 'fr';
  const copy = getP6GeographyCopy(language);
  const data = useMemo(() => aggregateP6WorldMeasures(measures), [measures]);
  const [context, updateContext] = useWorkspaceQuery(geographicContext);
  const {geoCountry,geoContinent,geoRegion}=context;
  const [focused, setFocused] = useState<string | null>(null);
  const countrySearch=p6CountrySearch(context.geoCountrySearch);
  const countrySort=p6CountrySort(context.geoCountrySort);
  const byNumeric = useMemo(
    () => new Map(data.countries.map((country) => [country.numeric, country])),
    [data.countries],
  );
  const continents = useMemo(
    () => [...new Set(P6Countries.map((country) => country.continent))].sort((a, b) => a.localeCompare(b, "fr")),
    [],
  );
  const country = useMemo(()=>resolveP6Country(geoCountry),[geoCountry]);
  const selectedContinent = country?.continent ?? (continents.includes(geoContinent)?geoContinent:'');
  const selectedCountry = country?.alpha3 ?? '';
  const regionalScope = Boolean(country);
  const regionalQuery = useQuery({
    queryKey: ["p6-public-regions", selectedCountry],
    enabled: regionalScope && selectedCountry !== "FRA" && Boolean(regionalCountries[selectedCountry]),
    staleTime: Infinity,
    queryFn: async ({ signal }): Promise<RegionalCollection> => {
      const response = await fetch(`/p6-geography/admin1/${encodeURIComponent(selectedCountry)}.json`, { signal });
      if (!response.ok) throw new Error("Découpage régional indisponible.");
      const collection: RegionalCollection = await response.json();
      if (collection.type !== "FeatureCollection" || !Array.isArray(collection.features)) throw new Error("Source régionale invalide.");
      return collection;
    },
  });
  const regionalGeometry = selectedCountry === "FRA" ? franceRegions : regionalQuery.data;
  const regionalFeatures = selectedCountry === "FRA" ? franceRegionFeatures : regionalQuery.data?.features ?? noRegionalFeatures;
  const featureByCode = useMemo(() => new Map(regionalFeatures.map(feature => [feature.properties.code, feature])), [regionalFeatures]);
  const selectedBoundary = featureByCode.get(geoRegion);
  const unresolvedRegion = Boolean(country && geoRegion && !selectedBoundary);
  const selectedRegion = selectedBoundary?.properties.code ?? '';
  const regionName = selectedBoundary?.properties.nom ?? '';
  // Restore only canonical ISO countries and loaded boundary codes. Names are
  // resolved from the existing references, never accepted from URL text.
  const scope: P6MapScope = country
    ? selectedRegion ? {level:'region',continent:country.continent,alpha3:country.alpha3,regionCode:selectedRegion,regionName}
      : {level:'country',continent:country.continent,alpha3:country.alpha3}
    : selectedContinent ? {level:'continent',continent:selectedContinent} : {level:'world'};
  const setScope = (next:P6MapScope) => updateContext({
    geoContinent:next.level==='world'?'':next.continent,
    geoCountry:next.level==='country'||next.level==='region'?next.alpha3:'',
    geoRegion:next.level==='region'?next.regionCode:'',
  });
  const boundaries = [...new Map(regionalFeatures.map(feature => [feature.properties.code,{code:feature.properties.code,name:feature.properties.nom}])).values()];
  const regions = aggregateP6RegionMeasures(measures,selectedCountry,boundaries);
  const regionIndex = new Map(regions.regions.map(region => [region.code,region]));
  const activeRegions = regions.regions.filter(region => !selectedRegion || region.code === selectedRegion);
  const countriesInContinent = useMemo(() => P6Countries
    .filter(item => !selectedContinent || item.continent === selectedContinent)
    .sort((a, b) => p6CountryLabel(a, language).localeCompare(p6CountryLabel(b, language), locale)), [selectedContinent, language, locale]);
  const countryOptions=useMemo(()=>countriesInContinent
    .filter(item=>!countrySearch.trim()||normalizeSearch([item.name,item.alpha2,item.alpha3,p6CountryLabel(item,language)].join(' ')).includes(normalizeSearch(countrySearch)))
    .sort((a,b)=>countrySort==='value'
      ? (byNumeric.get(b.numeric)?.value??byNumeric.get(b.numeric)?.knownValue??Number.NEGATIVE_INFINITY)-(byNumeric.get(a.numeric)?.value??byNumeric.get(a.numeric)?.knownValue??Number.NEGATIVE_INFINITY)||p6CountryLabel(a,language).localeCompare(p6CountryLabel(b,language),locale)
      : p6CountryLabel(a,language).localeCompare(p6CountryLabel(b,language),locale)),[countriesInContinent,countrySearch,countrySort,byNumeric,language,locale]);
  const scopedData = data.countries.filter((country) => {
    if (scope.level === "world") return true;
    if (scope.level === "continent") return country.continent === scope.continent;
    return country.alpha3 === scope.alpha3;
  });
  const nationalMeasure = country ? byNumeric.get(country.numeric) : undefined;
  const showRegions = regionalScope && regionalFeatures.length > 0;
  const regionMarkers = showRegions ? activeRegions.flatMap(region => {
    const feature=featureByCode.get(region.code),value=region.measure?.value ?? region.measure?.knownValue;
    if(!feature||value===undefined||!Number.isFinite(value))return [];
    return [{code:region.code,coordinates:geoCentroid(feature as never) as [number,number],label:formatP6MapMarker(value,metricFormat,locale),partial:region.measure?.value===null}];
  }) : [];
  const overseasRegions=selectedCountry==='FRA'?regionalFeatures.filter(feature=>(P6FranceOverseasRegionCodes as readonly string[]).includes(feature.properties.code)):[];
  // Keep the country legend and region colors comparable while inspecting one region.
  const scale = p6QuantitativeScale(showRegions ? regions.regions.map(region => region.measure?.value ?? null) : scopedData.map(item => item.value), {counts:metricFormat.unit==='count'});
  const noMeasure = `var(--p6-map-no-data, ${scale.noData})`;
  const unavailable = 'var(--p6-map-unavailable, #94a3b8)';
  const regionalData=regionalQuery.data;
  const boundaryViewport = (() => {
    if(!selectedCountry || (selectedCountry==='FRA'&&!selectedRegion))return null;
    const features=selectedCountry==='FRA'?franceRegionFeatures:regionalData?.features??noRegionalFeatures;
    return p6RegionViewport(features.filter(feature=>!selectedRegion||feature.properties.code===selectedRegion).map(feature=>feature.geometry));
  })();
  const viewport = boundaryViewport ?? p6MapViewport(scope);
  const viewportKey = [scope.level,selectedContinent,selectedCountry,selectedRegion,boundaryViewport?.zoom].join(':');
  const currentView = useRef<{key:string;center:[number,number];zoom:number} | null>(null);
  const [commandedView, setCommandedView] = useState<{key:string;center:[number,number];zoom:number} | null>(null);
  const activeView = commandedView?.key === viewportKey ? commandedView : viewport;
  const changeZoom = (factor: number) => {
    const current = currentView.current?.key === viewportKey ? currentView.current : activeView;
    setCommandedView({key:viewportKey,center:[...current.center],zoom:Math.max(1,Math.min(28,current.zoom*factor))});
  };
  const resetZoom = () => {
    currentView.current = null;
    setCommandedView({key:viewportKey,center:[...viewport.center],zoom:viewport.zoom});
  };
  type Measure = Readonly<{ value: number | null; count: number; knownValue?: number }>;
  const partialFill = "var(--p6-map-partial, #fbbf24)";
  const formatValue = (value: number | null) => value === null ? copy.unavailable : formatP6Metric(value, { ...metricFormat, locale });
  const formatCount = (count: number) => formatP6Number(count, { locale });
  const fill = (measure?: Measure | null) => {
    const state = p6GeographicValueState(measure);
    return state === 'absent' ? noMeasure : state === 'unavailable' ? unavailable : state === 'partial' ? partialFill : scale.color(measure?.value ?? null);
  };
  const describeValue = (measure: Measure) => measure.knownValue !== undefined && measure.value === null
    ? `${copy.partial} · ${copy.knownSubtotal}: ${formatValue(measure.knownValue)}`
    : formatValue(measure.value);
  const describeMeasure = (name: string, measure?: Measure | null) => measure
    ? `${name} · ${describeValue(measure)}${metricFormat.unit==='count'?'':` · ${copy.volume}: ${formatCount(measure.count)}`}`
    : `${name} · ${copy.noData}`;
  const describeRegion = (code: string) => {
    const region = regionIndex.get(code);
    return describeMeasure(region?.name ?? code, region?.measure);
  };
  const describe = (numeric: string) => {
    const item = resolveP6Country(numeric);
    return item ? describeMeasure(p6CountryLabel(item, language), byNumeric.get(numeric)) : copy.unknownCountry;
  };
  const drill = (numeric: string) => {
    const country = resolveP6Country(numeric);
    if (!country) return;
    // Founder V2 confirmation: clicking a country in World or Continent opens that country.
    if (scope.level === "world" || scope.level === "continent") {
      setScope({ level: "country", continent: country.continent, alpha3: country.alpha3 });
    }
  };
  const nationalName = country ? p6CountryLabel(country, language) : '';
  const scopeLabel = scope.level === 'world' ? copy.world
    : scope.level === 'continent' ? p6ContinentLabel(scope.continent, language)
    : scope.level === 'region' ? scope.regionName : nationalName;
  const regionalRecords = activeRegions.map(region => ({
    id: region.code, name: region.name, country: nationalName, iso2: country?.alpha2 ?? '',
    iso3: selectedCountry, continent: p6ContinentLabel(selectedContinent, language),
    region: region.name, region_code: region.code, measure: region.measure,
  }));
  if (country && showRegions && !selectedRegion && regions.unmatchedMeasure) {
    regionalRecords.push({
      id: 'unassigned', name: copy.unassignedRegion, country: nationalName, iso2: country.alpha2,
      iso3: selectedCountry, continent: p6ContinentLabel(selectedContinent, language),
      region: copy.unassignedRegion, region_code: '', measure: regions.unmatchedMeasure,
    });
  }
  const records = showRegions ? regionalRecords : (country && scopedData.length === 0 ? [country] : scopedData).map(item => ({
    id: item.alpha3, name: p6CountryLabel(item, language), country: p6CountryLabel(item, language),
    iso2: item.alpha2, iso3: item.alpha3, continent: p6ContinentLabel(item.continent, language),
    region: '', region_code: '', measure: byNumeric.get(item.numeric),
  }));
  const displayedPeriod = period ?? copy.currentPeriod;
  const coverage = `${formatCount(data.mappedCount)} ${copy.mapped} · ${formatCount(data.unmatchedCount + unlocated)} ${copy.unmatched}`;
  const regionalSummary = `${formatCount(regions.mappedCount)} ${copy.regionalMapped} · ${formatCount(regions.unmatchedCount)} ${copy.regionalUnmatched}. ${copy.regionalTotals}`;
  const statusLabel = (measure?: Measure | null) => {
    const status = p6GeographicValueState(measure);
    return status === 'absent' ? copy.noData : status === 'unavailable' ? copy.unavailable : status === 'partial' ? copy.partial : copy.measured;
  };

  const drillRegion=(feature:FranceRegionFeature)=>setScope({level:"region",continent:resolveP6Country(selectedCountry)?.continent ?? selectedContinent,alpha3:selectedCountry,regionCode:feature.properties.code,regionName:feature.properties.nom});

  return <>
    <ProjectChartPanel
      title={title}
      width="full"
      renderEmptyContent
      canExport={canExport}
      canCopy={canExport}
      description={`${description} · ${scopeLabel} · ${metricLabel} · ${displayedPeriod} · ${coverage}${partialSource ? ` · ${copy.partialScope}` : ""}`}
      showMatrixReadout
      exportConfig={{
        type: "matrix",
        nameKey: "country",
        data: records.map(({country, iso2, iso3, continent, region, region_code, measure}) => ({
          country, iso2, iso3, continent, ...(showRegions ? {region, region_code} : {}),
          period: displayedPeriod, value: measure?.value ?? null, measurement_status: statusLabel(measure), known_subtotal: measure?.knownValue ?? null, ...(metricFormat.unit === "count" ? {} : {count: measure?.count ?? null}),
          ...(partialSource ? {source_coverage:copy.partialScope} : {}),
        })),
        series: [
          { key: "value", label: metricLabel, color: p6ChartSeries.primary },
          ...(metricFormat.unit === "count" ? [] : [{ key: "count", label: copy.volume, color: p6ChartSeries.secondary, unit: "" }]),
        ],
        columnLabels: {country: copy.country, iso2: 'ISO 2', iso3: 'ISO 3', continent: copy.continent, region: copy.region, region_code: 'ISO / ID', period: copy.period, measurement_status: copy.status, known_subtotal: copy.knownSubtotal, source_coverage:copy.coverage},
        unit: metricFormat.unit === "currency" ? ` ${metricFormat.currency ?? "EUR"}` : "",
      }}
      readoutContent={<details className="group border-t border-slate-200 px-4 py-3 dark:border-slate-700"><summary className="cursor-pointer text-sm font-semibold"><span className="group-open:hidden">{copy.showMapData}</span><span className="hidden group-open:inline">{copy.hideMapData}</span></summary><div data-p6-map-readout className="overflow-x-auto border-t border-slate-200 px-4 py-3 dark:border-slate-700">
        <table className="w-full border-collapse text-left text-xs">
          <caption className="pb-2 text-left font-semibold">{copy.table} · {scopeLabel} · {displayedPeriod}</caption>
          <thead><tr><th scope="col" className="p-2">{copy.place}</th><th scope="col" className="p-2">{metricLabel}</th>{metricFormat.unit !== "count" && <th scope="col" className="p-2">{copy.volume}</th>}<th scope="col" className="p-2">{copy.status}</th></tr></thead>
          <tbody>{records.map(record => <tr key={record.id} className="border-t border-slate-200 dark:border-slate-700">
            <th scope="row" className="p-2 font-medium">
              {showRegions && !selectedRegion && featureByCode.has(record.id)
                ? <P6Button variant="ghost" onClick={() => {const feature=featureByCode.get(record.id);if(feature)drillRegion(feature);}}>{record.name}</P6Button>
                : !regionalScope
                  ? <P6Button variant="ghost" onClick={() => {const item=resolveP6Country(record.iso3);if(item)drill(item.numeric);}}>{record.name}</P6Button>
                  : record.name}
              {' '}<span className="text-slate-500 dark:text-slate-400">({record.id})</span>
            </th>
            <td className="p-2 tabular-nums">{record.measure?.value != null ? formatValue(record.measure.value) : record.measure?.knownValue !== undefined ? <>{copy.knownSubtotal}: {formatValue(record.measure.knownValue)}</> : '—'}</td>
            {metricFormat.unit !== "count" && <td className="p-2 tabular-nums">{record.measure ? formatCount(record.measure.count) : '—'}</td>}
            <td className="p-2">{statusLabel(record.measure)}</td>
          </tr>)}</tbody>
        </table>
      </div></details>}
      contentSizing="intrinsic"
      contentClassName="p6-map-content"
    >
      <div data-p6-world-choropleth className="flex min-h-0 flex-col gap-2">
        <div className="flex flex-wrap items-end justify-between gap-2 text-xs">
          <nav aria-label={copy.navigation} className="flex flex-wrap items-center gap-1">
            <P6Button onClick={() => setScope({ level: "world" })} aria-current={scope.level === "world" ? "page" : undefined}>{copy.world}</P6Button>
            {scope.level !== "world" && <><span aria-hidden>›</span><P6Button onClick={() => setScope({ level: "continent", continent: scope.continent })} aria-current={scope.level === "continent" ? "page" : undefined}>{p6ContinentLabel(scope.continent, language)}</P6Button></>}
            {(scope.level === "country" || scope.level === "region") && <><span aria-hidden>›</span>{scope.level === "region"?<P6Button onClick={()=>setScope({level:"country",continent:scope.continent,alpha3:scope.alpha3})}>{nationalName}</P6Button>:<span aria-current="page" className="font-semibold text-indigo-700 dark:text-indigo-300">{scopeLabel}</span>}</>}
            {scope.level === "region" && <><span aria-hidden>›</span><span aria-current="page" className="font-semibold text-indigo-700 dark:text-indigo-300">{scope.regionName}</span></>}
          </nav>
          <div className="flex min-w-0 flex-wrap gap-2">
            {indicatorControl}
            <label className="grid gap-1"><span>{copy.continent}</span><select value={selectedContinent} onChange={(event) => setScope(event.target.value ? { level: "continent", continent: event.target.value } : { level: "world" })} className={goldenDatasetSelectClassName}><option value="">{copy.world}</option>{continents.map((continent) => <option key={continent} value={continent}>{p6ContinentLabel(continent, language)}</option>)}</select></label>
            <details data-p6-country-list className="group relative rounded-lg border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900"><summary className="cursor-pointer font-semibold"><span className="group-open:hidden">{copy.showCountries}</span><span className="hidden group-open:inline">{copy.hideCountries}</span> · {formatCount(countryOptions.length)}/{formatCount(countriesInContinent.length)}</summary><div className="mt-2 grid min-w-64 gap-2 sm:absolute sm:right-0 sm:z-20 sm:w-80 sm:rounded-xl sm:border sm:border-slate-200 sm:bg-white sm:p-3 sm:shadow-xl dark:sm:border-slate-700 dark:sm:bg-slate-900"><label className="grid gap-1"><span>{copy.countrySearch}</span><input value={countrySearch} maxLength={120} onChange={event=>updateContext({geoCountrySearch:p6CountrySearch(event.target.value)})} className={goldenDatasetSelectClassName}/></label><label className="grid gap-1"><span>{copy.countrySort}</span><select value={countrySort} onChange={event=>updateContext({geoCountrySort:event.target.value==='value'?'value':''})} className={goldenDatasetSelectClassName}><option value="name">{copy.countrySortName}</option><option value="value">{copy.countrySortValue}</option></select></label><p aria-live="polite" className="text-[11px] text-slate-500">{formatCount(countryOptions.length)} {copy.countryResults}</p><div className="max-h-64 overflow-y-auto">{countryOptions.map(item=>{const measure=byNumeric.get(item.numeric);return <button key={item.alpha3} type="button" aria-pressed={selectedCountry===item.alpha3} onClick={()=>setScope({level:'country',continent:item.continent,alpha3:item.alpha3})} className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left hover:bg-indigo-50 dark:hover:bg-indigo-950/40"><span>{p6CountryLabel(item,language)} <small className="text-slate-500">{item.alpha3}</small></span><span className="tabular-nums">{measure?.value!=null?formatP6MapMarker(measure.value,metricFormat,locale):measure?.knownValue!==undefined?`${copy.knownSubtotal}: ${formatP6MapMarker(measure.knownValue,metricFormat,locale)}`:copy.noData}</span></button>;})}</div></div></details>
            <label className="grid gap-1"><span>{copy.region}</span><select value={selectedRegion} disabled={!regionalFeatures.length} onChange={(event)=>{const feature=regionalFeatures.find(item=>item.properties.code===event.target.value);if(feature)drillRegion(feature);else if(selectedCountry)setScope({level:"country",continent:selectedContinent,alpha3:selectedCountry});}} className={`${goldenDatasetSelectClassName} max-w-56 disabled:opacity-60`}><option value="">{copy.allRegions}</option>{regionalFeatures.map(feature=><option key={feature.properties.code} value={feature.properties.code}>{feature.properties.nom}</option>)}</select></label>
          </div>
        </div>
        {(
          <div className="p6-map-stage relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="flex shrink-0 justify-end gap-1 p-2 sm:absolute sm:right-0 sm:top-0 sm:z-10" role="group" aria-label={copy.zoomControls}>
              <P6Button variant="icon" aria-label={copy.zoomOut} title={copy.zoomOut} onClick={()=>changeZoom(0.7)}>−</P6Button>
              <P6Button variant="icon" aria-label={copy.zoomIn} title={copy.zoomIn} onClick={()=>changeZoom(1.4)}>+</P6Button>
              <P6Button variant="icon" aria-label={copy.resetZoom} title={copy.resetZoom} onClick={resetZoom}>↺</P6Button>
            </div>
            <ComposableMap width={800} height={440} data-visual-svg role="group" aria-label={`${title} — ${scopeLabel}`} projectionConfig={{ scale: 150 }} className="h-full w-full">
              <ZoomableGroup
                key={`${scope.level}:${selectedContinent}:${selectedCountry}:${selectedRegion}`}
                center={[activeView.center[0], activeView.center[1]]}
                zoom={activeView.zoom}
                onMoveEnd={({coordinates,zoom})=>{const next={key:viewportKey,center:coordinates,zoom};currentView.current=next;setCommandedView(next);}}
                minZoom={1}
                maxZoom={28}
              >
                <Sphere id="p6-world-sphere" fill="var(--p6-map-ocean, #f8fafc)" stroke="var(--p6-map-border, #94a3b8)" strokeWidth={0.45} vectorEffect="non-scaling-stroke" />
                <Graticule fill="transparent" stroke="var(--p6-map-graticule, #cbd5e1)" strokeWidth={0.25} vectorEffect="non-scaling-stroke" />
                <Geographies geography={world}>
                  {({ geographies }) => geographies.map((geography) => {
                    const numeric = String(geography.id).padStart(3, "0");
                    const country = resolveP6Country(numeric);
                    const measure = byNumeric.get(numeric);
                    const inScope = !country || scope.level === "world" || (scope.level === "continent" ? country.continent === scope.continent : country.alpha3 === scope.alpha3);
                    const selected = country && (scope.level === "country" || scope.level === "region") && country.alpha3 === scope.alpha3;
                    const interactive = Boolean(country && inScope && !regionalScope);
                    const label = describe(numeric);
                    return <Geography key={geography.rsmKey} geography={geography} data-geography-code={country?.alpha3} data-country-context={showRegions?'regional':'national'} tabIndex={interactive ? 0 : undefined} role={interactive ? "button" : undefined} aria-label={interactive ? label : undefined} aria-hidden={interactive ? undefined : true} onClick={interactive ? () => drill(numeric) : undefined} onKeyDown={interactive ? (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); drill(numeric); } } : undefined} onFocus={() => setFocused(numeric)} onBlur={() => setFocused(null)} onMouseEnter={() => setFocused(numeric)} onMouseLeave={() => setFocused(null)} fill={showRegions?'transparent':inScope?fill(measure):noMeasure} stroke={showRegions?'#94a3b8':selected || focused === numeric ? "#4f46e5" : "#64748b"} strokeWidth={showRegions?0.4:selected || focused === numeric ? 1.25 : 0.35} vectorEffect="non-scaling-stroke" opacity={showRegions?(selected?0.55:0.08):inScope ? 1 : 0.15} style={{ default: { outline: "none" }, hover: { outline: "none", cursor: interactive ? "pointer" : "default" }, pressed: { outline: "none" } }}><title>{label}</title></Geography>;
                  })}
                </Geographies>
                {regionalGeometry && <Geographies geography={regionalGeometry}>{({geographies}) => geographies.map(geography => {
                  const code = String(geography.properties.code);
                  const region = regionIndex.get(code);
                  const feature = featureByCode.get(code);
                  if (!feature || !region) return null;
                  const selected = selectedRegion === code;
                  const focusedRegion = focused === `region:${code}`;
                  const inRegionScope = !selectedRegion || selected;
                  const label = describeRegion(code);
                  return <Geography key={`${selectedCountry}-${geography.rsmKey}`} geography={geography} data-region-code={code} data-region-value={region.measure?.value ?? "NO_DATA"} data-region-state={p6GeographicValueState(region.measure)} tabIndex={0} role="button" aria-pressed={selected} aria-label={label} onClick={() => drillRegion(feature)} onKeyDown={event => {if(event.key === "Enter" || event.key === " "){event.preventDefault();drillRegion(feature);}}} onFocus={() => setFocused(`region:${code}`)} onBlur={() => setFocused(null)} onMouseEnter={() => setFocused(`region:${code}`)} onMouseLeave={() => setFocused(null)} fill={fill(region.measure)} stroke={selected || focusedRegion ? "#312e81" : "#64748b"} strokeWidth={selected || focusedRegion ? 1.5 : 0.45} vectorEffect="non-scaling-stroke" opacity={inRegionScope ? 1 : 0.25} style={{default:{outline:"none"},hover:{outline:"none",cursor:"pointer"},pressed:{outline:"none"}}}><title>{label}</title></Geography>;
                })}</Geographies>}
                {regionMarkers.map(marker=><Marker key={`label-${marker.code}`} coordinates={marker.coordinates} pointerEvents="none" aria-hidden>
                  <text textAnchor="middle" dominantBaseline="central" fontSize={Math.max(0.7,10/activeView.zoom)} fontWeight={700} fill="var(--p6-map-label, #0f172a)" stroke="var(--p6-map-label-halo, #ffffff)" strokeWidth={Math.max(0.2,2.6/activeView.zoom)} paintOrder="stroke" strokeLinejoin="round">{marker.label}{marker.partial?'*':''}</text>
                </Marker>)}
              </ZoomableGroup>
            </ComposableMap>
          </div>
        )}
        {selectedCountry==='FRA'&&!selectedRegion&&overseasRegions.length>0&&<nav data-p6-overseas-regions aria-label={copy.overseasRegions} className="flex flex-wrap items-center gap-1.5 text-xs"><span className="font-semibold text-slate-700 dark:text-slate-200">{copy.overseasRegions}:</span>{overseasRegions.map(feature=><P6Button key={feature.properties.code} variant="ghost" title={`${copy.openRegion} — ${feature.properties.nom}`} onClick={()=>drillRegion(feature)}>{feature.properties.nom}</P6Button>)}</nav>}
        {!data.countries.length && <p role="status" className="text-xs font-medium">{copy.mapEmpty}</p>}
        {country && <p data-p6-map-national-total className="text-sm font-medium">{copy.countryTotal} · {describeMeasure(nationalName, nationalMeasure)}</p>}
        {showRegions && <P6GeographyReconciliation language={language==='EN'?'EN':'FR'} national={nationalMeasure??null} regional={regions.mappedMeasure} unknown={regions.unmatchedMeasure} metricFormat={metricFormat} />}
        <p aria-live="polite" className="min-h-4 text-xs">{focused?.startsWith("region:") ? describeRegion(focused.slice(7)) : focused && !regionalScope ? describe(focused) : regionalScope ? showRegions ? regionalSummary : regionalQuery.isFetching ? copy.regionalLoading : copy.regionalUnavailable : copy.mapKeyboard}</p>
        <div data-p6-copy-legend className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]" aria-label={`${copy.legend} — ${metricLabel}`}>
          <span className="flex items-center gap-1"><i className="h-3 w-3 border border-slate-500" style={{backgroundColor:noMeasure}} aria-hidden/>{copy.noData}</span>
          <span className="flex items-center gap-1"><i className="h-3 w-3 border border-slate-500" style={{backgroundColor:unavailable}} aria-hidden/>{copy.unavailable}</span>
          <span className="flex items-center gap-1"><i className="h-3 w-3 border border-slate-500" style={{backgroundColor:partialFill}} aria-hidden/>{copy.partial}</span>
          <span className="flex items-center gap-1"><i className="h-3 w-3 border border-slate-500" style={{backgroundColor:scale.zero}} aria-hidden/>{copy.measuredZero}: {formatValue(0)}</span>
          {scale.bands.map((band,index) => <span key={index} className="flex items-center gap-1"><i className="h-3 w-3 border border-slate-400" style={{backgroundColor:band.color}} aria-hidden/>{band.min===band.max ? formatValue(band.min) : `${formatValue(band.min)} – ${formatValue(band.max)}`}</span>)}
        </div>
        <p className="text-[10px] text-slate-600 dark:text-slate-300">{copy.sources}</p>
      </div>
    </ProjectChartPanel>
    {unresolvedRegion && !regionalQuery.isFetching && (
      <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-900">
        <p>{copy.selectedRegionUnavailable}</p>
        <P6Button onClick={() => updateContext({geoRegion:''})}>{copy.allRegions}</P6Button>
      </div>
    )}
    {!unresolvedRegion && renderSelection?.(scope,boundaries)}
  </>;
}
