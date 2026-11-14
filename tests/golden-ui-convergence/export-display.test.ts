import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as XLSX from "xlsx";
import {p6ExportDisplayValue,p6WorksheetRows} from '../../src/lib/p6-ui/exportDisplay.ts';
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

test('XLSX round-trip preserves duplicate localized headings and every declared column',()=>{
 const rows=[{invoiced:0,collected:-12.5,confirmed:false,notes:'=Example',unused:'private'}];
 const columns=[
  {label:'EUR',value:(row:typeof rows[number])=>row.invoiced},
  {label:'EUR',value:(row:typeof rows[number])=>row.collected},
  {label:'Vérifié',value:(row:typeof rows[number])=>row.confirmed},
  {label:'Note',value:(row:typeof rows[number])=>row.notes},
  {label:'Absent',value:()=>undefined},
 ];
 const {values,widths}=p6WorksheetRows(rows,columns);
 const sheet=XLSX.utils.aoa_to_sheet(values);
 sheet['!cols']=widths;
 const workbook=XLSX.utils.book_new();
 XLSX.utils.book_append_sheet(workbook,sheet,'Écritures');
 const output=XLSX.read(XLSX.write(workbook,{type:'buffer',bookType:'xlsx'}),{type:'buffer'});
 const restored=output.Sheets['Écritures'];
 assert.deepEqual(XLSX.utils.sheet_to_json(restored,{header:1,defval:null}),[
  ['EUR','EUR','Vérifié','Note','Absent'],
  [0,-12.5,false,'=Example',null],
 ]);
 assert.equal(restored.D2.t,'s');
 assert.equal(restored.D2.f,undefined);
 assert.equal(widths.length,columns.length);
});

test('the shared menu authorizes Excel before loading its encoder and exporting its declared data',()=>{
 const source=readFileSync(new URL('../../src/components/ui/DataExportMenu.tsx',import.meta.url),'utf8');
 const excel=source.split('async function exportExcel()')[1]?.split('async function exportCsv()')[0]??'';
 const authorize=excel.indexOf('await authorizeP6Export(exportPolicy)');
 const load=excel.indexOf('await import("xlsx")');
 const assemble=excel.indexOf('p6WorksheetRows(data,columns)');
 assert.ok(authorize>=0&&load>authorize&&assemble>load);
 assert.ok(excel.includes('XLSX.utils.aoa_to_sheet(values)'));
});
