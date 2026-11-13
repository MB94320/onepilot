import test from 'node:test';
import assert from 'node:assert/strict';
import {escapeP6CsvValue} from '../../src/lib/p6-ui/csvExport.ts';

test('spreadsheet-facing CSV contains dangerous text in a quoted tab-prefixed cell',()=>{
 for(const input of ['=1+2','+SUM(A1:A2)','-1+2','@SUM(A1:A2)','  =1+2','\t=1+2','\r=1+2','\n=1+2','＝1+2','＋1','－1','＠A1']){
  const result=escapeP6CsvValue(input);assert.ok(result.startsWith('"\t'));assert.ok(result.endsWith('"'));
 }
 assert.equal(escapeP6CsvValue('=1+2";=1+2'),'"\t=1+2"";=1+2"');
});
test('ordinary data, zero, negative numbers and CSV escaping are preserved',()=>{
 assert.equal(escapeP6CsvValue(0),'0');assert.equal(escapeP6CsvValue(-42),'-42');
 assert.equal(escapeP6CsvValue(false),'false');assert.equal(escapeP6CsvValue(null),'');
 assert.equal(escapeP6CsvValue('QT-V1-Q175'),'QT-V1-Q175');
 assert.equal(escapeP6CsvValue('Texte; "preuve"'),'"Texte; ""preuve"""');
 assert.equal(escapeP6CsvValue('Première ligne\nSeconde ligne'),'"Première ligne\nSeconde ligne"');
});
