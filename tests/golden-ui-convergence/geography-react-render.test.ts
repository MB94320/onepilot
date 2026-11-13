import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

import {P6GeographyReconciliation} from '../../src/components/p6/P6GeographyReconciliation.ts';
import {formatP6MapMarker} from '../../src/lib/p6-ui/geographyLabels.ts';
import {aggregateP6RegionMeasures,aggregateP6WorldMeasures,type P6GeographicMeasure} from '../../src/lib/p6-ui/worldGeography.ts';

type RegionFeature={properties:{code:string;nom:string}};
const fixture=JSON.parse(readFileSync('tests/fixtures/geography-regional-opportunities.json','utf8')) as P6GeographicMeasure[];
const france=JSON.parse(readFileSync('src/lib/p6-ui/data/france-regions-simplified.json','utf8')) as {features:RegionFeature[]};
const boundaries=france.features.map(feature=>({code:feature.properties.code,name:feature.properties.nom}));

test('the active React reconciliation renders the 19/18/1 fixture in FR and EN',()=>{
 const national=aggregateP6WorldMeasures(fixture).countries.find(country=>country.alpha3==='FRA')?.count ?? null;
 const regions=aggregateP6RegionMeasures(fixture,'FRA',boundaries);
 const fr=renderToStaticMarkup(createElement(P6GeographyReconciliation,{language:'FR',national,regional:regions.mappedCount,unknown:regions.unmatchedCount}));
 assert.match(fr,/data-p6-geography-reconciliation=""/);
 assert.match(fr,/data-reconciled="true"/);
 assert.match(fr,/Total national/);
 assert.match(fr,/Rattaché aux régions/);
 assert.match(fr,/Région non renseignée ou non reconnue/);
 for(const value of ['19','18','1'])assert.match(fr,new RegExp(`>${value}<`));
 const en=renderToStaticMarkup(createElement(P6GeographyReconciliation,{language:'EN',national,regional:regions.mappedCount,unknown:regions.unmatchedCount}));
 assert.match(en,/Country total/);
 assert.match(en,/Assigned to regions/);
 assert.match(en,/Region not provided or unrecognised/);
 assert.match(en,/The country total reconciles/);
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
});

test('the active reconciliation reports a coverage mismatch without fabricating a total',()=>{
 const html=renderToStaticMarkup(createElement(P6GeographyReconciliation,{language:'EN',national:19,regional:17,unknown:1}));
 assert.match(html,/data-reconciled="false"/);
 assert.match(html,/does not yet reconcile/);
});
