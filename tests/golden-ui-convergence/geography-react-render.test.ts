import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

import {P6GeographyReconciliation} from '../../src/components/p6/P6GeographyReconciliation.ts';
import {formatP6MapMarker} from '../../src/lib/p6-ui/geographyLabels.ts';
import {aggregateP6RegionMeasures,aggregateP6WorldMeasures,p6MapViewport,type P6GeographicMeasure} from '../../src/lib/p6-ui/worldGeography.ts';

type RegionFeature={properties:{code:string;nom:string}};
const fixture=JSON.parse(readFileSync('tests/fixtures/geography-regional-opportunities.json','utf8')) as P6GeographicMeasure[];
const partialAmounts=JSON.parse(readFileSync('tests/fixtures/geography-regional-partial-amounts.json','utf8')) as P6GeographicMeasure[];
const france=JSON.parse(readFileSync('src/lib/p6-ui/data/france-regions-simplified.json','utf8')) as {features:RegionFeature[]};
const boundaries=france.features.map(feature=>({code:feature.properties.code,name:feature.properties.nom}));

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
