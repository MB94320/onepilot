import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceEligibleAbsenceBalances,resourceAbsenceUnit,resourceAbsenceStatusTone} from '../../src/lib/hr/resourceAbsencePresentation.ts';
test('absence unit preserves hours/half-days/days and never guesses a day for unknown data',()=>{
 assert.equal(resourceAbsenceUnit('half_day'),'Demi-journées');assert.equal(resourceAbsenceUnit('hour',true),'h');assert.equal(resourceAbsenceUnit('day',true),'j');
 for(const value of [null,undefined,'',0,'unknown'])assert.equal(resourceAbsenceUnit(value,true),'Unité non renseignée');
});


test('absence cards and tables share canonical decision tones, manager approval remains intermediate',()=>{
 assert.equal(resourceAbsenceStatusTone('submitted'),'info');
 assert.equal(resourceAbsenceStatusTone('manager_approved'),'warning');
 assert.equal(resourceAbsenceStatusTone('approved'),'success');
 assert.equal(resourceAbsenceStatusTone('rejected'),'danger');
 assert.equal(resourceAbsenceStatusTone('draft'),'neutral');
 assert.equal(resourceAbsenceStatusTone('cancelled'),'neutral');
 for(const value of [null,undefined,'',0,'__proto__','active','future_state'])assert.equal(resourceAbsenceStatusTone(value),'neutral');
});

test('un solde d’absence couvre toute la période et appartient au bon type et à la bonne ressource',()=>{
 const valid={id:'a',employee_id:'emp',absence_type_id:'leave',period_start:'2026-01-01',period_end:'2026-12-31'};
 const rows=[valid,{...valid,id:'foreign',employee_id:'other'},{...valid,id:'wrong',absence_type_id:'other'},{...valid,id:'invalid',period_start:null}];
 const scope={employee:'emp',kind:'leave',from:'2026-01-01',to:'2026-12-31'};
 assert.deepEqual(resourceEligibleAbsenceBalances(rows,scope).map(row=>row.id),['a']);
 assert.deepEqual(resourceEligibleAbsenceBalances(rows,{...scope,to:'2027-01-01'}),[]);
 assert.deepEqual(resourceEligibleAbsenceBalances(rows,{...scope,from:''}),[]);
 assert.deepEqual(resourceEligibleAbsenceBalances(rows,{...scope,from:'2027-01-01'}),[]);
});
