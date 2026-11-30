import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {p6ChartCategoryColor,p6ChartExactValue,p6DonutPresentation,p6RadarComplete,p6ChartMetric,p6ChartStatusPresentation} from '../../src/lib/p6-ui/chartPresentation.ts';
import {operationalStatusEntry} from '../../src/lib/business/taxonomies.ts';
import {subscriptionStatePresentation,subscriptionCycleLabel} from '../../src/lib/subscription/presentation.ts';
test('polar readout keeps exact counts, measured zeros and percentages; absent input never becomes a green zero',()=>{
 const rows=[{name:'Critique',value:1},{name:'Haute',value:7},{name:'Moyenne',value:5}];
 const model=p6DonutPresentation(rows,'name','value');assert.equal(model.total,13);assert.equal(model.items[1].percentage,7/13*100);assert.deepEqual(rows,[{name:'Critique',value:1},{name:'Haute',value:7},{name:'Moyenne',value:5}]);
 assert.equal(p6DonutPresentation([{name:'A',value:null}],'name','value').total,null);
 assert.equal(p6DonutPresentation([{name:'A',value:0}],'name','value').items[0].percentage,null);
 assert.equal(p6DonutPresentation([{name:'A',value:-1}],'name','value').complete,false);
 assert.equal(p6ChartExactValue(null),'Non renseigné');assert.equal(p6ChartExactValue(37.375,'%'),'37,375 %');
 assert.equal(p6ChartExactValue(null,'EUR','EN'),'Not provided');
 assert.equal(p6ChartExactValue(1000.25,'EUR','EN'),'1,000.25 EUR');
 assert.equal(p6ChartExactValue(1000.25,'€','EN'),'€1,000.25');
 assert.equal(p6ChartExactValue(1000.25,'€','FR').replace(/\s/g,' '),'1 000,25 €');
 assert.equal(p6RadarComplete([{axis:'A',team:null,need:3}],['team','need']),false);
 assert.equal(p6RadarComplete([{axis:'A',team:0,need:3}],['team','need']),true);
 assert.equal(p6ChartMetric(0),0);assert.equal(p6ChartMetric(undefined),null);assert.equal(p6ChartMetric(null),null);assert.equal(p6ChartMetric(NaN),null);assert.equal(p6ChartMetric('0'),null);
});
test('priority colors remain ordered and distinguishable, unordered origins use stable categorical identities',()=>{
 assert.equal(new Set(['low','normal','high','critical'].map(key=>p6ChartCategoryColor('priority',key))).size,4);
 const keys=['audit','customer','finance','gate','nonconformity','project','risk'];
 assert.equal(new Set(keys.map(key=>p6ChartCategoryColor('category',key))).size,7);
 assert.equal(p6ChartCategoryColor('category','nonconformity'),p6ChartCategoryColor('category','non_conformity'));
 assert.equal(p6ChartCategoryColor('status','unknown'),'#64748b');
 for(const key of ['constructor','__proto__','toString']){assert.equal(p6ChartCategoryColor('status',key),'#64748b');assert.match(p6ChartCategoryColor('category',key),/^#[0-9a-f]{6}$/);}
 assert.notEqual(p6ChartCategoryColor('effectiveness','compliant'),p6ChartCategoryColor('effectiveness','effective'));
 assert.equal(subscriptionStatePresentation('trialing').label,'Essai');assert.equal(subscriptionStatePresentation('past_due').label,'Impayé');
 assert.equal(subscriptionCycleLabel('annual'),'Annuel');assert.equal(subscriptionStatePresentation('unknown').label,'Statut non reconnu');
});

test('project status charts reuse governed badge labels and tones instead of categorical label colors',()=>{
 for(const status of ['planned','active','in_progress','blocked','completed','closed','lost','unassessed','unknown']){
  const expected=operationalStatusEntry(status),actual=p6ChartStatusPresentation(status);
  assert.equal(actual.label,expected.label);assert.equal(actual.tone,expected.tone);
  assert.equal(p6DonutPresentation([{name:actual.label,value:2,color:actual.color}],'name','value').items[0].color,actual.color);
 }
 assert.equal(p6ChartStatusPresentation('active').color,'#059669');
 assert.equal(p6ChartStatusPresentation('blocked').color,'#e11d48');
 assert.equal(p6ChartStatusPresentation('unknown').color,'#64748b');
 assert.equal(p6ChartStatusPresentation('constructor').tone,'neutral');
 assert.equal(p6ChartStatusPresentation('__proto__').label,'Valeur historique à requalifier');
 const golden=readFileSync('src/components/golden/GoldenProjectCharts.tsx','utf8');
 assert.match(golden,/p6ChartStatusPresentation\(status\)/);assert.match(golden,/color:\s*presentation\.color/);
 const admin=readFileSync('src/components/admin/AdminUsersPage.tsx','utf8');
 assert.match(admin,/p6ChartStatusPresentation\(classification\?classifications\[row.label\]:row.label\)/);
 assert.match(admin,/'Accès non rattaché':'unassessed','Non disponible':'unassessed'/);
});
test('shared frame renders centered polar plot and bottom exact readout inside the actual captured surface',()=>{
 const card=readFileSync('src/components/p6/P6ChartCard.tsx','utf8'),plot=readFileSync('src/components/p6/P6ChartComposition.tsx','utf8');
 assert.match(card,/exportConfig.type==='donut'\?<P6DonutPlot/);assert.match(card,/readout&&<P6ChartReadout/);
 assert.match(card,/height:layout.availableHeight/);assert.match(card,/!\['color','tone'\].includes\(key\)/);
 assert.match(card,/typeof row\[series.key\]==='number'&&Number.isFinite\(row\[series.key\]\)/);
 assert.match(card,/title=\{copy.measuresUnavailable\}/);
 assert.match(card,/showMatrixReadout=false/);assert.match(card,/exportConfig.type!=='matrix'\|\|showMatrixReadout/);
 const map=readFileSync('src/components/p6/P6WorldChoropleth.tsx','utf8');assert.match(map,/data-p6-map-readout/);assert.match(map,/key: "count", label: copy.volume, color: p6ChartSeries.secondary, unit: ""/);
 const capture=readFileSync('src/components/projects/ProjectVisualActions.tsx','utf8');assert.match(capture,/target.matches\('\[data-p6-chart-card\]'\)/);assert.match(capture,/\[data-p6-copy-legend\] > span/);assert.match(capture,/\[data-p6-chart-readout\] dl > div/);assert.match(capture,/header p/);assert.match(capture,/result.context.drawImage\(image,24,headerHeight,width,height\)/);
 const geography=readFileSync('src/components/p6/P6CommerceChoropleth.tsx','utf8');assert.match(geography,/period=\{periodLabel\?\?copy\.accessibleDates\}/);assert.match(geography,/scopeLabel/);
 const commerce=readFileSync('src/components/p6/P6CommerceCockpit.tsx','utf8');
 assert.match(commerce,/periodLabel=\{periodActive\?copy\.creationPeriod\+' '\+periodLabel:undefined\}/);
 assert.match(plot,/cx="50%" cy="50%"/);assert.doesNotMatch(plot,/align="right"|layout="vertical"|<Legend/);
 assert.match(plot,/<details data-p6-surface-legend[\s\S]+<summary[\s\S]+<div data-p6-chart-readout/);assert.match(plot,/p6ChartExactValue\(row\[series.key\]/);
 assert.match(plot,/typeof row\[series.key\]==='number'&&Number.isFinite\(row\[series.key\]\)\?series.color:'#64748b'/);
 const radar=readFileSync('src/components/p6/P6RadarChart.tsx','utf8');assert.match(radar,/child.type!==Legend/);
 const bars=readFileSync('src/components/p6/P6ChartPlot.tsx','utf8');assert.match(bars,/<LabelList dataKey=\{dataKey\}/);assert.match(bars,/p6ChartExactValue\(value,\s*series\?\.unit\s*\?\?\s*config.unit,\s*language\)/);
 assert.match(bars,/child.type===ResponsiveContainer/);assert.match(bars,/width:'100%',height:'100%'/);
 assert.match(bars,/child.type===BarChart/);assert.match(bars,/Math.max\(chart.margin\?\.top\?\?5,24\)/);
 assert.match(bars,/position=\{vertical\s*\?\s*'right'\s*:\s*'top'\}/);
 const axes=readFileSync('src/components/p6/P6ChartFormatting.tsx','utf8'),analytics=readFileSync('src/components/projects/ProjectAnalyticsPanel.tsx','utf8');
 assert.match(axes,/interval="preserveStartEnd" minTickGap=\{16\}/);
 assert.match(analytics,/P6ChartXAxis as XAxis/);assert.doesNotMatch(analytics,/fullscreenchange|document.fullscreenElement/);
 const detail=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');assert.match(detail,/P6ChartXAxis as XAxis/);assert.doesNotMatch(detail,/fullscreenchange|interval=\{fullscreen/);
});

test('Admin charts keep unavailable metrics distinct from zero and localize existing subscription states without changing their codes',()=>{
 const source=readFileSync('src/components/admin/AdminSaasControlPlane.tsx','utf8');
 assert.doesNotMatch(source,/Number\(query.data\?\.metrics\?\.[a-z_]+ \|\| 0\)/);
 assert.match(source,/p6ChartMetric\(query.data\?\.metrics\?\.seats_used\)/);
 assert.match(source,/subscriptionStatePresentation\(status\)/);
 const expectations=[['active','Actif','success'],['trialing','Essai','info'],['past_due','Impayé','danger'],['suspended','Suspendu','warning'],['cancel_at_period_end','Résiliation en fin de période','warning'],['cancelled','Résilié','neutral'],['expired','Expiré','danger']];
 for(const [code,label,tone] of expectations){const presented=subscriptionStatePresentation(code);assert.equal(presented.label,label);assert.equal(presented.tone,tone);}
 assert.equal(subscriptionStatePresentation('constructor').label,'Statut non reconnu');
});
