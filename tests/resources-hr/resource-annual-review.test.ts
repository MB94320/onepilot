import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceAnnualReviewValues,resourceAnnualReviewDetails,resourceAnnualReviewFields} from '../../src/lib/hr/resourceAnnualReview.ts';
test('annual preparation preserves legacy objectives, separate manager comments and unknown source fields',()=>{
 const original={previous_year:{objectives:'Objectif historique'},current_year:{priority:'Livraison'},annual_preparation:{context:'Contexte',future_extension:'Conservée'},manager_validation:true};
 const values=resourceAnnualReviewValues(original);values.successes=' Livraison démontrée ';values.mobility='';
 const result=resourceAnnualReviewDetails(original,values);
 assert.deepEqual(result.previous_year,original.previous_year);assert.deepEqual(result.current_year,original.current_year);
 const preparation=result.annual_preparation as Record<string,unknown>;
 assert.equal(preparation.future_extension,'Conservée');assert.equal(preparation.successes,'Livraison démontrée');assert.equal(preparation.mobility,null);
 assert.equal(result.manager_validation,true);assert.ok(!Object.hasOwn(result,'canonical_skill_id'));
});

test('manager transition keeps protected preparation byte-for-byte without adding optional annual keys',()=>{
 const original={previous_year:{objectives:'Déjà transmis'},employee_validation:true};
 const values=resourceAnnualReviewValues(original);values.context='Modification refusée';
 assert.equal(resourceAnnualReviewDetails(original,values,true),original);
 assert.ok(!Object.hasOwn(resourceAnnualReviewDetails(original,values,true),'annual_preparation'));
});
test('no fabricated defaults or unbounded content enter a new annual preparation',()=>{
 const values=resourceAnnualReviewValues(null);assert.equal(Object.keys(values).length,resourceAnnualReviewFields.length);assert.ok(Object.values(values).every(v=>v===''));
 values.context='x'.repeat(4001);assert.throws(()=>resourceAnnualReviewDetails({},values),/4 000/);
 assert.equal(resourceAnnualReviewValues({annual_preparation:{context:{unexpected:true}}}).context,'');
});
