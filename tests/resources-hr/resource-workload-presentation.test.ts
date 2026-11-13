import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceRecordedActual,resourceCapacityBalance,resourceProjectParticipants} from '../../src/lib/hr/resourceWorkloadPresentation.ts';
test('actual recensé preserves source coverage, period and explicit zero without claiming a complete total',()=>{
 const people=new Set(['one','two']);const rows=[{employee_id:'one',entry_date:'2026-10-24',hours:0},{employee_id:'other',entry_date:'2026-10-24',hours:99},{employee_id:'two',entry_date:'2026-11-01',hours:99}];
 assert.deepEqual(resourceRecordedActual(rows,people,'2026-10-01','2026-10-31'),{hours:0,coverage:1,population:2});assert.equal(resourceRecordedActual(rows,people,'2026-09-01','2026-09-30').hours,null);
});
test('negative availability is retained and homonymous resources remain separate canonical participants',()=>{
 assert.equal(resourceCapacityBalance(10,15),-5);assert.equal(resourceCapacityBalance(NaN,15),null);
 const groups=resourceProjectParticipants([{project_id:'p',employee_id:'one'},{project_id:'p',employee_id:'two'},{project_id:'p',employee_id:'one'}],[{employee_id:'one',full_name:'Same name',employee_number:'1'},{employee_id:'two',full_name:'Same name',employee_number:'2'}]);assert.equal(groups.get('p')?.resourceNames.length,2);assert.notEqual(groups.get('p')?.resourceNames[0],groups.get('p')?.resourceNames[1]);
});
