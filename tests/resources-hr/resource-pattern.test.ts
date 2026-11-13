import test from 'node:test';
import assert from 'node:assert/strict';
import {resourcePatternForSave} from '../../src/lib/hr/resourceContracts.ts';
const days=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const pattern=(value:string)=>({days:Object.fromEntries(days.map(day=>[day,{morningHours:value,afternoonHours:value}]))});
test('blank pattern persists unknown, explicit zero stays zero, partial entry is rejected',()=>{
 assert.equal(resourcePatternForSave(pattern('')),null);
 assert.equal(resourcePatternForSave(pattern('0'))?.days.sunday.morningHours,'0');
 const partial=pattern('');partial.days.monday.morningHours='3';assert.throws(()=>resourcePatternForSave(partial));
});
test('resource pattern rejects invalid hours and normalizes decimal input',()=>{
 assert.throws(()=>resourcePatternForSave(pattern('-1')));
 assert.throws(()=>resourcePatternForSave(pattern('13')));
 assert.throws(()=>resourcePatternForSave(pattern('NaN')));
 assert.equal(resourcePatternForSave(pattern('3,5'))?.days.monday.morningHours,'3.5');
});
