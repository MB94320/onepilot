import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesColumnFilter,isColumnFilterActive} from '../../src/lib/p6-ui/columnFilters.ts';
import {readWorkspaceColumnFilters} from '../../src/lib/p6-ui/workspaceQuery.ts';
test('distinct values use OR within one column and preserve explicit zero',()=>{
 const f={kind:'number' as const},selected={values:['0','2']};
 assert.equal(matchesColumnFilter(0,f,selected),true);assert.equal(matchesColumnFilter(2,f,selected),true);assert.equal(matchesColumnFilter(1,f,selected),false);assert.equal(matchesColumnFilter(null,f,selected),false);assert.equal(isColumnFilterActive(selected),true);
});
test('ranges and selections intersect while an empty selection resets',()=>{
 const f={kind:'number' as const};assert.equal(matchesColumnFilter(2,f,{values:['0','2'],min:'1'}),true);assert.equal(matchesColumnFilter(0,f,{values:['0','2'],min:'1'}),false);assert.equal(matchesColumnFilter(9,f,{values:[]}),true);assert.equal(isColumnFilterActive({values:[]}),false);
});
test('URL multi selections round trip with only allowed columns and strings',()=>{
 const input=JSON.stringify({status:{values:['submitted','approved','submitted']},secret:{values:['all']},hours:{values:[1],min:'0'}});
 const parsed=readWorkspaceColumnFilters(input,['status','hours']);assert.deepEqual(parsed,{status:{values:['submitted','approved']},hours:{min:'0'}});assert.deepEqual(readWorkspaceColumnFilters('null',['status']),{});
});
test('legacy single-value URLs and free-text search remain compatible',()=>{
 const old=readWorkspaceColumnFilters('{"status":{"text":"approved"}}',['status']);assert.equal(matchesColumnFilter('approved',{kind:'status'},old.status),true);assert.equal(matchesColumnFilter('submitted',{kind:'status'},old.status),false);assert.equal(matchesColumnFilter('Golden Delivery',{kind:'text'},{text:'delivery'}),true);
});
