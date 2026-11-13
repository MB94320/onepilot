import {test} from 'node:test';
import assert from 'node:assert/strict';
import {p6TableMatchesSearch} from '../../src/lib/p6-ui/tableSearch.ts';
import {p6ExportDisplayValue} from '../../src/lib/p6-ui/exportDisplay.ts';
test('visible French dates and raw ISO dates are both searchable, while canonical date stays intact',()=>{
 const row={date:'2026-10-19'};
 const columns=[{value:(r:typeof row)=>r.date,displayValue:(r:typeof row)=>p6ExportDisplayValue(r.date,{kind:'date'})}];
 assert.ok(p6TableMatchesSearch(row,columns,'19/10/2026'));
 assert.ok(p6TableMatchesSearch(row,columns,'2026-10-19'));
 assert.ok(!p6TableMatchesSearch(row,columns,'19/11/2026'));
 assert.equal(row.date,'2026-10-19');
});
