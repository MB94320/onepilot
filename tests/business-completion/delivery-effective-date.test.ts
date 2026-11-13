import{test}from'node:test';import assert from'node:assert/strict';
import{deliveryEffectiveDate,deliveryValidationLabel}from'../../src/lib/business/deliveryDate.ts';
test('delivery date projection uses revision and preserves the initial commitment',()=>{
 const row={planned_date:'2027-03-12',replanned_date:'2027-02-26'};
 assert.equal(deliveryEffectiveDate(row),'2027-02-26');assert.equal(row.planned_date,'2027-03-12');
});
test('internal checks are a separate projection, never client acceptance or transmission',()=>{
 assert.equal(deliveryValidationLabel({status:'DRAFT',internalChecksComplete:true}),'Contrôles internes validés');
 assert.equal(deliveryValidationLabel({status:'DRAFT',internalChecksComplete:false}),'DRAFT');
 assert.equal(deliveryValidationLabel({status:'SENT_TO_CLIENT',internalChecksComplete:true}),'SENT_TO_CLIENT');
});
test('delivery missing revision uses the actual initial value, never an invented date',()=>{
 assert.equal(deliveryEffectiveDate({planned_date:'2027-01-15'}),'2027-01-15');
 assert.equal(deliveryEffectiveDate({planned_date:null,replanned_date:null}),null);
});
