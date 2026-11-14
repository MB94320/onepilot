import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditRaciMatrices} from '../../src/lib/projects/auditRaciMatrix.ts';
import {qualityTargetRaciV1} from '../../src/lib/business/qualityTargetRaci.ts';
import {readFileSync} from 'node:fs';
test('all captured practices become exactly one matrix row with unchanged assignments',()=>{
 const before=JSON.stringify(qualityTargetRaciV1);let rows=0;
 for(const theme of qualityTargetRaciV1.themes){
  const matrices=auditRaciMatrices(qualityTargetRaciV1,theme.themeOrder),projected=matrices.flatMap(matrix=>matrix.rows);
  assert.equal(projected.length,theme.practices.length);assert.equal(new Set(projected.map(row=>row.practice)).size,projected.length);
  projected.forEach((row,index)=>assert.deepEqual(row.assignments,theme.practices[index].assignments));
  rows+=projected.length;
 }
 assert.equal(rows,88);assert.equal(JSON.stringify(qualityTargetRaciV1),before);
});
test('source role columns include empty cells and keep AR in a single responsibility cell',()=>{
 const requirements=auditRaciMatrices(qualityTargetRaciV1,1)[0];
 assert.deepEqual(requirements.roles,['Client','Responsable commercial','Responsable technique','Chef de projet','Contributeur']);
 assert.equal(requirements.rows[0].assignments['Chef de projet'],'AR');
 const planning=auditRaciMatrices(qualityTargetRaciV1,3)[0];assert.ok(planning.roles.includes('Client'));assert.equal(planning.rows[0].assignments.Client,undefined);
 const offshore=auditRaciMatrices(qualityTargetRaciV1,14);
 assert.deepEqual(offshore.map(matrix=>[matrix.rows.length,matrix.roles.length]),[[2,5],[4,10]]);
 assert.ok(offshore[1].roles.includes('Responsable avant-vente — entité porteuse'));
 assert.ok(offshore[1].rows.every(row=>row.assignments['Responsable avant-vente — entité porteuse']===undefined));
});
test('unknown historical RACI versions use their own captured roles, not V1 content',()=>{
 const historical={id:'other',version:2,themes:[{themeOrder:1,practices:[{practice:'Historical',assignments:{'Rôle capturé':'RA'}}]}]};
 const projected=auditRaciMatrices(historical,1)[0];assert.deepEqual(projected.roles,['Rôle capturé']);assert.equal(projected.rows[0].assignments['Rôle capturé'],'RA');
});

test('wide role headers wrap without dropping matrix columns or its expanded legend',()=>{
 const panel=readFileSync('src/components/quality/AuditRaciPanel.tsx','utf8');
 const table=readFileSync('src/components/p6/P6DataTable.tsx','utf8');
 assert.match(panel,/matrix\.roles\.map\(role=>/);
 assert.match(panel,/\[&>div\]:flex-wrap/);
 assert.match(panel,/legend=\{legend\}/);
 const expanded=table.slice(table.indexOf('return <P6FullscreenSurface'));
 assert.match(expanded,/\{legend&&<p data-p6-table-caption[^>]*>\{legend\}<\/p>/);
 assert.match(expanded,/<\/P6FullscreenSurface>/);
 assert.doesNotMatch(panel,/requestFullscreen|sourceSlide|sourceReference/);
});
