import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React,{createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {geoEqualEarth,geoPath} from 'd3-geo';
import {feature as topoFeature} from 'topojson-client';
import ts from 'typescript';

import {P6GeographyReconciliation} from '../../src/components/p6/P6GeographyReconciliation.ts';
import {formatP6MapMarker} from '../../src/lib/p6-ui/geographyLabels.ts';
import {aggregateP6RegionMeasures,aggregateP6WorldMeasures,p6MapViewport,type P6GeographicMeasure} from '../../src/lib/p6-ui/worldGeography.ts';
import * as geographyModule from '../../src/lib/p6-ui/worldGeography.ts';
import {normalizeSearch} from '../../src/lib/p6-ui/search.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {p6QuantitativeScale} from '../../src/lib/p6-ui/quantitativeScale.ts';
import {p6RegionViewport} from '../../src/lib/p6-ui/regionViewport.ts';
import {getP6GeographyCopy} from '../../src/lib/p6-ui/geographyCopy.ts';
import {p6ChartSeries} from '../../src/lib/p6-ui/chartStyle.ts';

type RegionFeature={properties:{code:string;nom:string}};
const fixture=JSON.parse(readFileSync('tests/fixtures/geography-regional-opportunities.json','utf8')) as P6GeographicMeasure[];
const partialAmounts=JSON.parse(readFileSync('tests/fixtures/geography-regional-partial-amounts.json','utf8')) as P6GeographicMeasure[];
const france=JSON.parse(readFileSync('src/lib/p6-ui/data/france-regions-simplified.json','utf8')) as {features:RegionFeature[]};
const boundaries=france.features.map(feature=>({code:feature.properties.code,name:feature.properties.nom}));
const nativeRequire=createRequire(import.meta.url);

test('the active React reconciliation renders the 19/18/1 fixture in FR and EN',()=>{
 const nationalMeasure=aggregateP6WorldMeasures(fixture).countries.find(country=>country.alpha3==='FRA')??null;
 const regions=aggregateP6RegionMeasures(fixture,'FRA',boundaries);
 const fr=renderToStaticMarkup(createElement(P6GeographyReconciliation,{language:'FR',national:nationalMeasure,regional:regions.mappedMeasure,unknown:regions.unmatchedMeasure,metricFormat:{unit:'count'}}));
 assert.match(fr,/data-p6-geography-reconciliation=""/);
 assert.match(fr,/data-reconciled="true"/);
 assert.match(fr,/Total national/);
 assert.match(fr,/Rattaché aux régions/);
 assert.match(fr,/Région non renseignée ou non reconnue/);
 for(const value of ['19','18','1'])assert.match(fr,new RegExp(`>${value}(?: unités?)?<`));
 const en=renderToStaticMarkup(createElement(P6GeographyReconciliation,{language:'EN',national:nationalMeasure,regional:regions.mappedMeasure,unknown:regions.unmatchedMeasure,metricFormat:{unit:'count'}}));
 assert.match(en,/Country total/);
 assert.match(en,/Assigned to regions/);
 assert.match(en,/Region not provided or unrecognised/);
 assert.match(en,/The country value reconciles/);
});

test('regional marker labels are compact and the active map keeps exact accessible values',()=>{
 assert.equal(formatP6MapMarker(8,{unit:'count'},'fr'),'8');
 assert.equal(formatP6MapMarker(6,{unit:'count'},'en'),'6');
 assert.match(formatP6MapMarker(125_000,{unit:'currency',currency:'EUR'},'fr'),/125.*k.*€/i);
 const source=readFileSync('src/components/p6/P6WorldChoropleth.tsx','utf8');
 assert.match(source,/<Marker key={`label-\$\{marker.code\}`}/);
 assert.match(source,/data-region-value=\{region.measure\?\.value \?\? "NO_DATA"\}/);
 assert.match(source,/aria-pressed=\{selected\}/);
 assert.match(source,/vectorEffect="non-scaling-stroke"/);
 assert.match(source,/<P6GeographyReconciliation/);
 assert.match(source,/data-p6-overseas-regions/);
 assert.ok(p6MapViewport({level:'country',continent:'Europe',alpha3:'FRA'}).zoom>=12);
});

test('the active reconciliation reports a coverage mismatch without fabricating a total',()=>{
 const html=renderToStaticMarkup(createElement(P6GeographyReconciliation,{language:'EN',national:{count:19,value:19},regional:{count:17,value:17},unknown:{count:1,value:1},metricFormat:{unit:'count'}}));
 assert.match(html,/data-reconciled="false"/);
 assert.match(html,/does not yet reconcile/);
});

test('partial monetary reconciliation keeps missing amounts unavailable and exposes recorded subtotals',()=>{
 const national=aggregateP6WorldMeasures(partialAmounts).countries.find(country=>country.alpha3==='FRA')??null;
 const regions=aggregateP6RegionMeasures(partialAmounts,'FRA',boundaries);
 assert.equal(national?.value,null);
 assert.equal(national?.knownValue,175_000);
 assert.deepEqual(regions.mappedMeasure,{count:18,value:null,knownValue:170_000});
 assert.deepEqual(regions.unmatchedMeasure,{count:1,value:null,knownValue:5_000});
 const html=renderToStaticMarkup(createElement(P6GeographyReconciliation,{language:'FR',national,regional:regions.mappedMeasure,unknown:regions.unmatchedMeasure,metricFormat:{unit:'currency',currency:'EUR'}}));
 assert.match(html,/data-reconciled="partial"/);
 assert.match(html,/Sous-total renseigné/);
 assert.match(html,/175[\s  ]000/);
 assert.match(html,/170[\s  ]000/);
 assert.match(html,/5[\s  ]000/);
 assert.match(html,/Couverture des lignes/);
 assert.match(html,/la valeur reste partielle/i);
 assert.doesNotMatch(html,/>0,00[^<]*€</);
});

function loadActiveWorldChoropleth(geoCountry='FRA', regionalFetching=false, geoRegion='', language='FR') {
 const source=readFileSync('src/components/p6/P6WorldChoropleth.tsx','utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const exports:Record<string,unknown>={};
 const projection=geoEqualEarth().scale(150).translate([400,220]);
 const path=geoPath(projection);
 type GeoFeature={type:'Feature';id?:string|number;properties?:Record<string,unknown>;geometry:unknown};
 const parsedFeatures=(source:unknown):GeoFeature[]=>{
  const input=source as {type?:string;objects?:Record<string,unknown>;features?:GeoFeature[]};
  if(input.type==='Topology'&&input.objects){
   const object=input.objects[Object.keys(input.objects)[0]];
   return (topoFeature(input as never,object as never) as unknown as {features:GeoFeature[]}).features;
  }
  return input.features??[];
 };
 const maps={
  ComposableMap:(input:React.PropsWithChildren<Record<string,unknown>>)=>{const {children,...props}=input;delete props.projectionConfig;return createElement('svg',{...props,'data-renderer':'d3-geo'},children);},
  ZoomableGroup:({children,center,zoom}:React.PropsWithChildren<{center:readonly number[];zoom:number}>)=>createElement('g',{'data-center':center.join(','),'data-zoom':zoom},children),
  Geographies:({geography,children}:{geography:unknown;children:(value:{geographies:unknown[]})=>React.ReactNode})=>{
   const geographies=parsedFeatures(geography).map((feature,index)=>({...feature,rsmKey:`geo-${index}`,svgPath:path(feature as never)??''}));
   return createElement('g',{'data-geographies':geographies.length},children({geographies}));
  },
  Geography:({geography,children,style,...props}:React.PropsWithChildren<{geography:{svgPath:string};style?:Record<string,React.CSSProperties>}>)=>createElement('path',{...props,d:geography.svgPath,style:style?.default},children),
  Marker:({coordinates,children,...props}:React.PropsWithChildren<{coordinates:readonly number[]}> )=>createElement('g',{...props,'data-marker':coordinates.join(',')},children),
  Sphere:({id,...props}:Record<string,unknown>)=>createElement('path',{...props,id,'data-sphere':id,d:'M0,0'}),
  Graticule:(props:Record<string,unknown>)=>createElement('path',{...props,'data-graticule':'true',d:'M0,0L1,1'}),
 };
 const panel=({children,readoutContent,description,exportConfig}:React.PropsWithChildren<{readoutContent?:React.ReactNode;description?:string;exportConfig?:{data:{country:string;region?:string;region_code?:string;period:string;value:number|null}[];columnLabels:{period:string}}}>)=>createElement('section',{
  'data-project-chart-panel':'true',
  'data-export-periods':JSON.stringify(exportConfig?.data.map(row=>row.period)),
  'data-export-period-label':exportConfig?.columnLabels.period,
  'data-export-rows':JSON.stringify(exportConfig?.data),
 },createElement('p',null,description),children,readoutContent);
 const button=(input:React.PropsWithChildren<React.ButtonHTMLAttributes<HTMLButtonElement>&{variant?:string;disabledReason?:string}>)=>{const {children,...props}=input;delete props.variant;delete props.disabledReason;return createElement('button',props,children);};
 const regionManifest=JSON.parse(readFileSync('public/p6-geography/admin1/manifest.json','utf8'));
 const dependencies:Record<string,unknown>={
  '@tanstack/react-query':{useQuery:()=>({data:undefined,isFetching:regionalFetching,isPending:regionalFetching,isError:false})},
  'react-simple-maps':maps,
  'world-atlas/countries-110m.json':nativeRequire('world-atlas/countries-110m.json'),
  '@/components/golden/GoldenPage':{goldenDatasetSelectClassName:'dataset-select'},
  '@/lib/p6-ui/data/france-regions-simplified.json':JSON.parse(readFileSync('src/lib/p6-ui/data/france-regions-simplified.json','utf8')),
  '../../../public/p6-geography/admin1/manifest.json':regionManifest,
  '@/components/projects/ProjectChartPanel':{ProjectChartPanel:panel},
  '@/lib/p6-ui/worldGeography':geographyModule,
  '@/lib/p6-ui/formatters':formatters,
  './P6Primitives':{P6Button:button},
  '@/lib/p6-ui/quantitativeScale':{p6QuantitativeScale},
  '@/lib/p6-ui/chartStyle':{p6ChartSeries},
  '@/lib/p6-ui/regionViewport':{p6RegionViewport},
  './useWorkspaceQuery':{useWorkspaceQuery:()=>[{geoContinent:'',geoCountry,geoRegion},()=>{}]},
  './p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
  '@/lib/p6-ui/search':{normalizeSearch},
  '@/lib/p6-ui/geographyCopy':{getP6GeographyCopy},
  '@/lib/p6-ui/geographyLabels':{formatP6MapMarker},
  './P6GeographyReconciliation':{P6GeographyReconciliation},
 };
 new Function('require','exports',compiled)((name:string)=>Object.hasOwn(dependencies,name)?dependencies[name]:nativeRequire(name),exports);
 return exports.P6WorldChoropleth as React.ComponentType<Record<string,unknown>>;
}

function regionPath(markup:string,code:string) {
 return markup.match(new RegExp(`<path(?=[^>]*data-region-code="${code}")[^>]*>`))?.[0]??'';
}

test('the real P6WorldChoropleth renders regional paths, intensities, zero, absence, markers, legend and France viewport',()=>{
 const Choropleth=loadActiveWorldChoropleth();
 const measures:P6GeographicMeasure[]=[
  {country:'FRA',region:'11',count:8,value:8},
  {country:'FRA',region:'84',count:4,value:4},
  {country:'FRA',region:'93',count:5,value:6},
  {country:'FRA',region:'24',count:1,value:0},
  {country:'FRA',region:'Région inconnue',count:1,value:1},
 ];
 const markup=renderToStaticMarkup(createElement(Choropleth,{title:'Opportunités régionales',description:'Fixture rendue',measures,metricLabel:'Opportunités',metricFormat:{unit:'count'},period:'01/09/2026 – 30/09/2026',canExport:false}));
 const paths=(markup.match(/<path(?=[^>]*data-region-code=)[^>]*>/g)??[]);
 assert.equal(paths.length,18);
 const countryOutlines=(markup.match(/<path(?=[^>]*data-country-context="regional")[^>]*>/g)??[]);
 assert.ok(countryOutlines.length>0);
 assert.ok(countryOutlines.every(path=>path.includes('aria-hidden="true"')&&!path.includes('tabindex=')));
 assert.ok(paths.every(path=>path.includes('role="button"')&&path.includes('aria-label=')));
 assert.ok(paths.every(item=>/ d="[^"]{20,}"/.test(item)),'real IGN features produce non-empty d3 paths');
 const fills=['11','84','93'].map(code=>regionPath(markup,code).match(/ fill="([^"]+)"/)?.[1]);
 assert.equal(new Set(fills).size,3);
 assert.match(regionPath(markup,'24'),/data-region-value="0"/);
 assert.match(regionPath(markup,'24'),/data-region-state="measured"/);
 assert.match(regionPath(markup,'53'),/data-region-value="NO_DATA"/);
 assert.match(regionPath(markup,'53'),/data-region-state="absent"/);
 assert.match(markup,/Zéro mesuré/);
 assert.match(markup,/data-export-period-label="Période"/);
 assert.match(markup,/data-export-periods="\[&quot;01\/09\/2026 – 30\/09\/2026&quot;/);
 assert.match(markup,/<caption[^>]*>Données de la carte · France · 01\/09\/2026 – 30\/09\/2026<\/caption>/);
 assert.match(markup,/Sans donnée/);
 assert.ok((markup.match(/data-marker=/g)??[]).length>=4);
 for(const value of ['>8<','>4<','>6<','>0<'])assert.ok(markup.includes(value),value);
 assert.match(markup,/data-center="2.3,46.6"/);
 assert.match(markup,/data-zoom="12.5"/);
 assert.match(markup,/data-p6-overseas-regions/);
 assert.match(markup,/data-reconciled="true"/);
});

test('the React map retains the country total without claiming regional coverage before boundaries are available',()=>{
 const measures:P6GeographicMeasure[]=[{country:'USA',region:'California',count:2,value:2}];
 for(const regionalFetching of [true,false]){
  const Choropleth=loadActiveWorldChoropleth('USA',regionalFetching);
  const markup=renderToStaticMarkup(createElement(Choropleth,{title:'Opportunités',description:'Fixture rendue',measures,metricLabel:'Opportunités',metricFormat:{unit:'count'},canExport:false}));
  assert.match(markup,/data-p6-map-national-total/);
  assert.match(markup,regionalFetching?/Chargement des régions/:/Découpage régional indisponible/);
  assert.doesNotMatch(markup,/data-p6-geography-reconciliation|data-region-code/);
 }
});


test('the world renderer does not substitute country contributors for an unverified region',()=>{
 const measures:P6GeographicMeasure[]=[{country:'FRA',region:'84',count:2,value:2}];
 const props={title:'Opportunities',description:'Fixture',measures,metricLabel:'Opportunities',metricFormat:{unit:'count'},
  renderSelection:(scope:{level:string})=>createElement('section',{'data-contributors':scope.level})};
 const ready=renderToStaticMarkup(createElement(loadActiveWorldChoropleth('FRA',false,'84'),props));
 assert.match(ready,/data-contributors="region"/);
 const invalid=renderToStaticMarkup(createElement(loadActiveWorldChoropleth('FRA',false,'unknown','EN'),props));
 assert.match(invalid,/data-p6-map-national-total/);
 assert.match(invalid,/The requested region could not be verified/);
 assert.match(invalid,/>All regions<\/button>/);
 assert.doesNotMatch(invalid,/data-contributors/);
 const pending=renderToStaticMarkup(createElement(loadActiveWorldChoropleth('USA',true,'US-CA'),props));
 assert.match(pending,/Chargement des régions/);
 assert.doesNotMatch(pending,/data-contributors|La région demandée ne peut pas être vérifiée/);
});

test('country readout and export reconcile recorded regional and unassigned amounts',()=>{
 const props={title:'Opportunities',description:'Fixture',measures:fixture,metricLabel:'Opportunities',metricFormat:{unit:'count'}};
 for(const [language,label] of [['FR','Localisation régionale inconnue'],['EN','Unknown regional location']]){
  const country=renderToStaticMarkup(createElement(loadActiveWorldChoropleth('FRA',false,'',language),props));
  const region=renderToStaticMarkup(createElement(loadActiveWorldChoropleth('FRA',false,'11',language),props));
  const exported=country.match(/data-export-rows="([^"]+)"/)?.[1]?.replaceAll('&quot;','"');
  assert.ok(exported);
  const rows=JSON.parse(exported) as {region:string;region_code:string;value:number|null}[];
  assert.deepEqual(rows.filter(row=>!row.region_code).map(({region,value})=>({region,value})),[{region:label,value:1}]);
  assert.equal(rows.reduce((sum,row)=>sum+(row.value??0),0),19);
  assert.match(country,new RegExp('<tbody>.*'+label));
  assert.doesNotMatch(region,new RegExp(label));
 }
});

test('drilling into a measured region preserves the country-wide color and legend',()=>{
 const measures:P6GeographicMeasure[]=[
  {country:'FRA',region:'11',count:8,value:8},
  {country:'FRA',region:'84',count:4,value:4},
  {country:'FRA',region:'93',count:5,value:6},
 ];
 const props={title:'Opportunités régionales',description:'Fixture rendue',measures,metricLabel:'Opportunités',metricFormat:{unit:'count'},canExport:false};
 const country=renderToStaticMarkup(createElement(loadActiveWorldChoropleth(),props));
 const region=renderToStaticMarkup(createElement(loadActiveWorldChoropleth('FRA',false,'84'),props));
 const fill=(markup:string)=>regionPath(markup,'84').match(/ fill="([^"]+)"/)?.[1];
 const legend=(markup:string)=>markup.match(/<div data-p6-copy-legend.*?<\/div>/)?.[0];
 assert.ok(fill(country));
 assert.ok(legend(country));
 assert.equal(fill(region),fill(country));
 assert.equal(legend(region),legend(country));
 assert.match(regionPath(region,'84'),/aria-pressed="true"/);
 assert.match(regionPath(region,'11'),/opacity="0\.25"/);
});
