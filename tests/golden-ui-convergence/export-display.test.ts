import {test} from 'node:test';
import assert from 'node:assert/strict';
import {p6ExportDisplayValue} from '../../src/lib/p6-ui/exportDisplay.ts';
import {p6ChartMotion} from '../../src/lib/p6-ui/chartStyle.ts';
import {p6ExportFailure,p6ExportRows} from '../../src/lib/p6-ui/analyticsCopy.ts';
import {exportDeniedMessage} from '../../src/lib/p6-ui/exportAuthorization.ts';

test('user exports localise dates without changing the source value',()=>{
  const iso='2026-12-18';
  assert.equal(p6ExportDisplayValue(iso,{kind:'date'}),'18/12/2026');
  assert.equal(p6ExportDisplayValue(iso,{kind:'date'},'en'),'2026/12/18');
  assert.equal(iso,'2026-12-18');
  assert.equal(p6ExportDisplayValue(null,{kind:'date'}),'');
  assert.match(String(p6ExportDisplayValue('2026-10-19T14:30:00Z',{kind:'date'})),/14:30/);
});
test('export feedback localises refusals without revealing raw exceptions',()=>{
  assert.equal(p6ExportRows(1,'FR',true),'1 ligne sera exportée.');
  assert.equal(p6ExportRows(1000,'EN',true),'1,000 rows will be exported.');
  assert.equal(p6ExportFailure(new Error(exportDeniedMessage),'EN'),'Export is not allowed for this scope.');
  assert.equal(p6ExportFailure(new Error('internal database context'),'EN'),'The export failed. Try again.');
});
test('user exports use declared taxonomy labels, preserving zero and unmapped values',()=>{
  assert.equal(p6ExportDisplayValue('PENDING',{kind:'status',options:[{value:'PENDING',label:'En attente'}]}),'En attente');
  assert.equal(p6ExportDisplayValue('UNKNOWN',{kind:'status'}),'UNKNOWN');
  assert.equal(p6ExportDisplayValue(0,{kind:'number'}),0);
  assert.equal(p6ExportDisplayValue(null,{kind:'number'}),'');
});
test('quantitative charts have one stable reduced-motion policy',()=>{
  assert.equal(p6ChartMotion.isAnimationActive,false);
});
