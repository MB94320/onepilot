import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const cockpit=readFileSync('src/components/p6/P6CommerceCockpit.tsx','utf8');
const analysis=readFileSync('src/components/p6/P6CommerceAnalysis.tsx','utf8');
const map=readFileSync('src/components/p6/P6WorldChoropleth.tsx','utf8');
const copy=readFileSync('src/lib/p6-ui/commerceCockpitCopy.ts','utf8');
const geoCopy=readFileSync('src/lib/p6-ui/geographyCopy.ts','utf8');

test('Commerce exposes four exclusive URL-persisted subviews and keeps Pareto in Charts',()=>{
 assert.match(cockpit,/cockpitContext=\{view:'summary',search:'',issue:'',from:'',through:''\}/);
 assert.match(cockpit,/\['summary','charts','analysis','alerts'\]\.includes\(context\.view\)/);
 for(const view of ['summary','charts','analysis','alerts'])assert.match(cockpit,new RegExp(`tab==='${view}'&&`));
 const charts=cockpit.indexOf("tab==='charts'"),pareto=cockpit.indexOf('title={copy.pareto}'),analytics=cockpit.indexOf("tab==='analysis'");
 assert.ok(charts>=0&&pareto>charts&&analytics>pareto);
 assert.match(cockpit,/<P6CommerceCharts metrics=\{metrics\} canExport=\{canExport\} leading=\{<ProjectChartPanel title=\{copy\.pareto\}/);
 assert.match(cockpit,/<P6CommerceAnalysis metrics=\{metrics\}/);
 assert.match(analysis,/export function P6CommerceCharts/);
 const analysisBody=analysis.slice(analysis.indexOf('export function P6CommerceAnalysis'));
 assert.doesNotMatch(analysisBody,/<AnalysisChart/);
 const mapSlice=cockpit.slice(analytics,cockpit.indexOf("tab==='alerts'"));
 assert.match(mapSlice,/<P6CommerceAnalysis/);
 assert.doesNotMatch(mapSlice,/<P6DataTable|<P6CommerceSummaryDetails|<P6CommerceOverdue/);
 assert.match(cockpit.slice(cockpit.indexOf("tab==='summary'"),charts),/<P6CommerceSummaryDetails/);
 assert.match(cockpit.slice(cockpit.indexOf("tab==='alerts'")),/<P6CommerceOverdue/);
 for(const label of ["charts: 'Graphiques'","charts: 'Charts'","analysis: 'Carte choroplèthe'","analysis: 'Choropleth map'"])assert.ok(copy.includes(label),label);
});

test('Commerce alerts use the governed actionable alert contract and preserve measured causes',()=>{
 assert.match(cockpit,/alertDefinitions/);
 assert.match(cockpit,/<P6BusinessAlert/);
 for(const prop of ['observed','cause','impact','source','recommendation','action'])assert.match(cockpit,new RegExp(`${prop}=\\{`));
 assert.match(cockpit,/action=\{alert\.count\?<P6Button/);
 assert.match(cockpit,/updateContext\(\{issue:issue===alert\.key\?'':alert\.key\}\)/);
 assert.match(cockpit,/updateContext\(\{issue:''\}\)/);
  assert.match(cockpit,/issueRows=commerceAlertRows\(model\.rows,organizationNames,issue\)/);
 assert.doesNotMatch(cockpit,/P6EntityCard|P6SemanticBadge/);
  assert.match(cockpit,/tone=\{alert\.count\?'warning':incomplete\?'info':'resolved'\}/);
  assert.match(cockpit,/incomplete\?copy\.alertNoneReturned:copy\.alertNoneObserved/);
  assert.match(cockpit,/source=\{truncated\?copy\.alertPartialSource:copy\.alertSource\}/);
  assert.match(cockpit,/const incomplete=truncated\|\|historical/);
 for(const label of ['Examiner les opportunités','Review opportunities','Champ canonique absent','A canonical field is missing'])assert.ok(copy.includes(label),label);
 for(const label of ['Aucun point relevé dans les lignes retournées','No item found in the returned records'])assert.ok(copy.includes(label),label);
});

test('the country catalogue is collapsed, counted, searchable and sortable while regional country outlines stay quiet',()=>{
 assert.match(map,/<details data-p6-country-list className=/);
 assert.doesNotMatch(map,/<details data-p6-country-list[^>]*\sopen/);
 assert.match(map,/countrySearch/);
 assert.match(map,/countrySort==='value'/);
 assert.match(map,/countryOptions\.length/);
 assert.match(map,/group-open:hidden/);
 assert.match(map,/hidden group-open:inline/);
 assert.match(map,/data-country-context=\{showRegions\?'regional':'national'\}/);
 assert.match(map,/stroke=\{showRegions\?'#94a3b8'/);
 assert.match(map,/strokeWidth=\{showRegions\?0\.4/);
 assert.match(map,/opacity=\{showRegions\?\(selected\?0\.55:0\.08\)/);
 for(const label of ['Afficher les pays','Masquer les pays','Rechercher un pays','Valeur décroissante','Show countries','Hide countries','Search countries','Highest value'])assert.ok(geoCopy.includes(label),label);
});
