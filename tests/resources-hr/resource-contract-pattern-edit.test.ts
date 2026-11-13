import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourcePatternForEditor as edit,resourcePatternForSave as save,resourceContractPatternPatch as patch} from '../../src/lib/hr/resourceContracts.ts';
import {resourceWeekDays} from '../../src/lib/hr/resourceWeekReference.ts';
const pattern=(hours:number|string)=>({days:Object.fromEntries(resourceWeekDays.map(day=>[day,{morningHours:hours,afternoonHours:hours}]))});
test('numeric stored hours are editable without inventing or losing explicit zero',()=>{
 const value=edit(pattern(0))!;assert.equal(value.days.monday.morningHours,'0');assert.equal(save(value)?.days.sunday.afternoonHours,'0');
 const raw=pattern(3.75);assert.deepEqual(patch(edit(raw)!,raw,null).weekly_work_pattern,raw);
});
test('partial historical patterns show missing cells, and cannot silently save as complete',()=>{
 const value=edit({days:{monday:{morningHours:2}}})!;assert.equal(value.days.monday.morningHours,'2');assert.equal(value.days.monday.afternoonHours,'');assert.equal(value.days.sunday.morningHours,'');assert.throws(()=>save(value));
});
test('an unrelated edit preserves historical free text while an explicit clear stays unknown',()=>{
 const blank=edit(pattern(''))!;assert.equal(edit('Historique : rythme à confirmer'),null);assert.equal(patch(blank,null,'Historique : rythme à confirmer').weekly_pattern,'Historique : rythme à confirmer');
 assert.equal(patch(blank,pattern(2),null).weekly_work_pattern,null);assert.deepEqual(patch(edit(pattern(0))!,null,null).weekly_pattern,save(edit(pattern(0))!));
});
