import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {p6CalendarDisplay,p6ProgressValue,p6WorkflowLabel} from '../../src/lib/p6-ui/cellPresentation.ts';
import {businessBadgeMetadata} from '../../src/lib/business/semantics.ts';
import {resourceAbsenceTypeLabel} from '../../src/lib/hr/resourceAbsencePresentation.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
test('calendar scalars are FR, invalid and non-date identities remain unchanged',()=>{
 assert.equal(p6CalendarDisplay('2026-11-01'),'01/11/2026');assert.match(p6CalendarDisplay('2026-11-01T12:30:00Z')??'',/^01\/11\/2026/);assert.equal(p6CalendarDisplay('2026-02-30'),null);assert.equal(p6CalendarDisplay('QA-2026-11-01'),null);
});
test('progress presentation distinguishes explicit zero, unknown and invalid quantities',()=>{
 const c={key:'progress_percent',label:'Avancement'};assert.equal(p6ProgressValue(c,0),0);assert.equal(p6ProgressValue(c,'37,375 %'),37.375);assert.equal(p6ProgressValue(c,null),null);assert.equal(p6ProgressValue(c,101),null);assert.equal(p6ProgressValue({key:'hours',label:'Charge'},12),undefined);assert.equal(p6ProgressValue(c,'2/8'),null);
});
test('category metadata covers local organizational catalogues without coloring their identifiers',()=>{
 for(const key of ['site','department','function','job','unit','calendar'])assert.equal(businessBadgeMetadata({key,label:key})?.kind,'category');for(const key of ['site_id','calendar_id'])assert.equal(businessBadgeMetadata({key,label:key}),undefined);
});
test('absence labels translate known English references and preserve organization-specific names',()=>{
 assert.equal(resourceAbsenceTypeLabel('sick_leave'),'Maladie');assert.equal(resourceAbsenceTypeLabel('Annual leave'),'Congés payés');assert.equal(resourceAbsenceTypeLabel('Formation sécurité atelier'),'Formation sécurité atelier');assert.equal(resourceAbsenceTypeLabel(null),'Non renseigné');
});
test('graph view label is consistent while business keys and analytical titles are preserved',()=>{
 for(const label of ['Analyse','Analyses','Graphique','Graphiques'])assert.equal(p6WorkflowLabel(label),'Graphiques');assert.equal(p6WorkflowLabel('Analyse des écarts'),'Analyse des écarts');
});
test('capacity unit change preserves shape, hidden series, period and unrelated scope in URL',()=>{
 const defaults={unit:'hours'},aliases={unit:'charge_unit'};const source=new URLSearchParams('charge_chart=bars&charge_series=overload&charge_from=2026-10-19&charge_to=2026-10-25&projectId=qa');
 for(const unit of ['days','fte','hours']){const query=new URLSearchParams(mergeWorkspaceQuery(source,defaults,{unit},aliases));assert.equal(query.get('charge_chart'),'bars');assert.equal(query.get('charge_series'),'overload');assert.equal(query.get('charge_from'),'2026-10-19');assert.equal(query.get('projectId'),'qa');assert.equal(readWorkspaceQuery(query,defaults,aliases).unit,unit);}
});

test('Golden table and property values use the selected locale without altering canonical dates',()=>{
 const value='2026-11-01';
 assert.equal(p6CalendarDisplay(value,'fr'),'01/11/2026');
 assert.equal(p6CalendarDisplay(value,'en'),'2026/11/01');
 assert.equal(p6CalendarDisplay('REF-2026-11-01','en'),null);
 const table=readFileSync('src/components/golden/GoldenTable.tsx','utf8');
 const properties=readFileSync('src/components/p6/P6Primitives.tsx','utf8').split('export function P6PropertyGrid')[1]?.split('export function P6Info')[0]??'';
 assert.ok(table.includes('p6CalendarDisplay(rendered,locale)'));
 assert.ok(properties.includes('p6CalendarDisplay(value,locale)'));
 assert.ok(properties.includes('getP6SurfaceCopy(language).missing'));
});
