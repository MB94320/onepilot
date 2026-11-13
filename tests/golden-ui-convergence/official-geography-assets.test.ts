import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

import {aggregateP6RegionMeasures,aggregateP6WorldMeasures,p6GeographicValueState,type P6GeographicMeasure} from '../../src/lib/p6-ui/worldGeography.ts';
import {p6QuantitativeScale} from '../../src/lib/p6-ui/quantitativeScale.ts';

type RegionFeature={properties:{code:string;nom:string};geometry:{type:string}};
type NaturalEarthManifest={license:string;source_sha256:string;countries:Record<string,{bytes:number}>};
type GeographySources={
 admin0:{license:string;runtimeLicense:string;officialPage:string;bytes:number;sha256:string};
 admin1:{sourceSha256:string;countryAssets:number;bytes:number};
 france:{license:string;officialDataset:string;officialWfs:string};
};
const readJson=(path:string):unknown=>JSON.parse(readFileSync(path,'utf8'));
const hash=(path:string)=>createHash('sha256').update(readFileSync(path)).digest('hex');
const sources=readJson('public/p6-geography/SOURCES.json') as GeographySources;
const france=readJson('src/lib/p6-ui/data/france-regions-simplified.json') as {source:{producer:string;product:string};features:RegionFeature[]};
const franceMeta=readJson('src/lib/p6-ui/data/france-regions-admin-express.meta.json') as {featureCount:number;optimizedBytes:number;sourceBytes:number;optimizedSha256:string};

test('active Admin-0 and Admin-1 assets are traceable to official Natural Earth sources',()=>{
 assert.equal(sources.admin0.license,'Public domain');
 assert.equal(sources.admin0.runtimeLicense,'ISC');
 assert.match(sources.admin0.officialPage,/naturalearthdata\.com/);
 assert.equal(readFileSync('node_modules/world-atlas/countries-110m.json').length,sources.admin0.bytes);
 assert.equal(hash('node_modules/world-atlas/countries-110m.json'),sources.admin0.sha256);
 const manifest=readJson('public/p6-geography/admin1/manifest.json') as NaturalEarthManifest;
 assert.equal(manifest.license,'Public domain');
 assert.equal(manifest.source_sha256,sources.admin1.sourceSha256);
 assert.equal(Object.keys(manifest.countries).length,sources.admin1.countryAssets);
 assert.equal(Object.values(manifest.countries).reduce((sum,country)=>sum+country.bytes,0),sources.admin1.bytes);
});

test('France uses optimized official IGN ADMIN EXPRESS regions with verified licence and coverage',()=>{
 assert.equal(sources.france.license,'Licence Ouverte 2.0');
 assert.match(sources.france.officialDataset,/data\.gouv\.fr\/datasets\/admin-express/);
 assert.match(sources.france.officialWfs,/data\.geopf\.fr\/wfs/);
 assert.equal(france.source.producer,'IGN');
 assert.equal(france.source.product,'ADMIN EXPRESS');
 assert.equal(france.features.length,18);
 assert.deepEqual(france.features.map(feature=>feature.properties.code),['01','02','03','04','06','11','24','27','28','32','44','52','53','75','76','84','93','94']);
 assert.equal(franceMeta.featureCount,18);
 assert.equal(franceMeta.optimizedBytes,readFileSync('src/lib/p6-ui/data/france-regions-simplified.json').length);
 assert.equal(franceMeta.optimizedSha256,hash('src/lib/p6-ui/data/france-regions-simplified.json'));
 assert.ok(franceMeta.optimizedBytes<100_000);
 assert.ok(franceMeta.sourceBytes/franceMeta.optimizedBytes>1_000);
 for(const feature of france.features){
  assert.deepEqual(Object.keys(feature.properties).sort(),['code','nom']);
  assert.ok(['Polygon','MultiPolygon'].includes(feature.geometry.type));
  assert.doesNotMatch(JSON.stringify(feature.properties),/value|count|amount|measure/i);
 }
});

test('regional business fixture stays test-only and preserves zero, partial, unmatched and outside states',()=>{
 const fixture=readJson('tests/fixtures/geography-regional-measures.json') as P6GeographicMeasure[];
 const boundaries=france.features.map(feature=>({code:feature.properties.code,name:feature.properties.nom}));
 const result=aggregateP6RegionMeasures(fixture,'FRA',boundaries);
 assert.equal(result.regions.find(region=>region.code==='11')?.measure?.value,0);
 const guadeloupe=result.regions.find(region=>region.code==='01')?.measure;
 assert.equal(p6GeographicValueState(guadeloupe),'partial');
 assert.equal(guadeloupe?.knownValue,120);
 assert.equal(result.unmatchedCount,1);
 assert.equal(result.outsideCount,3);
 assert.equal(result.mappedCount,3);
 const production=readFileSync('src/components/p6/P6WorldChoropleth.tsx','utf8');
 assert.doesNotMatch(production,/geography-regional-measures|tests\/fixtures/);
 assert.match(production,/selectedCountry && \(selectedCountry !== "FRA" \|\| selectedRegion\)/);
});

test('synthetic opportunities reconcile national and explicit regional totals with distinct intensities',()=>{
 const fixture=readJson('tests/fixtures/geography-regional-opportunities.json') as P6GeographicMeasure[];
 const boundaries=france.features.map(feature=>({code:feature.properties.code,name:feature.properties.nom}));
 const national=aggregateP6WorldMeasures(fixture).countries.find(country=>country.alpha3==='FRA');
 const regional=aggregateP6RegionMeasures(fixture,'FRA',boundaries);
 assert.equal(national?.count,19);
 assert.equal(regional.mappedCount,18);
 assert.equal(regional.unmatchedCount,1);
 const values=['11','84','93'].map(code=>regional.regions.find(region=>region.code===code)?.measure?.value ?? null);
 assert.deepEqual(values,[8,4,6]);
 const scale=p6QuantitativeScale(values,{counts:true});
 assert.equal(new Set(values.map(value=>scale.color(value))).size,3);
 const production=readFileSync('src/components/p6/P6WorldChoropleth.tsx','utf8');
 assert.doesNotMatch(production,/geography-regional-opportunities/);
});
